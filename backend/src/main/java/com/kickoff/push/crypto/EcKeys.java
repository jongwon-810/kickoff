package com.kickoff.push.crypto;

import java.math.BigInteger;
import java.security.AlgorithmParameters;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECFieldFp;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import java.util.Base64;

/**
 * 웹 푸시가 쓰는 P-256 키와 base64url. 공개 키는 비압축 점 65바이트(0x04 ‖ x ‖ y), 개인 키는 스칼라 32바이트다
 * (`npx web-push generate-vapid-keys`, 브라우저 `p256dh`와 같은 형식).
 */
public final class EcKeys {

    static final ECParameterSpec P256 = p256();
    private static final int COORDINATE = 32;

    private EcKeys() {
    }

    public static ECPublicKey publicKey(byte[] uncompressed) {
        if (uncompressed == null || uncompressed.length != 1 + 2 * COORDINATE || uncompressed[0] != 0x04) {
            throw new IllegalArgumentException("P-256 비압축 공개 키(65바이트)가 아닙니다.");
        }
        var x = new BigInteger(1, Arrays.copyOfRange(uncompressed, 1, 1 + COORDINATE));
        var y = new BigInteger(1, Arrays.copyOfRange(uncompressed, 1 + COORDINATE, uncompressed.length));
        if (!onCurve(x, y)) {
            throw new IllegalArgumentException("P-256 곡선 위의 점이 아닙니다.");
        }
        try {
            return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), P256));
        } catch (GeneralSecurityException e) {
            throw new IllegalArgumentException("공개 키를 읽지 못했습니다.", e);
        }
    }

    public static ECPrivateKey privateKey(byte[] scalar) {
        if (scalar == null || scalar.length != COORDINATE) {
            throw new IllegalArgumentException("P-256 개인 키(32바이트)가 아닙니다.");
        }
        try {
            return (ECPrivateKey) KeyFactory.getInstance("EC")
                    .generatePrivate(new ECPrivateKeySpec(new BigInteger(1, scalar), P256));
        } catch (GeneralSecurityException e) {
            throw new IllegalArgumentException("개인 키를 읽지 못했습니다.", e);
        }
    }

    public static byte[] uncompressed(ECPublicKey key) {
        var out = new byte[1 + 2 * COORDINATE];
        out[0] = 0x04;
        copyFixed(key.getW().getAffineX(), out, 1);
        copyFixed(key.getW().getAffineY(), out, 1 + COORDINATE);
        return out;
    }

    /** base64url 해독. 패딩 '='은 있어도 없어도 된다. 잘못된 글자는 IllegalArgumentException. */
    public static byte[] base64Url(String text) {
        return Base64.getUrlDecoder().decode(text);
    }

    /** 패딩 없는 base64url. */
    public static String base64Url(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static boolean onCurve(BigInteger x, BigInteger y) {
        var p = ((ECFieldFp) P256.getCurve().getField()).getP();
        if (x.compareTo(p) >= 0 || y.compareTo(p) >= 0) {
            return false;
        }
        var left = y.modPow(BigInteger.TWO, p);
        var right = x.pow(3).add(P256.getCurve().getA().multiply(x)).add(P256.getCurve().getB()).mod(p);
        return left.equals(right);
    }

    /** 부호 바이트 없이 32바이트 오른쪽 정렬로 복사한다. */
    private static void copyFixed(BigInteger value, byte[] out, int offset) {
        var bytes = value.toByteArray();
        int from = Math.max(0, bytes.length - COORDINATE);
        int length = bytes.length - from;
        System.arraycopy(bytes, from, out, offset + COORDINATE - length, length);
    }

    private static ECParameterSpec p256() {
        try {
            var parameters = AlgorithmParameters.getInstance("EC");
            parameters.init(new ECGenParameterSpec("secp256r1"));
            return parameters.getParameterSpec(ECParameterSpec.class);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("P-256을 쓸 수 없습니다.", e);
        }
    }
}
