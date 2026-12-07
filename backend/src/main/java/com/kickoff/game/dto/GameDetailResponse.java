package com.kickoff.game.dto;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.post.dto.PostResponse;
import com.kickoff.review.domain.Review;
import com.kickoff.team.domain.TeamRole;
import java.time.Instant;

/**
 * 경기 상세. 보는 사람 기준의 {@code viewer}(소속 팀·역할·할 수 있는 동작)와, 볼 수 있을 때만
 * {@code opponentContact}(상대 팀장 연락처, 없으면 null)가 있다. 목록에는 전화번호가 없다.
 */
public record GameDetailResponse(
        Long id,
        Long postId,
        GameStatus status,
        ResultStatus resultStatus,
        Instant matchAt,
        Instant endAt,
        PostResponse.Host home,
        PostResponse.Host away,
        PostResponse.StadiumInfo stadium,
        Integer homeScore,
        Integer awayScore,
        /** 마지막으로 스코어를 제안한 팀 id. */
        Long resultProposedBy,
        Instant resultProposedAt,
        Long canceledByTeamId,
        Instant canceledAt,
        Viewer viewer,
        Contact opponentContact,
        /** 이 경기의 노쇼 신고. 없으면 null. */
        NoShowReport noShowReport) {

    /**
     * 보는 사람이 속한 팀(두 팀 모두면 역할이 높은 쪽, 같으면 홈)과 그 팀에서의 역할, 지금 할 수 있는 동작.
     * {@code myMannerScore}는 우리 팀이 상대에게 남긴 평가 점수(없으면 null, 노쇼를 신고한 팀도 null)이고,
     * 받은 점수는 주지 않는다. {@code canDispute}는 스코어 이의, {@code canDisputeNoShow}는 노쇼 신고 반박이다.
     */
    public record Viewer(Long teamId, TeamRole role, boolean canCancel, boolean canPropose, boolean canConfirm,
            boolean canDispute, boolean canReview, Integer myMannerScore, boolean canReportNoShow,
            boolean canDisputeNoShow) {
    }

    /** 노쇼 신고. 반박 마감 시각 정각부터는 반박할 수 없고, 반박이 없으면 노쇼로 확정된다. */
    public record NoShowReport(Long reportedByTeamId, Instant reportedAt, Instant disputeDeadline,
            Instant disputedAt) {

        public static NoShowReport from(Review report) {
            return new NoShowReport(report.getWriterTeamId(), report.getCreatedAt(), report.disputeDeadline(),
                    report.getDisputedAt());
        }
    }

    public record Contact(String nickname, String phone) {
    }

    public static GameDetailResponse from(Game game, Viewer viewer, Contact opponentContact,
            NoShowReport noShowReport) {
        return new GameDetailResponse(game.getId(), game.getPost().getId(), game.getStatus(), game.getResultStatus(),
                game.getMatchAt(), game.getEndAt(), PostResponse.Host.from(game.getHomeTeam()),
                PostResponse.Host.from(game.getAwayTeam()),
                PostResponse.StadiumInfo.from(game.getPost().getStadium()), game.getHomeScore(),
                game.getAwayScore(),
                game.getResultProposedBy() == null ? null : game.getResultProposedBy().getId(),
                game.getResultProposedAt(),
                game.getCanceledBy() == null ? null : game.getCanceledBy().getId(), game.getCanceledAt(), viewer,
                opponentContact, noShowReport);
    }
}
