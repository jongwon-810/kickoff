package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/** 신고 대기 중에는 스코어를 낼 수 없고 신고받은 팀은 평가할 수 없다. 반박하면 풀리고, 노쇼 확정 경기에는 평가가 없다. */
class NoShowBlockTest extends NoShowTestBase {

    @Test
    void 신고_대기_중에는_스코어를_제안할_수_없다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(END);

        assertConflict(propose(game, homeLeaderId), "NO_SHOW_PENDING");
        assertConflict(propose(game, awayLeaderId), "NO_SHOW_PENDING");
        assertThat(reload(game).getHomeScore()).isNull();
    }

    @Test
    void 신고받은_팀은_반박하기_전에는_평가할_수_없고_신고한_팀은_이미_평가를_썼다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(END);

        assertConflict(review(game, awayLeaderId), "NO_SHOW_PENDING");
        assertConflict(review(game, homeLeaderId), "ALREADY_REVIEWED");
        assertThat(reviewRows(game)).isEqualTo(1);
        assertThat(reviewCount(home)).isZero();
        assertThat(reviewCount(away)).isZero();
    }

    @Test
    void 반박하면_스코어를_제안할_수_있고_반박한_팀은_일반_평가를_쓸_수_있다() {
        var game = game(START);
        reportedByHome(game);
        clock.set(REPORTED.plusSeconds(60));
        assertThat(dispute(game, awayLeaderId)).hasStatus(HttpStatus.OK);
        clock.set(END);

        assertThat(propose(game, homeLeaderId)).hasStatus(HttpStatus.OK);
        assertThat(review(game, awayLeaderId)).hasStatus(HttpStatus.OK);
        assertThat(mannerSum(home)).isEqualTo(4);
        assertThat(reviewCount(home)).isEqualTo(1);
        // 신고한 팀은 신고로 평가를 이미 썼다.
        assertConflict(review(game, homeLeaderId), "ALREADY_REVIEWED");
    }

    @Test
    void 노쇼로_확정된_경기에는_평가를_쓸_수_없고_스코어도_낼_수_없다() {
        var game = game(START);
        reportedByHome(game);
        setGameStatus(game, GameStatus.NO_SHOW);
        clock.set(END);

        assertConflict(review(game, awayLeaderId), "REVIEW_GAME_NO_SHOW");
        assertConflict(review(game, homeLeaderId), "REVIEW_GAME_NO_SHOW");
        assertConflict(propose(game, homeLeaderId), "GAME_NOT_SCHEDULED");
        assertThat(reviewCount(away)).isZero();
    }

    @Test
    void 신고가_없는_경기의_스코어_제안과_평가는_전과_같다() {
        var game = game(START);
        clock.set(END);

        assertThat(propose(game, homeLeaderId)).hasStatus(HttpStatus.OK);
        assertThat(review(game, awayLeaderId)).hasStatus(HttpStatus.OK);
    }
}
