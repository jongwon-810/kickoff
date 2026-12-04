package com.kickoff.post.dto;

import com.kickoff.post.domain.FeePolicy;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/**
 * 모집글 수정. 보내지 않은(null) 항목은 바꾸지 않는다. 주최 팀은 바꿀 수 없다.
 * 메모는 빈 문자열을 보내면 지우는 것이라, null(보내지 않음)과 구분하려고 정리는 서비스가 한다.
 */
public record UpdatePostRequest(
        Long stadiumId,
        Instant matchAt,
        Integer durationMin,
        FeePolicy feePolicy,
        @Size(max = 200) String note) {

    @AssertTrue
    boolean isDurationValid() {
        return PostFields.validDuration(durationMin);
    }

    public boolean noteGiven() {
        return note != null;
    }

    /** 앞뒤 공백을 없앤 메모. 비었으면 null이고, 이 값으로 바꾸면 메모가 지워진다. */
    public String normalizedNote() {
        return PostFields.note(note);
    }
}
