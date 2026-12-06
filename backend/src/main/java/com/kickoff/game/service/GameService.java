package com.kickoff.game.service;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.dto.GameDetailResponse;
import com.kickoff.game.dto.GameResponse;
import com.kickoff.game.dto.ResultRequest;
import com.kickoff.game.dto.ReviewRequest;
import com.kickoff.game.repository.GameRepository;
import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.global.page.PagedResponse;
import com.kickoff.review.domain.Review;
import com.kickoff.review.repository.ReviewRepository;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.repository.TeamMemberRepository;
import com.kickoff.team.repository.TeamRepository;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** 경기 조회와 동작. 시각은 주입받은 Clock으로만 얻는다. */
@Service
public class GameService {

    private static final int MAX_PAGE_SIZE = 50;

    /** 시작까지 이 시간 안에 취소하면 취소한 팀의 당일 취소 횟수가 올라간다(서비스 설계 5.4). */
    private static final Duration LATE_CANCEL_WINDOW = Duration.ofHours(24);

    /** 제안된 스코어에 이 시간 동안 응답이 없으면 자동 확정한다(서비스 설계 5.5). */
    public static final Duration AUTO_CONFIRM_AFTER = Duration.ofHours(72);

    private final GameRepository games;
    private final TeamMemberRepository teamMembers;
    private final TeamRepository teams;
    private final ReviewRepository reviews;
    private final Clock clock;

    public GameService(GameRepository games, TeamMemberRepository teamMembers, TeamRepository teams,
            ReviewRepository reviews, Clock clock) {
        this.games = games;
        this.teamMembers = teamMembers;
        this.teams = teams;
        this.reviews = reviews;
        this.clock = clock;
    }

