package com.kickoff.notification.service;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * 알림 문구의 날짜와 조사. 시각은 한국 시간으로 쓴다. 조사는 프론트 josa.ts와 같은 규칙으로 고른다:
 * 한글은 받침, 숫자는 읽는 소리(영 일 삼 육 칠 팔에 받침), 영문은 L M N R에 받침, 그 외 기호는 받침 없음.
 */
public final class NotificationText {

    static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("M/d(E) HH:mm", Locale.KOREAN)
            .withZone(SEOUL);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm").withZone(SEOUL);
    private static final String DIGITS_WITH_FINAL = "013678";
    /** 받침이 ㄹ인 숫자(일 칠 팔). "로"를 붙인다. */
    private static final String DIGITS_WITH_RIEUL = "178";
    private static final String LETTERS_WITH_FINAL = "LMNR";

    private NotificationText() {
    }

    /** "3/14(토) 19:00". */
    public static String when(Instant at) {
        return WHEN.format(at);
    }

    /** "19:00". */
    public static String time(Instant at) {
        return TIME.format(at);
    }

    /** 이/가. */
    public static String subject(String word) {
        return hasFinal(word) ? "이" : "가";
    }

    /** 과/와. */
    public static String with(String word) {
        return hasFinal(word) ? "과" : "와";
    }

    /** 을/를. */
    public static String object(String word) {
        return hasFinal(word) ? "을" : "를";
    }

    /** 으로/로. 받침이 ㄹ이면 "로"다. */
    public static String toward(String word) {
        return hasFinal(word) && !hasRieul(word) ? "으로" : "로";
    }

    private static int last(String word) {
        var trimmed = word.stripTrailing();
        return trimmed.isEmpty() ? 0 : trimmed.codePointBefore(trimmed.length());
    }

    static boolean hasFinal(String word) {
        int c = last(word);
        if (c >= 0xAC00 && c <= 0xD7A3) {
            return (c - 0xAC00) % 28 != 0;
        }
        if (c >= '0' && c <= '9') {
            return DIGITS_WITH_FINAL.indexOf(c) >= 0;
        }
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')) {
            return LETTERS_WITH_FINAL.indexOf(Character.toUpperCase(c)) >= 0;
        }
        return false;
    }

    private static boolean hasRieul(String word) {
        int c = last(word);
        if (c >= 0xAC00 && c <= 0xD7A3) {
            return (c - 0xAC00) % 28 == 8;
        }
        if (c >= '0' && c <= '9') {
            return DIGITS_WITH_RIEUL.indexOf(c) >= 0;
        }
        return c == 'L' || c == 'l';
    }
}
