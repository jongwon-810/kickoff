package com.kickoff.performance;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.game.repository.GameRepository;
import com.kickoff.game.service.GameScope;
import com.kickoff.game.service.GameService;
import com.kickoff.notification.service.NotificationJobs;
import com.kickoff.notification.service.NotificationService;
import com.kickoff.post.domain.PostSort;
import com.kickoff.post.repository.PostSearch;
import com.kickoff.post.service.PostService;
import com.kickoff.request.service.RequestService;
import com.kickoff.review.repository.ReviewRepository;
import com.kickoff.support.TestcontainersConfig;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.repository.TeamSearch;
import com.kickoff.team.service.TeamBrowseService;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.function.LongSupplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Tag;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.EncodedResource;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ScriptUtils;

/**
 * 데이터가 많을 때 목록 화면과 주기 작업의 시간을 잰다(더미는 performance/list-dummies.sql). 서비스 메서드를 그대로
 * 불러 쿼리와 엔티티 변환을 함께 잰다. 시간은 기계마다 달라 단언하지 않고 출력만 한다. 단언하는 것은 결과가
 * 비어 있지 않은 것과 개수 쿼리가 맞는 것이다. {@code gradlew performanceTest}로 돌린다.
 */
@Tag("performance")
@SpringBootTest
@Import(TestcontainersConfig.class)
class ListPerformanceTest {

    /** 경기가 많은 팀과 그 팀장(더미 스크립트 참고). */
    private static final long TEAM = 1;
    private static final long LEADER = 1;
    private static final List<String> TABLES = List.of("notification", "review", "game", "match_request", "match_post",
            "team_member", "team", "stadium", "member");

    @Autowired
    JdbcTemplate jdbc;
    @Autowired
    PostService posts;
    @Autowired
    TeamBrowseService teams;
    @Autowired
    GameService games;
    @Autowired
    RequestService requests;
    @Autowired
    NotificationService notifications;
    @Autowired
    GameRepository gameRepository;
    @Autowired
    ReviewRepository reviewRepository;

    private final List<String> report = new ArrayList<>();

    @BeforeEach
    @AfterEach
    void 데이터를_지운다() {
        jdbc.execute((ConnectionCallback<Void>) connection -> {
            try (var statement = connection.createStatement()) {
                statement.execute("SET FOREIGN_KEY_CHECKS = 0");
                for (var table : TABLES) {
                    statement.execute("TRUNCATE TABLE " + table);
                }
                statement.execute("SET FOREIGN_KEY_CHECKS = 1");
            }
            return null;
        });
    }

