package com.kickoff.game;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.Game;
import com.kickoff.game.domain.ResultStatus;
import com.kickoff.post.domain.FeePolicy;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** 경기의 판정 규칙(취소할 수 있나, 스코어를 낼 수 있나, 확인할 수 있나). DB 없이 시각만으로 확인한다. */
class GameTest {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant END = START.plus(Duration.ofMinutes(120));

    Game newGame() {
        var home = new Team("FC 홈", "서울 중구", SkillLevel.INTERMEDIATE, "HOME2345");
        var away = new Team("FC 원정", "서울 마포구", SkillLevel.INTERMEDIATE, "AWAY2345");
        var post = new MatchPost(home, null, START, 120, FeePolicy.NEGOTIABLE, null);
        return new Game(post, away);
    }

    Game with(ResultStatus resultStatus) {
        var game = newGame();
        ReflectionTestUtils.setField(game, "resultStatus", resultStatus);
        return game;
    }

    @Test
    void 새_경기는_결과_없음이고_점수_제안_취소_정보가_없다() {
        var game = newGame();

        assertThat(game.getResultStatus()).isEqualTo(ResultStatus.NONE);
        assertThat(game.getHomeScore()).isNull();
        assertThat(game.getAwayScore()).isNull();
        assertThat(game.getResultProposedBy()).isNull();
        assertThat(game.getResultProposedAt()).isNull();
        assertThat(game.getCanceledBy()).isNull();
        assertThat(game.getCanceledAt()).isNull();
    }

    @Test
    void 시작_전에만_취소할_수_있고_시작_시각_정각부터는_취소할_수_없다() {
        var game = newGame();

        assertThat(game.isCancelable(START.minusSeconds(1))).isTrue();
        assertThat(game.isCancelable(START)).isFalse();
        assertThat(game.isCancelable(END.plusSeconds(1))).isFalse();
    }

    @Test
    void 종료_시각_정각부터_스코어를_낼_수_있다() {
        var game = newGame();

        assertThat(game.isResultProposable(END.minusSeconds(1))).isFalse();
        assertThat(game.isResultProposable(END)).isTrue();
    }

    @Test
    void 결과가_없음이거나_이의_중일_때만_스코어를_낼_수_있다() {
        assertThat(with(ResultStatus.NONE).isResultProposable(END)).isTrue();
        assertThat(with(ResultStatus.DISPUTED).isResultProposable(END)).isTrue();
        assertThat(with(ResultStatus.PROPOSED).isResultProposable(END)).isFalse();
        assertThat(with(ResultStatus.CONFIRMED).isResultProposable(END)).isFalse();
    }

    @Test
    void 제안된_스코어만_확인할_수_있다() {
        assertThat(with(ResultStatus.PROPOSED).isResultConfirmable()).isTrue();
        assertThat(with(ResultStatus.NONE).isResultConfirmable()).isFalse();
        assertThat(with(ResultStatus.DISPUTED).isResultConfirmable()).isFalse();
        assertThat(with(ResultStatus.CONFIRMED).isResultConfirmable()).isFalse();
    }

    @Test
    void 종료_정각부터_3일_직전까지가_평가_기간이다() {
        var game = newGame();
        var reviewEnd = END.plus(Duration.ofDays(3));

        assertThat(game.hasEnded(END.minusSeconds(1))).isFalse();
        assertThat(game.hasEnded(END)).isTrue();
        assertThat(game.isReviewPeriodOver(reviewEnd.minusSeconds(1))).isFalse();
        assertThat(game.isReviewPeriodOver(reviewEnd)).isTrue();
    }

    @Test
    void 시작_시각_정각부터_시작한_경기이고_시작_후_7일_정각부터는_노쇼를_신고할_수_없다() {
        var game = newGame();

        assertThat(game.hasStarted(START.minusSeconds(1))).isFalse();
        assertThat(game.hasStarted(START)).isTrue();
        assertThat(game.isNoShowReportPeriodOver(START.plus(Duration.ofDays(7)).minusSeconds(1))).isFalse();
        assertThat(game.isNoShowReportPeriodOver(START.plus(Duration.ofDays(7)))).isTrue();
    }

    @Test
    void 노쇼로_확정하면_상태가_NO_SHOW가_되고_예정_경기가_아니다() {
        var game = newGame();

        game.markNoShow();

        assertThat(game.getStatus()).isEqualTo(com.kickoff.game.domain.GameStatus.NO_SHOW);
        assertThat(game.isCancelable(START.minusSeconds(1))).isFalse();
        assertThat(game.isResultProposable(END)).isFalse();
    }
}
