package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.domain.GameStatus;
import com.kickoff.review.domain.Review;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.support.TransactionTemplate;

/** 노쇼 신고의 저장 구조, 자동 확정 대상 조회, 노쇼 횟수의 원자적 갱신. */
class NoShowRepositoryTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant REPORTED = START.plus(Duration.ofMinutes(30));
    static final Instant THRESHOLD = REPORTED; // 신고 시각이 threshold 이하인 것만 대상

    private Review report(com.kickoff.game.domain.Game game, Instant at) {
        return reviews.save(Review.noShowReport(game, home.getId(), away.getId(), at));
    }

    private List<Long> targets(Instant threshold) {
        return reviews.findAutoNoShowGameIds(threshold, PageRequest.of(0, 10));
    }

    @Test
    void 신고를_저장하면_노쇼이고_점수가_없고_반박_전이다() {
        var game = game(START);

        var saved = report(game, REPORTED);

        var found = reviews.findFirstByGameIdAndNoShowTrue(game.getId()).orElseThrow();
        assertThat(found.getId()).isEqualTo(saved.getId());
        assertThat(found.isNoShow()).isTrue();
        assertThat(found.getMannerScore()).isNull();
        assertThat(found.getWriterTeamId()).isEqualTo(home.getId());
        assertThat(found.getTargetTeamId()).isEqualTo(away.getId());
        assertThat(found.getDisputedAt()).isNull();
        assertThat(found.isPending()).isTrue();
        assertThat(found.disputeDeadline()).isEqualTo(REPORTED.plus(Duration.ofHours(72)));
    }

    @Test
    void 일반_평가는_노쇼_신고로_조회되지_않는다() {
        var game = game(START);
        reviews.save(new Review(game, home.getId(), away.getId(), 4, REPORTED));

        assertThat(reviews.findFirstByGameIdAndNoShowTrue(game.getId())).isEmpty();
    }

    @Test
    void 반박하면_반박_시각이_남고_대기가_아니다() {
        var game = game(START);
        var saved = report(game, REPORTED);

        saved.dispute(REPORTED.plusSeconds(60));
        reviews.saveAndFlush(saved);

        var found = reviews.findFirstByGameIdAndNoShowTrue(game.getId()).orElseThrow();
        assertThat(found.getDisputedAt()).isEqualTo(REPORTED.plusSeconds(60));
        assertThat(found.isPending()).isFalse();
    }

    @Test
    void 반박_기간은_신고_후_72시간_직전까지이고_정각부터_지났다() {
        var saved = Review.noShowReport(game(START), home.getId(), away.getId(), REPORTED);

        assertThat(saved.isDisputePeriodOver(REPORTED.plus(Duration.ofHours(72)).minusSeconds(1))).isFalse();
        assertThat(saved.isDisputePeriodOver(REPORTED.plus(Duration.ofHours(72)))).isTrue();
    }

    @Test
    void 자동_확정_대상은_반박이_없고_예정_경기이고_신고가_threshold_이전인_경기뿐이다() {
        var target = game(START);
        report(target, REPORTED);

        var disputed = game(START.plus(Duration.ofDays(1)));
        var disputedReport = report(disputed, REPORTED);
        disputedReport.dispute(REPORTED.plusSeconds(1));
        reviews.save(disputedReport);

        var canceled = game(START.plus(Duration.ofDays(2)));
        report(canceled, REPORTED);
        setGameStatus(canceled, GameStatus.CANCELED);

        var alreadyNoShow = game(START.plus(Duration.ofDays(3)));
        report(alreadyNoShow, REPORTED);
        setGameStatus(alreadyNoShow, GameStatus.NO_SHOW);

        var tooRecent = game(START.plus(Duration.ofDays(4)));
        report(tooRecent, REPORTED.plusSeconds(1));

        var plainReview = game(START.plus(Duration.ofDays(5)));
        reviews.save(new Review(plainReview, home.getId(), away.getId(), 3, REPORTED));

        assertThat(targets(THRESHOLD)).containsExactly(target.getId());
    }

    @Test
    void 자동_확정_대상은_오래된_신고_순이고_건수를_제한한다() {
        var late = game(START);
        report(late, REPORTED.plusSeconds(120));
        var early = game(START.plus(Duration.ofDays(1)));
        report(early, REPORTED);

        assertThat(targets(REPORTED.plusSeconds(120))).containsExactly(early.getId(), late.getId());
        assertThat(reviews.findAutoNoShowGameIds(REPORTED.plusSeconds(120), PageRequest.of(0, 1)))
                .containsExactly(early.getId());
    }

    @Test
    void 노쇼_횟수_갱신은_DB에서_더하고_다른_값과_다른_팀은_건드리지_않는다() {
        setReputation(away, 9, 2, 1, 0);
        var tx = new TransactionTemplate(transactionManager);

        Integer first = tx.execute(status -> teams.incrementNoShowCount(away.getId()));
        Integer second = tx.execute(status -> teams.incrementNoShowCount(away.getId()));

        assertThat(List.of(first, second)).containsExactly(1, 1);
        assertThat(jdbc.queryForObject("select no_show_count from team where id = ?", Integer.class, away.getId()))
                .isEqualTo(2);
        assertThat(jdbc.queryForObject("select manner_score_sum from team where id = ?", Integer.class,
                away.getId())).isEqualTo(9);
        assertThat(jdbc.queryForObject("select review_count from team where id = ?", Integer.class, away.getId()))
                .isEqualTo(2);
        assertThat(jdbc.queryForObject("select no_show_count from team where id = ?", Integer.class, home.getId()))
                .isZero();
    }
}
