package com.kickoff.push;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.push.crypto.EcKeys;
import com.kickoff.push.crypto.VapidSigner;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Instant;
import java.util.Arrays;
import org.junit.jupiter.api.Test;

/** VAPID(RFC 8292): ES256 JWT와 Authorization 헤더. */
class VapidSignerTest {

    static KeyPair newKeys() throws Exception {
        var generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"));
        return generator.generateKeyPair();
    }

    static String decode(String part) {
        return new String(EcKeys.base64Url(part), StandardCharsets.UTF_8);
    }

    @Test
    void 헤더와_클레임() throws Exception {
        var keys = newKeys();
        var signer = new VapidSigner((ECPublicKey) keys.getPublic(), (ECPrivateKey) keys.getPrivate(),
                "mailto:admin@example.com");

        var header = signer.authorization(URI.create("https://web.push.apple.com/abc"),
                Instant.parse("2026-12-22T00:00:00Z"));

        assertThat(header).startsWith("vapid t=");
        assertThat(header).endsWith(", k=" + EcKeys.base64Url(EcKeys.uncompressed((ECPublicKey) keys.getPublic())));
        var jwt = header.substring("vapid t=".length(), header.indexOf(", k="));
        var parts = jwt.split("\\.");
        assertThat(parts).hasSize(3);
        assertThat(decode(parts[0])).isEqualTo("{\"typ\":\"JWT\",\"alg\":\"ES256\"}");
        assertThat(decode(parts[1])).isEqualTo(
                "{\"aud\":\"https://web.push.apple.com\",\"exp\":" + (1797897600L + 43200)
                        + ",\"sub\":\"mailto:admin@example.com\"}");
    }

    @Test
    void 포트가_있으면_aud에_넣는다() throws Exception {
        var keys = newKeys();
        var signer = new VapidSigner((ECPublicKey) keys.getPublic(), (ECPrivateKey) keys.getPrivate(), "mailto:a@b.c");
        var header = signer.authorization(URI.create("https://localhost:8443/x"), Instant.EPOCH);
        var payload = decode(header.substring("vapid t=".length(), header.indexOf(", k=")).split("\\.")[1]);
        assertThat(payload).contains("\"aud\":\"https://localhost:8443\"");
    }

    @Test
    void 서명은_공개_키로_검증된다() throws Exception {
        var keys = newKeys();
        var signer = new VapidSigner((ECPublicKey) keys.getPublic(), (ECPrivateKey) keys.getPrivate(), "mailto:a@b.c");
        var header = signer.authorization(URI.create("https://fcm.googleapis.com/fcm/send/x"), Instant.now());
        var jwt = header.substring("vapid t=".length(), header.indexOf(", k="));
        var signed = jwt.substring(0, jwt.lastIndexOf('.'));
        var signature = EcKeys.base64Url(jwt.substring(jwt.lastIndexOf('.') + 1));

        var verifier = Signature.getInstance("SHA256withECDSAinP1363Format");
        verifier.initVerify(keys.getPublic());
        verifier.update(signed.getBytes(StandardCharsets.US_ASCII));
        assertThat(signature).hasSize(64);
        assertThat(verifier.verify(signature)).isTrue();
    }

    @Test
    void npx_형식_키를_읽는다() throws Exception {
        var keys = newKeys();
        var publicKey = (ECPublicKey) keys.getPublic();
        var privateKey = (ECPrivateKey) keys.getPrivate();
        var publicText = EcKeys.base64Url(EcKeys.uncompressed(publicKey));
        var scalar = privateKey.getS().toByteArray();
        var fixed = new byte[32];
        // BigInteger는 부호 바이트가 붙거나 짧을 수 있다: 32바이트 오른쪽 정렬.
        var from = Math.max(0, scalar.length - 32);
        System.arraycopy(scalar, from, fixed, 32 - (scalar.length - from), scalar.length - from);
        var privateText = EcKeys.base64Url(fixed);

        assertThat(EcKeys.base64Url(publicText)).hasSize(65);
        assertThat(EcKeys.publicKey(EcKeys.base64Url(publicText)).getW()).isEqualTo(publicKey.getW());
        assertThat(EcKeys.privateKey(EcKeys.base64Url(privateText)).getS()).isEqualTo(privateKey.getS());
        assertThat(publicText).doesNotContain("=");
        // 65바이트는 패딩 '=' 하나가 붙을 수 있다. 붙어 있어도 같은 값으로 읽는다.
        assertThat(Arrays.equals(EcKeys.base64Url(publicText + "="), EcKeys.base64Url(publicText))).isTrue();
    }
}
