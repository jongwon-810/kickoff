package com.kickoff.request.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 신청과 재신청. 메시지는 선택이고, 앞뒤 공백을 없애며 비었으면 없는 것으로 본다. */
public record ApplyRequest(
        @NotNull Long applicantTeamId,
        @Size(max = 200) String message) {

    public ApplyRequest {
        if (message != null) {
            var stripped = message.strip();
            message = stripped.isEmpty() ? null : stripped;
        }
    }
}
