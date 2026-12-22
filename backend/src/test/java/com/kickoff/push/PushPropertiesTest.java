package com.kickoff.push;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.push.crypto.EcKeys;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import org.junit.jupiter.api.Test;

/** VAPID 설정이 잘못 들어가면(붙여 넣기 실수) 푸시를 켠 척하지 않고 끈다. */
class PushPropertiesTest {

    static KeyPair keys() throws Exception {
        var generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        return generator.generateKeyPair();
    }

    static String publicText(KeyPair keys) {
        return EcKeys.base64Url(EcKeys.uncompressed((ECPublicKey) keys.getPublic()));
    }

    static String privateText(KeyPair keys) {
        var scalar = ((ECPrivateKey) keys.getPrivate()).getS().toByteArray();
        var fixed = new byte[32];
        int from = Math.max(0, scalar.length - 32);
        System.arraycopy(scalar, from, fixed, 32 - (scalar.length - from), scalar.length - from);
        return EcKeys.base64Url(fixed);
    }

    @Test
    void 짝이_맞는_키와_mailto면_켠다() throws Exception {
        var keys = keys();
        assertThat(new PushProperties(publicText(keys), privateText(keys), "mailto:a@b.c").enabled()).isTrue();
        assertThat(new PushProperties(publicText(keys), privateText(keys), "https://kickoff.example").enabled()).isTrue();
    }

    @Test
    void 비어_있으면_끈다() throws Exception {
        var keys = keys();
        assertThat(new PushProperties("", privateText(keys), "mailto:a@b.c").enabled()).isFalse();
        assertThat(new PushProperties(publicText(keys), null, "mailto:a@b.c").enabled()).isFalse();
        assertThat(new PushProperties(publicText(keys), privateText(keys), " ").enabled()).isFalse();
    }

    @Test
    void 공개_키와_개인_키의_짝이_다르면_끈다() throws Exception {
        assertThat(new PushProperties(publicText(keys()), privateText(keys()), "mailto:a@b.c").enabled()).isFalse();
    }

    @Test
    void 키를_읽을_수_없으면_끈다() throws Exception {
        var keys = keys();
        assertThat(new PushProperties("not-a-key!", privateText(keys), "mailto:a@b.c").enabled()).isFalse();
        assertThat(new PushProperties(publicText(keys), "c2hvcnQ", "mailto:a@b.c").enabled()).isFalse();
        // 공개·개인 키 자리를 바꿔 넣은 경우
        assertThat(new PushProperties(privateText(keys), publicText(keys), "mailto:a@b.c").enabled()).isFalse();
    }

    @Test
    void subject가_mailto나_https가_아니면_끈다() throws Exception {
        var keys = keys();
        assertThat(new PushProperties(publicText(keys), privateText(keys), "a@b.c").enabled()).isFalse();
    }
}
