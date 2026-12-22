package com.kickoff.request;

import com.kickoff.push.crypto.EcKeys;
import com.kickoff.push.service.PushClient;
import java.io.IOException;
import java.net.URI;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * 푸시를 켠 채로 경기·신청을 다루는 테스트. VAPID 키는 실행할 때 만들고, 실제 푸시 서버 대신 받은 요청을 모으는
 * {@link RecordingPushClient}를 쓴다. 기기 쪽 복호화도 여기서 한다(운영 코드에는 두지 않는다).
 */
@Import(PushTestSupport.RecordingConfig.class)
abstract class PushTestSupport extends GameTestBase {

    static final KeyPair VAPID = newKeys();

    @DynamicPropertySource
    static void pushKeys(DynamicPropertyRegistry registry) {
        var publicKey = EcKeys.base64Url(EcKeys.uncompressed((ECPublicKey) VAPID.getPublic()));
        var scalar = ((ECPrivateKey) VAPID.getPrivate()).getS().toByteArray();
        var fixed = new byte[32];
        int from = Math.max(0, scalar.length - 32);
        System.arraycopy(scalar, from, fixed, 32 - (scalar.length - from), scalar.length - from);
        registry.add("app.push.public-key", () -> publicKey);
        registry.add("app.push.private-key", () -> EcKeys.base64Url(fixed));
        registry.add("app.push.subject", () -> "mailto:test@example.com");
    }

    @Autowired
    RecordingPushClient pushClient;

    @BeforeEach
    void resetPushClient() {
        pushClient.reset();
    }

    static KeyPair newKeys() {
        try {
            var generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(new ECGenParameterSpec("secp256r1"));
            return generator.generateKeyPair();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** 기기 하나: 키 쌍, auth, 테스트마다 다른 endpoint. */
    record Device(KeyPair keys, byte[] auth, String endpoint) {

        static Device create() {
            var auth = new byte[16];
            new SecureRandom().nextBytes(auth);
            return new Device(newKeys(), auth, "https://web.push.apple.com/" + UUID.randomUUID());
        }

        String subscribeBody() {
            return """
                    {"endpoint":"%s","keys":{"p256dh":"%s","auth":"%s"}}""".formatted(endpoint,
                    EcKeys.base64Url(EcKeys.uncompressed((ECPublicKey) keys.getPublic())), EcKeys.base64Url(auth));
        }

        /** RFC 8291 복호화: 기기가 하는 일. */
        String decrypt(byte[] body) throws Exception {
            var buffer = ByteBuffer.wrap(body);
            var salt = new byte[16];
            buffer.get(salt);
            buffer.getInt();
            var asPublic = new byte[buffer.get()];
            buffer.get(asPublic);
            var ciphertext = new byte[buffer.remaining()];
            buffer.get(ciphertext);
            var uaPublic = EcKeys.uncompressed((ECPublicKey) keys.getPublic());

            var agreement = KeyAgreement.getInstance("ECDH");
            agreement.init(keys.getPrivate());
            agreement.doPhase(EcKeys.publicKey(asPublic), true);
            var prkKey = hmac(auth, agreement.generateSecret());
            var ikm = hmac(prkKey, concat("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), uaPublic, asPublic,
                    new byte[] {1}));
            var prk = hmac(salt, ikm);
            var cek = Arrays.copyOf(hmac(prk, concat("Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII),
                    new byte[] {1})), 16);
            var nonce = Arrays.copyOf(hmac(prk, concat("Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII),
                    new byte[] {1})), 12);
            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
            var plain = cipher.doFinal(ciphertext);
            if (plain[plain.length - 1] != 2) {
                throw new IllegalStateException("마지막 레코드 구분 바이트가 없습니다.");
            }
            return new String(plain, 0, plain.length - 1, StandardCharsets.UTF_8);
        }

        private static byte[] hmac(byte[] key, byte[] data) throws Exception {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data);
        }

        private static byte[] concat(byte[]... parts) {
            int length = 0;
            for (var part : parts) {
                length += part.length;
            }
            var out = new byte[length];
            int at = 0;
            for (var part : parts) {
                System.arraycopy(part, 0, out, at, part.length);
                at += part.length;
            }
            return out;
        }
    }

    record Sent(URI endpoint, Map<String, String> headers, byte[] body) {
    }

    /** 받은 요청을 모은다. 돌려줄 상태, 던질 예외, 멈출 시간을 테스트가 정한다. */
    static class RecordingPushClient implements PushClient {

        final List<Sent> sent = new CopyOnWriteArrayList<>();
        volatile int status = 201;
        volatile IOException failure;
        volatile Duration delay = Duration.ZERO;

        void reset() {
            sent.clear();
            status = 201;
            failure = null;
            delay = Duration.ZERO;
        }

        @Override
        public int post(URI endpoint, Map<String, String> headers, byte[] body)
                throws IOException, InterruptedException {
            sent.add(new Sent(endpoint, headers, body));
            if (!delay.isZero()) {
                Thread.sleep(delay);
            }
            if (failure != null) {
                throw failure;
            }
            return status;
        }

        /** endpoint로 온 요청이 count개가 될 때까지(최대 timeout) 기다려 그때까지 온 것을 돌려준다. */
        List<Sent> await(String endpoint, int count, Duration timeout) throws InterruptedException {
            var deadline = System.nanoTime() + timeout.toNanos();
            while (true) {
                var matched = sent.stream().filter(s -> s.endpoint().toString().equals(endpoint)).toList();
                if (matched.size() >= count || System.nanoTime() >= deadline) {
                    return matched;
                }
                Thread.sleep(20);
            }
        }
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class RecordingConfig {

        @Bean
        @Primary
        RecordingPushClient recordingPushClient() {
            return new RecordingPushClient();
        }
    }
}
