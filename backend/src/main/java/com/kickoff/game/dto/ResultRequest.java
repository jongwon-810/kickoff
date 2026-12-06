package com.kickoff.game.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** 스코어 제안. 홈 팀 점수와 원정 팀 점수, 각각 0~99 정수. */
public record ResultRequest(
        @NotNull @Min(0) @Max(99) Integer homeScore,
        @NotNull @Min(0) @Max(99) Integer awayScore) {
}
