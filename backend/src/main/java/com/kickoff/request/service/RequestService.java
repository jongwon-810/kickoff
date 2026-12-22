package com.kickoff.request.service;

import com.kickoff.game.domain.Game;
import com.kickoff.game.repository.GameRepository;
import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.notification.service.Notifier;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.request.dto.ApplyRequest;
import com.kickoff.request.repository.MatchRequestRepository;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.hibernate.Hibernate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * 신청. 락 순서는 팀 행 → 모집글 행이다(서비스 설계 6.3).
 * 신청·재신청은 신청 팀 → 모집글, 취소·거절은 모집글만 잠근다. 상태와 권한은 잠근 뒤에 확인한다.
 */
@Service
public class RequestService {

    /** 신청하고 취소하고 신청 목록을 볼 수 있는 역할(서비스 설계 5.1). */
    private static final List<TeamRole> MANAGER_ROLES = List.of(TeamRole.LEADER, TeamRole.MANAGER);

    private static final int MAX_PAGE_SIZE = 50;

    private final MatchRequestRepository requests;
    private final MatchPostRepository posts;
    private final TeamRepository teams;
    private final TeamMemberRepository teamMembers;
    private final GameRepository games;
    private final Notifier notifier;
    private final Clock clock;

    public RequestService(MatchRequestRepository requests, MatchPostRepository posts, TeamRepository teams,
            TeamMemberRepository teamMembers, GameRepository games, Notifier notifier, Clock clock) {
        this.requests = requests;
        this.posts = posts;
        this.teams = teams;
        this.teamMembers = teamMembers;
        this.games = games;
        this.notifier = notifier;
        this.clock = clock;
    }

