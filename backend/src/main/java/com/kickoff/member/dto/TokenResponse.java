package com.kickoff.member.dto;

/** 로그인·재발급 응답. expiresIn은 Access 토큰의 남은 시간(초). */
public record TokenResponse(String accessToken, long expiresIn) {

    /** 토큰이 로그에 남지 않게 한다. */
    @Override
    public String toString() {
        return "TokenResponse[expiresIn=" + expiresIn + "]";
    }
}
