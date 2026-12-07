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
import java.time.Duration;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** 수락으로 확정된 경기. 홈은 모집한 팀, 원정은 신청한 팀이다. */
@Entity
public class Game {

    /** 경기가 끝난 시각부터 이 기간 동안 평가를 남길 수 있다(서비스 설계 5.5). */
    public static final Duration REVIEW_PERIOD = Duration.ofDays(3);

    /** 시작 시각부터 이 기간 동안 노쇼를 신고할 수 있다(서비스 설계 5.5). */
    public static final Duration NO_SHOW_REPORT_PERIOD = Duration.ofDays(7);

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

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private ResultStatus resultStatus;

    /** 마지막으로 제안된 스코어. 이의가 나도 남겨 둔다. */
    private Integer homeScore;

    private Integer awayScore;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "result_proposed_by")
    private Team resultProposedBy;

    /** 72시간 자동 확정의 기준이 되는 마지막 제안 시각. */
    private Instant resultProposedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "canceled_by_team_id")
    private Team canceledBy;

    private Instant canceledAt;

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
        this.resultStatus = ResultStatus.NONE;
    }

    /** 시작 전의 예정 경기만 취소할 수 있다. 시작 시각 정각부터는 취소할 수 없다. */
    public boolean isCancelable(Instant now) {
        return status == GameStatus.SCHEDULED && now.isBefore(matchAt);
    }

    /** 종료 시각 이후의 예정 경기에서, 아직 제안이 없거나 이의가 난 때만 스코어를 낼 수 있다. */
    public boolean isResultProposable(Instant now) {
        return status == GameStatus.SCHEDULED && !now.isBefore(endAt)
                && (resultStatus == ResultStatus.NONE || resultStatus == ResultStatus.DISPUTED);
    }

    /** 종료 시각 정각부터 끝난 경기다. */
    public boolean hasEnded(Instant now) {
        return !now.isBefore(endAt);
    }

    /** 시작 시각 정각부터 시작한 경기다. */
    public boolean hasStarted(Instant now) {
        return !now.isBefore(matchAt);
    }

    /** 시작 후 7일이 되는 시각 정각부터 노쇼를 신고할 수 없다. */
    public boolean isNoShowReportPeriodOver(Instant now) {
        return !now.isBefore(matchAt.plus(NO_SHOW_REPORT_PERIOD));
    }

    /** 종료 후 3일이 되는 시각 정각부터 평가를 남길 수 없다. */
    public boolean isReviewPeriodOver(Instant now) {
        return !now.isBefore(endAt.plus(REVIEW_PERIOD));
    }

    /** 제안된 스코어가 있는 예정 경기만 확인하거나 이의를 낼 수 있다. */
    public boolean isResultConfirmable() {
        return status == GameStatus.SCHEDULED && resultStatus == ResultStatus.PROPOSED;
    }

    /** 취소한다. 취소한 팀과 시각을 남기고, 글과 신청은 건드리지 않는다. 호출 전에 isCancelable로 확인한다. */
    public void cancel(Team by, Instant now) {
        this.status = GameStatus.CANCELED;
        this.canceledBy = by;
        this.canceledAt = now;
    }

    /** 스코어를 제안한다(처음이든 이의 뒤의 재제안이든). 호출 전에 isResultProposable로 확인한다. */
    public void propose(Team by, int homeScore, int awayScore, Instant now) {
        this.resultStatus = ResultStatus.PROPOSED;
        this.homeScore = homeScore;
        this.awayScore = awayScore;
        this.resultProposedBy = by;
        this.resultProposedAt = now;
    }

    /** 제안된 스코어를 확정한다. 경기도 끝난 것으로 본다. */
    public void confirm() {
        this.resultStatus = ResultStatus.CONFIRMED;
        this.status = GameStatus.FINISHED;
    }

    /** 노쇼로 확정한다. 신고받은 팀의 횟수는 호출한 쪽이 올린다. 호출 전에 예정 경기인지 확인한다. */
    public void markNoShow() {
        this.status = GameStatus.NO_SHOW;
    }

    /** 제안된 스코어에 이의를 낸다. 점수는 남겨 "이의가 제기된 스코어"로 보여 준다. */
    public void dispute() {
        this.resultStatus = ResultStatus.DISPUTED;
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

    public ResultStatus getResultStatus() {
        return resultStatus;
    }

    public Integer getHomeScore() {
        return homeScore;
    }

    public Integer getAwayScore() {
        return awayScore;
    }

    public Team getResultProposedBy() {
        return resultProposedBy;
    }

    public Instant getResultProposedAt() {
        return resultProposedAt;
    }

    public Team getCanceledBy() {
        return canceledBy;
    }

    public Instant getCanceledAt() {
        return canceledAt;
    }
}
