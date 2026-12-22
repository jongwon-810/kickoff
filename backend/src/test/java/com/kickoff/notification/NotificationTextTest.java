package com.kickoff.notification;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.notification.service.NotificationText;
import java.time.Instant;
import org.junit.jupiter.api.Test;

/** 알림 문구의 한국 시간 표기와 조사(DB 없음). */
class NotificationTextTest {

    @Test
    void 한국_시간으로_표기한다() {
        assertThat(NotificationText.when(Instant.parse("2026-03-14T10:00:00Z"))).isEqualTo("3/14(토) 19:00");
    }

    @Test
    void 자정을_넘는_시각() {
        assertThat(NotificationText.when(Instant.parse("2026-03-14T15:30:00Z"))).isEqualTo("3/15(일) 00:30");
    }

    @Test
    void 시각만() {
        assertThat(NotificationText.time(Instant.parse("2026-03-14T10:05:00Z"))).isEqualTo("19:05");
    }

    @Test
    void 받침에_따라_조사를_고른다() {
        assertThat(NotificationText.subject("FC 홈")).isEqualTo("이");
        assertThat(NotificationText.subject("올빼미")).isEqualTo("가");
        assertThat(NotificationText.subject("새벽FC")).isEqualTo("가");
        assertThat(NotificationText.subject("FC 7")).isEqualTo("이");
        assertThat(NotificationText.subject("Team M")).isEqualTo("이");
        assertThat(NotificationText.with("FC 원정")).isEqualTo("과");
        assertThat(NotificationText.with("새벽FC")).isEqualTo("와");
    }
}
