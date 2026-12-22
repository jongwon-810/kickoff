package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.push.crypto.EcKeys;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** 기기 구독 저장·끄기·로그아웃 삭제와 공개 키(알림 설계 7.2). */
class PushSubscriptionApiTest extends GameTestBase {

    static final String APPLE = "https://web.push.apple.com/QGuQyavXutnMH5Uh";
    static final String FCM = "https://fcm.googleapis.com/fcm/send/abc";

    static String p256dh() {
        try {
            var generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(new ECGenParameterSpec("secp256r1"));
            return EcKeys.base64Url(EcKeys.uncompressed((ECPublicKey) generator.generateKeyPair().getPublic()));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static String bytes(int length) {
        var out = new byte[length];
        new SecureRandom().nextBytes(out);
        return EcKeys.base64Url(out);
    }

    static String body(String endpoint, String p256dh, String auth) {
        return """
                {"endpoint":"%s","keys":{"p256dh":"%s","auth":"%s"}}""".formatted(endpoint, p256dh, auth);
    }

    static String body(String endpoint) {
        return body(endpoint, p256dh(), bytes(16));
    }

    @Test
    void 구독을_저장한다() {
        assertThat(post("/api/v1/push/subscriptions", homeLeaderId, body(APPLE))).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(pushSubscriptions.findAll()).singleElement()
                .satisfies(s -> {
                    assertThat(s.getMemberId()).isEqualTo(homeLeaderId);
                    assertThat(s.getEndpoint()).isEqualTo(APPLE);
                });
    }

    @Test
    void 같은_기기로_다른_계정이_저장하면_회원이_바뀐다() {
        post("/api/v1/push/subscriptions", homeLeaderId, body(APPLE));
        assertThat(post("/api/v1/push/subscriptions", awayLeaderId, body(APPLE))).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(pushSubscriptions.findAll()).singleElement()
                .satisfies(s -> assertThat(s.getMemberId()).isEqualTo(awayLeaderId));
    }

    @Test
    void 푸시_서비스가_아닌_주소는_거절한다() {
        for (var endpoint : new String[] {"http://fcm.googleapis.com/x", "https://evil.example/x",
                "https://fcm.googleapis.com.evil.example/x", "https://169.254.169.254/x",
                "https://evilpush.apple.com/x", "https://web.push.apple.com:8443/x", "not a url"}) {
            assertThat(post("/api/v1/push/subscriptions", homeLeaderId, body(endpoint)))
                    .as(endpoint).hasStatus(HttpStatus.BAD_REQUEST);
        }
        assertThat(pushSubscriptions.count()).isZero();
    }

    @Test
    void 알려진_푸시_서비스는_받는다() {
        for (var endpoint : new String[] {APPLE, FCM, "https://api.push.apple.com/x",
                "https://updates.push.services.mozilla.com/wpush/v2/x", "https://wns2-par02p.notify.windows.com/w/?token=x"}) {
            assertThat(post("/api/v1/push/subscriptions", homeLeaderId, body(endpoint)))
                    .as(endpoint).hasStatus(HttpStatus.NO_CONTENT);
        }
        assertThat(pushSubscriptions.count()).isEqualTo(5);
    }

    @Test
    void 키_길이가_틀리면_거절한다() {
        var shortKey = EcKeys.base64Url(java.util.Arrays.copyOf(EcKeys.base64Url(p256dh()), 64));
        assertThat(post("/api/v1/push/subscriptions", homeLeaderId, body(APPLE, shortKey, bytes(16))))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(post("/api/v1/push/subscriptions", homeLeaderId, body(APPLE, p256dh(), bytes(15))))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(post("/api/v1/push/subscriptions", homeLeaderId, body(APPLE, "!!!", bytes(16))))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(pushSubscriptions.count()).isZero();
    }

    @Test
    void 끄면_내_구독만_지운다() {
        post("/api/v1/push/subscriptions", homeLeaderId, body(APPLE));
        post("/api/v1/push/subscriptions", awayLeaderId, body(FCM));

        assertThat(post("/api/v1/push/subscriptions/remove", homeLeaderId, "{\"endpoint\":\"" + FCM + "\"}"))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(pushSubscriptions.count()).isEqualTo(2);

        assertThat(post("/api/v1/push/subscriptions/remove", homeLeaderId, "{\"endpoint\":\"" + APPLE + "\"}"))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(pushSubscriptions.findAll()).singleElement()
                .satisfies(s -> assertThat(s.getEndpoint()).isEqualTo(FCM));
    }

    @Test
    void 로그아웃하면_그_기기_구독을_지운다() {
        post("/api/v1/push/subscriptions", homeLeaderId, body(APPLE));

        assertThat(post("/api/v1/auth/logout", null, "{\"pushEndpoint\":\"" + APPLE + "\"}"))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(pushSubscriptions.count()).isZero();
        assertThat(post("/api/v1/auth/logout", null)).hasStatus(HttpStatus.NO_CONTENT);
    }

    @Test
    void 공개_키는_로그인_없이_받는다() {
        var result = get("/api/v1/push/public-key", null);
        assertThat(result).hasStatus(HttpStatus.OK);
        assertThat(result).bodyJson().extractingPath("$.publicKey").isNull();
    }

    @Test
    void 로그인하지_않으면_구독할_수_없다() {
        assertThat(post("/api/v1/push/subscriptions", null, body(APPLE))).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/v1/push/subscriptions/remove", null, "{\"endpoint\":\"" + APPLE + "\"}"))
                .hasStatus(HttpStatus.UNAUTHORIZED);
    }
}
