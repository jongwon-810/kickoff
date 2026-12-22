package com.kickoff.push.crypto;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.time.Duration;
import java.time.Instant;

/** VAPID(RFC 8292) Authorization 헤더: "vapid t=<ES256 JWT>, k=<공개 키>". */
public final class VapidSigner {

    /** 푸시 서버는 24시간까지 받는다. 시계 차이를 생각해 12시간으로 둔다. */
    static final Duration EXPIRES_IN = Duration.ofHours(12);
    private static final String HEADER = EcKeys.base64Url("{\"typ\":\"JWT\",\"alg\":\"ES256\"}"
            .getBytes(StandardCharsets.UTF_8));

    private final ECPrivateKey privateKey;
    private final String publicKeyText;
    private final String subject;

    public VapidSigner(ECPublicKey publicKey, ECPrivateKey privateKey, String subject) {
        this.privateKey = privateKey;
        this.publicKeyText = EcKeys.base64Url(EcKeys.uncompressed(publicKey));
        this.subject = subject;
    }

    public String authorization(URI endpoint, Instant now) {
        var audience = endpoint.getScheme() + "://" + endpoint.getHost()
                + (endpoint.getPort() == -1 ? "" : ":" + endpoint.getPort());
        var claims = "{\"aud\":\"" + json(audience) + "\",\"exp\":" + now.plus(EXPIRES_IN).getEpochSecond()
                + ",\"sub\":\"" + json(subject) + "\"}";
        var signed = HEADER + "." + EcKeys.base64Url(claims.getBytes(StandardCharsets.UTF_8));
        try {
            // JWT의 ES256 서명은 r ‖ s 64바이트다(DER이 아니다).
            var signature = Signature.getInstance("SHA256withECDSAinP1363Format");
            signature.initSign(privateKey);
            signature.update(signed.getBytes(StandardCharsets.US_ASCII));
            return "vapid t=" + signed + "." + EcKeys.base64Url(signature.sign()) + ", k=" + publicKeyText;
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("VAPID 서명을 만들지 못했습니다.", e);
        }
    }

    private static String json(String value) {
        return value.replace("\\", "\\\\").replace("\"", "\\\"");
    }
}
