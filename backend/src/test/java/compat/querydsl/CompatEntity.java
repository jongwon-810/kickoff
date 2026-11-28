package compat.querydsl;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import java.time.Instant;
import java.util.Date;

/**
 * QueryDSL 코드 생성과 시각 저장을 확인하는 테스트 전용 엔티티.
 * 다른 테스트의 스키마 검증에 걸리지 않도록 com.kickoff 밖에 둔다.
 */
@Entity
public class CompatEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    private Instant happenedAt;

    /** hibernate.jdbc.time_zone 설정이 실제로 작용하는지 확인하는 용도. 제품 코드에서는 Instant만 쓴다. */
    private Date legacyAt;

    protected CompatEntity() {
    }

    public CompatEntity(String name, Instant happenedAt) {
        this.name = name;
        this.happenedAt = happenedAt;
        this.legacyAt = Date.from(happenedAt);
    }

    public String getName() {
        return name;
    }
}
