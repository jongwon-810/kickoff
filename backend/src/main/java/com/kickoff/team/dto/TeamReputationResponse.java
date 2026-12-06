package com.kickoff.team.dto;

import com.kickoff.game.repository.GameRepository;
import com.kickoff.team.domain.Team;

/**
 * 누구에게나 보여 주는 팀 평판과 전적. {@code mannerScore}는 평균이고 평가가 없으면 null이다.
 * 전적은 확정된 경기(스코어가 있는 FINISHED)만 센다.
 */
public record TeamReputationResponse(Double mannerScore, int reviewCount, int noShowCount, int lateCancelCount,
        int wins, int draws, int losses) {

    public static TeamReputationResponse from(Team team, GameRepository.TeamRecord record) {
        return new TeamReputationResponse(team.mannerScoreAverage(), team.getReviewCount(), team.getNoShowCount(),
                team.getLateCancelCount(), (int) record.getWins(), (int) record.getDraws(),
                (int) record.getLosses());
    }
}
