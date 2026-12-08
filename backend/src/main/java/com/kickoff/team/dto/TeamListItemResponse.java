package com.kickoff.team.dto;

import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;

/** 팀 탭 목록의 한 줄. 누구에게나 보이는 정보만 담는다. 평가가 없으면 mannerScore는 null이다. */
public record TeamListItemResponse(Long id, String name, String region, SkillLevel skillLevel, int memberCount,
        int wins, int draws, int losses, Double mannerScore, boolean recruiting, String mainFormation) {

    public static TeamListItemResponse of(Team team, int memberCount, int wins, int draws, int losses,
            boolean recruiting) {
        return new TeamListItemResponse(team.getId(), team.getName(), team.getRegion(), team.getSkillLevel(),
                memberCount, wins, draws, losses, team.mannerScoreAverage(), recruiting, team.mainFormation());
    }
}
