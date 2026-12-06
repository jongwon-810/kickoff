package com.kickoff.game.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** 상대 팀에 남기는 매너 점수. 1~5의 정수. */
public record ReviewRequest(@NotNull @Min(1) @Max(5) Integer mannerScore) {
}
