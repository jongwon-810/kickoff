package com.kickoff.member.dto;

/** 새로 발급한 토큰 묶음. Access는 본문으로, Refresh는 쿠키로 내려간다. */
public record IssuedTokens(TokenResponse access, String refreshToken) {

    /** 토큰이 로그에 남지 않게 한다. */
    @Override
    public String toString() {
        return "IssuedTokens";
    }
}
