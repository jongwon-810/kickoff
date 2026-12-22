package com.kickoff.notification.dto;

import com.kickoff.notification.domain.Notification;
import java.time.Instant;

/** 알림 한 건. link는 눌렀을 때 갈 앱 안 경로다. */
public record NotificationResponse(long id, String type, String message, String link, boolean read,
        Instant createdAt) {

    public static NotificationResponse from(Notification notification) {
        return new NotificationResponse(notification.getId(), notification.getType().name(),
                notification.getMessage(), notification.getLink(), notification.getReadAt() != null,
                notification.getCreatedAt());
    }
}
