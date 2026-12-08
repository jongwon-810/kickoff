package com.kickoff.team.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.DayOfWeek;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.function.Function;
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

    @Column(length = 80)
    private String intro;

    /** 11인 포메이션을 쉼표로 이은 값. 먼저 오는 것이 대표다. 없으면 null. */
    @Column(length = 30)
    private String formationsEleven;

    @Column(length = 30)
    private String formationsSix;

    /** 주로 뛰는 요일(DayOfWeek 이름)을 쉼표로 이은 값. */
    @Column(length = 70)
    private String playDays;

    /** 주로 뛰는 시간대(PlayTime 이름)를 쉼표로 이은 값. */
    @Column(length = 40)
    private String playTimes;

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

    /**
     * 소개와 프로필을 바꾼다. null인 항목은 바꾸지 않고, 빈 목록이나 빈 소개는 비운다.
     * 값이 올바른지는 요청에서 이미 확인했다.
     */
    public void changeProfile(String intro, List<String> formationsEleven, List<String> formationsSix,
            List<DayOfWeek> playDays, List<PlayTime> playTimes) {
        if (intro != null) {
            this.intro = intro.isBlank() ? null : intro.strip();
        }
        if (formationsEleven != null) {
            this.formationsEleven = join(formationsEleven, Function.identity());
        }
        if (formationsSix != null) {
            this.formationsSix = join(formationsSix, Function.identity());
        }
        if (playDays != null) {
            this.playDays = join(playDays, DayOfWeek::name);
        }
        if (playTimes != null) {
            this.playTimes = join(playTimes, PlayTime::name);
        }
    }

    private static <T> String join(List<T> values, Function<T, String> name) {
        return values.isEmpty() ? null : String.join(",", values.stream().map(name).toList());
    }

    private static <T> List<T> split(String joined, Function<String, T> parse) {
        return joined == null ? List.of() : Arrays.stream(joined.split(",")).map(parse).toList();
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

    public String getIntro() {
        return intro;
    }

    public List<String> formationsEleven() {
        return split(formationsEleven, Function.identity());
    }

    public List<String> formationsSix() {
        return split(formationsSix, Function.identity());
    }

    public List<DayOfWeek> playDays() {
        return split(playDays, DayOfWeek::valueOf);
    }

    public List<PlayTime> playTimes() {
        return split(playTimes, PlayTime::valueOf);
    }

    /** 목록에 보여 줄 대표 포메이션. 11인을 먼저 보고, 없으면 6인. 정하지 않았으면 null. */
    public String mainFormation() {
        var eleven = formationsEleven();
        if (!eleven.isEmpty()) {
            return eleven.get(0);
        }
        var six = formationsSix();
        return six.isEmpty() ? null : six.get(0);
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