    /**
     * 신청 팀의 팀장·운영진이 모집 중인 남의 글에 신청한다. 취소한 신청은 같은 행을 대기로 되돌린다.
     * 신청 팀 → 글 순으로 잠근 뒤 글 없음 404 → 권한 없음 403 → 자기 팀 글·모집 중 아님·이미 신청·거절됨 409 순으로 확인한다.
     * 같은 글에 대한 신청은 글 잠금에서 차례로 처리되므로 같은 팀의 동시 신청도 한 건만 남는다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MatchRequest apply(long memberId, long postId, ApplyRequest request) {
        var team = teams.findByIdForUpdate(request.applicantTeamId());
        var post = posts.findByIdForUpdate(postId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        // 없는 팀에는 팀원이 없어 여기서 403이 된다.
        requireManager(memberId, request.applicantTeamId());
        var applicant = team.orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN));
        if (post.getHostTeam().getId().equals(applicant.getId())) {
            throw new BusinessException(ErrorCode.OWN_POST_REQUEST);
        }
        requireOpenAndNotStarted(post);

        var existing = requests.findByPostIdAndApplicantTeamId(postId, applicant.getId());
        MatchRequest result;
        if (existing.isEmpty()) {
            result = requests.save(new MatchRequest(post, applicant, request.message()));
        } else {
            result = existing.get();
            switch (result.getStatus()) {
                case PENDING, ACCEPTED -> throw new BusinessException(ErrorCode.ALREADY_REQUESTED);
                case REJECTED -> throw new BusinessException(ErrorCode.REQUEST_REJECTED);
                case CANCELED -> result.reapply(request.message());
            }
        }
        notifier.requestReceived(result, memberId);
        initializeForResponse(result);
        return result;
    }

    /** 신청 팀의 팀장·운영진이 대기 중인 신청을 취소한다. 행은 남기고 상태만 바꾼다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void cancel(long memberId, long requestId) {
        var request = lockPostAndReadRequest(requestId);
        requireManager(memberId, request.getApplicantTeam().getId());
        requirePending(request);
        request.cancel();
    }

    /** 주최 팀장이 대기 중인 신청을 거절한다. 운영진은 거절할 수 없다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public MatchRequest reject(long memberId, long requestId) {
        var request = lockPostAndReadRequest(requestId);
        requireLeader(memberId, request.getPost().getHostTeam().getId());
        requirePending(request);
        request.reject();
        notifier.requestRejected(request, memberId);
        initializeForResponse(request);
        return request;
    }

    /**
     * 주최 팀장이 대기 신청을 수락한다. 신청 ACCEPTED, 글 CLOSED, 같은 글의 나머지 대기 신청 REJECTED, 경기 생성이
     * 한 트랜잭션에서 일어난다. 주최 팀과 신청 팀 모두 시간이 겹치는 예정 경기가 없어야 한다.
     * 단계 3: 팀 행(id 오름차순) → 글 행을 잠근 뒤에 신청을 읽고 확인한다. 잠금 순서가 정해져 있어 교착이 없고,
     * 같은 팀이 낀 수락·팀 삭제·팀장 위임이 차례로 처리되므로 겹침 검사가 먼저 끝난 요청의 경기를 놓치지 않는다.
     * 확인 순서는 404 → 403 → 신청 상태 → 글 상태 → 주최 팀 겹침 → 신청 팀 겹침이다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Game accept(long memberId, long requestId) {
        var keys = requests.findAcceptKeysById(requestId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Stream.of(keys.getHostTeamId(), keys.getApplicantTeamId()).distinct().sorted()
                .forEach(teamId -> teams.findByIdForUpdate(teamId)
                        .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND)));
        var post = posts.findByIdForUpdate(keys.getPostId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        // 잠근 뒤에 읽는다. 잠금을 기다리는 동안 먼저 끝난 요청의 결과가 보인다(READ_COMMITTED).
        var request = requests.findById(requestId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var applicant = request.getApplicantTeam();
        requireLeader(memberId, keys.getHostTeamId());
        requirePending(request);
        requireOpenAndNotStarted(post);
        if (games.existsOverlapping(keys.getHostTeamId(), post.getMatchAt(), post.endsAt())) {
            throw new BusinessException(ErrorCode.HOST_TIME_CONFLICT);
        }
        if (games.existsOverlapping(applicant.getId(), post.getMatchAt(), post.endsAt())) {
            throw new BusinessException(ErrorCode.APPLICANT_TIME_CONFLICT);
        }
        request.accept();
        post.close();
        // 수락한 신청이 대기로 남은 채 일괄 거절에 걸리지 않도록 먼저 반영한다.
        requests.flush();
        // 일괄 거절 전에 남은 대기 팀을 읽어 둔다(수락한 신청은 위에서 반영돼 빠진다).
        var closedTeamIds = requests.findPendingApplicantTeamIds(post.getId());
        requests.rejectPendingByPostId(post.getId());
        var game = games.save(new Game(post, applicant));
        notifier.gameConfirmed(game, memberId);
        notifier.requestsClosedByAccept(post, closedTeamIds, memberId);
        return game;
    }

    /** 주최 팀의 팀장·운영진이 글의 신청을 최신순으로 본다. 없는 글 404, 권한 없음 403. */
    @Transactional(readOnly = true)
    public List<RequestView> listForPost(long memberId, long postId) {
        var post = posts.findById(postId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        requireManager(memberId, post.getHostTeam().getId());
        return withGameIds(requests.findAllByPostIdWithTeams(postId));
    }

    /**
     * 내가 팀장·운영진인 팀들이 이 글에 낸 신청을 최신순으로 본다. 내 팀이 아닌 팀의 신청은 섞이지 않고,
     * 신청이 없으면 빈 목록이다. 없는 글만 404이다.
     */
    @Transactional(readOnly = true)
    public List<RequestView> listMineForPost(long memberId, long postId) {
        if (!posts.existsById(postId)) {
            throw new BusinessException(ErrorCode.NOT_FOUND);
        }
        return withGameIds(requests.findAllByPostIdAndManagerMemberId(postId, memberId, MANAGER_ROLES));
    }

    /**
     * 팀의 팀장·운영진이 그 팀이 보낸 신청 중 아직 시작하지 않은 글의 것을 최신순으로 본다.
     * 페이지 값이 올바르지 않으면 INVALID_INPUT이다.
     */
    @Transactional(readOnly = true)
    public Page<RequestView> listForTeam(long memberId, long teamId, int page, int size) {
        requireManager(memberId, teamId);
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        return withGameIds(requests.findPageByApplicantTeamId(teamId, Instant.now(clock), PageRequest.of(page, size)));
    }

    /**
     * 주최 팀의 팀장·운영진이 그 팀의 글들에 온 신청을 한 번에 본다(대기 중 먼저, 그다음 최신순).
     * 한 글씩 열지 않고도 처리할 신청을 모아 보는 용도이고, 이미 시작한 글의 신청은 뺀다. 페이지 값이 올바르지 않으면 INVALID_INPUT이다.
     */
    @Transactional(readOnly = true)
    public Page<RequestView> listReceivedForTeam(long memberId, long teamId, int page, int size) {
        requireManager(memberId, teamId);
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        return withGameIds(
                requests.findPageReceivedByHostTeamId(teamId, Instant.now(clock), PageRequest.of(page, size)));
    }

    /**
     * 수락된 신청의 경기 id를 글 id 묶음으로 한 번에 읽어 붙인다(카드마다 쿼리를 내지 않는다).
     * 수락된 신청이 없으면 쿼리를 내지 않는다.
     */
    private List<RequestView> withGameIds(List<MatchRequest> list) {
        var acceptedPostIds = list.stream().filter(r -> r.getStatus() == RequestStatus.ACCEPTED)
                .map(r -> r.getPost().getId()).distinct().toList();
        Map<Long, Long> gameIds = acceptedPostIds.isEmpty() ? Map.of()
                : games.findIdsByPostIds(acceptedPostIds).stream()
                        .collect(Collectors.toMap(GameRepository.PostGame::getPostId, GameRepository.PostGame::getGameId));
        return list.stream()
                .map(r -> new RequestView(r, r.getStatus() == RequestStatus.ACCEPTED ? gameIds.get(r.getPost().getId()) : null))
                .toList();
    }

    private Page<RequestView> withGameIds(Page<MatchRequest> page) {
        return new PageImpl<>(withGameIds(page.getContent()), page.getPageable(), page.getTotalElements());
    }

    /**
     * 신청의 글을 잠근 뒤 신청을 읽는다. 신청 id로는 글 id만 먼저 읽어(엔티티는 읽지 않음) 잠금을 기다리는 동안
     * 먼저 끝난 요청의 결과가 잠근 뒤의 조회에 보이게 한다. 없는 신청은 404이다.
     */
    private MatchRequest lockPostAndReadRequest(long requestId) {
        var postId = requests.findPostIdById(requestId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        posts.findByIdForUpdate(postId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return requests.findById(requestId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    /** 응답에 신청 팀, 글, 글의 주최 팀과 구장이 필요한데 트랜잭션 밖에서는 지연 로딩이 안 되므로 여기서 읽어 둔다. */
    private static void initializeForResponse(MatchRequest request) {
        Hibernate.initialize(request.getApplicantTeam());
        Hibernate.initialize(request.getPost().getHostTeam());
        Hibernate.initialize(request.getPost().getStadium());
    }

    private void requireManager(long memberId, long teamId) {
        if (!teamMembers.existsByTeamIdAndMemberIdAndRoleIn(teamId, memberId, MANAGER_ROLES)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
    }

    /** 거절·수락처럼 팀장만 할 수 있는 일. */
    private void requireLeader(long memberId, long teamId) {
        if (!teamMembers.existsByTeamIdAndMemberIdAndRoleIn(teamId, memberId, List.of(TeamRole.LEADER))) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
    }

    private static void requirePending(MatchRequest request) {
        if (request.getStatus() != RequestStatus.PENDING) {
            throw new BusinessException(ErrorCode.REQUEST_NOT_PENDING);
        }
    }

    private static void requireOpenAndNotStarted(MatchPost post) {
        if (post.getStatus() != PostStatus.OPEN || !post.getMatchAt().isAfter(Instant.now())) {
            throw new BusinessException(ErrorCode.POST_NOT_OPEN);
        }
    }
}
