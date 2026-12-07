package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import java.util.List;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;

/** 노쇼 신고의 동시성. 경기 행 잠금이 같은 경기의 신고·스코어를 차례로 처리한다. */
class NoShowConcurrencyTest extends NoShowTestBase {

    private int status(Game game, String path, Long caller) {
        return post("/api/v1/games/" + game.getId() + path, caller).getResponse().getStatus();
    }

    @RepeatedTest(5)
    void 양_팀이_동시에_서로를_신고해도_한_건만_접수된다() throws Exception {
        var game = game(START);
        clock.set(REPORTED);

        var outcomes = race(List.<Callable<Integer>>of(
                () -> status(game, "/no-show", homeLeaderId),
                () -> status(game, "/no-show", awayLeaderId)));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value).sorted().toList()).containsExactly(200, 409);
        assertThat(reportRows(game)).isEqualTo(1);
    }

    @Test
    void 같은_팀의_신고_연타는_한_건만_접수된다() throws Exception {
        var game = game(START);
        clock.set(REPORTED);

        var outcomes = race(List.<Callable<Integer>>of(
                () -> status(game, "/no-show", homeLeaderId),
                () -> status(game, "/no-show", homeLeaderId),
                () -> status(game, "/no-show", homeLeaderId)));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value).sorted().toList()).containsExactly(200, 409, 409);
        assertThat(reportRows(game)).isEqualTo(1);
    }

    @RepeatedTest(5)
    void 신고와_스코어_제안이_동시에_와도_둘_다_적용되지_않는다() throws Exception {
        var game = game(START);
        clock.set(END);

        var outcomes = race(List.<Callable<Integer>>of(
                () -> status(game, "/no-show", homeLeaderId),
                () -> post("/api/v1/games/" + game.getId() + "/result", awayLeaderId,
                        "{\"homeScore\":2,\"awayScore\":1}").getResponse().getStatus()));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value).sorted().toList()).containsExactly(200, 409);
        boolean reported = reportRows(game) == 1;
        boolean proposed = reload(game).getHomeScore() != null;
        assertThat(reported ^ proposed).isTrue();
    }
}
