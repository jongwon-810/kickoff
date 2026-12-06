package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.team.domain.Team;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;

/** 평가 동시성. 같은 팀의 중복 요청은 한 번만, 서로 엇갈린 평가는 교착 없이 모두 반영된다. */
class ReviewConcurrencyTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));

    private int status(Game game, Long caller, int score) {
        return post("/api/v1/games/" + game.getId() + "/review", caller, "{\"mannerScore\":" + score + "}")
                .getResponse().getStatus();
    }

    private int sum(Team team) {
        return jdbc.queryForObject("select manner_score_sum from team where id = ?", Integer.class, team.getId());
    }

    private int count(Team team) {
        return jdbc.queryForObject("select review_count from team where id = ?", Integer.class, team.getId());
    }

    @Test
    void 같은_팀의_같은_경기_평가가_동시에_와도_한_번만_반영된다() throws Exception {
        var game = game(START);
        clock.set(END);

        var outcomes = race(List.<Callable<Integer>>of(
                () -> status(game, homeLeaderId, 4),
                () -> status(game, homeLeaderId, 4)));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value).sorted().toList()).containsExactly(200, 409);
        assertThat(count(away)).isEqualTo(1);
        assertThat(sum(away)).isEqualTo(4);
        assertThat(jdbc.queryForObject("select count(*) from review where game_id = ?", Integer.class, game.getId()))
                .isEqualTo(1);
    }

    @RepeatedTest(10)
    void 서로_반대_방향의_평가가_교착_없이_둘_다_성공한다() throws Exception {
        // 경기 1: 홈(H)이 주최, 원정(A). 경기 2: A가 주최, 원정 H. H는 A를, A는 H를 동시에 평가한다.
        var first = game(START);
        var second = newGame(newPost(away, stadium, START.plus(Duration.ofDays(1))), home);
        clock.set(END.plus(Duration.ofDays(1)));

        var outcomes = race(List.<Callable<Integer>>of(
                () -> status(first, homeLeaderId, 4),
                () -> status(second, awayLeaderId, 5)));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value)).containsOnly(200);
        assertThat(sum(away)).isEqualTo(4);
        assertThat(sum(home)).isEqualTo(5);
        assertThat(count(away)).isEqualTo(1);
        assertThat(count(home)).isEqualTo(1);
    }

    @Test
    void 같은_팀을_대상으로_한_서로_다른_경기의_평가가_모두_반영된다() throws Exception {
        var one = game(START);
        var two = game(START.plus(Duration.ofDays(1)));
        var three = game(START.plus(Duration.ofDays(2)));
        clock.set(END.plus(Duration.ofDays(2)));

        var outcomes = race(List.<Callable<Integer>>of(
                () -> status(one, homeLeaderId, 3),
                () -> status(two, homeLeaderId, 4),
                () -> status(three, homeLeaderId, 5)));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value)).containsOnly(200);
        assertThat(count(away)).isEqualTo(3);
        assertThat(sum(away)).isEqualTo(12);
    }
}
