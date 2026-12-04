package com.kickoff.post.dto;

import com.kickoff.post.domain.FeePolicy;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/** 모집글 등록. 진행 시간과 비용 분담을 비우면 기본값(120분, 협의)이 된다. */
public record CreatePostRequest(
        @NotNull Long hostTeamId,
        @NotNull Long stadiumId,
        @NotNull Instant matchAt,
        Integer durationMin,
        FeePolicy feePolicy,
        @Size(max = 200) String note) {

    public CreatePostRequest {
        durationMin = durationMin == null ? PostFields.DEFAULT_DURATION : durationMin;
        feePolicy = feePolicy == null ? FeePolicy.NEGOTIABLE : feePolicy;
        note = PostFields.note(note);
    }

    @AssertTrue
    boolean isDurationValid() {
        return PostFields.validDuration(durationMin);
    }
}
