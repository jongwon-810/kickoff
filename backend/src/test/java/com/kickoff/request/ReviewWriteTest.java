package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 평가 쓰기. 두 팀 중 한 팀의 팀장이 종료 후 3일 동안 상대 팀에 1~5점을 한 번 남긴다. */
class ReviewWriteTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));
    static final Instant PERIOD_END = END.plus(Duration.ofDays(3));
    static final String FOUR = "{\"mannerScore\":4}";

    private MvcTestResult review(Game game, Long caller, String body) {
        return post("/api/v1/games/" + game.getId() + "/review", caller, body);
    }

    private int sum(Team team) {
        return jdbc.queryForObject("select manner_score_sum from team where id = ?", Integer.class, team.getId());
    }

    private int count(Team team) {
        return jdbc.queryForObject("select review_count from team where id = ?", Integer.class, team.getId());
    }

    private int reviewRows(Game game) {
        return jdbc.queryForObject("select count(*) from review where game_id = ?", Integer.class, game.getId());
    }

    @Test
    void 팀장이_평가하면_200이고_상대_팀의_합계와_건수만_오른다() {
        var game = game(START);
        clock.set(END);

        var result = review(game, homeLeaderId, FOUR);

        assertThat(result).hasStatus(HttpStatus.OK);
        assertThat(sum(away)).isEqualTo(4);
        assertThat(count(away)).isEqualTo(1);
        assertThat(sum(home)).isZero();
        assertThat(count(home)).isZero();
        var row = jdbc.queryForMap("select writer_team_id, target_team_id, manner_score, no_show from review");
        assertThat(row.get("writer_team_id")).isEqualTo(home.getId());
        assertThat(row.get("target_team_id")).isEqualTo(away.getId());
        assertThat(row.get("manner_score")).isEqualTo(4);
        assertThat(row.get("no_show")).isIn(false, 0);
    }

    @Test
    void 원정_팀장도_홈_팀에_평가할_수_있고_양쪽이_각각_한_번씩_쓸_수_있다() {
        var game = game(START);
        clock.set(END);

        assertThat(review(game, homeLeaderId, FOUR)).hasStatus(HttpStatus.OK);
        assertThat(review(game, awayLeaderId, "{\"mannerScore\":5}")).hasStatus(HttpStatus.OK);

        assertThat(sum(away)).isEqualTo(4);
        assertThat(sum(home)).isEqualTo(5);
        assertThat(reviewRows(game)).isEqualTo(2);
    }

    @Test
    void 종료_전에는_409_REVIEW_NOT_ENDED이고_종료_정각부터_평가할_수_있다() {
        var game = game(START);

        clock.set(END.minusSeconds(1));
        var early = review(game, homeLeaderId, FOUR);
        assertThat(early).hasStatus(HttpStatus.CONFLICT);
        assertThat(early).bodyJson().extractingPath("$.code").isEqualTo("REVIEW_NOT_ENDED");
        assertThat(reviewRows(game)).isZero();
        assertThat(count(away)).isZero();

        clock.set(END);
        assertThat(review(game, homeLeaderId, FOUR)).hasStatus(HttpStatus.OK);
    }

    @Test
    void 종료_후_3일_직전까지_가능하고_3일_정각부터는_409_REVIEW_PERIOD_OVER이다() {
        var game = game(START);

        clock.set(PERIOD_END.minusSeconds(1));
        assertThat(review(game, homeLeaderId, FOUR)).hasStatus(HttpStatus.OK);

        clock.set(PERIOD_END);
        var late = review(game, awayLeaderId, FOUR);
        assertThat(late).hasStatus(HttpStatus.CONFLICT);
        assertThat(late).bodyJson().extractingPath("$.code").isEqualTo("REVIEW_PERIOD_OVER");
        assertThat(reviewRows(game)).isEqualTo(1);
        assertThat(sum(home)).isZero();
    }

    @Test
    void 운영진_멤버_남은_403_로그인하지_않으면_401_없는_경기는_404() {
        var game = game(START);
        clock.set(END);

        assertThat(review(game, homeManagerId, FOUR)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(review(game, homeMemberId, FOUR)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(review(game, awayManagerId, FOUR)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(review(game, outsiderId, FOUR)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(review(game, null, FOUR)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(post("/api/v1/games/999999/review", homeLeaderId, FOUR)).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(reviewRows(game)).isZero();
        assertThat(count(away)).isZero();
    }

    @Test
    void 취소된_경기는_409_REVIEW_GAME_CANCELED이다() {
        var game = game(START);
        setGameStatus(game, GameStatus.CANCELED);
        clock.set(END);

        var result = review(game, homeLeaderId, FOUR);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("REVIEW_GAME_CANCELED");
        assertThat(reviewRows(game)).isZero();
    }

    @Test
    void 이미_평가했으면_409_ALREADY_REVIEWED이고_합계는_그대로다() {
        var game = game(START);
        clock.set(END);
        assertThat(review(game, homeLeaderId, FOUR)).hasStatus(HttpStatus.OK);

        var again = review(game, homeLeaderId, "{\"mannerScore\":1}");

        assertThat(again).hasStatus(HttpStatus.CONFLICT);
        assertThat(again).bodyJson().extractingPath("$.code").isEqualTo("ALREADY_REVIEWED");
        assertThat(sum(away)).isEqualTo(4);
        assertThat(count(away)).isEqualTo(1);
        assertThat(reviewRows(game)).isEqualTo(1);
    }

    @Test
    void 스코어가_없는_예정_경기와_확정된_경기_모두_평가할_수_있다() {
        var noScore = game(START);
        var confirmed = game(START.plus(Duration.ofDays(1)));
        setGameStatus(confirmed, GameStatus.FINISHED);
        setGameResult(confirmed, ResultStatus.CONFIRMED, 2, 1, home, END.plus(Duration.ofDays(1)));
        clock.set(END.plus(Duration.ofDays(1)));

        assertThat(review(noScore, homeLeaderId, FOUR)).hasStatus(HttpStatus.OK);
        assertThat(review(confirmed, homeLeaderId, FOUR)).hasStatus(HttpStatus.OK);
        assertThat(count(away)).isEqualTo(2);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"mannerScore\":0}", "{\"mannerScore\":6}", "{\"mannerScore\":-1}",
            "{\"mannerScore\":1.5}", "{\"mannerScore\":\"abc\"}", "{}", "{\"mannerScore\":null}", "[]"})
    void 점수가_범위_밖이거나_빠졌으면_400이고_합계는_그대로다(String body) {
        var game = game(START);
        clock.set(END);

        assertThat(review(game, homeLeaderId, body)).hasStatus(HttpStatus.BAD_REQUEST);

        assertThat(reviewRows(game)).isZero();
        assertThat(count(away)).isZero();
    }

    @Test
    void 본문이_없으면_400이다() {
        var game = game(START);
        clock.set(END);

        assertThat(call(HttpMethod.POST, "/api/v1/games/" + game.getId() + "/review", homeLeaderId, null))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(reviewRows(game)).isZero();
    }

    @Test
    void 두_팀_모두의_팀장인_회원은_홈_팀으로_쓴다() {
        var game = game(START);
        // 팀장은 팀당 한 명이라, 원정 팀의 팀장을 홈 팀장 회원으로 바꾼다.
        jdbc.update("update team_member set role = ? where team_id = ? and member_id = ?", TeamRole.MEMBER.name(),
                away.getId(), awayLeaderId);
        addMember(away, homeLeaderId, TeamRole.LEADER);
        clock.set(END);

        assertThat(review(game, homeLeaderId, FOUR)).hasStatus(HttpStatus.OK);

        var row = jdbc.queryForMap("select writer_team_id, target_team_id from review");
        assertThat(row.get("writer_team_id")).isEqualTo(home.getId());
        assertThat(row.get("target_team_id")).isEqualTo(away.getId());
    }
}
