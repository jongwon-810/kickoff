package com.kickoff.member.dto;

import java.util.Locale;

/** 입력 값을 검증하기 전에 같은 모양으로 정리한다. 가입, 로그인, 내 정보 수정이 함께 쓴다. */
final class MemberFields {

    /** 국내 휴대전화 번호(하이픈 없이). */
    static final String PHONE_PATTERN = "^01[016789]\\d{7,8}$";

    private MemberFields() {
    }

    static String email(String value) {
        return value == null ? null : value.strip().toLowerCase(Locale.ROOT);
    }

    static String nickname(String value) {
        return value == null ? null : value.strip();
    }

    /** 공백과 하이픈을 없앤다. 결과가 빈 문자열일 수 있다. */
    static String phone(String value) {
        return value == null ? null : value.replaceAll("[\\s-]", "");
    }
}
