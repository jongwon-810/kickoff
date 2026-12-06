package com.kickoff.request.service;

import com.kickoff.game.domain.Game;
import com.kickoff.game.repository.GameRepository;
import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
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
import java.time.Instant;
import java.util.List;
import org.hibernate.Hibernate;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Page;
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

    public RequestService(MatchRequestRepository requests, MatchPostRepository posts, TeamRepository teams,
            TeamMemberRepository teamMembers, GameRepository games) {
        this.requests = requests;
        this.posts = posts;
        this.teams = teams;
        this.teamMembers = teamMembers;
        this.games = games;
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
        initializeForResponse(request);
        return request;
    }

    /**
     * 주최 팀장이 대기 신청을 수락한다. 신청 ACCEPTED, 글 CLOSED, 같은 글의 나머지 대기 신청 REJECTED, 경기 생성이
     * 한 트랜잭션에서 일어난다. 주최 팀과 신청 팀 모두 시간이 겹치는 예정 경기가 없어야 한다.
     * 확인 순서는 404 → 403 → 신청 상태 → 글 상태 → 주최 팀 겹침 → 신청 팀 겹침이다.
     * 단계 2: 잠금은 없고 game.post_id unique와 글의 @Version이 같은 글의 중복 수락만 막는다.
     * 서로 다른 글에서 같은 팀의 시간이 겹치는 경우는 서로 다른 행을 고치므로 막지 못한다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Game accept(long memberId, long requestId) {
        var request = requests.findById(requestId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var post = request.getPost();
        var applicant = request.getApplicantTeam();
        requireLeader(memberId, post.getHostTeam().getId());
        requirePending(request);
        requireOpenAndNotStarted(post);
        if (games.existsOverlapping(post.getHostTeam().getId(), post.getMatchAt(), post.endsAt())) {
            throw new BusinessException(ErrorCode.HOST_TIME_CONFLICT);
        }
        if (games.existsOverlapping(applicant.getId(), post.getMatchAt(), post.endsAt())) {
            throw new BusinessException(ErrorCode.APPLICANT_TIME_CONFLICT);
        }
        try {
            request.accept();
            post.close();
            // 수락한 신청이 대기로 남은 채 일괄 거절에 걸리지 않도록 먼저 반영한다. 글의 버전 확인도 여기서 일어난다.
            requests.flush();
            requests.rejectPendingByPostId(post.getId());
            return games.save(new Game(post, applicant));
        } catch (DataIntegrityViolationException | OptimisticLockingFailureException e) {
            // 단계 2: 같은 글을 먼저 수락한 요청이 있다(game.post_id unique, 글의 버전). 이 글은 이미 마감됐다.
            throw new BusinessException(ErrorCode.POST_NOT_OPEN);
        }
    }

    /** 주최 팀의 팀장·운영진이 글의 신청을 최신순으로 본다. 없는 글 404, 권한 없음 403. */
    @Transactional(readOnly = true)
    public List<MatchRequest> listForPost(long memberId, long postId) {
        var post = posts.findById(postId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        requireManager(memberId, post.getHostTeam().getId());
        return requests.findAllByPostIdWithTeams(postId);
    }

    /** 팀의 팀장·운영진이 그 팀이 보낸 신청을 최신순으로 본다. 페이지 값이 올바르지 않으면 INVALID_INPUT이다. */
    @Transactional(readOnly = true)
    public Page<MatchRequest> listForTeam(long memberId, long teamId, int page, int size) {
        requireManager(memberId, teamId);
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        return requests.findPageByApplicantTeamId(teamId, PageRequest.of(page, size));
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
