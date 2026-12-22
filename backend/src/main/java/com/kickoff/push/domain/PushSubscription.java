package com.kickoff.push.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;

/** 한 기기(브라우저)의 푸시 구독. endpoint가 기기를 가리킨다. */
@Entity
public class PushSubscription {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private long memberId;

    @Column(nullable = false, updatable = false, length = 500)
    private String endpoint;

    @Column(nullable = false, length = 100)
    private String p256dh;

    @Column(nullable = false, length = 30)
    private String auth;

    @Column(nullable = false)
    private Instant createdAt;

    protected PushSubscription() {
    }

    public PushSubscription(long memberId, String endpoint, String p256dh, String auth, Instant createdAt) {
        this.memberId = memberId;
        this.endpoint = endpoint;
        this.p256dh = p256dh;
        this.auth = auth;
        this.createdAt = createdAt;
    }

    /** 같은 기기에서 다시 저장했을 때: 지금 로그인한 회원과 새 키로 바꾼다. */
    public void renew(long memberId, String p256dh, String auth, Instant now) {
        this.memberId = memberId;
        this.p256dh = p256dh;
        this.auth = auth;
        this.createdAt = now;
    }

    public Long getId() {
        return id;
    }

    public long getMemberId() {
        return memberId;
    }

    public String getEndpoint() {
        return endpoint;
    }

    public String getP256dh() {
        return p256dh;
    }

    public String getAuth() {
        return auth;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
