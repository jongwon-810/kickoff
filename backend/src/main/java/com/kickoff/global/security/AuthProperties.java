package com.kickoff.global.security;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/** application.yml의 app.auth 설정. */
@ConfigurationProperties("app.auth")
public record AuthProperties(
        String jwtSecret,
        Duration accessTokenTtl,
        Duration refreshTokenTtl,
        boolean cookieSecure) {
}
