package com.kickoff.request.domain;

/** 대기, 수락됨, 거절됨, 취소됨. 수락과 거절은 끝 상태다. */
public enum RequestStatus {
    PENDING, ACCEPTED, REJECTED, CANCELED
}
