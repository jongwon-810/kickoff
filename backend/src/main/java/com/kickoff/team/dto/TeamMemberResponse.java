package com.kickoff.team.dto;

import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;

/** 팀원 명단의 한 줄. 전화번호와 이메일은 넣지 않는다. */
public record TeamMemberResponse(Long memberId, String nickname, TeamRole role) {

    public static TeamMemberResponse from(TeamMember teamMember) {
        var member = teamMember.getMember();
        return new TeamMemberResponse(member.getId(), member.getNickname(), teamMember.getRole());
    }
}
