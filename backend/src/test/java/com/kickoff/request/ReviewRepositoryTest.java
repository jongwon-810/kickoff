package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.review.domain.Review;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.support.TransactionTemplate;

/** 평가 저장 구조와 팀 합계의 원자적 갱신. */
class ReviewRepositoryTest extends GameTestBase {

    static final Instant START = Instant.parse("2026-12-10T00:00:00Z");
    static final Instant NOW = Instant.parse("2026-12-10T05:00:00Z");

    private int sum(com.kickoff.team.domain.Team team) {
        return jdbc.queryForObject("select manner_score_sum from team where id = ?", Integer.class, team.getId());
    }

    private int count(com.kickoff.team.domain.Team team) {
        return jdbc.queryForObject("select review_count from team where id = ?", Integer.class, team.getId());
    }

    @Test
    void 평가를_저장하면_점수와_팀이_남고_노쇼_정보는_비어_있다() {
        var game = game(START);

        reviews.save(new Review(game, home.getId(), away.getId(), 4, NOW));

        var saved = reviews.findByGameIdAndWriterTeamId(game.getId(), home.getId()).orElseThrow();
        assertThat(saved.getMannerScore()).isEqualTo(4);
        assertThat(saved.getWriterTeamId()).isEqualTo(home.getId());
        assertThat(saved.getTargetTeamId()).isEqualTo(away.getId());
        assertThat(saved.isNoShow()).isFalse();
        assertThat(saved.getDisputedAt()).isNull();
        assertThat(saved.getCreatedAt()).isEqualTo(NOW);
        assertThat(reviews.findByGameIdAndWriterTeamId(game.getId(), away.getId())).isEmpty();
    }

    @Test
    void 같은_경기에_같은_팀이_두_번_저장하면_unique_위반이다() {
        var game = game(START);
        reviews.saveAndFlush(new Review(game, home.getId(), away.getId(), 4, NOW));

        assertThatThrownBy(() -> reviews.saveAndFlush(new Review(game, home.getId(), away.getId(), 5, NOW)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void 합계_갱신은_DB에서_더하고_다른_팀은_건드리지_않는다() {
        // 변경 쿼리는 트랜잭션 안에서만 돈다(서비스가 열어 준다).
        var tx = new TransactionTemplate(transactionManager);
        Integer first = tx.execute(status -> teams.addReview(away.getId(), 4));
        Integer second = tx.execute(status -> teams.addReview(away.getId(), 5));
        assertThat(List.of(first, second)).containsExactly(1, 1);

        assertThat(sum(away)).isEqualTo(9);
        assertThat(count(away)).isEqualTo(2);
        assertThat(sum(home)).isZero();
        assertThat(count(home)).isZero();
    }
}
