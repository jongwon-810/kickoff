package com.kickoff.member.dto;

import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * 내 정보 수정. 필드가 없거나 null이면 바꾸지 않는다. phone이 빈 문자열이면 지운다.
 */
public record UpdateMemberRequest(
        @Size(min = 2, max = 20) String nickname,
        @Pattern(regexp = "^$|" + MemberFields.PHONE_PATTERN) String phone) {

    public UpdateMemberRequest {
        nickname = MemberFields.nickname(nickname);
        if (phone != null) {
            var cleaned = MemberFields.phone(phone);
            // "-"처럼 기호만 보낸 값은 삭제 요청으로 보지 않고 그대로 두어 검증에 실패시킨다.
            phone = cleaned.isEmpty() && !phone.isBlank() ? phone : cleaned;
        }
    }
}
