package com.kickoff.team.dto;

import jakarta.validation.constraints.NotNull;

public record DelegateLeaderRequest(@NotNull Long memberId) {
}
