package com.kickoff.team.dto;

import com.kickoff.team.domain.TeamRole;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;

/** 팀원의 역할 변경. 팀장은 위임으로만 바뀌므로 LEADER는 받지 않는다. */
public record ChangeRoleRequest(@NotNull TeamRole role) {

    @AssertTrue
    boolean isNotLeader() {
        return role != TeamRole.LEADER;
    }
}
