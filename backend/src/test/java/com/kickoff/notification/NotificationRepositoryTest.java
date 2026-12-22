package com.kickoff.notification;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.notification.domain.Notification;
import com.kickoff.notification.domain.NotificationType;
import com.kickoff.notification.repository.NotificationRepository;
import com.kickoff.support.TestcontainersConfig;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;

/** 알림 테이블의 조회·개수·읽음·중복 방지·정리. 회원 행은 만들지 않는다(member_id에 FK가 없다). */
@SpringBootTest
@Import(TestcontainersConfig.class)
class NotificationRepositoryTest {

    static final Instant NOW = Instant.now().truncatedTo(ChronoUnit.SECONDS);

    @Autowired
    NotificationRepository notifications;

    @BeforeEach
    @AfterEach
    void 지운다() {
        notifications.deleteAll();
    }

    Notification save(long memberId, Instant createdAt) {
        return save(memberId, createdAt, null);
    }

    Notification save(long memberId, Instant createdAt, String dedupeKey) {
        return notifications.saveAndFlush(new Notification(memberId, NotificationType.GAME_CONFIRMED, "경기가 잡혔어요",
                "/games/1", dedupeKey, createdAt));
    }

    @Test
    void 최신순으로_내_알림만_본다() {
        var first = save(1, NOW.minusSeconds(180));
        var second = save(1, NOW.minusSeconds(120));
        var third = save(1, NOW.minusSeconds(60));
        save(2, NOW);

        var page = notifications.findByMemberIdOrderByCreatedAtDescIdDesc(1, PageRequest.of(0, 20));

        assertThat(page.getContent()).extracting(Notification::getId)
                .containsExactly(third.getId(), second.getId(), first.getId());
    }

    @Test
    void 안읽은_개수는_읽지_않은_것만_센다() {
        var read = save(1, NOW);
        save(1, NOW);
        save(1, NOW);
        read.markRead(NOW);
        notifications.saveAndFlush(read);

        assertThat(notifications.countByMemberIdAndReadAtIsNull(1)).isEqualTo(2);
    }

    @Test
    void 모두_읽음은_내_것만_바꾼다() {
        save(1, NOW);
        save(1, NOW);
        save(2, NOW);

        assertThat(notifications.markAllRead(1, NOW)).isEqualTo(2);
        assertThat(notifications.countByMemberIdAndReadAtIsNull(1)).isZero();
        assertThat(notifications.countByMemberIdAndReadAtIsNull(2)).isEqualTo(1);
    }

    @Test
    void 같은_회원의_같은_dedupe_key는_한_번만_들어간다() {
        save(1, NOW, "game:1:eve");
        assertThatThrownBy(() -> save(1, NOW, "game:1:eve")).isInstanceOf(DataIntegrityViolationException.class);
        save(2, NOW, "game:1:eve");
        save(1, NOW);
        save(1, NOW);

        assertThat(notifications.count()).isEqualTo(4);
        assertThat(notifications.existsByDedupeKey("game:1:eve")).isTrue();
        assertThat(notifications.existsByDedupeKey("game:2:eve")).isFalse();
    }

    @Test
    void 기준_시각보다_오래된_알림을_지운다() {
        save(1, NOW.minus(Duration.ofDays(31)));
        save(1, NOW.minus(Duration.ofDays(29)));

        assertThat(notifications.deleteCreatedBefore(NOW.minus(Duration.ofDays(30)))).isEqualTo(1);
        assertThat(notifications.count()).isEqualTo(1);
    }
}
