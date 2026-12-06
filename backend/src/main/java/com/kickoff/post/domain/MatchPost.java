package com.kickoff.post.domain;

import com.kickoff.stadium.domain.Stadium;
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
import jakarta.persistence.Version;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 친선경기 상대를 구하는 글. 삭제해도 행은 남기고 상태만 바꾼다. */
@Entity
public class MatchPost {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "host_team_id", nullable = false, updatable = false)
    private Team hostTeam;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "stadium_id", nullable = false)
    private Stadium stadium;

    @Column(nullable = false)
    private Instant matchAt;

    @Column(nullable = false)
    private int durationMin;

    // VARCHAR를 지정하지 않으면 Hibernate가 MySQL의 enum 타입을 기대해 스키마 확인에 실패한다.
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private PostFormat format;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private FeePolicy feePolicy;

    @Column(length = 200)
    private String note;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private PostStatus status;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    /** 낙관적 락. 같은 글을 읽은 두 요청이 모두 바꾸려 하면 늦은 쪽의 UPDATE가 실패한다. */
    @Version
    private long version;

    protected MatchPost() {
    }

    public MatchPost(Team hostTeam, Stadium stadium, Instant matchAt, int durationMin, FeePolicy feePolicy,
            String note) {
        this.hostTeam = hostTeam;
        this.stadium = stadium;
        this.matchAt = matchAt;
        this.durationMin = durationMin;
        this.format = PostFormat.ELEVEN;
        this.feePolicy = feePolicy;
        this.note = note;
        this.status = PostStatus.OPEN;
        this.createdAt = Instant.now();
    }

    /** 일시, 진행 시간, 구장, 비용 분담, 메모를 통째로 바꾼다. 주최 팀은 바꿀 수 없다. */
    public void edit(Stadium stadium, Instant matchAt, int durationMin, FeePolicy feePolicy, String note) {
        this.stadium = stadium;
        this.matchAt = matchAt;
        this.durationMin = durationMin;
        this.feePolicy = feePolicy;
        this.note = note;
    }

    /** 수락으로 마감한다. 경기가 생긴 글이다. */
    public void close() {
        this.status = PostStatus.CLOSED;
    }

    /** 시작 시각이 지날 때까지 수락되지 않아 모집을 마감한다. */
    public void expire() {
        this.status = PostStatus.EXPIRED;
    }

    /** 경기가 끝나는 시각(시작 + 진행 시간). 겹침 검사는 [시작, 종료) 구간으로 한다. */
    public Instant endsAt() {
        return matchAt.plusSeconds(durationMin * 60L);
    }

    /** 삭제. 행은 남기고 상태만 바꾼다. */
    public void cancel() {
        this.status = PostStatus.CANCELED;
    }

    public Long getId() {
        return id;
    }

    public Team getHostTeam() {
        return hostTeam;
    }

    public Stadium getStadium() {
        return stadium;
    }

    public Instant getMatchAt() {
        return matchAt;
    }

    public int getDurationMin() {
        return durationMin;
    }

    public PostFormat getFormat() {
        return format;
    }

    public FeePolicy getFeePolicy() {
        return feePolicy;
    }

    public String getNote() {
        return note;
    }

    public PostStatus getStatus() {
        return status;
    }
}
