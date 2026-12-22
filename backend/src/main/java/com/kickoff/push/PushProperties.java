package com.kickoff.push;

import com.kickoff.push.crypto.EcKeys;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Signature;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * application.yml의 app.push(VAPID 키). 공개 키는 비압축 P-256 점, 개인 키는 32바이트 스칼라의 base64url이고
 * subject는 mailto: 또는 https: 주소다. 하나라도 비어 있거나 잘못됐으면(읽을 수 없는 키, 짝이 다른 두 키,
 * 푸시 서버가 거절하는 subject) 푸시만 끄고 알림 목록은 동작한다.
 */
@ConfigurationProperties("app.push")
public record PushProperties(String publicKey, String privateKey, String subject) {

    public boolean enabled() {
        return configured() && problem() == null;
    }

    /** 셋 다 무언가 들어 있다(비어 있으면 로컬처럼 일부러 끈 것이다). */
    public boolean configured() {
        return notBlank(publicKey) || notBlank(privateKey) || notBlank(subject);
    }

    /** 잘못된 곳을 한 줄로. 문제없으면 null. 키 값은 넣지 않는다. */
    public String problem() {
        if (!notBlank(publicKey) || !notBlank(privateKey) || !notBlank(subject)) {
            return "VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT 중 비어 있는 값이 있습니다.";
        }
        if (!subject.startsWith("mailto:") && !subject.startsWith("https:")) {
            return "VAPID_SUBJECT는 mailto: 또는 https:로 시작해야 합니다.";
        }
        try {
            var publicEc = EcKeys.publicKey(EcKeys.base64Url(publicKey.strip()));
            var privateEc = EcKeys.privateKey(EcKeys.base64Url(privateKey.strip()));
            // 짝이 맞는지는 개인 키로 서명해 공개 키로 확인해 본다.
            var probe = "kickoff-vapid-check".getBytes(StandardCharsets.US_ASCII);
            var signer = Signature.getInstance("SHA256withECDSA");
            signer.initSign(privateEc);
            signer.update(probe);
            var signature = signer.sign();
            var verifier = Signature.getInstance("SHA256withECDSA");
            verifier.initVerify(publicEc);
            verifier.update(probe);
            return verifier.verify(signature) ? null : "VAPID 공개 키와 개인 키의 짝이 맞지 않습니다.";
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            return "VAPID 키를 읽지 못했습니다(형식 확인: npx web-push generate-vapid-keys).";
        }
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }
}
