package com.kickoff.team.domain;

import java.security.SecureRandom;

/** 팀 초대 코드. 추측할 수 없도록 {@link SecureRandom}으로 만든다. */
public final class InviteCodes {

    /** 헷갈리는 0, O, 1, I, L은 뺀다. */
    private static final String ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
    private static final int LENGTH = 8;
    private static final SecureRandom RANDOM = new SecureRandom();

    private InviteCodes() {
    }

    public static String generate() {
        var code = new StringBuilder(LENGTH);
        for (int i = 0; i < LENGTH; i++) {
            code.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
        }
        return code.toString();
    }
}
