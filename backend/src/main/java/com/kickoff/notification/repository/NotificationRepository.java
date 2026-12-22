package com.kickoff.notification.repository;

import com.kickoff.notification.domain.Notification;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

public interface NotificationRepository extends JpaRepository<Notification, Long> {

    /** 내 알림을 최신순으로. 같은 시각이면 나중에 만든 것이 먼저다. */
    Page<Notification> findByMemberIdOrderByCreatedAtDescIdDesc(long memberId, Pageable pageable);

    long countByMemberIdAndReadAtIsNull(long memberId);

    /** 남의 알림은 없는 것과 같다. */
    Optional<Notification> findByIdAndMemberId(long id, long memberId);

    /** 안읽은 내 알림을 모두 읽음으로 바꾸고 바꾼 건수를 돌려준다. */
    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Notification n set n.readAt = :now where n.memberId = :memberId and n.readAt is null")
    int markAllRead(long memberId, Instant now);

    /** 주기 작업 알림을 이미 만들었는지. 경기 행을 잠근 채 부르므로 같은 경기의 두 실행이 둘 다 만들지 않는다. */
    boolean existsByDedupeKey(String dedupeKey);

    @Transactional
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Notification n where n.createdAt < :cutoff")
    int deleteCreatedBefore(Instant cutoff);
}
