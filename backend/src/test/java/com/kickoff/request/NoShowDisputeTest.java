package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** 노쇼 반박. 신고받은 팀의 팀장이 신고 후 72시간 안에 한 번 할 수 있고, 반박하면 아무것도 집계하지 않는다. */
class NoShowDisputeTest extends NoShowTestBase {

    @Test
    void 신고받은_팀장이_반박하면_200이고_반박_시각만_남고_집계는_그대로다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(REPORTED.plusSeconds(600));

        var result = dispute(game, awayLeaderId);

        assertThat(result).hasStatus(HttpStatus.OK);
        assertThat(result).bodyJson().extractingPath("$.noShowReport.disputedAt").isNotNull();
        assertThat(jdbc.queryForObject("select disputed_at is not null from review where game_id = ?", Boolean.class,
                game.getId())).isTrue();
        assertThat(reload(game).getStatus()).isEqualTo(GameStatus.SCHEDULED);
        assertThat(noShowCount(away)).isZero();
        assertThat(noShowCount(home)).isZero();
        assertThat(reviewCount(away)).isZero();
    }

    @Test
    void 신고한_팀장은_자기_신고에_반박할_수_없어_403이다() {
        var game = game(START);
        reportedByHome(game);

        assertThat(dispute(game, homeLeaderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(jdbc.queryForObject("select disputed_at is null from review where game_id = ?", Boolean.class,
                game.getId())).isTrue();
    }

    @Test
    void 신고가_없으면_409_NO_SHOW_NOT_REPORTED이다() {
        var game = game(START);
        clock.set(REPORTED);

        assertConflict(dispute(game, awayLeaderId), "NO_SHOW_NOT_REPORTED");
    }

    @Test
    void 이미_반박한_신고에는_다시_반박할_수_없다() {
        var game = game(START);
        reportedByHome(game);
        assertThat(dispute(game, awayLeaderId)).hasStatus(HttpStatus.OK);

        assertConflict(dispute(game, awayLeaderId), "NO_SHOW_NOT_REPORTED");
    }

    @Test
    void 신고_후_72시간_직전까지_반박할_수_있고_정각부터는_409_NO_SHOW_DISPUTE_PERIOD_OVER이다() {
        var game = game(START);
        reportedByHome(game);

        clock.set(REPORTED.plus(DISPUTE));
        assertConflict(dispute(game, awayLeaderId), "NO_SHOW_DISPUTE_PERIOD_OVER");
        assertThat(jdbc.queryForObject("select disputed_at is null from review where game_id = ?", Boolean.class,
                game.getId())).isTrue();

        clock.set(REPORTED.plus(DISPUTE).minusSeconds(1));
        assertThat(dispute(game, awayLeaderId)).hasStatus(HttpStatus.OK);
    }

    @Test
    void 예정_경기가_아니면_409_GAME_NOT_SCHEDULED이다() {
        var game = game(START);
        reportedByHome(game);
        setGameStatus(game, GameStatus.NO_SHOW);

        assertConflict(dispute(game, awayLeaderId), "GAME_NOT_SCHEDULED");
    }

    @Test
    void 운영진_멤버_남은_403_로그인하지_않으면_401_없는_경기는_404이다() {
        var game = game(START);
        reportedByHome(game);

        assertThat(dispute(game, awayManagerId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(dispute(game, homeManagerId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(dispute(game, outsiderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(dispute(game, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/v1/games/999999/no-show/dispute", awayLeaderId)).hasStatus(HttpStatus.NOT_FOUND);
    }
}
