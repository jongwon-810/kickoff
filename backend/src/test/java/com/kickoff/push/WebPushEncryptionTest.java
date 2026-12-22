package com.kickoff.push;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.push.crypto.EcKeys;
import com.kickoff.push.crypto.WebPushEncryption;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.util.Arrays;
import org.junit.jupiter.api.Test;

/** RFC 8291(aes128gcm) 암호화. 5장·부록 A의 시험 벡터를 그대로 쓴다. */
class WebPushEncryptionTest {

    static final String PLAINTEXT = "When I grow up, I want to be a watermelon";
    static final String AS_PRIVATE = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
    static final String AS_PUBLIC =
            "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    static final String UA_PUBLIC =
            "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
    static final String SALT = "DGv6ra1nlYgDCS1FRnbzlw";
    static final String AUTH_SECRET = "BTBZMqHH6r4Tts7J_aSIgg";
    /** 부록 A: 헤더(86바이트)와 암호문. 5장의 최종 메시지는 이 둘을 이은 것이다. */
    static final String HEADER = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
    static final String CIPHERTEXT =
            "8pfeW0KbunFT06SuDKoJH9Ql87S1QUrdirN6GcG7sFz1y1sqLgVi1VhjVkHsUoEsbI_0LpXMuGvnzQ";

    static byte[] concat(byte[] a, byte[] b) {
        var out = Arrays.copyOf(a, a.length + b.length);
        System.arraycopy(b, 0, out, a.length, b.length);
        return out;
    }

    @Test
    void RFC8291_시험_벡터와_같다() {
        var asKeys = new KeyPair(EcKeys.publicKey(EcKeys.base64Url(AS_PUBLIC)),
                EcKeys.privateKey(EcKeys.base64Url(AS_PRIVATE)));

        var body = WebPushEncryption.encrypt(PLAINTEXT.getBytes(StandardCharsets.US_ASCII),
                EcKeys.base64Url(UA_PUBLIC), EcKeys.base64Url(AUTH_SECRET), asKeys, EcKeys.base64Url(SALT));

        assertThat(EcKeys.base64Url(body))
                .isEqualTo(EcKeys.base64Url(concat(EcKeys.base64Url(HEADER), EcKeys.base64Url(CIPHERTEXT))));
    }

    @Test
    void 매번_다른_salt와_서버_키를_쓴다() {
        var plain = PLAINTEXT.getBytes(StandardCharsets.US_ASCII);
        var first = WebPushEncryption.encrypt(plain, EcKeys.base64Url(UA_PUBLIC), EcKeys.base64Url(AUTH_SECRET));
        var second = WebPushEncryption.encrypt(plain, EcKeys.base64Url(UA_PUBLIC), EcKeys.base64Url(AUTH_SECRET));

        assertThat(Arrays.copyOf(first, 16)).isNotEqualTo(Arrays.copyOf(second, 16));
        assertThat(first).isNotEqualTo(second);
        assertThat(first).hasSize(16 + 4 + 1 + 65 + plain.length + 1 + 16);
    }

    @Test
    void 잘못된_ua_공개_키는_거절한다() {
        var plain = new byte[] {1};
        var auth = EcKeys.base64Url(AUTH_SECRET);
        var ua = EcKeys.base64Url(UA_PUBLIC);
        var notUncompressed = ua.clone();
        notUncompressed[0] = 0x03;
        var offCurve = ua.clone();
        offCurve[64] ^= 1;

        assertThatThrownBy(() -> WebPushEncryption.encrypt(plain, Arrays.copyOf(ua, 64), auth))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> WebPushEncryption.encrypt(plain, notUncompressed, auth))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> WebPushEncryption.encrypt(plain, offCurve, auth))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
