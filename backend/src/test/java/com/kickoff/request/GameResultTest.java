package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 스코어 제안·확인·이의. 두 팀 중 한 팀의 팀장이 제안하고, 제안하지 않은 팀의 팀장이 확인하거나 이의를 낸다. */
class GameResultTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));
    static final String SCORE = "{\"homeScore\":2,\"awayScore\":1}";

    private String uri(Game game, String suffix) {
        return "/api/v1/games/" + game.getId() + "/result" + suffix;
    }

    private MvcTestResult propose(Game game, Long caller, String body) {
        return post(uri(game, ""), caller, body);
    }

    private MvcTestResult confirm(Game game, Long caller) {
        return post(uri(game, "/confirm"), caller);
    }

    private MvcTestResult dispute(Game game, Long caller) {
        return post(uri(game, "/dispute"), caller);
    }

    /** 끝난 지 한 시간 된 경기. */
    private Game endedGame() {
        clock.set(END.plus(Duration.ofHours(1)));
        return game(START);
    }

    /** 홈 팀이 2 : 1을 제안한 경기. */
    private Game proposedGame() {
        var game = endedGame();
        assertThat(propose(game, homeLeaderId, SCORE)).hasStatusOk();
        return game;
    }

    @Test
    void 종료_후_팀장이_제안하면_200이고_PROPOSED_점수와_제안_팀과_시각이_남는다() {
        var game = game(START);
        clock.set(END);

        var result = propose(game, homeLeaderId, SCORE);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.resultStatus").isEqualTo("PROPOSED");
        assertThat(result).bodyJson().extractingPath("$.homeScore").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.awayScore").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.resultProposedBy").isEqualTo(home.getId().intValue());
        assertThat(result).bodyJson().extractingPath("$.viewer.canConfirm").isEqualTo(false);
        var saved = reload(game);
        assertThat(saved.getResultStatus()).isEqualTo(ResultStatus.PROPOSED);
        assertThat(saved.getResultProposedAt()).isEqualTo(END);
        assertThat(saved.getStatus()).isEqualTo(GameStatus.SCHEDULED);
    }

    @Test
    void 종료_시각_1초_전에는_409_GAME_NOT_ENDED이다() {
        var game = game(START);
        clock.set(END.minusSeconds(1));

        var result = propose(game, homeLeaderId, SCORE);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("GAME_NOT_ENDED");
        assertThat(reload(game).getResultStatus()).isEqualTo(ResultStatus.NONE);
    }

    @Test
    void 운영진_멤버_남은_403_로그인하지_않으면_401_없는_경기는_404() {
        var game = endedGame();

        assertThat(propose(game, homeManagerId, SCORE)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(propose(game, awayManagerId, SCORE)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(propose(game, homeMemberId, SCORE)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(propose(game, outsiderId, SCORE)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(propose(game, null, SCORE)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/v1/games/999999/result", homeLeaderId, SCORE)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(reload(game).getResultStatus()).isEqualTo(ResultStatus.NONE);
    }

    @Test
    void 제안이_이미_있으면_409_RESULT_NOT_PROPOSABLE이고_확정됐거나_취소됐으면_GAME_NOT_SCHEDULED이다() {
        var proposed = proposedGame();
        var result = propose(proposed, awayLeaderId, SCORE);
        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("RESULT_NOT_PROPOSABLE");

        var finished = game(START.plus(Duration.ofDays(1)));
        setGameStatus(finished, GameStatus.FINISHED);
        var canceled = game(START.plus(Duration.ofDays(2)));
        setGameStatus(canceled, GameStatus.CANCELED);
        clock.set(END.plus(Duration.ofDays(5)));
        for (var game : List.of(finished, canceled)) {
            var other = propose(game, homeLeaderId, SCORE);
            assertThat(other).hasStatus(HttpStatus.CONFLICT);
            assertThat(other).bodyJson().extractingPath("$.code").isEqualTo("GAME_NOT_SCHEDULED");
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"homeScore\":100,\"awayScore\":0}",
            "{\"homeScore\":-1,\"awayScore\":0}",
            "{\"homeScore\":1}",
            "{\"awayScore\":1}",
            "{}",
            "{\"homeScore\":\"가\",\"awayScore\":1}"})
    void 점수가_범위_밖이거나_빠졌으면_400이고_경기는_그대로다(String body) {
        var game = endedGame();

        assertThat(propose(game, homeLeaderId, body)).hasStatus(HttpStatus.BAD_REQUEST);

        assertThat(reload(game).getResultStatus()).isEqualTo(ResultStatus.NONE);
    }

    @Test
    void 본문이_없으면_400이다() {
        var game = endedGame();

        assertThat(propose(game, homeLeaderId, null)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 제안하지_않은_팀장이_확인하면_CONFIRMED와_FINISHED이고_스코어가_남는다() {
        var game = proposedGame();

        var result = confirm(game, awayLeaderId);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.resultStatus").isEqualTo("CONFIRMED");
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("FINISHED");
        assertThat(result).bodyJson().extractingPath("$.homeScore").isEqualTo(2);
        var saved = reload(game);
        assertThat(saved.getStatus()).isEqualTo(GameStatus.FINISHED);
        assertThat(saved.getResultStatus()).isEqualTo(ResultStatus.CONFIRMED);
    }

    @Test
    void 제안한_팀장이_확인하거나_이의하면_403이다() {
        var game = proposedGame();

        assertThat(confirm(game, homeLeaderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(dispute(game, homeLeaderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(reload(game).getResultStatus()).isEqualTo(ResultStatus.PROPOSED);
    }

    @Test
    void 운영진_멤버_남은_확인과_이의가_403_로그인하지_않으면_401이다() {
        var game = proposedGame();

        for (var caller : new long[] {awayManagerId, homeManagerId, homeMemberId, outsiderId}) {
            assertThat(confirm(game, caller)).hasStatus(HttpStatus.FORBIDDEN);
            assertThat(dispute(game, caller)).hasStatus(HttpStatus.FORBIDDEN);
        }
        assertThat(confirm(game, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/v1/games/999999/result/confirm", awayLeaderId)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 제안이_없는_경기를_확인하거나_이의하면_409_RESULT_NOT_PROPOSED이다() {
        var game = endedGame();

        var confirmed = confirm(game, awayLeaderId);
        assertThat(confirmed).hasStatus(HttpStatus.CONFLICT);
        assertThat(confirmed).bodyJson().extractingPath("$.code").isEqualTo("RESULT_NOT_PROPOSED");
        assertThat(dispute(game, awayLeaderId)).hasStatus(HttpStatus.CONFLICT);
    }

    @Test
    void 이의하면_DISPUTED이고_점수는_남는다() {
        var game = proposedGame();

        var result = dispute(game, awayLeaderId);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.resultStatus").isEqualTo("DISPUTED");
        assertThat(result).bodyJson().extractingPath("$.homeScore").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("SCHEDULED");
    }

    @Test
    void 이의_후_상대가_다시_제안하면_처음_제안한_팀이_확인할_수_있다() {
        var game = proposedGame();
        assertThat(dispute(game, awayLeaderId)).hasStatusOk();

        var again = propose(game, awayLeaderId, "{\"homeScore\":1,\"awayScore\":2}");
        assertThat(again).hasStatusOk();
        assertThat(again).bodyJson().extractingPath("$.resultProposedBy").isEqualTo(away.getId().intValue());
        // 이제 제안한 팀은 원정이다. 홈 팀장이 확인한다.
        assertThat(confirm(game, awayLeaderId)).hasStatus(HttpStatus.FORBIDDEN);
        var confirmed = confirm(game, homeLeaderId);

        assertThat(confirmed).hasStatusOk();
        assertThat(confirmed).bodyJson().extractingPath("$.resultStatus").isEqualTo("CONFIRMED");
        assertThat(confirmed).bodyJson().extractingPath("$.homeScore").isEqualTo(1);
        assertThat(confirmed).bodyJson().extractingPath("$.awayScore").isEqualTo(2);
    }

    @Test
    void 이의_후_처음_제안한_팀도_다시_제안할_수_있다() {
        var game = proposedGame();
        assertThat(dispute(game, awayLeaderId)).hasStatusOk();

        var again = propose(game, homeLeaderId, "{\"homeScore\":3,\"awayScore\":3}");

        assertThat(again).hasStatusOk();
        assertThat(again).bodyJson().extractingPath("$.resultStatus").isEqualTo("PROPOSED");
        assertThat(again).bodyJson().extractingPath("$.resultProposedBy").isEqualTo(home.getId().intValue());
    }

    @Test
    void 확정된_뒤에는_확인과_이의가_409이다() {
        var game = proposedGame();
        assertThat(confirm(game, awayLeaderId)).hasStatusOk();

        var again = confirm(game, awayLeaderId);
        assertThat(again).hasStatus(HttpStatus.CONFLICT);
        assertThat(again).bodyJson().extractingPath("$.code").isEqualTo("GAME_NOT_SCHEDULED");
        assertThat(dispute(game, awayLeaderId)).hasStatus(HttpStatus.CONFLICT);
        assertThat(reload(game).getResultStatus()).isEqualTo(ResultStatus.CONFIRMED);
    }

    @Test
    void 확인과_이의가_동시에_와도_하나만_적용된다() throws Exception {
        var game = proposedGame();

        var outcomes = race(List.<Callable<Integer>>of(
                () -> confirm(game, awayLeaderId).getResponse().getStatus(),
                () -> dispute(game, awayLeaderId).getResponse().getStatus()));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value).sorted().toList()).containsExactly(200, 409);
        var saved = reload(game);
        // 둘 중 하나만 적용됐고 두 필드가 어긋나지 않는다.
        assertThat(List.of(
                saved.getResultStatus() == ResultStatus.CONFIRMED && saved.getStatus() == GameStatus.FINISHED,
                saved.getResultStatus() == ResultStatus.DISPUTED && saved.getStatus() == GameStatus.SCHEDULED))
                .containsOnlyOnce(true);
    }
}
