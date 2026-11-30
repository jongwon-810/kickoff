package com.kickoff.member.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.nio.charset.StandardCharsets;

public record SignupRequest(
        @NotBlank @Email @Size(max = 255) String email,
        @NotNull @Size(min = 8) String password,
        @NotNull @Size(min = 2, max = 20) String nickname,
        @Pattern(regexp = MemberFields.PHONE_PATTERN) String phone) {

    /** BCrypt는 72바이트까지만 처리한다. 한글은 한 글자가 3바이트다. */
    static final int MAX_PASSWORD_BYTES = 72;

    public SignupRequest {
        email = MemberFields.email(email);
        nickname = MemberFields.nickname(nickname);
        phone = MemberFields.phone(phone);
        if (phone != null && phone.isEmpty()) {
            phone = null;
        }
    }

    @AssertTrue
    boolean isPasswordWithinByteLimit() {
        return password == null || password.getBytes(StandardCharsets.UTF_8).length <= MAX_PASSWORD_BYTES;
    }

    /** 비밀번호가 로그에 남지 않게 한다. */
    @Override
    public String toString() {
        return "SignupRequest[email=" + email + "]";
    }
}
