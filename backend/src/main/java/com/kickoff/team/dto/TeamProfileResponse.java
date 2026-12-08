package com.kickoff.team.dto;

import com.kickoff.team.domain.PlayTime;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import java.time.DayOfWeek;
import java.time.Instant;
import java.util.List;

/**
 * 누구에게나 보이는 팀 상세. 초대 코드와 팀원 명단은 넣지 않는다. 팀 수만 보인다.
 * playPlace는 치른 경기에서 가장 많이 쓴 구장이고, 경기가 없으면 null이다.
 */
public record TeamProfileResponse(Long id, String name, String region, SkillLevel skillLevel, String intro,
        List<String> formationsEleven, List<String> formationsSix, List<DayOfWeek> playDays,
        List<PlayTime> playTimes, PlayPlace playPlace, int memberCount, boolean recruiting,
        List<RecentGame> recentGames) {

    public record PlayPlace(String stadiumName, String region) {
    }

    public enum Result {
        WIN, DRAW, LOSS
    }

    /** 확정된 경기 하나. result는 이 팀 기준이다. */
    public record RecentGame(Long gameId, Instant matchAt, String opponentName, Result result) {
    }

    public static TeamProfileResponse of(Team team, PlayPlace playPlace, int memberCount, boolean recruiting,
            List<RecentGame> recentGames) {
        return new TeamProfileResponse(team.getId(), team.getName(), team.getRegion(), team.getSkillLevel(),
                team.getIntro(), team.formationsEleven(), team.formationsSix(), team.playDays(), team.playTimes(),
                playPlace, memberCount, recruiting, recentGames);
    }
}
