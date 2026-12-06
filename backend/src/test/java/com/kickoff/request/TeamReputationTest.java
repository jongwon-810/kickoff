package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.team.domain.Team;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 팀 평판과 전적(GET /teams/{id}/reputation). 누구나 볼 수 있다. */
class TeamReputationTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant DONE = START.plus(Duration.ofHours(5));

    private MvcTestResult reputation(Team team) {
        return get("/api/v1/teams/" + team.getId() + "/reputation", null);
    }

    /** 홈 팀이 주최한 글의 경기를 확정된 스코어로 만든다. */
    private Game finished(Team host, Team guest, Instant start, int hostScore, int guestScore) {
        var game = newGame(newPost(host, stadium, start), guest);
        setGameStatus(game, GameStatus.FINISHED);
        setGameResult(game, ResultStatus.CONFIRMED, hostScore, guestScore, host, DONE);
        return game;
    }

    @Test
    void 평가도_경기도_없으면_평가_없음과_전적_0이고_로그인하지_않아도_200이다() {
        var result = reputation(home);

        assertThat(result).hasStatus(HttpStatus.OK);
        assertThat(result).bodyJson().extractingPath("$.mannerScore").isNull();
        assertThat(result).bodyJson().extractingPath("$.reviewCount").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.wins").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.draws").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.losses").isEqualTo(0);
    }

    @Test
    void 매너_평균은_소수_둘째_자리로_반올림하고_횟수를_함께_준다() {
        setReputation(away, 9, 2, 1, 3);
        setReputation(home, 10, 3, 0, 0);

        var awayResult = reputation(away);
        assertThat(awayResult).bodyJson().extractingPath("$.mannerScore").isEqualTo(4.5);
        assertThat(awayResult).bodyJson().extractingPath("$.reviewCount").isEqualTo(2);
        assertThat(awayResult).bodyJson().extractingPath("$.lateCancelCount").isEqualTo(1);
        assertThat(awayResult).bodyJson().extractingPath("$.noShowCount").isEqualTo(3);
        assertThat(reputation(home)).bodyJson().extractingPath("$.mannerScore").isEqualTo(3.33);
    }

    @Test
    void 전적은_홈과_원정을_모두_세고_상대_팀_시점에서는_반대다() {
        finished(home, away, START, 2, 1); // 홈 팀 승
        finished(away, home, START.plus(Duration.ofDays(1)), 3, 1); // 원정 시점의 home 팀 패
        finished(home, away, START.plus(Duration.ofDays(2)), 1, 1); // 무

        var homeResult = reputation(home);
        assertThat(homeResult).bodyJson().extractingPath("$.wins").isEqualTo(1);
        assertThat(homeResult).bodyJson().extractingPath("$.draws").isEqualTo(1);
        assertThat(homeResult).bodyJson().extractingPath("$.losses").isEqualTo(1);

        var awayResult = reputation(away);
        assertThat(awayResult).bodyJson().extractingPath("$.wins").isEqualTo(1);
        assertThat(awayResult).bodyJson().extractingPath("$.draws").isEqualTo(1);
        assertThat(awayResult).bodyJson().extractingPath("$.losses").isEqualTo(1);
    }

    @Test
    void 확정되지_않았거나_취소됐거나_스코어가_없는_경기는_전적에_세지_않는다() {
        var canceled = finished(home, away, START, 2, 0);
        setGameStatus(canceled, GameStatus.CANCELED);
        var disputed = newGame(newPost(home, stadium, START.plus(Duration.ofDays(1))), away);
        setGameResult(disputed, ResultStatus.DISPUTED, 2, 0, home, DONE);
        var proposed = newGame(newPost(home, stadium, START.plus(Duration.ofDays(2))), away);
        setGameResult(proposed, ResultStatus.PROPOSED, 2, 0, home, DONE);
        newGame(newPost(home, stadium, START.plus(Duration.ofDays(3))), away); // 결과 대기
        var noScore = newGame(newPost(home, stadium, START.plus(Duration.ofDays(4))), away);
        setGameStatus(noScore, GameStatus.FINISHED);

        var result = reputation(home);

        assertThat(result).hasStatus(HttpStatus.OK);
        assertThat(result).bodyJson().extractingPath("$.wins").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.draws").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.losses").isEqualTo(0);
    }

    @Test
    void 없는_팀과_가려진_팀은_404이다() {
        assertThat(get("/api/v1/teams/999999/reputation", null)).hasStatus(HttpStatus.NOT_FOUND);

        jdbc.update("update team set deleted_at = ? where id = ?",
                java.time.LocalDateTime.ofInstant(DONE, java.time.ZoneOffset.UTC), away.getId());
        assertThat(reputation(away)).hasStatus(HttpStatus.NOT_FOUND);
    }
}
