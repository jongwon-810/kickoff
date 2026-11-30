package com.kickoff.global.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;

class JwtConfigTest {

    @ParameterizedTest
    @NullAndEmptySource
    void 비밀_값이_없으면_매번_다른_32바이트_키를_만든다(String secret) {
        var first = JwtConfig.signingKey(secret);
        var second = JwtConfig.signingKey(secret);

        assertThat(first.getEncoded()).hasSize(32).isNotEqualTo(second.getEncoded());
    }

    @Test
    void 비밀_값이_32바이트보다_짧으면_실패한다() {
        assertThatThrownBy(() -> JwtConfig.signingKey("a".repeat(31)))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void 비밀_값이_있으면_그_값을_키로_쓴다() {
        var secret = "a".repeat(32);

        assertThat(JwtConfig.signingKey(secret).getEncoded())
                .isEqualTo(secret.getBytes(StandardCharsets.UTF_8));
    }
}
