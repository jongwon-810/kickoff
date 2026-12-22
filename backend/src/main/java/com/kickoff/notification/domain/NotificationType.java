package com.kickoff.notification.domain;

/** 알림 종류(알림 설계 5장의 표). 화면은 문구와 링크만 쓰고, 종류는 N-3의 푸시와 나중의 끄기 설정을 위해 남긴다. */
public enum NotificationType {
    REQUEST_RECEIVED,
    REQUEST_REJECTED,
    GAME_CONFIRMED,
    GAME_CANCELED,
    RESULT_PROPOSED,
    RESULT_DISPUTED,
    RESULT_CONFIRMED,
    NO_SHOW_REPORTED,
    REVIEW_DUE,
    GAME_EVE
}
