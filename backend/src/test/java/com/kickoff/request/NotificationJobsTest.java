package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.global.schedule.MaintenanceScheduler;
import com.kickoff.notification.domain.Notification;
import com.kickoff.notification.domain.NotificationType;
import com.kickoff.notification.service.NotificationJobs;
import com.kickoff.review.domain.Review;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** 주기 작업이 만드는 경기 전날·평가 마감 알림과 30일 정리(알림 설계 5장, 7.3). */
class NotificationJobsTest extends GameTestBase {

    /** 1/10(일) 19:00 한국 시간. 전날 20:00은 1/9 11:00 UTC. */
    static final Instant START = Instant.parse("2027-01-10T10:00:00Z");
    static final Instant EVE = Instant.parse("2027-01-09T11:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));

    @Autowired
    MaintenanceScheduler maintenance;

    long count(NotificationType type) {
        return notifications.findAll().stream().filter(n -> n.getType() == type).count();
    }

    void setGameCreatedAt(com.kickoff.game.domain.Game game, Instant at) {
        jdbc.update("update game set created_at = ? where id = ?", LocalDateTime.ofInstant(at, ZoneOffset.UTC),
                game.getId());
    }

    @Test
    void 전날_20시를_계산한다() {
        assertThat(NotificationJobs.eveAt(START)).isEqualTo(EVE);
        // 3/15 00:30 한국 시간 경기의 전날 20:00은 3/14 20:00 한국 시간
        assertThat(NotificationJobs.eveAt(Instant.parse("2026-03-14T15:30:00Z")))
                .isEqualTo(Instant.parse("2026-03-14T11:00:00Z"));
    }

    @Test
    void 이미_보낸_경기가_한_번에_보는_수보다_많아도_뒤_경기까지_받는다() {
        // 이미 보낸 경기 100개가 앞에 있고, 그 뒤에 아직 안 보낸 경기가 하나 있다.
        for (int i = 0; i < 100; i++) {
            game(START);
        }
        jdbc.update("update game set created_at = ?", LocalDateTime.ofInstant(EVE.minus(Duration.ofDays(2)), ZoneOffset.UTC));
        clock.set(EVE);
        assertThat(maintenance.runOnce().eves()).isEqualTo(100);

        var late = game(START.plusSeconds(60));
        setGameCreatedAt(late, EVE.minus(Duration.ofDays(2)));

        assertThat(maintenance.runOnce().eves()).isEqualTo(1);
        assertThat(notifications.findAll()).filteredOn(n -> n.getLink().equals("/games/" + late.getId())).hasSize(5);
    }

    @Test
    void 전날_20시가_되면_두_팀_모두_받는다() {
        var game = game(START);
        setGameCreatedAt(game, EVE.minus(Duration.ofDays(2)));
        clock.set(EVE);
        assertThat(maintenance.runOnce().eves()).isEqualTo(1);

        assertThat(notifications.findAll()).extracting(Notification::getMemberId)
                .containsExactlyInAnyOrder(homeLeaderId, homeManagerId, homeMemberId, awayLeaderId, awayManagerId);
        assertThat(notifications.findAll()).filteredOn(n -> n.getMemberId() == homeLeaderId)
                .singleElement().extracting(Notification::getMessage)
                .isEqualTo("내일 19:00 손기정체육공원에서 FC 원정과 경기해요");
    }

    @Test
    void 전날_20시_전에는_보내지_않는다() {
        var game = game(START);
        setGameCreatedAt(game, EVE.minus(Duration.ofDays(2)));
        clock.set(EVE.minusSeconds(60));
        maintenance.runOnce();

        assertThat(count(NotificationType.GAME_EVE)).isZero();
    }

    @Test
    void 두_번_돌려도_한_번만_만든다() {
        var game = game(START);
        setGameCreatedAt(game, EVE.minus(Duration.ofDays(2)));
        clock.set(EVE);
        maintenance.runOnce();
        clock.set(EVE.plus(Duration.ofMinutes(5)));
        assertThat(maintenance.runOnce().eves()).isZero();

        assertThat(count(NotificationType.GAME_EVE)).isEqualTo(5);
    }

    @Test
    void 전날_20시_뒤에_확정된_경기는_보내지_않는다() {
        var game = game(START);
        setGameCreatedAt(game, EVE.plus(Duration.ofHours(1)));
        clock.set(EVE.plus(Duration.ofHours(2)));
        maintenance.runOnce();

        assertThat(count(NotificationType.GAME_EVE)).isZero();
    }

    @Test
    void 취소된_경기는_보내지_않는다() {
        var game = game(START);
        setGameCreatedAt(game, EVE.minus(Duration.ofDays(2)));
        setGameStatus(game, GameStatus.CANCELED);
        clock.set(EVE);
        maintenance.runOnce();

        assertThat(count(NotificationType.GAME_EVE)).isZero();
    }

    @Test
    void 평가_마감_하루_전에_평가_안_한_팀만_받는다() {
        var game = game(START);
        reviews.save(new Review(reload(game), home.getId(), away.getId(), 5, END.plusSeconds(60)));
        clock.set(END.plus(Duration.ofDays(2)));
        assertThat(maintenance.runOnce().reviewDues()).isEqualTo(1);

        assertThat(notifications.findAll()).extracting(Notification::getMemberId)
                .containsExactlyInAnyOrder(awayLeaderId, awayManagerId);
        assertThat(notifications.findAll()).first().extracting(Notification::getMessage)
                .isEqualTo("FC 홈전 평가가 내일 마감돼요");
    }

    @Test
    void 평가_마감_알림도_한_번만_만든다() {
        game(START);
        clock.set(END.plus(Duration.ofDays(2)));
        maintenance.runOnce();
        clock.set(END.plus(Duration.ofDays(2)).plus(Duration.ofMinutes(5)));
        maintenance.runOnce();

        assertThat(count(NotificationType.REVIEW_DUE)).isEqualTo(4);
    }

    @Test
    void 평가_기간이_지나면_보내지_않는다() {
        game(START);
        clock.set(END.plus(Duration.ofDays(3)));
        maintenance.runOnce();

        assertThat(count(NotificationType.REVIEW_DUE)).isZero();
    }

    @Test
    void 노쇼를_신고한_팀은_평가_마감을_받지_않는다() {
        var game = game(START);
        reviews.save(Review.noShowReport(reload(game), home.getId(), away.getId(), START.plusSeconds(600)));
        jdbc.update("update review set disputed_at = ? where game_id = ?",
                LocalDateTime.ofInstant(START.plusSeconds(1200), ZoneOffset.UTC), game.getId());
        clock.set(END.plus(Duration.ofDays(2)));
        maintenance.runOnce();

        assertThat(notifications.findAll()).extracting(Notification::getMemberId)
                .containsExactlyInAnyOrder(awayLeaderId, awayManagerId);
    }

    @Test
    void 삼십일_지난_알림을_지운다() {
        clock.set(START);
        notifications.save(new Notification(homeLeaderId, NotificationType.GAME_CONFIRMED, "옛 알림", "/games/1", null,
                START.minus(Duration.ofDays(31))));
        notifications.save(new Notification(homeLeaderId, NotificationType.GAME_CONFIRMED, "새 알림", "/games/1", null,
                START.minus(Duration.ofDays(29))));
        assertThat(maintenance.runOnce().deletedNotifications()).isEqualTo(1);

        assertThat(notifications.findAll()).extracting(Notification::getMessage).containsExactly("새 알림");
    }
}
