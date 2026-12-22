package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.notification.domain.Notification;
import com.kickoff.notification.domain.NotificationType;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** 내 알림 API: 목록, 안읽은 개수, 하나 읽음, 모두 읽음. 본인 알림만 다룬다. */
class NotificationApiTest extends GameTestBase {

    static final Instant NOW = Instant.now().truncatedTo(ChronoUnit.SECONDS);

    Notification give(long memberId, String message, Instant at) {
        return notifications.save(
                new Notification(memberId, NotificationType.GAME_CONFIRMED, message, "/games/3", null, at));
    }

    @Test
    void 내_알림을_최신순으로_본다() {
        give(homeLeaderId, "먼저", NOW.minusSeconds(60));
        give(homeLeaderId, "나중", NOW);
        give(awayLeaderId, "남의 것", NOW);

        var result = get("/api/v1/notifications", homeLeaderId);

        assertThat(result).hasStatus(HttpStatus.OK);
        assertThat(result).bodyJson().extractingPath("$.items[*].message").asArray().containsExactly("나중", "먼저");
        assertThat(result).bodyJson().extractingPath("$.items[0].read").isEqualTo(false);
        assertThat(result).bodyJson().extractingPath("$.items[0].link").isEqualTo("/games/3");
        assertThat(result).bodyJson().extractingPath("$.items[0].type").isEqualTo("GAME_CONFIRMED");
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
    }

    @Test
    void 로그인하지_않으면_401() {
        assertThat(get("/api/v1/notifications", null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(get("/api/v1/notifications/unread-count", null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void 안읽은_개수() {
        give(homeLeaderId, "하나", NOW);
        give(homeLeaderId, "둘", NOW);
        give(awayLeaderId, "남의 것", NOW);

        assertThat(get("/api/v1/notifications/unread-count", homeLeaderId)).bodyJson()
                .extractingPath("$.count").isEqualTo(2);
    }

    @Test
    void 하나_읽음() {
        var mine = give(homeLeaderId, "하나", NOW);

        assertThat(post("/api/v1/notifications/" + mine.getId() + "/read", homeLeaderId))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(notifications.findById(mine.getId()).orElseThrow().getReadAt()).isNotNull();
    }

    @Test
    void 남의_알림은_읽음_처리할_수_없다() {
        var theirs = give(awayLeaderId, "남의 것", NOW);

        assertThat(post("/api/v1/notifications/" + theirs.getId() + "/read", homeLeaderId))
                .hasStatus(HttpStatus.NOT_FOUND);
        assertThat(notifications.findById(theirs.getId()).orElseThrow().getReadAt()).isNull();
    }

    @Test
    void 없는_알림은_404() {
        assertThat(post("/api/v1/notifications/999999/read", homeLeaderId)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 모두_읽음() {
        give(homeLeaderId, "하나", NOW);
        give(homeLeaderId, "둘", NOW);
        give(awayLeaderId, "남의 것", NOW);

        assertThat(post("/api/v1/notifications/read-all", homeLeaderId)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(notifications.countByMemberIdAndReadAtIsNull(homeLeaderId)).isZero();
        assertThat(notifications.countByMemberIdAndReadAtIsNull(awayLeaderId)).isEqualTo(1);
    }

    @Test
    void size가_범위를_벗어나면_400() {
        assertThat(get("/api/v1/notifications?size=0", homeLeaderId)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/v1/notifications?size=51", homeLeaderId)).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(get("/api/v1/notifications?page=-1", homeLeaderId)).hasStatus(HttpStatus.BAD_REQUEST);
    }
}
