package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.team.domain.Team;
import java.time.Duration;
import java.time.Instant;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 노쇼 테스트의 공통 준비: 시각 상수와 신고·반박·평가·스코어 호출, 집계 조회. */
abstract class NoShowTestBase extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));
    static final Instant REPORTED = START.plus(Duration.ofMinutes(30));
    static final Duration DISPUTE = Duration.ofHours(72);

    MvcTestResult report(Game game, Long caller) {
        return post("/api/v1/games/" + game.getId() + "/no-show", caller);
    }

    MvcTestResult dispute(Game game, Long caller) {
        return post("/api/v1/games/" + game.getId() + "/no-show/dispute", caller);
    }

    MvcTestResult review(Game game, Long caller) {
        return post("/api/v1/games/" + game.getId() + "/review", caller, "{\"mannerScore\":4}");
    }

    MvcTestResult propose(Game game, Long caller) {
        return post("/api/v1/games/" + game.getId() + "/result", caller, "{\"homeScore\":2,\"awayScore\":1}");
    }

    void assertConflict(MvcTestResult result, String code) {
        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo(code);
    }

    /** 시작 후 30분에 홈 팀장이 원정 팀을 신고한 상태로 만든다. */
    void reportedByHome(Game game) {
        clock.set(REPORTED);
        assertThat(report(game, homeLeaderId)).hasStatusOk();
    }

    int reportRows(Game game) {
        return jdbc.queryForObject("select count(*) from review where game_id = ? and no_show = true",
                Integer.class, game.getId());
    }

    int reviewRows(Game game) {
        return jdbc.queryForObject("select count(*) from review where game_id = ?", Integer.class, game.getId());
    }

    int noShowCount(Team team) {
        return jdbc.queryForObject("select no_show_count from team where id = ?", Integer.class, team.getId());
    }

    int reviewCount(Team team) {
        return jdbc.queryForObject("select review_count from team where id = ?", Integer.class, team.getId());
    }

    int mannerSum(Team team) {
        return jdbc.queryForObject("select manner_score_sum from team where id = ?", Integer.class, team.getId());
    }
}
