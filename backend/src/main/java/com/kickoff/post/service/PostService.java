package com.kickoff.post.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.post.dto.CreatePostRequest;
import com.kickoff.post.dto.UpdatePostRequest;
import com.kickoff.post.domain.PostSort;
import com.kickoff.post.repository.MatchPostQueryRepository;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.post.repository.PostSearch;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.request.repository.MatchRequestRepository;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.repository.StadiumRepository;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import com.kickoff.notification.service.Notifier;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.hibernate.Hibernate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PostService {

    /** 글을 올리고 고치고 지울 수 있는 역할(서비스 설계 5.1). */
    private static final List<TeamRole> MANAGER_ROLES = List.of(TeamRole.LEADER, TeamRole.MANAGER);

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_EXCLUDED_TEAMS = 50;

    /** 마감된 글을 팀의 글 목록에서 계속 보여 주는 기간(경기 시작 시각부터). */
    private static final Duration CLOSED_VISIBLE_DAYS = Duration.ofDays(30);

    private final MatchPostRepository posts;
    private final MatchPostQueryRepository postQueries;
    private final TeamRepository teams;
    private final TeamMemberRepository teamMembers;
    private final StadiumRepository stadiums;
    private final MatchRequestRepository requests;
    private final Notifier notifier;

    public PostService(MatchPostRepository posts, MatchPostQueryRepository postQueries, TeamRepository teams,
            TeamMemberRepository teamMembers, StadiumRepository stadiums, MatchRequestRepository requests,
            Notifier notifier) {
        this.posts = posts;
        this.postQueries = postQueries;
        this.teams = teams;
        this.teamMembers = teamMembers;
        this.stadiums = stadiums;
        this.requests = requests;
        this.notifier = notifier;
    }

    /**
     * 주최 팀의 팀장·운영진이 글을 올린다. 권한이 없으면 FORBIDDEN, 구장이 없으면 NOT_FOUND,
     * 시작 시각이 현재 이전이면 INVALID_INPUT이다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MatchPost create(long memberId, CreatePostRequest request) {
        requireManager(memberId, request.hostTeamId());
        var team = teams.findById(request.hostTeamId()).orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN));
        var stadium = stadiums.findById(request.stadiumId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        requireFuture(request.matchAt());
        return posts.save(new MatchPost(team, stadium, request.matchAt(), request.durationMin(), request.feePolicy(),
                request.note()));
    }

    /** 팀과 구장을 함께 읽은 글. 상태와 관계없이 돌려준다. */
    @Transactional(readOnly = true)
    public MatchPost get(long postId) {
        return posts.findWithHostAndStadiumById(postId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    /**
     * 모집 중인 글을 고친다. 글 행을 잠근 뒤 권한과 상태를 확인한다(NOT_FOUND → FORBIDDEN → POST_NOT_OPEN 순).
     * 보내지 않은 항목은 그대로 두고, 고친 결과의 시작 시각이 현재 이전이면 INVALID_INPUT이다.
     * 그래서 이미 시작 시각이 지난 글은 일시를 다시 잡을 때만 고칠 수 있다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MatchPost update(long memberId, long postId, UpdatePostRequest request) {
        var post = lockOpenPostOfManager(memberId, postId);
        var stadium = request.stadiumId() == null
                ? post.getStadium()
                : stadiums.findById(request.stadiumId()).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var matchAt = request.matchAt() == null ? post.getMatchAt() : request.matchAt();
        int durationMin = request.durationMin() == null ? post.getDurationMin() : request.durationMin();
        requireScheduleUnchangedWhilePending(post, stadium, matchAt, durationMin);
        requireFuture(matchAt);
        post.edit(stadium, matchAt,
                durationMin,
                request.feePolicy() == null ? post.getFeePolicy() : request.feePolicy(),
                request.noteGiven() ? request.normalizedNote() : post.getNote());
        // 응답에 팀과 구장이 필요한데 트랜잭션 밖에서는 지연 로딩이 안 되므로 여기서 읽어 둔다.
        Hibernate.initialize(post.getHostTeam());
        Hibernate.initialize(post.getStadium());
        return post;
    }

    /** 모집 중인 글을 삭제한다. 행은 남기고 상태만 CANCELED로 바꾼다. 시작 시각이 지난 글도 지울 수 있다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void cancel(long memberId, long postId) {
        var post = lockOpenPostOfManager(memberId, postId);
        // 대기 신청이 닫힌 글에 남지 않게, 글을 잠근 채로 같은 트랜잭션에서 거절한다. 그 팀들에게 알린다.
        var closedTeamIds = requests.findPendingApplicantTeamIds(postId);
        requests.rejectPendingByPostId(postId);
        post.cancel();
        notifier.requestsClosedByPostDeleted(post, closedTeamIds, memberId);
    }

    /**
     * 대기 신청이 있는 글은 일시·진행 시간·구장을 바꿀 수 없다(409). 신청한 팀이 보고 정한 조건이 바뀌면 안 되고,
     * 수락할 때의 시간 겹침 검사가 이 값에 기대기 때문이다. 화면은 바뀌지 않은 항목도 함께 보내므로 값이 바뀔 때만 막는다.
     */
    private void requireScheduleUnchangedWhilePending(MatchPost post, Stadium stadium, Instant matchAt,
            int durationMin) {
        boolean changed = !stadium.getId().equals(post.getStadium().getId())
                || !matchAt.equals(post.getMatchAt())
                || durationMin != post.getDurationMin();
        if (changed && requests.existsByPostIdAndStatus(post.getId(), RequestStatus.PENDING)) {
            throw new BusinessException(ErrorCode.POST_HAS_PENDING_REQUESTS);
        }
    }

    /**
     * 모집 중인 글을 잠그고 읽는다. 상태와 권한은 잠근 뒤에 확인한다.
     * 권한을 먼저 확인해, 권한이 없는 사람에게는 글의 상태가 드러나지 않게 한다.
     */
    private MatchPost lockOpenPostOfManager(long memberId, long postId) {
        var post = posts.findByIdForUpdate(postId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        requireManager(memberId, post.getHostTeam().getId());
        if (post.getStatus() != PostStatus.OPEN) {
            throw new BusinessException(ErrorCode.POST_NOT_OPEN);
        }
        return post;
    }

    /**
     * 모집 중이고 시작 전인 글을 조건에 맞게 돌려준다. 페이지 값이 올바르지 않거나, 좌표가 하나만 오거나 범위를 벗어나거나,
     * 좌표 없이 거리순을 고르면 INVALID_INPUT이다.
     */
    @Transactional(readOnly = true)
    public Page<PostWithDistance> search(PostSearch search) {
        validate(search);
        var found = postQueries.findPage(search, Instant.now());
        var ids = found.rows().stream().map(MatchPostQueryRepository.Row::id).toList();
        // 팀과 구장을 함께 읽고, 정렬된 id 순서대로 되돌려 놓는다.
        var byId = posts.findAllWithHostAndStadiumByIdIn(ids).stream()
                .collect(Collectors.toMap(MatchPost::getId, Function.identity()));
        var items = found.rows().stream()
                .map(row -> new PostWithDistance(byId.get(row.id()), row.distanceMeters()))
                .toList();
        return new PageImpl<>(items, PageRequest.of(search.page(), search.size()), found.total());
    }

    /**
     * 팀의 팀장·운영진이 보는 그 팀의 글 목록. 모집 중인 글과 최근 30일 안에 시작한 마감 글을 시작이 이른 순으로 돌려주고,
     * 글마다 받은 신청 수(취소 제외)와 답하지 않은(대기 중) 신청 수를 붙인다. 신청 수는 글 id 묶음으로 한 번에 센다.
     * 권한이 없으면 FORBIDDEN, 페이지 값이 올바르지 않으면 INVALID_INPUT이다.
     */
    /** 글에 들어온 신청 수. 취소한 신청은 세지 않는다. */
    @Transactional(readOnly = true)
    public long requestCount(long postId) {
        return requests.countByPostIds(List.of(postId)).stream().mapToLong(row -> row.getTotal()).sum();
    }

    @Transactional(readOnly = true)
    public Page<TeamPostView> listForTeam(long memberId, long teamId, int page, int size) {
        requireManager(memberId, teamId);
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        var found = posts.findPageByHostTeamId(teamId, Instant.now().minus(CLOSED_VISIBLE_DAYS), PageRequest.of(page, size));
        var ids = found.getContent().stream().map(MatchPost::getId).toList();
        Map<Long, long[]> counts = new HashMap<>();
        if (!ids.isEmpty()) {
            for (var row : requests.countByPostIds(ids)) {
                var count = counts.computeIfAbsent(row.getPostId(), id -> new long[2]);
                count[0] += row.getTotal();
                if (row.getStatus() == RequestStatus.PENDING) {
                    count[1] += row.getTotal();
                }
            }
        }
        var views = found.getContent().stream().map(post -> {
            var count = counts.getOrDefault(post.getId(), new long[2]);
            return new TeamPostView(post, count[0], count[1]);
        }).toList();
        return new PageImpl<>(views, found.getPageable(), found.getTotalElements());
    }

    /** 이 사람이 글을 고치고 지울 수 있는지(주최 팀의 팀장·운영진인지). memberId가 null이면 로그인하지 않은 것이다. */
    @Transactional(readOnly = true)
    public boolean canManage(Long memberId, MatchPost post) {
        return memberId != null
                && teamMembers.existsByTeamIdAndMemberIdAndRoleIn(post.getHostTeam().getId(), memberId, MANAGER_ROLES);
    }

    private static void validate(PostSearch search) {
        // NaN은 모든 비교가 거짓이라 "범위 안이면 통과" 꼴로 써야 걸러진다.
        boolean originPaired = (search.lat() == null) == (search.lng() == null);
        boolean originInRange = !search.hasOrigin()
                || (search.lat() >= -90 && search.lat() <= 90 && search.lng() >= -180 && search.lng() <= 180);
        boolean pageValid = search.page() >= 0 && search.size() >= 1 && search.size() <= MAX_PAGE_SIZE;
        boolean sortValid = search.sort() != PostSort.DISTANCE || search.hasOrigin();
        // 한 사람이 속할 수 있는 팀 수를 넉넉히 넘는 목록은 잘못된 요청이다.
        boolean excludedValid = search.excludeTeamIds().size() <= MAX_EXCLUDED_TEAMS;
        if (!(originPaired && originInRange && pageValid && sortValid && excludedValid)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
    }

    private void requireManager(long memberId, long teamId) {
        if (!teamMembers.existsByTeamIdAndMemberIdAndRoleIn(teamId, memberId, MANAGER_ROLES)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
    }

    private static void requireFuture(Instant matchAt) {
        if (!matchAt.isAfter(Instant.now())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
    }
}
