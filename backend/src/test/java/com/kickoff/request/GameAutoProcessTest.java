package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.game.service.GameService;
import com.kickoff.global.schedule.MaintenanceScheduler;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.team.domain.SkillLevel;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.Callable;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;

/** 72시간 지난 스코어의 자동 확정과 시작 시각이 지난 OPEN 글의 만료. 주기 작업의 한 번 실행(runOnce)을 직접 부른다. */
class GameAutoProcessTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant PROPOSED_AT = START.plus(Duration.ofHours(3));
    static final Duration AUTO = Duration.ofHours(72);

    @Autowired
    MaintenanceScheduler maintenance;

    @Autowired
    GameService gameService;

    @Autowired
    ApplicationContext context;

    private com.kickoff.game.domain.Game proposed() {
        var game = game(START);
        setGameResult(game, ResultStatus.PROPOSED, 2, 1, home, PROPOSED_AT);
        return game;
    }

    // ---- 자동 확정 ----

    @Test
    void 제안_후_72시간이_지나면_자동_확정된다() {
        var game = proposed();

        clock.set(PROPOSED_AT.plus(AUTO).minusSeconds(1));
        assertThat(maintenance.runOnce().confirmed()).isZero();
        assertThat(reload(game).getResultStatus()).isEqualTo(ResultStatus.PROPOSED);

        clock.set(PROPOSED_AT.plus(AUTO));
        assertThat(maintenance.runOnce().confirmed()).isEqualTo(1);
        var saved = reload(game);
        assertThat(saved.getResultStatus()).isEqualTo(ResultStatus.CONFIRMED);
        assertThat(saved.getStatus()).isEqualTo(GameStatus.FINISHED);
        assertThat(saved.getHomeScore()).isEqualTo(2);
        assertThat(saved.getAwayScore()).isEqualTo(1);
    }

    @Test
    void 이의_중인_경기와_제안이_없는_경기와_취소된_경기는_자동_확정하지_않는다() {
        var disputed = game(START);
        setGameResult(disputed, ResultStatus.DISPUTED, 2, 1, home, PROPOSED_AT);
        var none = game(START.plus(Duration.ofDays(1)));
        var canceled = game(START.plus(Duration.ofDays(2)));
        setGameResult(canceled, ResultStatus.PROPOSED, 1, 0, home, PROPOSED_AT);
        setGameStatus(canceled, GameStatus.CANCELED);
        clock.set(PROPOSED_AT.plus(AUTO).plus(Duration.ofDays(30)));

        assertThat(maintenance.runOnce().confirmed()).isZero();

        assertThat(reload(disputed).getResultStatus()).isEqualTo(ResultStatus.DISPUTED);
        assertThat(reload(none).getResultStatus()).isEqualTo(ResultStatus.NONE);
        assertThat(reload(canceled).getStatus()).isEqualTo(GameStatus.CANCELED);
    }

    @Test
    void 이미_바뀐_경기는_자동_확정에서_건너뛴다() {
        var game = proposed();
        clock.set(PROPOSED_AT.plus(AUTO));
        assertThat(gameService.autoConfirm(game.getId())).isTrue();

        assertThat(gameService.autoConfirm(game.getId())).isFalse();
        assertThat(gameService.autoConfirm(999999L)).isFalse();
    }

    @Test
    void 자동_확정과_이의가_동시에_와도_하나만_적용된다() throws Exception {
        var game = proposed();
        clock.set(PROPOSED_AT.plus(AUTO));

        var outcomes = race(List.<Callable<String>>of(
                () -> "dispute:" + post("/api/v1/games/" + game.getId() + "/result/dispute", awayLeaderId)
                        .getResponse().getStatus(),
                () -> "auto:" + maintenance.runOnce().confirmed()));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        var values = outcomes.stream().map(Outcome::value).toList();
        var saved = reload(game);
        if (values.contains("dispute:200")) {
            assertThat(values).contains("auto:0");
            assertThat(saved.getResultStatus()).isEqualTo(ResultStatus.DISPUTED);
            assertThat(saved.getStatus()).isEqualTo(GameStatus.SCHEDULED);
        } else {
            assertThat(values).containsExactlyInAnyOrder("dispute:409", "auto:1");
            assertThat(saved.getResultStatus()).isEqualTo(ResultStatus.CONFIRMED);
            assertThat(saved.getStatus()).isEqualTo(GameStatus.FINISHED);
        }
    }

    // ---- 지난 글 만료 ----

    @Test
    void 시작_시각이_지난_OPEN_글은_EXPIRED가_되고_대기_신청은_REJECTED가_된다() {
        var past = newPost(home, stadium, inHours(-5));
        var pending = newRequest(past, away);
        var accepted = newPost(home, stadium, inHours(-6));
        setPostStatus(accepted, "CLOSED");
        var closedRequest = newRequest(accepted, away);
        setRequestStatus(closedRequest, RequestStatus.ACCEPTED);
        var future = newPost(home, stadium, inHours(48));
        var futureRequest = newRequest(future, away);
        var canceled = newPost(home, stadium, inHours(-7));
        setPostStatus(canceled, "CANCELED");

        var result = maintenance.runOnce();

        assertThat(result.expired()).isEqualTo(1);
        assertThat(matchPosts.findById(past.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.EXPIRED);
        assertThat(matchRequests.findById(pending.getId()).orElseThrow().getStatus())
                .isEqualTo(RequestStatus.REJECTED);
        assertThat(matchPosts.findById(accepted.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.CLOSED);
        assertThat(matchRequests.findById(closedRequest.getId()).orElseThrow().getStatus())
                .isEqualTo(RequestStatus.ACCEPTED);
        assertThat(matchPosts.findById(future.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.OPEN);
        assertThat(matchRequests.findById(futureRequest.getId()).orElseThrow().getStatus())
                .isEqualTo(RequestStatus.PENDING);
        assertThat(matchPosts.findById(canceled.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.CANCELED);
    }

    @Test
    void 다시_실행해도_아무것도_바뀌지_않는다() {
        newPost(home, stadium, inHours(-5));

        assertThat(maintenance.runOnce().expired()).isEqualTo(1);
        var again = maintenance.runOnce();

        assertThat(again.expired()).isZero();
        assertThat(again.confirmed()).isZero();
    }

    @Test
    void 한_번에_100건까지만_처리하고_나머지는_다음_실행이_처리한다() {
        for (int i = 0; i < 101; i++) {
            newPost(home, stadium, inHours(-5 - i));
        }

        assertThat(maintenance.runOnce().expired()).isEqualTo(100);
        assertThat(maintenance.runOnce().expired()).isEqualTo(1);
    }

    @Test
    void 만료된_글은_신청과_삭제가_409_POST_NOT_OPEN이다() {
        var past = newPost(home, stadium, inHours(-5));
        maintenance.runOnce();

        var apply = call(HttpMethod.POST, "/api/v1/posts/" + past.getId() + "/requests", awayLeaderId,
                "{\"applicantTeamId\":" + away.getId() + "}");
        var delete = call(HttpMethod.DELETE, "/api/v1/posts/" + past.getId(), homeLeaderId, null);

        assertThat(apply).hasStatus(HttpStatus.CONFLICT);
        assertThat(apply).bodyJson().extractingPath("$.code").isEqualTo("POST_NOT_OPEN");
        assertThat(delete).hasStatus(HttpStatus.CONFLICT);
        assertThat(delete).bodyJson().extractingPath("$.code").isEqualTo("POST_NOT_OPEN");
    }

    @Test
    void 만료와_수락이_동시에_와도_하나만_적용된다() throws Exception {
        // 실제 시각으로는 아직 시작 전이라 수락은 되지만, 시계를 시작 뒤로 옮겨 만료는 대상이 되게 한다.
        var start = inHours(1);
        var post = newPost(home, stadium, start);
        var other = newTeam(signup("other@example.com", "다른팀장", "01077778888"), "다른팀", "서울 강남구",
                SkillLevel.BEGINNER, "OTHR2345");
        var request = newRequest(post, other);
        clock.set(start.plusSeconds(1));

        var outcomes = race(List.<Callable<String>>of(
                () -> "accept:" + post("/api/v1/requests/" + request.getId() + "/accept", homeLeaderId)
                        .getResponse().getStatus(),
                () -> "expire:" + maintenance.runOnce().expired()));

        assertThat(outcomes).allMatch(Outcome::succeeded);
        var values = outcomes.stream().map(Outcome::value).toList();
        var savedPost = matchPosts.findById(post.getId()).orElseThrow();
        if (values.contains("accept:200")) {
            assertThat(values).contains("expire:0");
            assertThat(savedPost.getStatus()).isEqualTo(PostStatus.CLOSED);
            assertThat(games.count()).isEqualTo(1);
        } else {
            assertThat(values).containsExactlyInAnyOrder("accept:409", "expire:1");
            assertThat(savedPost.getStatus()).isEqualTo(PostStatus.EXPIRED);
            assertThat(games.count()).isZero();
        }
    }

    @Test
    void 테스트에서는_주기_작업이_자동으로_돌지_않는다() {
        assertThat(context.getBeanNamesForType(ScheduledAnnotationBeanPostProcessor.class)).isEmpty();
    }
}