    @Test
    void 목록과_주기_작업을_잰다() {
        jdbc.execute((ConnectionCallback<Void>) connection -> {
            ScriptUtils.executeSqlScript(connection,
                    new EncodedResource(new ClassPathResource("performance/list-dummies.sql"), "UTF-8"));
            return null;
        });

        long open = measure("모집글 시간순(기본)", () -> posts(null, null, PostSort.TIME));
        long inRegion = measure("모집글 시간순, 지역", () -> posts("서울 중구", null, PostSort.TIME));
        long beginner = measure("모집글 시간순, 실력", () -> posts(null, SkillLevel.BEGINNER, PostSort.TIME));
        long both = measure("모집글 시간순, 지역+실력", () -> posts("서울 중구", SkillLevel.BEGINNER, PostSort.TIME));
        measure("모집글 매너순", () -> posts(null, null, PostSort.MANNER));
        measure("모집글 거리순", () -> posts(null, null, PostSort.DISTANCE));
        measure("우리 팀 글", () -> posts.listForTeam(LEADER, TEAM, 0, 20).getTotalElements());
        measure("팀 목록", () -> teams(null, false));
        measure("팀 목록, 검색어", () -> teams("마포", false));
        measure("팀 목록, 모집 중", () -> teams(null, true));
        measure("팀 상세", () -> teams.profile(TEAM).recentGames().size());
        measure("예정 경기", () -> games.listForTeam(LEADER, TEAM, GameScope.ACTIVE, 0, 20).totalElements());
        measure("지난 경기", () -> games.listForTeam(LEADER, TEAM, GameScope.PAST, 0, 20).totalElements());
        measure("보낸 신청", () -> requests.listForTeam(LEADER, TEAM, 0, 20).getTotalElements());
        measure("받은 신청", () -> requests.listReceivedForTeam(LEADER, TEAM, 0, 20).getTotalElements());
        measure("알림", () -> notifications.list(LEADER, 0, 20).totalElements());
        measure("안읽은 알림 수", () -> notifications.unreadCount(LEADER));

        var now = Instant.now();
        var batch = PageRequest.of(0, 100);
        measure("(주기 작업) 경기 전날 후보", () -> gameRepository
                .findEveCandidateIds(now, NotificationJobs.eveWindowEnd(now), batch).size());
        measure("(주기 작업) 평가 마감 후보", () -> gameRepository
                .findReviewDueCandidateIds(now.minus(Duration.ofDays(3)), now.minus(Duration.ofDays(2)), batch).size());
        // 더미에는 노쇼 신고가 없다. 신고를 찾는 데 드는 시간만 본다.
        time("(주기 작업) 노쇼 확정 후보", () -> reviewRepository.findAutoNoShowGameIds(now, batch).size());

        System.out.println("\n[목록 측정] 중앙값(ms), 팀 1만·글 15만(모집 중 2만)·경기 10만·알림 20만");
        System.out.println("| 조회 | 시간 | 결과 수 |\n|---|---|---|");
        report.forEach(System.out::println);

        // 개수 쿼리는 조건에 따라 조인을 달리하므로, 조건을 모두 조인한 값과 같은지 본다.
        assertThat(open).isEqualTo(countWithJoins(""));
        assertThat(inRegion).isEqualTo(countWithJoins(" and s.region = '서울 중구'"));
        assertThat(beginner).isEqualTo(countWithJoins(" and t.skill_level = 'BEGINNER'"));
        assertThat(both).isEqualTo(countWithJoins(" and s.region = '서울 중구' and t.skill_level = 'BEGINNER'"));
    }

    private long posts(String region, SkillLevel skillLevel, PostSort sort) {
        return posts.search(new PostSearch(null, region, skillLevel, sort, 37.55, 126.97, null, 0, 20))
                .getTotalElements();
    }

    private long teams(String q, boolean openOnly) {
        return teams.search(new TeamSearch(q, null, null, openOnly, null, 0, 20)).getTotalElements();
    }

    /** 가장 이른 글도 측정 시작 1시간 뒤라 측정하는 동안 결과가 바뀌지 않는다. */
    private long countWithJoins(String condition) {
        return jdbc.queryForObject("select count(*) from match_post p join team t on t.id = p.host_team_id"
                + " join stadium s on s.id = p.stadium_id"
                + " where p.status = 'OPEN' and p.match_at > utc_timestamp(6)" + condition, Long.class);
    }

    private long measure(String name, LongSupplier call) {
        long result = time(name, call);
        assertThat(result).as(name).isPositive();
        return result;
    }

    /** 세 번 데운 뒤 9번 재어 중앙값(ms)을 적는다. */
    private long time(String name, LongSupplier call) {
        for (int i = 0; i < 3; i++) {
            call.getAsLong();
        }
        long result = 0;
        double[] millis = new double[9];
        for (int i = 0; i < millis.length; i++) {
            long start = System.nanoTime();
            result = call.getAsLong();
            millis[i] = (System.nanoTime() - start) / 1_000_000.0;
        }
        Arrays.sort(millis);
        report.add(String.format(Locale.ROOT, "| %s | %.1f | %,d |", name, millis[4], result));
        return result;
    }
}
