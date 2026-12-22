package com.kickoff.push.service;

import java.util.List;

/** 한 사건으로 저장한 알림들. 커밋된 뒤 PushSender가 받는 회원의 기기로 보낸다. */
public record NotificationsCreated(List<Item> items) {

    public record Item(long memberId, String message, String link) {
    }
}
