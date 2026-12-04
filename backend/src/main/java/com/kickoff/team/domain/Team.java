package com.kickoff.team.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
public class Team {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 20)
    private String name;

    /** "서울 마포구" 형식. */
    @Column(nullable = false, length = 20)
    private String region;

    // VARCHAR를 지정하지 않으면 Hibernate가 MySQL의 enum 타입을 기대해 스키마 확인에 실패한다.
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private SkillLevel skillLevel;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private SportType sportType;

    @JdbcTypeCode(SqlTypes.CHAR)
    @Column(nullable = false, unique = true, length = 8)
    private String inviteCode;

    // 상대 팀을 고를 때 보는 신뢰 지표. 평가·노쇼 기능(PR 11)이 채우기 전에는 모두 0이다.
    @Column(nullable = false)
    private int mannerScoreSum;

    @Column(nullable = false)
    private int reviewCount;

    @Column(nullable = false)
    private int lateCancelCount;

    @Column(nullable = false)
    private int noShowCount;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Team() {
    }

    public Team(String name, String region, SkillLevel skillLevel, String inviteCode) {
        this.name = name;
        this.region = region;
        this.skillLevel = skillLevel;
        this.sportType = SportType.SOCCER;
        this.inviteCode = inviteCode;
        this.createdAt = Instant.now();
    }

    /** null인 항목은 바꾸지 않는다. */
    public void changeInfo(String name, String region, SkillLevel skillLevel) {
        if (name != null) {
            this.name = name;
        }
        if (region != null) {
            this.region = region;
        }
        if (skillLevel != null) {
            this.skillLevel = skillLevel;
        }
    }

    public void changeInviteCode(String inviteCode) {
        this.inviteCode = inviteCode;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getRegion() {
        return region;
    }

    public SkillLevel getSkillLevel() {
        return skillLevel;
    }

    public String getInviteCode() {
        return inviteCode;
    }

    public int getMannerScoreSum() {
        return mannerScoreSum;
    }

    public int getReviewCount() {
        return reviewCount;
    }

    public int getLateCancelCount() {
        return lateCancelCount;
    }

    public int getNoShowCount() {
        return noShowCount;
    }
}
