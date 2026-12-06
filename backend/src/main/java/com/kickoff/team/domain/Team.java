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

    public static final String UNKNOWN_NAME = "알 수 없음";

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

    /** 경기를 한 팀을 삭제하면 행을 남기고 가린다. 가린 시각이고, 가리지 않은 팀은 null이다. */
    @Column
    private Instant deletedAt;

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

    /**
     * 팀 삭제 때 경기 기록이 남아 있어 행을 지울 수 없을 때 팀을 가린다. 이름을 "알 수 없음"으로 덮고,
     * 초대 코드를 쓸 수 없는 값으로 바꾸고, 가린 시각을 둔다. 지역·실력·평판은 남긴다.
     * 초대 코드는 id로 만들어 유니크 제약에 걸리지 않고, 초대 코드 문자에 '#'이 없어 가입에 쓸 수 없다.
     * (CHAR(8)이라 id가 7자리를 넘으면 코드 형식을 바꿔야 한다.)
     */
    public void anonymize() {
        this.name = UNKNOWN_NAME;
        this.inviteCode = String.format("#%07d", id);
        this.deletedAt = Instant.now();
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

    /** 매너 점수 평균을 소수 둘째 자리까지 반올림한 값. 평가가 없으면 null. */
    public Double mannerScoreAverage() {
        return reviewCount == 0 ? null : Math.round(mannerScoreSum * 100.0 / reviewCount) / 100.0;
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

    public Instant getDeletedAt() {
        return deletedAt;
    }
}
