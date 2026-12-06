package com.kickoff.post.domain;

/** 모집 중, 마감(수락됨), 삭제, 모집 기간 지남(시작 시각이 지날 때까지 수락되지 않음). */
public enum PostStatus {
    OPEN, CLOSED, CANCELED, EXPIRED
}
