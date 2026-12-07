package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.service.GameService;
import com.kickoff.global.schedule.MaintenanceScheduler;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;

/** 반박 없이 72시간이 지난 노쇼 신고의 자동 확정. 주기 작업의 한 번 실행(runOnce)을 직접 부른다. */
class NoShowAutoProcessTest extends NoShowTestBase {

    @Autowired
    MaintenanceScheduler maintenance;

    @Autowired
    GameService gameService;

    @Test
    void 신고_후_72시간_직전에는_확정하지_않고_정각에_노쇼로_확정한다() {
        var game = game(START);
        reportedByHome(game);

        clock.set(REPORTED.plus(DISPUTE).minusSeconds(1));
        assertThat(maintenance.runOnce().noShows()).isZero();
        assertThat(reload(game).getStatus()).isEqualTo(GameStatus.SCHEDULED);
        assertThat(noShowCount(away)).isZero();

        clock.set(REPORTED.plus(DISPUTE));
        assertThat(maintenance.runOnce().noShows()).isEqualTo(1);
        assertThat(reload(game).getStatus()).isEqualTo(GameStatus.NO_SHOW);
    }

    @Test
    void 확정하면_신고받은_팀의_노쇼_횟수만_오르고_평가_집계는_그대로다() {
        var game = game(START);
        reportedByHome(game);

        clock.set(REPORTED.plus(DISPUTE));
        maintenance.runOnce();

        assertThat(noShowCount(away)).isEqualTo(1);
        assertThat(noShowCount(home)).isZero();
        assertThat(reviewCount(away)).isZero();
        assertThat(mannerSum(away)).isZero();
        assertThat(reviewCount(home)).isZero();
    }

    @Test
    void 반박된_신고_취소된_경기_이미_노쇼인_경기_신고_없는_경기는_확정하지_않는다() {
        var disputed = game(START);
        reportedByHome(disputed);
        clock.set(REPORTED.plusSeconds(60));
        assertThat(dispute(disputed, awayLeaderId)).hasStatus(HttpStatus.OK);

        var canceled = game(START.plus(Duration.ofDays(1)));
        clock.set(canceled.getMatchAt().plusSeconds(1800));
        assertThat(report(canceled, homeLeaderId)).hasStatus(HttpStatus.OK);
        setGameStatus(canceled, GameStatus.CANCELED);

        var alreadyNoShow = game(START.plus(Duration.ofDays(2)));
        clock.set(alreadyNoShow.getMatchAt().plusSeconds(1800));
        assertThat(report(alreadyNoShow, homeLeaderId)).hasStatus(HttpStatus.OK);
        setGameStatus(alreadyNoShow, GameStatus.NO_SHOW);

        var none = game(START.plus(Duration.ofDays(3)));

        clock.set(START.plus(Duration.ofDays(30)));
        assertThat(maintenance.runOnce().noShows()).isZero();

        assertThat(reload(disputed).getStatus()).isEqualTo(GameStatus.SCHEDULED);
        assertThat(reload(canceled).getStatus()).isEqualTo(GameStatus.CANCELED);
        assertThat(reload(none).getStatus()).isEqualTo(GameStatus.SCHEDULED);
        assertThat(noShowCount(away)).isZero();
    }

    @Test
    void 한_번_확정한_경기를_다시_처리해도_횟수는_한_번만_오른다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(REPORTED.plus(DISPUTE));

        assertThat(gameService.autoNoShow(game.getId())).isTrue();
        assertThat(gameService.autoNoShow(game.getId())).isFalse();
        assertThat(gameService.autoNoShow(999999L)).isFalse();
        assertThat(maintenance.runOnce().noShows()).isZero();

        assertThat(noShowCount(away)).isEqualTo(1);
    }

    @Test
    void 확정된_경기는_스코어_평가_반박을_받지_않는다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(REPORTED.plus(DISPUTE));
        maintenance.runOnce();

        assertConflict(dispute(game, awayLeaderId), "GAME_NOT_SCHEDULED");
        assertConflict(propose(game, homeLeaderId), "GAME_NOT_SCHEDULED");
        assertConflict(review(game, awayLeaderId), "REVIEW_GAME_NO_SHOW");
        assertConflict(report(game, awayLeaderId), "GAME_NOT_SCHEDULED");
        assertThat(noShowCount(away)).isEqualTo(1);
    }

    @Test
    void 여러_경기를_한_번에_확정하고_팀별로_횟수가_쌓인다() {
        var first = game(START);
        var second = game(START.plus(Duration.ofDays(1)));
        clock.set(first.getMatchAt().plusSeconds(1800));
        assertThat(report(first, homeLeaderId)).hasStatus(HttpStatus.OK);
        clock.set(second.getMatchAt().plusSeconds(1800));
        assertThat(report(second, homeLeaderId)).hasStatus(HttpStatus.OK);

        clock.set(START.plus(Duration.ofDays(30)));
        assertThat(maintenance.runOnce().noShows()).isEqualTo(2);

        assertThat(noShowCount(away)).isEqualTo(2);
    }
}
