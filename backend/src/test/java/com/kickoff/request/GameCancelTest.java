package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 경기 취소. 두 팀의 팀장이 시작 전에만 할 수 있고, 시작 24시간 이내면 취소한 팀의 당일 취소 횟수가 올라간다. */
class GameCancelTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-20T00:00:00Z");

    private MvcTestResult cancel(com.kickoff.game.domain.Game game, Long caller) {
        return post("/api/v1/games/" + game.getId() + "/cancel", caller);
    }

    private int lateCancelCount(Team team) {
        return jdbc.queryForObject("select late_cancel_count from team where id = ?", Integer.class, team.getId());
    }

    @Test
    void 팀장이_시작_24시간_이전에_취소하면_204이고_취소한_팀과_시각이_남고_횟수는_그대로다() {
        var game = game(START);
        clock.set(START.minus(Duration.ofHours(48)));

        var result = cancel(game, homeLeaderId);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        var saved = reload(game);
        assertThat(saved.getStatus()).isEqualTo(GameStatus.CANCELED);
        assertThat(saved.getCanceledBy().getId()).isEqualTo(home.getId());
        assertThat(saved.getCanceledAt()).isEqualTo(START.minus(Duration.ofHours(48)));
        assertThat(lateCancelCount(home)).isZero();
        assertThat(lateCancelCount(away)).isZero();
    }

    @Test
    void 원정_팀장도_취소할_수_있다() {
        var game = game(START);
        clock.set(START.minus(Duration.ofHours(48)));

        assertThat(cancel(game, awayLeaderId)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(reload(game).getCanceledBy().getId()).isEqualTo(away.getId());
    }

    @Test
    void 시작_24시간_이내_취소는_취소한_팀의_횟수만_1_올린다() {
        var onTime = game(START);
        var late = game(START.plus(Duration.ofDays(2)));

        // 24시간 1초 전: 올라가지 않는다.
        clock.set(START.minus(Duration.ofHours(24)).minusSeconds(1));
        assertThat(cancel(onTime, homeLeaderId)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(lateCancelCount(home)).isZero();

        // 정확히 24시간 전: 올라간다. 상대 팀은 그대로다.
        clock.set(late.getMatchAt().minus(Duration.ofHours(24)));
        assertThat(cancel(late, awayLeaderId)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(lateCancelCount(away)).isEqualTo(1);
        assertThat(lateCancelCount(home)).isZero();
    }

    @Test
    void 운영진_멤버_남은_403_로그인하지_않으면_401_없는_경기는_404() {
        var game = game(START);
        clock.set(START.minus(Duration.ofHours(48)));

        assertThat(cancel(game, homeManagerId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(cancel(game, homeMemberId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(cancel(game, awayManagerId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(cancel(game, outsiderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(cancel(game, null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/v1/games/999999/cancel", homeLeaderId)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(reload(game).getStatus()).isEqualTo(GameStatus.SCHEDULED);
    }

    @Test
    void 이미_취소됐거나_끝난_경기는_409_GAME_NOT_SCHEDULED이고_횟수가_늘지_않는다() {
        var canceled = game(START);
        setGameStatus(canceled, GameStatus.CANCELED);
        var finished = game(START.plus(Duration.ofDays(1)));
        setGameStatus(finished, GameStatus.FINISHED);
        clock.set(START.minus(Duration.ofHours(1)));

        for (var game : List.of(canceled, finished)) {
            var result = cancel(game, homeLeaderId);
            assertThat(result).hasStatus(HttpStatus.CONFLICT);
            assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("GAME_NOT_SCHEDULED");
        }
        assertThat(lateCancelCount(home)).isZero();
    }

    @Test
    void 시작_시각이_지났으면_409_GAME_ALREADY_STARTED이고_횟수가_늘지_않는다() {
        var game = game(START);

        clock.set(START);
        var result = cancel(game, homeLeaderId);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("GAME_ALREADY_STARTED");
        assertThat(reload(game).getStatus()).isEqualTo(GameStatus.SCHEDULED);
        assertThat(lateCancelCount(home)).isZero();
    }

    @Test
    void 취소하면_같은_시간대의_새_글을_수락할_수_있다() {
        var start = inHours(72);
        var game = game(start);
        var other = newTeam(signup("other@example.com", "다른팀장", "01077778888"), "다른팀", "서울 강남구",
                SkillLevel.BEGINNER, "OTHR2345");
        var secondPost = newPost(home, stadium, start);
        var request = newRequest(secondPost, other);
        var accept = "/api/v1/requests/" + request.getId() + "/accept";

        var before = post(accept, homeLeaderId);
        assertThat(before).hasStatus(HttpStatus.CONFLICT);
        assertThat(before).bodyJson().extractingPath("$.code").isEqualTo("HOST_TIME_CONFLICT");

        assertThat(cancel(game, homeLeaderId)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(post(accept, homeLeaderId)).hasStatusOk();
    }

    @Test
    void 취소하면_예정_경기_때문에_막히던_팀_삭제가_풀리고_경기를_한_팀이라_가려진다() {
        var game = game(inHours(72));
        var delete = "/api/v1/teams/" + home.getId();

        var blocked = call(HttpMethod.DELETE, delete, homeLeaderId, null);
        assertThat(blocked).hasStatus(HttpStatus.CONFLICT);
        assertThat(blocked).bodyJson().extractingPath("$.code").isEqualTo("TEAM_HAS_SCHEDULED_GAME");

        assertThat(cancel(game, homeLeaderId)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(call(HttpMethod.DELETE, delete, homeLeaderId, null)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(teams.findById(home.getId()).orElseThrow().getName()).isEqualTo("알 수 없음");
    }

    @Test
    void 글은_마감된_채로_수락된_신청은_그대로_남는다() {
        var game = game(START);
        var request = newRequest(game.getPost(), away);
        setRequestStatus(request, RequestStatus.ACCEPTED);
        setPostStatus(game.getPost(), "CLOSED");
        clock.set(START.minus(Duration.ofHours(48)));

        assertThat(cancel(game, homeLeaderId)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(matchRequests.findById(request.getId()).orElseThrow().getStatus())
                .isEqualTo(RequestStatus.ACCEPTED);
        assertThat(matchPosts.findById(game.getPost().getId()).orElseThrow().getStatus().name()).isEqualTo("CLOSED");
    }

    @Test
    void 같은_경기를_동시에_두_번_취소해도_한_번만_처리되고_횟수는_1이다() throws Exception {
        var game = game(START);
        clock.set(START.minus(Duration.ofHours(1)));

        var outcomes = race(List.<java.util.concurrent.Callable<Integer>>of(
                () -> cancel(game, homeLeaderId).getResponse().getStatus(),
                () -> cancel(game, awayLeaderId).getResponse().getStatus()));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        assertThat(outcomes.stream().map(Outcome::value).sorted().toList()).containsExactly(204, 409);
        assertThat(lateCancelCount(home) + lateCancelCount(away)).isEqualTo(1);
        assertThat(reload(game).getStatus()).isEqualTo(GameStatus.CANCELED);
    }
}
