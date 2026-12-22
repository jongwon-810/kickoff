package com.kickoff.push.crypto;

import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.SecureRandom;
import java.security.interfaces.ECPublicKey;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * 웹 푸시 본문 암호화(RFC 8291, Content-Encoding: aes128gcm). 레코드 하나(rs 4096)에 담는다. 푸시 본문은 4KB를 넘지
 * 않으므로 나누지 않는다.
 */
public final class WebPushEncryption {

    static final int RECORD_SIZE = 4096;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final byte[] KEY_INFO = "WebPush: info\0".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] CEK_INFO = "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII);
    private static final byte[] NONCE_INFO = "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII);

    private WebPushEncryption() {
    }

    /** 매번 새 서버 키와 salt로 암호화한다. uaPublic은 기기의 p256dh(65바이트), authSecret은 auth(16바이트). */
    public static byte[] encrypt(byte[] plaintext, byte[] uaPublic, byte[] authSecret) {
        var salt = new byte[16];
        RANDOM.nextBytes(salt);
        return encrypt(plaintext, uaPublic, authSecret, newServerKeys(), salt);
    }

    /** 서버 키와 salt를 정해 암호화한다(시험 벡터 확인용). */
    public static byte[] encrypt(byte[] plaintext, byte[] uaPublic, byte[] authSecret, KeyPair asKeys, byte[] salt) {
        var uaKey = EcKeys.publicKey(uaPublic);
        if (authSecret == null || authSecret.length != 16) {
            throw new IllegalArgumentException("auth는 16바이트여야 합니다.");
        }
        if (salt.length != 16) {
            throw new IllegalArgumentException("salt는 16바이트여야 합니다.");
        }
        try {
            var asPublic = EcKeys.uncompressed((ECPublicKey) asKeys.getPublic());
            var agreement = KeyAgreement.getInstance("ECDH");
            agreement.init(asKeys.getPrivate());
            agreement.doPhase(uaKey, true);
            var ecdhSecret = agreement.generateSecret();

            var prkKey = hmac(authSecret, ecdhSecret);
            var ikm = hmac(prkKey, concat(KEY_INFO, uaPublic, asPublic, new byte[] {1}));
            var prk = hmac(salt, ikm);
            var cek = Arrays.copyOf(hmac(prk, concat(CEK_INFO, new byte[] {1})), 16);
            var nonce = Arrays.copyOf(hmac(prk, concat(NONCE_INFO, new byte[] {1})), 12);

            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(cek, "AES"), new GCMParameterSpec(128, nonce));
            // 마지막 레코드 구분 바이트 0x02.
            var ciphertext = cipher.doFinal(concat(plaintext, new byte[] {2}));

            var header = ByteBuffer.allocate(16 + 4 + 1 + asPublic.length)
                    .put(salt).putInt(RECORD_SIZE).put((byte) asPublic.length).put(asPublic).array();
            return concat(header, ciphertext);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("푸시 본문을 암호화하지 못했습니다.", e);
        }
    }

    private static KeyPair newServerKeys() {
        try {
            var generator = KeyPairGenerator.getInstance("EC");
            generator.initialize(EcKeys.P256);
            return generator.generateKeyPair();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("P-256 키를 만들지 못했습니다.", e);
        }
    }

    private static byte[] hmac(byte[] key, byte[] data) throws GeneralSecurityException {
        var mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return mac.doFinal(data);
    }

    private static byte[] concat(byte[]... parts) {
        var out = new ByteArrayOutputStream();
        for (var part : parts) {
            out.writeBytes(part);
        }
        return out.toByteArray();
    }
}
