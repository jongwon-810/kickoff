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
import java.time.Instant;

/**
 * 경기 후 한 팀이 상대 팀에 남긴 평가. 팀은 id만 갖는다(V12 주석: 교착을 피하려고 FK가 없다).
 * 노쇼 신고(no_show, disputed_at)는 PR 11-2가 쓴다.
 */
@Entity
public class Review {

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
