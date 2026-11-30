package com.kickoff;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.support.TestcontainersConfig;
import com.querydsl.jpa.impl.JPAQueryFactory;
import compat.querydsl.CompatEntity;
import compat.querydsl.QCompatEntity;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.TimeZone;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Import;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(properties = "spring.jpa.hibernate.ddl-auto=create-drop")
@Import({TestcontainersConfig.class, QuerydslCompatTest.CompatEntityConfig.class})
@Transactional
class QuerydslCompatTest {

    @Autowired
    EntityManager em;

    @Test
    void QueryDSL로_조회한다() {
        em.persist(new CompatEntity("a", Instant.parse("2026-11-28T00:00:00Z")));

        var q = QCompatEntity.compatEntity;
        var found = new JPAQueryFactory(em).selectFrom(q).where(q.name.eq("a")).fetchOne();

        assertThat(found.getName()).isEqualTo("a");
    }

    /** Instant는 시간대 설정과 무관하게 Hibernate가 UTC로 저장한다. */
    @Test
    void Instant는_KST에서도_UTC로_저장한다() {
        persistAtUtcMidnight("b");

        assertThat(storedText("happened_at", "b")).startsWith("2026-11-28 00:00:00");
    }

    /** application.yml의 hibernate.jdbc.time_zone을 지우면 이 테스트가 실패한다. */
    @Test
    void 시간대_설정으로_Date도_UTC로_저장한다() {
        persistAtUtcMidnight("c");

        assertThat(storedText("legacy_at", "c")).startsWith("2026-11-28 00:00:00");
    }

    private void persistAtUtcMidnight(String name) {
        assertThat(TimeZone.getDefault().getID()).isEqualTo("Asia/Seoul");
        em.persist(new CompatEntity(name, Instant.parse("2026-11-28T00:00:00Z")));
        em.flush();
    }

    private String storedText(String column, String name) {
        return (String) em.createNativeQuery(
                        "select cast(" + column + " as char) from compat_entity where name = :name", String.class)
                .setParameter("name", name)
                .getSingleResult();
    }

    // @EntityScan은 기본 탐색을 대체하므로 제품 엔티티 패키지도 함께 적는다.
    @TestConfiguration(proxyBeanMethods = false)
    @EntityScan({"compat.querydsl", "com.kickoff"})
    static class CompatEntityConfig {
    }
}
