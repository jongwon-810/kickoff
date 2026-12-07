package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** 노쇼 신고. 시작 후 7일 동안, 스코어가 제안되기 전에, 두 팀 중 한 팀의 팀장이 한 번만 할 수 있다. */
class NoShowReportTest extends NoShowTestBase {

    @Test
    void 팀장이_신고하면_200이고_점수_없는_신고_한_건만_생기고_집계는_그대로다() {
        var game = game(START);
        clock.set(REPORTED);

        var result = report(game, homeLeaderId);

        assertThat(result).hasStatus(HttpStatus.OK);
        assertThat(result).bodyJson().extractingPath("$.noShowReport.reportedByTeamId").isEqualTo(home.getId().intValue());
        assertThat(result).bodyJson().extractingPath("$.noShowReport.disputedAt").isNull();
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("SCHEDULED");
        var row = jdbc.queryForMap("select writer_team_id, target_team_id, manner_score, no_show, disputed_at from review");
        assertThat(row.get("writer_team_id")).isEqualTo(home.getId());
        assertThat(row.get("target_team_id")).isEqualTo(away.getId());
        assertThat(row.get("manner_score")).isNull();
        assertThat(row.get("no_show")).isIn(true, 1);
        assertThat(row.get("disputed_at")).isNull();
        assertThat(noShowCount(away)).isZero();
        assertThat(reviewCount(away)).isZero();
        assertThat(mannerSum(away)).isZero();
        assertThat(reload(game).getStatus()).isEqualTo(GameStatus.SCHEDULED);
    }

    @Test
    void 원정_팀장도_홈_팀을_신고할_수_있다() {
        var game = game(START);
        clock.set(START);

        assertThat(report(game, awayLeaderId)).hasStatus(HttpStatus.OK);

        var row = jdbc.queryForMap("select writer_team_id, target_team_id from review");
        assertThat(row.get("writer_team_id")).isEqualTo(away.getId());
        assertThat(row.get("target_team_id")).isEqualTo(home.getId());
    }

    @Test
    void 시작_전에는_409_NO_SHOW_NOT_STARTED이고_시작_정각부터_신고할_수_있다() {
        var game = game(START);

        clock.set(START.minusSeconds(1));
        assertConflict(report(game, homeLeaderId), "NO_SHOW_NOT_STARTED");
        assertThat(reportRows(game)).isZero();

        clock.set(START);
        assertThat(report(game, homeLeaderId)).hasStatus(HttpStatus.OK);
    }

    @Test
    void 시작_후_7일_직전까지_가능하고_7일_정각부터는_409_NO_SHOW_PERIOD_OVER이다() {
        var game = game(START);

        clock.set(START.plus(Duration.ofDays(7)).minusSeconds(1));
        assertThat(report(game, homeLeaderId)).hasStatus(HttpStatus.OK);

        var late = game(START.plus(Duration.ofDays(20)));
        clock.set(late.getMatchAt().plus(Duration.ofDays(7)));
        assertConflict(report(late, homeLeaderId), "NO_SHOW_PERIOD_OVER");
        assertThat(reportRows(late)).isZero();
    }

    @Test
    void 스코어가_제안된_경기는_이의_중이어도_409_NO_SHOW_RESULT_PROPOSED이다() {
        var proposed = game(START);
        setGameResult(proposed, ResultStatus.PROPOSED, 2, 1, home, END);
        var disputed = game(START.plus(Duration.ofDays(1)));
        setGameResult(disputed, ResultStatus.DISPUTED, 2, 1, home, END);
        clock.set(START.plus(Duration.ofDays(2)));

        assertConflict(report(proposed, awayLeaderId), "NO_SHOW_RESULT_PROPOSED");
        assertConflict(report(disputed, awayLeaderId), "NO_SHOW_RESULT_PROPOSED");
        assertThat(reportRows(proposed) + reportRows(disputed)).isZero();
    }

    @Test
    void 취소_종료_노쇼_경기는_409_GAME_NOT_SCHEDULED이다() {
        var canceled = game(START);
        setGameStatus(canceled, GameStatus.CANCELED);
        var finished = game(START.plus(Duration.ofDays(1)));
        setGameStatus(finished, GameStatus.FINISHED);
        var noShow = game(START.plus(Duration.ofDays(2)));
        setGameStatus(noShow, GameStatus.NO_SHOW);
        clock.set(START.plus(Duration.ofDays(3)));

        assertConflict(report(canceled, homeLeaderId), "GAME_NOT_SCHEDULED");
        assertConflict(report(finished, homeLeaderId), "GAME_NOT_SCHEDULED");
        assertConflict(report(noShow, homeLeaderId), "GAME_NOT_SCHEDULED");
    }

    @Test
    void 이미_신고가_있으면_상대_팀도_같은_팀도_409_NO_SHOW_ALREADY_REPORTED이다() {
        var game = game(START);
        reportedByHome(game);

        assertConflict(report(game, awayLeaderId), "NO_SHOW_ALREADY_REPORTED");
        assertConflict(report(game, homeLeaderId), "NO_SHOW_ALREADY_REPORTED");
        assertThat(reportRows(game)).isEqualTo(1);
    }

    @Test
    void 반박된_신고가_있어도_다시_신고할_수_없다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(REPORTED.plusSeconds(60));
        assertThat(dispute(game, awayLeaderId)).hasStatus(HttpStatus.OK);

        assertConflict(report(game, awayLeaderId), "NO_SHOW_ALREADY_REPORTED");
        assertConflict(report(game, homeLeaderId), "NO_SHOW_ALREADY_REPORTED");
        assertThat(reportRows(game)).isEqualTo(1);
    }

    @Test
    void 우리_팀이_이미_평가했으면_409_ALREADY_REVIEWED이고_상대_팀은_신고할_수_있다() {
        var game = game(START);
        clock.set(END);
        assertThat(review(game, homeLeaderId)).hasStatus(HttpStatus.OK);

        assertConflict(report(game, homeLeaderId), "ALREADY_REVIEWED");
        assertThat(report(game, awayLeaderId)).hasStatus(HttpStatus.OK);
        assertThat(reviewRows(game)).isEqualTo(2);
        assertThat(reportRows(game)).isEqualTo(1);
    }

    @Test
    void 운영진_멤버_남은_403_로그인하지_않으면_401_없는_경기는_404이다() {
        var game = game(START);
        clock.set(REPORTED);

        assertThat(report(game, homeManagerId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(report(game, homeMemberId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(report(game, awayManagerId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(report(game, outsiderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(report(game, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/v1/games/999999/no-show", homeLeaderId)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(reportRows(game)).isZero();
    }
}
