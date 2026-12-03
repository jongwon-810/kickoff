package com.kickoff.stadium.domain;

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

/**
 * 구장. 위치는 위도·경도만 저장한다. 공간 인덱스를 거는 {@code location} 컬럼은
 * DB가 이 두 값으로 만들므로(V3) 엔티티에 필드를 두지 않는다.
 */
@Entity
public class Stadium {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(nullable = false, length = 100)
    private String address;

    /** "서울 송파구" 형식. */
    @Column(nullable = false, length = 20)
    private String region;

    @Column(nullable = false)
    private double latitude;

    @Column(nullable = false)
    private double longitude;

    // VARCHAR를 지정하지 않으면 Hibernate가 MySQL의 enum 타입을 기대해 스키마 확인에 실패한다.
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private Surface surface;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private StadiumSource source;

    /** 공공 데이터를 다시 넣을 때 같은 구장을 알아보는 값. 사설 구장은 null이다. */
    @Column(length = 64, unique = true)
    private String externalKey;

    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    protected Stadium() {
    }

    public Stadium(String name, String address, String region, double latitude, double longitude,
            Surface surface, StadiumSource source, String externalKey) {
        this.name = name;
        this.address = address;
        this.region = region;
        this.latitude = latitude;
        this.longitude = longitude;
        this.surface = surface;
        this.source = source;
        this.externalKey = externalKey;
        this.createdAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public String getAddress() {
        return address;
    }

    public String getRegion() {
        return region;
    }

    public double getLatitude() {
        return latitude;
    }

    public double getLongitude() {
        return longitude;
    }

    public Surface getSurface() {
        return surface;
    }

    public StadiumSource getSource() {
        return source;
    }
}
