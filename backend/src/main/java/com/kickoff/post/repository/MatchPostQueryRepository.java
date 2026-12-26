package com.kickoff.post.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Repository;

/**
 * 모집글 목록의 조건·정렬·페이지를 처리한다. 거리 정렬이 구장의 위치 컬럼(공간 함수)을 써야 해서 네이티브 SQL이고,
 * 여기서는 정렬된 id와 거리만 구한다. 엔티티는 호출한 쪽이 한 번에 읽는다(N+1을 피하기 위해서).
 */
@Repository
public class MatchPostQueryRepository {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    private static final String JOIN_TEAM = " join team t on t.id = p.host_team_id";
    private static final String JOIN_STADIUM = " join stadium s on s.id = p.stadium_id";
    private static final String WHERE = " where p.status = 'OPEN' and p.match_at > :now";

    /** 정렬된 글 id 한 줄. distanceMeters는 기준 좌표가 없으면 null이다. */
    public record Row(long id, Double distanceMeters) {
    }

    public record RowPage(List<Row> rows, long total) {
    }

    @PersistenceContext
    private EntityManager entityManager;

    public RowPage findPage(PostSearch search, Instant now) {
        var params = new HashMap<String, Object>();
        params.put("now", now);
        var where = new StringBuilder();
        if (search.date() != null) {
            where.append(" and p.match_at >= :dayStart and p.match_at < :dayEnd");
            params.put("dayStart", search.date().atStartOfDay(KST).toInstant());
            params.put("dayEnd", search.date().plusDays(1).atStartOfDay(KST).toInstant());
        }
        if (search.region() != null) {
            where.append(" and s.region = :region");
            params.put("region", search.region());
        }
        if (search.skillLevel() != null) {
            where.append(" and t.skill_level = :skillLevel");
            params.put("skillLevel", search.skillLevel().name());
        }
        if (!search.excludeTeamIds().isEmpty()) {
            where.append(" and p.host_team_id not in (:excludeTeamIds)");
            params.put("excludeTeamIds", search.excludeTeamIds());
        }

        // 글에는 팀과 구장이 반드시 있어(NOT NULL, FK) 조인해도 개수가 같다. 조건에 쓰는 테이블만 조인하면,
        // 조건이 없는 기본 목록은 인덱스(status, match_at)만 읽고 센다.
        var countFrom = " from match_post p" + (search.skillLevel() == null ? "" : JOIN_TEAM)
                + (search.region() == null ? "" : JOIN_STADIUM);
        long total = ((Number) query("select count(*)" + countFrom + WHERE + where, params).getSingleResult())
                .longValue();

        var distance = search.hasOrigin()
                ? "ST_Distance_Sphere(s.location, ST_SRID(POINT(:lng, :lat), 4326))"
                : "null";
        if (search.hasOrigin()) {
            params.put("lat", search.lat());
            params.put("lng", search.lng());
        }
        var sql = "select p.id, " + distance + " as distance from match_post p" + JOIN_TEAM + JOIN_STADIUM + WHERE + where
                + " order by " + orderBy(search) + " limit :limit offset :offset";
        params.put("limit", search.size());
        params.put("offset", (long) search.page() * search.size());

        var rows = new ArrayList<Row>();
        for (var raw : query(sql, params).getResultList()) {
            var columns = (Object[]) raw;
            rows.add(new Row(((Number) columns[0]).longValue(),
                    columns[1] == null ? null : ((Number) columns[1]).doubleValue()));
        }
        return new RowPage(rows, total);
    }

    /** 같은 값은 시작 시각, 그래도 같으면 id 순이라 페이지를 넘겨도 순서가 흔들리지 않는다. */
    private static String orderBy(PostSearch search) {
        return switch (search.sort()) {
            case TIME -> "p.match_at, p.id";
            case DISTANCE -> "distance, p.match_at, p.id";
            // 평가가 없는 팀(review_count = 0)은 0으로 나누지 않고 맨 뒤로 보낸다.
            case MANNER -> "(t.review_count = 0), t.manner_score_sum / nullif(t.review_count, 0) desc,"
                    + " p.match_at, p.id";
        };
    }

    private jakarta.persistence.Query query(String sql, Map<String, Object> params) {
        var query = entityManager.createNativeQuery(sql);
        // 쿼리에 없는 이름의 값은 넣지 않는다(count 쿼리에는 정렬용 값이 필요 없다).
        params.forEach((name, value) -> {
            if (sql.contains(":" + name)) {
                query.setParameter(name, value);
            }
        });
        return query;
    }
}
