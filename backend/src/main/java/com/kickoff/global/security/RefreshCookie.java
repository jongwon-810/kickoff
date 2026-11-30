package com.kickoff.global.security;

import java.time.Duration;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

/** Refresh 토큰을 담는 쿠키. 자바스크립트는 읽을 수 없고, 인증 API 요청에만 실린다. */
@Component
public class RefreshCookie {

    public static final String NAME = "refresh_token";

    private final AuthProperties properties;

    public RefreshCookie(AuthProperties properties) {
        this.properties = properties;
    }

    public ResponseCookie create(String token) {
        return cookie(token, properties.refreshTokenTtl());
    }

    /** 브라우저에서 쿠키를 지우는 응답. */
    public ResponseCookie clear() {
        return cookie("", Duration.ZERO);
    }

    private ResponseCookie cookie(String value, Duration maxAge) {
        return ResponseCookie.from(NAME, value)
                .httpOnly(true)
                .secure(properties.cookieSecure())
                // Lax: 다른 사이트에서 보내는 POST에는 쿠키가 실리지 않는다.
                .sameSite("Lax")
                .path("/api/v1/auth")
                .maxAge(maxAge)
                .build();
    }
}
