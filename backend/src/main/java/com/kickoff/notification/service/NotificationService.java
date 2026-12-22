package com.kickoff.notification.service;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.global.page.PagedResponse;
import com.kickoff.notification.dto.NotificationResponse;
import com.kickoff.notification.repository.NotificationRepository;
import java.time.Clock;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** 내 알림 보기와 읽음 처리. 남의 알림은 없는 것과 같다(404). */
@Service
public class NotificationService {

    private static final int MAX_PAGE_SIZE = 50;

    private final NotificationRepository notifications;
    private final Clock clock;

    public NotificationService(NotificationRepository notifications, Clock clock) {
        this.notifications = notifications;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PagedResponse<NotificationResponse> list(long memberId, int page, int size) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT);
        }
        var result = notifications.findByMemberIdOrderByCreatedAtDescIdDesc(memberId, PageRequest.of(page, size));
        return PagedResponse.from(result, NotificationResponse::from);
    }

    @Transactional(readOnly = true)
    public long unreadCount(long memberId) {
        return notifications.countByMemberIdAndReadAtIsNull(memberId);
    }

    @Transactional
    public void markRead(long memberId, long notificationId) {
        notifications.findByIdAndMemberId(notificationId, memberId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND))
                .markRead(clock.instant());
    }

    @Transactional
    public void markAllRead(long memberId) {
        notifications.markAllRead(memberId, clock.instant());
    }
}
