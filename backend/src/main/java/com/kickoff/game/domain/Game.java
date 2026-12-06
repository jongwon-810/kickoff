package com.kickoff.game.domain;

import com.kickoff.post.domain.MatchPost;
import com.kickoff.team.domain.Team;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 수락으로 확정된 경기. 홈은 모집한 팀, 원정은 신청한 팀이다. */
@Entity
public class Game {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "post_id", nullable = false, updatable = false)
    private MatchPost post;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "home_team_id", nullable = false, updatable = false)
    private Team homeTeam;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "away_team_id", nullable = false, updatable = false)
    private Team awayTeam;

    @Column(nullable = false, updatable = false)
    private Instant matchAt;

    /** 시작 시각 + 진행 시간. 겹침 검사는 [matchAt, endAt) 구간으로 한다. */
    @Column(nullable = false, updatable = false)
    private Instant endAt;

    // VARCHAR를 지정하지 않으면 Hibernate가 MySQL의 enum 타입을 기대해 스키마 확인에 실패한다.
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private GameStatus status;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Game() {
    }

    public Game(MatchPost post, Team awayTeam) {
        this.post = post;
        this.homeTeam = post.getHostTeam();
        this.awayTeam = awayTeam;
        this.matchAt = post.getMatchAt();
        this.endAt = post.endsAt();
        this.status = GameStatus.SCHEDULED;
        this.createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public MatchPost getPost() {
        return post;
    }

    public Team getHomeTeam() {
        return homeTeam;
    }

    public Team getAwayTeam() {
        return awayTeam;
    }

    public Instant getMatchAt() {
        return matchAt;
    }

    public Instant getEndAt() {
        return endAt;
    }

    public GameStatus getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
