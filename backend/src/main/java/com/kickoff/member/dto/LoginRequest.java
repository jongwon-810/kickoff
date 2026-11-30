package com.kickoff.member.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record LoginRequest(@NotBlank String email, @NotNull String password) {

    public LoginRequest {
        email = MemberFields.email(email);
    }

    /** 비밀번호가 로그에 남지 않게 한다. */
    @Override
    public String toString() {
        return "LoginRequest[email=" + email + "]";
    }
}
