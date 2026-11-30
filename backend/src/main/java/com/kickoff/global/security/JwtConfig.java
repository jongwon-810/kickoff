package com.kickoff.global.security;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;

/** Access 토큰(JWT, HS256)을 서명하고 검증하는 설정. */
@Configuration
@EnableConfigurationProperties(AuthProperties.class)
public class JwtConfig {

    private static final Logger log = LoggerFactory.getLogger(JwtConfig.class);

    /** HS256에 필요한 최소 키 길이. */
    private static final int KEY_BYTES = 32;

    @Bean
    SecretKey jwtSigningKey(AuthProperties properties) {
        return signingKey(properties.jwtSecret());
    }

    @Bean
    JwtEncoder jwtEncoder(SecretKey jwtSigningKey) {
        return NimbusJwtEncoder.withSecretKey(jwtSigningKey).build();
    }

    @Bean
    JwtDecoder jwtDecoder(SecretKey jwtSigningKey) {
        return NimbusJwtDecoder.withSecretKey(jwtSigningKey).macAlgorithm(MacAlgorithm.HS256).build();
    }

    /**
     * 저장소에는 기본 키를 두지 않는다. 값이 없으면 난수 키를 만들어, 설정을 빠뜨려도 알려진 키가 쓰이지 않게 한다.
     */
    public static SecretKey signingKey(String secret) {
        if (secret == null || secret.isBlank()) {
            log.warn("JWT_SECRET이 없어 임시 키를 만듭니다. 서버를 다시 시작하면 발급한 Access 토큰은 무효가 됩니다.");
            byte[] random = new byte[KEY_BYTES];
            new SecureRandom().nextBytes(random);
            return new SecretKeySpec(random, "HmacSHA256");
        }
        byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < KEY_BYTES) {
            throw new IllegalStateException("JWT_SECRET은 " + KEY_BYTES + "바이트 이상이어야 합니다.");
        }
        return new SecretKeySpec(bytes, "HmacSHA256");
    }
}