    /**
     * 팀원이면 역할과 관계없이 그 팀의 경기를 본다(홈·원정 모두). ACTIVE는 시작 시각 오름차순, PAST는 내림차순.
     * 팀원이 아니면(없는 팀 포함) 403, 페이지 값이 올바르지 않으면 INVALID_INPUT이다.
     */
    @Transactional(readOnly = true)
    public PagedResponse<GameResponse> listForTeam(long memberId, long teamId, GameScope scope, int page, int size) {
        if (!teamMembers.existsByTeamIdAndMemberId(teamId, memberId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        var sort = scope == GameScope.ACTIVE
                ? Sort.by("matchAt", "id")
                : Sort.by(Sort.Order.desc("matchAt"), Sort.Order.desc("id"));
        var result = games.findPageByTeamId(teamId, scope.statuses(), PageRequest.of(page, size, sort));
        return PagedResponse.from(result, GameResponse::from);
    }

    /** 두 팀의 팀원이 보는 경기 상세. 팀원이 아니면 403, 없는 경기는 404. */
    @Transactional(readOnly = true)
    public GameDetailResponse detail(long memberId, long gameId) {
        var game = games.findDetailById(gameId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return toDetail(game, memberId);
    }

    /**
     * 경기를 보는 사람 기준의 응답으로 바꾼다. 보는 쪽은 두 팀 중 내 역할이 높은 쪽이고 같으면 홈이다.
     * 두 팀 모두의 팀원이 아니면 403이다. 동작 가능 여부와 연락처 공개 규칙이 여기 한 곳에 있다.
     */
    private GameDetailResponse toDetail(Game game, long memberId) {
        var homeRole = teamMembers.findRoleByTeamIdAndMemberId(game.getHomeTeam().getId(), memberId);
        var awayRole = teamMembers.findRoleByTeamIdAndMemberId(game.getAwayTeam().getId(), memberId);
        if (homeRole.isEmpty() && awayRole.isEmpty()) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        boolean viewerIsHome = awayRole.isEmpty() || (homeRole.isPresent() && rank(homeRole.get()) >= rank(awayRole.get()));
        Team viewerTeam = viewerIsHome ? game.getHomeTeam() : game.getAwayTeam();
        Team opponent = viewerIsHome ? game.getAwayTeam() : game.getHomeTeam();
        TeamRole role = viewerIsHome ? homeRole.get() : awayRole.get();
        var now = clock.instant();

        boolean leader = role == TeamRole.LEADER;
        boolean notProposer = game.getResultProposedBy() == null
                || !game.getResultProposedBy().getId().equals(viewerTeam.getId());
        boolean canAnswer = leader && game.isResultConfirmable() && notProposer;
        var myReview = reviews.findByGameIdAndWriterTeamId(game.getId(), viewerTeam.getId());
        boolean canReview = leader && game.getStatus() != GameStatus.CANCELED && game.hasEnded(now)
                && !game.isReviewPeriodOver(now) && myReview.isEmpty();
        var viewer = new GameDetailResponse.Viewer(viewerTeam.getId(), role, leader && game.isCancelable(now),
                leader && game.isResultProposable(now), canAnswer, canAnswer, canReview,
                myReview.map(Review::getMannerScore).orElse(null));

        GameDetailResponse.Contact contact = null;
        if (role != TeamRole.MEMBER && contactVisible(game, now)) {
            contact = teamMembers.findLeaderWithMember(opponent.getId())
                    .map(tm -> new GameDetailResponse.Contact(tm.getMember().getNickname(), tm.getMember().getPhone()))
                    .orElse(null);
        }
        return GameDetailResponse.from(game, viewer, contact);
    }

    /** 취소되지 않았고 종료 시각 + 7일이 지나지 않았을 때만 연락처를 준다(서비스 설계 5.2). */
    private static boolean contactVisible(Game game, Instant now) {
        return game.getStatus() != GameStatus.CANCELED && now.isBefore(game.getEndAt().plus(Duration.ofDays(7)));
    }

    private static int rank(TeamRole role) {
        return switch (role) {
            case LEADER -> 3;
            case MANAGER -> 2;
            case MEMBER -> 1;
        };
    }

    /**
     * 두 팀 중 한 팀의 팀장이 시작 전의 예정 경기를 취소한다. 경기 행을 잠근 뒤 404 → 403 → 409(예정 경기가 아님 →
     * 이미 시작) 순으로 확인한다. 시작까지 24시간 이내(정각 포함)면 취소한 팀의 당일 취소 횟수를 DB에서 1 올린다.
     * 팀 행을 먼저 잠그지 않는다: 두 취소는 경기 행 잠금에서 차례로 처리되고, 팀 행을 쥔 수락·팀 삭제는
     * 이미 있는 경기 행을 잠그지 않아 순환이 없다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void cancel(long memberId, long gameId) {
        var game = games.findByIdForUpdate(gameId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var actor = requireLeaderSide(game, memberId);
        if (game.getStatus() != GameStatus.SCHEDULED) {
            throw new BusinessException(ErrorCode.GAME_NOT_SCHEDULED);
        }
        var now = clock.instant();
        if (!game.isCancelable(now)) {
            throw new BusinessException(ErrorCode.GAME_ALREADY_STARTED);
        }
        game.cancel(actor, now);
        if (!now.isBefore(game.getMatchAt().minus(LATE_CANCEL_WINDOW))) {
            teams.incrementLateCancelCount(actor.getId());
        }
    }

    /**
     * 두 팀 중 한 팀의 팀장이 끝난 경기의 스코어를 제안한다. 아직 제안이 없거나 이의가 난 경기에서만 되고, 이의 뒤에는
     * 어느 쪽이든 다시 제안할 수 있다. 경기 행을 잠근 뒤 404 → 403 → 409(예정 경기가 아님 → 아직 안 끝남 →
     * 제안할 수 없는 상태) 순으로 확인한다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public GameDetailResponse propose(long memberId, long gameId, ResultRequest request) {
        var game = games.findByIdForUpdate(gameId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var actor = requireLeaderSide(game, memberId);
        if (game.getStatus() != GameStatus.SCHEDULED) {
            throw new BusinessException(ErrorCode.GAME_NOT_SCHEDULED);
        }
        var now = clock.instant();
        if (now.isBefore(game.getEndAt())) {
            throw new BusinessException(ErrorCode.GAME_NOT_ENDED);
        }
        if (!game.isResultProposable(now)) {
            throw new BusinessException(ErrorCode.RESULT_NOT_PROPOSABLE);
        }
        game.propose(actor, request.homeScore(), request.awayScore(), now);
        return toDetail(game, memberId);
    }

    /** 제안하지 않은 팀의 팀장이 제안된 스코어를 확인한다. 경기가 끝난 것으로 확정된다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public GameDetailResponse confirm(long memberId, long gameId) {
        var game = lockProposed(memberId, gameId);
        game.confirm();
        return toDetail(game, memberId);
    }

    /** 제안하지 않은 팀의 팀장이 제안된 스코어에 이의를 낸다. 자동 확정되지 않고, 새 스코어를 다시 제안할 수 있다. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public GameDetailResponse dispute(long memberId, long gameId) {
        var game = lockProposed(memberId, gameId);
        game.dispute();
        return toDetail(game, memberId);
    }

    /**
     * 확인·이의의 공통 확인. 경기 행을 잠근 뒤 404 → 403(팀장이 아님) → 409(예정 경기가 아님 → 제안된 스코어가 없음)
     * → 403(내 팀이 제안한 스코어) 순이다.
     */
    private Game lockProposed(long memberId, long gameId) {
        var game = games.findByIdForUpdate(gameId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var actor = requireLeaderSide(game, memberId);
        if (game.getStatus() != GameStatus.SCHEDULED) {
            throw new BusinessException(ErrorCode.GAME_NOT_SCHEDULED);
        }
        if (!game.isResultConfirmable()) {
            throw new BusinessException(ErrorCode.RESULT_NOT_PROPOSED);
        }
        if (game.getResultProposedBy().getId().equals(actor.getId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        return game;
    }

    /**
     * 두 팀 중 한 팀의 팀장이 끝난 경기의 상대 팀에 매너 점수를 한 번 남긴다. 경기 행을 잠근 뒤 404 → 403 → 409(취소됨 →
     * 아직 안 끝남 → 기간 지남 → 이미 씀) 순으로 확인하고, 평가를 저장한 다음 상대 팀의 합계와 건수를 DB에서 더한다.
     * 락 순서는 취소와 같은 경기 행 → 팀 갱신이다. 같은 팀의 두 요청은 경기 행 잠금에서 차례로 처리되어 두 번째가
     * ALREADY_REVIEWED가 되고, 평가의 팀 컬럼에는 FK가 없어 insert가 팀 행을 잠그지 않는다(V12).
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public GameDetailResponse review(long memberId, long gameId, ReviewRequest request) {
        var game = games.findByIdForUpdate(gameId).orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        var writer = requireLeaderSide(game, memberId);
        if (game.getStatus() == GameStatus.CANCELED) {
            throw new BusinessException(ErrorCode.REVIEW_GAME_CANCELED);
        }
        var now = clock.instant();
        if (!game.hasEnded(now)) {
            throw new BusinessException(ErrorCode.REVIEW_NOT_ENDED);
        }
        if (game.isReviewPeriodOver(now)) {
            throw new BusinessException(ErrorCode.REVIEW_PERIOD_OVER);
        }
        if (reviews.findByGameIdAndWriterTeamId(game.getId(), writer.getId()).isPresent()) {
            throw new BusinessException(ErrorCode.ALREADY_REVIEWED);
        }
        var target = writer.getId().equals(game.getHomeTeam().getId()) ? game.getAwayTeam() : game.getHomeTeam();
        reviews.save(new Review(game, writer.getId(), target.getId(), request.mannerScore(), now));
        teams.addReview(target.getId(), request.mannerScore());
        return toDetail(game, memberId);
    }

    /**
     * 주기 작업이 부르는 자동 확정. 경기 행을 잠근 뒤 아직 제안된 상태이고 제안 후 72시간이 지났는지 다시 확인한다.
     * 그 사이 이의가 나서 바뀌었거나 없는 경기면 아무것도 하지 않고 false를 돌려준다(서버가 둘이어도 안전하다).
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public boolean autoConfirm(long gameId) {
        var game = games.findByIdForUpdate(gameId).orElse(null);
        if (game == null || !game.isResultConfirmable()
                || game.getResultProposedAt().isAfter(clock.instant().minus(AUTO_CONFIRM_AFTER))) {
            return false;
        }
        game.confirm();
        return true;
    }

    /** 내가 팀장인 쪽 팀(둘 다 팀장이면 홈). 어느 쪽의 팀장도 아니면 403이다. */
    private Team requireLeaderSide(Game game, long memberId) {
        for (var team : new Team[] {game.getHomeTeam(), game.getAwayTeam()}) {
            var role = teamMembers.findRoleByTeamIdAndMemberId(team.getId(), memberId);
            if (role.isPresent() && role.get() == TeamRole.LEADER) {
                return team;
            }
        }
        throw new BusinessException(ErrorCode.FORBIDDEN);
    }
}
