package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.GameStatus;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 경기 상세의 viewer.canReview와 myMannerScore. 평가 점수는 쓴 팀에게만 보인다. */
class ReviewViewerTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));

    private MvcTestResult detail(Game game, Long caller) {
        return get("/api/v1/games/" + game.getId(), caller);
    }

    private void assertViewer(Game game, Long caller, boolean canReview, Integer myScore) {
        var result = detail(game, caller);
        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.viewer.canReview").isEqualTo(canReview);
        assertThat(result).bodyJson().extractingPath("$.viewer.myMannerScore").isEqualTo(myScore);
    }

    @Test
    void 종료_전에는_평가할_수_없고_종료_정각부터_팀장만_평가할_수_있다() {
        var game = game(START);

        clock.set(END.minusSeconds(1));
        assertViewer(game, homeLeaderId, false, null);

        clock.set(END);
        assertViewer(game, homeLeaderId, true, null);
        assertViewer(game, awayLeaderId, true, null);
        assertViewer(game, homeManagerId, false, null);
        assertViewer(game, homeMemberId, false, null);
    }

    @Test
    void 평가를_쓴_팀은_평가할_수_없고_내_점수만_보이며_상대_팀은_계속_평가할_수_있다() {
        var game = game(START);
        clock.set(END);
        assertThat(post("/api/v1/games/" + game.getId() + "/review", homeLeaderId, "{\"mannerScore\":4}"))
                .hasStatusOk();

        assertViewer(game, homeLeaderId, false, 4);
        // 같은 팀의 운영진에게도 팀이 쓴 점수는 보이지만 평가 버튼은 없다.
        assertViewer(game, homeManagerId, false, 4);
        // 상대 팀은 아직 안 썼고, 받은 점수는 보이지 않는다.
        assertViewer(game, awayLeaderId, true, null);
    }

    @Test
    void 평가_기간이_지났거나_취소된_경기는_평가할_수_없다() {
        var game = game(START);
        clock.set(END.plus(Duration.ofDays(3)));
        assertViewer(game, homeLeaderId, false, null);

        var canceled = game(START.plus(Duration.ofDays(5)));
        setGameStatus(canceled, GameStatus.CANCELED);
        clock.set(canceled.getEndAt());
        assertViewer(canceled, homeLeaderId, false, null);
    }

    @Test
    void 평가_응답의_viewer도_같은_값이다() {
        var game = game(START);
        clock.set(END);

        var result = post("/api/v1/games/" + game.getId() + "/review", homeLeaderId, "{\"mannerScore\":5}");

        assertThat(result).bodyJson().extractingPath("$.viewer.canReview").isEqualTo(false);
        assertThat(result).bodyJson().extractingPath("$.viewer.myMannerScore").isEqualTo(5);
    }
}
