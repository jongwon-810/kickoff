package com.kickoff.global.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/**
 * Refresh 토큰 저장소. 토큰은 내용이 없는 난수이고, 누구의 것인지는 Redis만 안다.
 * Redis에는 토큰의 해시만 저장해서, 저장소가 노출돼도 토큰을 그대로 쓸 수 없게 한다.
 */
@Component
public class RefreshTokenStore {

    private static final String KEY_PREFIX = "refresh:";
    private static final int TOKEN_BYTES = 32;

    private final StringRedisTemplate redis;
    private final AuthProperties properties;
    private final SecureRandom random = new SecureRandom();

    public RefreshTokenStore(StringRedisTemplate redis, AuthProperties properties) {
        this.redis = redis;
        this.properties = properties;
    }

    /** 새 토큰을 만든다. 로그인(기기)마다 따로 저장되므로 서로 영향을 주지 않는다. */
    public String issue(long memberId) {
        byte[] bytes = new byte[TOKEN_BYTES];
        random.nextBytes(bytes);
        var token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        redis.opsForValue().set(key(token), String.valueOf(memberId), properties.refreshTokenTtl());
        return token;
    }

    /**
     * 토큰을 꺼내면서 없앤다(GETDEL). 한 명령으로 처리되므로,
     * 같은 토큰으로 동시에 요청해도 한 번만 회원 id를 얻는다.
     */
    public Optional<Long> consume(String token) {
        return Optional.ofNullable(redis.opsForValue().getAndDelete(key(token))).map(Long::valueOf);
    }

    public void revoke(String token) {
        redis.delete(key(token));
    }

    private static String key(String token) {
        try {
            var digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return KEY_PREFIX + HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
