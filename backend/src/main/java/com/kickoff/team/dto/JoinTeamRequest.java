package com.kickoff.team.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.Locale;

public record JoinTeamRequest(@NotBlank String inviteCode) {

    /** 붙여 넣을 때 섞인 공백(전각 공백 등 포함)을 없애고 대문자로 맞춘다. */
    public JoinTeamRequest {
        inviteCode = inviteCode == null ? null : inviteCode.replaceAll("(?U)\\s", "").toUpperCase(Locale.ROOT);
    }
}
