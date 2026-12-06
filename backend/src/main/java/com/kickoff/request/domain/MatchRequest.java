package com.kickoff.request.domain;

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

/**
 * 모집글에 대한 한 팀의 신청. 글과 팀의 조합마다 한 행이고, 취소한 신청은 같은 행을 되살려 다시 낸다.
 * 전이 메서드는 상태를 검사하지 않는다. 검사는 글을 잠근 뒤 서비스가 한다.
 */
@Entity
public class MatchRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "post_id", nullable = false, updatable = false)
    private MatchPost post;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "applicant_team_id", nullable = false, updatable = false)
    private Team applicantTeam;

    @Column(length = 200)
    private String message;

    // VARCHAR를 지정하지 않으면 Hibernate가 MySQL의 enum 타입을 기대해 스키마 확인에 실패한다.
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private RequestStatus status;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected MatchRequest() {
    }

    public MatchRequest(MatchPost post, Team applicantTeam, String message) {
        this.post = post;
        this.applicantTeam = applicantTeam;
        this.message = message;
        this.status = RequestStatus.PENDING;
        this.createdAt = Instant.now();
    }

    /** 신청 팀이 취소한다. */
    public void cancel() {
        this.status = RequestStatus.CANCELED;
    }

    /** 주최 팀장이 거절한다. */
    public void reject() {
        this.status = RequestStatus.REJECTED;
    }

    /** 주최 팀장이 수락한다. 같은 글의 나머지 신청을 거절하고 경기를 만드는 일은 서비스가 한다. */
    public void accept() {
        this.status = RequestStatus.ACCEPTED;
    }

    /** 취소한 신청을 다시 낸다. 메시지는 새로 받는다. */
    public void reapply(String message) {
        this.status = RequestStatus.PENDING;
        this.message = message;
    }

    public Long getId() {
        return id;
    }

    public MatchPost getPost() {
        return post;
    }

    public Team getApplicantTeam() {
        return applicantTeam;
    }

    public String getMessage() {
        return message;
    }

    public RequestStatus getStatus() {
        return status;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
