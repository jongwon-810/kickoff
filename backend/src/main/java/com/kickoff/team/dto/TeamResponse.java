package com.kickoff.team.dto;

import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;

/** 누구에게나 보여 주는 팀 정보. 초대 코드는 넣지 않는다. */
public record TeamResponse(Long id, String name, String region, SkillLevel skillLevel) {

    public static TeamResponse from(Team team) {
        return new TeamResponse(team.getId(), team.getName(), team.getRegion(), team.getSkillLevel());
    }
}
