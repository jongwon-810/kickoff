package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.ResultStatus;
import com.kickoff.global.schedule.MaintenanceScheduler;
import com.kickoff.notification.domain.Notification;
import com.kickoff.notification.domain.NotificationType;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

/** 경기의 취소·스코어·노쇼가 알림을 만드는지(알림 설계 5장). 경기 동작은 팀장만 할 수 있다. */
class GameNotificationTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));
    static final String SCORE = "{\"homeScore\":2,\"awayScore\":1}";

    @Autowired
    MaintenanceScheduler maintenance;

    long[] receivers(NotificationType type) {
        return notifications.findAll().stream().filter(n -> n.getType() == type)
                .mapToLong(Notification::getMemberId).sorted().toArray();
    }

    static long[] sorted(long... ids) {
        return java.util.Arrays.stream(ids).sorted().toArray();
    }

    @Test
    void 취소하면_두_팀이_받는다() {
        var game = game(inHours(48));
        assertThat(post("/api/v1/games/" + game.getId() + "/cancel", awayLeaderId)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(receivers(NotificationType.GAME_CANCELED))
                .containsExactly(sorted(homeLeaderId, homeManagerId, homeMemberId, awayManagerId));
    }

    @Test
    void 스코어를_제안하면_상대_팀장과_운영진이_받는다() {
        var game = game(START);
        clock.set(END.plusSeconds(60));
        assertThat(post("/api/v1/games/" + game.getId() + "/result", homeLeaderId, SCORE)).hasStatus(HttpStatus.OK);

        assertThat(receivers(NotificationType.RESULT_PROPOSED)).containsExactly(sorted(awayLeaderId, awayManagerId));
    }

    @Test
    void 확인하면_두_팀이_결과_확정을_받는다() {
        var game = game(START);
        setGameResult(game, ResultStatus.PROPOSED, 2, 1, home, END.plusSeconds(60));
        clock.set(END.plusSeconds(120));
        assertThat(post("/api/v1/games/" + game.getId() + "/result/confirm", awayLeaderId)).hasStatus(HttpStatus.OK);

        assertThat(receivers(NotificationType.RESULT_CONFIRMED))
                .containsExactly(sorted(homeLeaderId, homeManagerId, homeMemberId, awayManagerId));
    }

    @Test
    void 이의를_내면_제안한_팀이_받는다() {
        var game = game(START);
        setGameResult(game, ResultStatus.PROPOSED, 2, 1, home, END.plusSeconds(60));
        clock.set(END.plusSeconds(120));
        assertThat(post("/api/v1/games/" + game.getId() + "/result/dispute", awayLeaderId)).hasStatus(HttpStatus.OK);

        assertThat(receivers(NotificationType.RESULT_DISPUTED)).containsExactly(sorted(homeLeaderId, homeManagerId));
    }

    @Test
    void 자동_확정되면_두_팀_모두_받는다() {
        var game = game(START);
        setGameResult(game, ResultStatus.PROPOSED, 2, 1, home, END.plusSeconds(60));
        clock.set(END.plusSeconds(60).plus(Duration.ofHours(72)));
        assertThat(maintenance.runOnce().confirmed()).isEqualTo(1);

        assertThat(receivers(NotificationType.RESULT_CONFIRMED))
                .containsExactly(sorted(homeLeaderId, homeManagerId, homeMemberId, awayLeaderId, awayManagerId));
    }

    @Test
    void 노쇼를_신고하면_신고받은_팀이_받는다() {
        var game = game(START);
        clock.set(START.plusSeconds(600));
        assertThat(post("/api/v1/games/" + game.getId() + "/no-show", homeLeaderId)).hasStatus(HttpStatus.OK);

        assertThat(receivers(NotificationType.NO_SHOW_REPORTED)).containsExactly(sorted(awayLeaderId, awayManagerId));
    }

    @Test
    void 반박은_알림이_없다() {
        var game = game(START);
        clock.set(START.plusSeconds(600));
        post("/api/v1/games/" + game.getId() + "/no-show", homeLeaderId);
        notifications.deleteAll();
        assertThat(post("/api/v1/games/" + game.getId() + "/no-show/dispute", awayLeaderId)).hasStatus(HttpStatus.OK);

        assertThat(notifications.count()).isZero();
    }
}
