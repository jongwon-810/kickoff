package com.kickoff.team.dto;

import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;

/** 내가 속한 팀과 그 팀에서의 내 역할. */
public record MyTeamResponse(Long id, String name, String region, SkillLevel skillLevel, TeamRole role) {

    public static MyTeamResponse from(TeamMember teamMember) {
        var team = teamMember.getTeam();
        return new MyTeamResponse(
                team.getId(), team.getName(), team.getRegion(), team.getSkillLevel(), teamMember.getRole());
    }
}
