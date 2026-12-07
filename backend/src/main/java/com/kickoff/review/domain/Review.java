package com.kickoff.review.domain;

import com.kickoff.game.domain.Game;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.time.Duration;
import java.time.Instant;

/**
 * 경기 후 한 팀이 상대 팀에 남긴 평가. 팀은 id만 갖는다(V12 주석: 교착을 피하려고 FK가 없다).
 * 노쇼 신고(no_show = true, 점수 없음)도 같은 테이블의 한 행이고, 신고받은 팀의 반박은 disputed_at이다.
 */
@Entity
public class Review {

    /** 신고받은 팀이 반박할 수 있는 기간. 이 기간이 지나도록 반박이 없으면 노쇼로 확정된다(서비스 설계 5.5). */
    public static final Duration DISPUTE_PERIOD = Duration.ofHours(72);

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "game_id", nullable = false, updatable = false)
    private Game game;

    @Column(nullable = false, updatable = false)
    private long writerTeamId;

    @Column(nullable = false, updatable = false)
    private long targetTeamId;

    /** 1~5. 노쇼 신고에는 없다. */
    @Column(updatable = false)
    private Integer mannerScore;

    @Column(nullable = false)
    private boolean noShow;

    private Instant disputedAt;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Review() {
    }

    public Review(Game game, long writerTeamId, long targetTeamId, int mannerScore, Instant createdAt) {
        this.game = game;
        this.writerTeamId = writerTeamId;
        this.targetTeamId = targetTeamId;
        this.mannerScore = mannerScore;
        this.createdAt = createdAt;
    }

    /** 노쇼 신고. 점수는 없고, 신고한 팀은 이 경기에서 평가를 한 건 쓴 것으로 센다. */
    public static Review noShowReport(Game game, long writerTeamId, long targetTeamId, Instant now) {
        var review = new Review();
        review.game = game;
        review.writerTeamId = writerTeamId;
        review.targetTeamId = targetTeamId;
        review.noShow = true;
        review.createdAt = now;
        return review;
    }

    /** 신고받은 팀이 반박한다. 호출 전에 반박할 수 있는 상태인지 확인한다. */
    public void dispute(Instant now) {
        this.disputedAt = now;
    }

    /** 노쇼 신고이고 아직 반박이 없다. 경기가 예정 상태인지는 호출한 쪽이 확인한다. */
    public boolean isPending() {
        return noShow && disputedAt == null;
    }

    /** 이 시각 정각부터는 반박할 수 없다. */
    public Instant disputeDeadline() {
        return createdAt.plus(DISPUTE_PERIOD);
    }

    public boolean isDisputePeriodOver(Instant now) {
        return !now.isBefore(disputeDeadline());
    }

    public Long getId() {
        return id;
    }

    public Game getGame() {
        return game;
    }

    public long getWriterTeamId() {
        return writerTeamId;
    }

    public long getTargetTeamId() {
        return targetTeamId;
    }

    public Integer getMannerScore() {
        return mannerScore;
    }

    public boolean isNoShow() {
        return noShow;
    }

    public Instant getDisputedAt() {
        return disputedAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
