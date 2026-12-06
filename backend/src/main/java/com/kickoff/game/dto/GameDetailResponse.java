package com.kickoff.game.dto;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.post.dto.PostResponse;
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
        Contact opponentContact) {

    /**
     * 보는 사람이 속한 팀(두 팀 모두면 역할이 높은 쪽, 같으면 홈)과 그 팀에서의 역할, 지금 할 수 있는 동작.
     * {@code myMannerScore}는 우리 팀이 상대에게 남긴 평가 점수(없으면 null)이고, 받은 점수는 주지 않는다.
     */
    public record Viewer(Long teamId, TeamRole role, boolean canCancel, boolean canPropose, boolean canConfirm,
            boolean canDispute, boolean canReview, Integer myMannerScore) {
    }

    public record Contact(String nickname, String phone) {
    }

    public static GameDetailResponse from(Game game, Viewer viewer, Contact opponentContact) {
        return new GameDetailResponse(game.getId(), game.getPost().getId(), game.getStatus(), game.getResultStatus(),
                game.getMatchAt(), game.getEndAt(), PostResponse.Host.from(game.getHomeTeam()),
                PostResponse.Host.from(game.getAwayTeam()),
                PostResponse.StadiumInfo.from(game.getPost().getStadium()), game.getHomeScore(),
                game.getAwayScore(),
                game.getResultProposedBy() == null ? null : game.getResultProposedBy().getId(),
                game.getResultProposedAt(),
                game.getCanceledBy() == null ? null : game.getCanceledBy().getId(), game.getCanceledAt(), viewer,
                opponentContact);
    }
}
