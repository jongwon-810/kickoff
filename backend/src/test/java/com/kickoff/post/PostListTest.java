package com.kickoff.post;

import static org.assertj.core.api.Assertions.assertThat;

import com.jayway.jsonpath.JsonPath;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import jakarta.persistence.EntityManagerFactory;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 모집글 목록. 로그인 없이 열려 있고, 모집 중이면서 시작 전인 글만 나온다. */
class PostListTest extends PostTestSupport {

    static final ZoneId KST = ZoneId.of("Asia/Seoul");
    // 서울시청. 구장 찾기의 기본 기준과 같다.
    static final String ORIGIN = "lat=37.5663&lng=126.9779";

    @Autowired
    EntityManagerFactory entityManagerFactory;

    long leaderId;
    int seq;

    @BeforeEach
    void 팀장을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        seq = 0;
    }

    private MvcTestResult list(String query, Object... vars) {
        return mvc.get().uri("/api/v1/posts" + (query.isEmpty() ? "" : "?" + query), vars).exchange();
    }

    private Team team(String name, SkillLevel skillLevel) {
        return newTeam(leaderId, name, "서울 마포구", skillLevel, String.format("CODE%04d", ++seq));
    }

    private List<Integer> ids(MvcTestResult result) {
        try {
            return JsonPath.read(result.getResponse().getContentAsString(), "$.items[*].id");
        } catch (java.io.UnsupportedEncodingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static int idOf(MatchPost post) {
        return post.getId().intValue();
    }

    @Test
    void 기본은_시작_시각_오름차순이고_같으면_id_순이다() {
        var team = team("번개FC", SkillLevel.INTERMEDIATE);
        var stadium = newStadium();
        var late = newPost(team, stadium, inHours(72));
        var early = newPost(team, stadium, inHours(24));
        var sameTime = newPost(team, stadium, inHours(24));

        var result = list("");

        assertThat(result).hasStatusOk();
        assertThat(ids(result)).containsExactly(idOf(early), idOf(sameTime), idOf(late));
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
        assertThat(result).bodyJson().extractingPath("$.page").isEqualTo(0);
    }

    @Test
    void 마감_삭제_이미_지난_글은_빠진다() {
        var team = team("번개FC", SkillLevel.INTERMEDIATE);
        var stadium = newStadium();
        var open = newPost(team, stadium, inHours(24));
        var closed = newPost(team, stadium, inHours(25));
        jdbc.update("update match_post set status = 'CLOSED' where id = ?", closed.getId());
        var canceled = newPost(team, stadium, inHours(26));
        canceled.cancel();
        matchPosts.save(canceled);
        newPost(team, stadium, inHours(-1));

        assertThat(ids(list(""))).containsExactly(idOf(open));
    }

    @Test
    void 날짜는_한국_시간_하루로_거른다() {
        var team = team("번개FC", SkillLevel.INTERMEDIATE);
        var stadium = newStadium();
        var day = LocalDate.now(KST).plusDays(5);
        var beforeStart = newPost(team, stadium, day.atStartOfDay(KST).minusSeconds(1).toInstant());
        var atStart = newPost(team, stadium, day.atStartOfDay(KST).toInstant());
        var atEnd = newPost(team, stadium, day.plusDays(1).atStartOfDay(KST).minusSeconds(1).toInstant());
        var nextDay = newPost(team, stadium, day.plusDays(1).atStartOfDay(KST).toInstant());

        var result = list("date={date}", day.toString());

        assertThat(ids(result)).containsExactly(idOf(atStart), idOf(atEnd));
        assertThat(ids(list("date={date}", day.minusDays(1).toString()))).containsExactly(idOf(beforeStart));
        assertThat(ids(list("date={date}", day.plusDays(1).toString()))).containsExactly(idOf(nextDay));
    }

    @Test
    void 지역은_구장의_지역으로_거른다() {
        var team = team("번개FC", SkillLevel.INTERMEDIATE);
        var jung = newPost(team, newStadium("손기정체육공원", "서울 중구", 37.5555, 126.9666), inHours(24));
        newPost(team, newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368), inHours(25));

        assertThat(ids(list("region={region}", "서울 중구"))).containsExactly(idOf(jung));
    }

    @Test
    void 실력은_주최_팀의_실력으로_거른다() {
        var stadium = newStadium();
        newPost(team("초보FC", SkillLevel.BEGINNER), stadium, inHours(24));
        var advanced = newPost(team("고수FC", SkillLevel.ADVANCED), stadium, inHours(25));

        assertThat(ids(list("skillLevel=ADVANCED"))).containsExactly(idOf(advanced));
    }

    @Test
    void 제외한_팀의_글은_목록과_전체_개수에서_빠진다() {
        var stadium = newStadium();
        var mine = team("우리FC", SkillLevel.INTERMEDIATE);
        var mineToo = team("우리2FC", SkillLevel.INTERMEDIATE);
        var other = team("번개FC", SkillLevel.INTERMEDIATE);
        newPost(mine, stadium, inHours(10));
        newPost(mineToo, stadium, inHours(15));
        var others = newPost(other, stadium, inHours(20));

        var result = list("excludeTeamIds={a},{b}", mine.getId(), mineToo.getId());

        assertThat(ids(result)).containsExactly(idOf(others));
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(1);
        assertThat(ids(list("excludeTeamIds={a}", mine.getId()))).hasSize(2);
        assertThat(ids(list("excludeTeamIds="))).hasSize(3);
    }

    @Test
    void 매너_점수순은_평균이_높은_팀이_먼저이고_평가가_없는_팀은_맨_뒤다() {
        var stadium = newStadium();
        var none = team("신생FC", SkillLevel.BEGINNER);
        var good = team("좋은FC", SkillLevel.BEGINNER);
        var fine = team("무난FC", SkillLevel.BEGINNER);
        setReputation(good, 23, 5, 0, 0);
        setReputation(fine, 21, 5, 0, 0);
        // 평가 없는 팀의 글이 가장 일찍 열려도 맨 뒤에 가야 한다.
        var noneFirst = newPost(none, stadium, inHours(10));
        var fineSecond = newPost(fine, stadium, inHours(20));
        var goodThird = newPost(good, stadium, inHours(30));

        var result = list("sort=MANNER");

        assertThat(result).hasStatusOk();
        assertThat(ids(result)).containsExactly(idOf(goodThird), idOf(fineSecond), idOf(noneFirst));
    }

    @Test
    void 매너_점수가_같으면_시작_시각순이다() {
        var stadium = newStadium();
        var a = team("가FC", SkillLevel.BEGINNER);
        var b = team("나FC", SkillLevel.BEGINNER);
        setReputation(a, 8, 2, 0, 0);
        setReputation(b, 8, 2, 0, 0);
        var later = newPost(a, stadium, inHours(40));
        var sooner = newPost(b, stadium, inHours(20));

        assertThat(ids(list("sort=MANNER"))).containsExactly(idOf(sooner), idOf(later));
    }

    @Test
    void 평가가_모두_없어도_매너_점수순이_동작한다() {
        var stadium = newStadium();
        var a = newPost(team("가FC", SkillLevel.BEGINNER), stadium, inHours(30));
        var b = newPost(team("나FC", SkillLevel.BEGINNER), stadium, inHours(20));

        assertThat(ids(list("sort=MANNER"))).containsExactly(idOf(b), idOf(a));
    }

    @Test
    void 거리순은_기준에서_가까운_구장이_먼저이고_거리를_담는다() {
        var team = team("번개FC", SkillLevel.INTERMEDIATE);
        var near = newPost(team, newStadium("손기정체육공원", "서울 중구", 37.5555, 126.9666), inHours(48));
        var far = newPost(team, newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368), inHours(10));

        var result = list("sort=DISTANCE&" + ORIGIN);

        assertThat(result).hasStatusOk();
        assertThat(ids(result)).containsExactly(idOf(near), idOf(far));
        assertThat(result).bodyJson().extractingPath("$.items[0].distanceMeters").asNumber()
                .satisfies(meters -> assertThat(meters.longValue()).isBetween(1_000L, 2_000L));
        assertThat(result).bodyJson().extractingPath("$.items[1].distanceMeters").asNumber()
                .satisfies(meters -> assertThat(meters.longValue()).isGreaterThan(2_000L));
    }

    @Test
    void 기준_좌표를_보내면_시간순에서도_거리를_담는다() {
        var team = team("번개FC", SkillLevel.INTERMEDIATE);
        newPost(team, newStadium(), inHours(24));

        assertThat(list(ORIGIN)).bodyJson().extractingPath("$.items[0].distanceMeters").isNotNull();
    }

    @Test
    void 기준_좌표가_없으면_거리가_없다() {
        newPost(team("번개FC", SkillLevel.INTERMEDIATE), newStadium(), inHours(24));

        assertThat(list("")).bodyJson().doesNotHavePath("$.items[0].distanceMeters");
    }

    @ParameterizedTest
    @ValueSource(strings = {"sort=DISTANCE", "lat=37.5663", "lng=126.9779", "date=2026-13-40", "date=abc", "sort=NEAR",
            "skillLevel=EXPERT", "page=-1", "size=0", "size=51", "lat=100&lng=126.9779", "lat=37.5663&lng=200",
            "excludeTeamIds=abc"})
    void 올바르지_않은_조건은_400이다(String query) {
        assertThat(list(query)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 목록에는_관리_가능_여부가_없다() {
        newPost(team("번개FC", SkillLevel.INTERMEDIATE), newStadium(), inHours(24));

        assertThat(list("")).bodyJson().doesNotHavePath("$.items[0].canManage");
    }

    @Test
    void 페이지로_나누어_돌려준다() {
        var team = team("번개FC", SkillLevel.INTERMEDIATE);
        var stadium = newStadium();
        var first = newPost(team, stadium, inHours(10));
        var second = newPost(team, stadium, inHours(20));
        var third = newPost(team, stadium, inHours(30));

        var page0 = list("size=2");
        var page1 = list("size=2&page=1");

        assertThat(ids(page0)).containsExactly(idOf(first), idOf(second));
        assertThat(ids(page1)).containsExactly(idOf(third));
        assertThat(page1).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
        assertThat(page1).bodyJson().extractingPath("$.size").isEqualTo(2);
    }

    @Test
    void 글이_늘어도_조회_횟수는_늘지_않는다() {
        postsWithOwnTeamAndStadium(3);
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);

        statistics.clear();
        assertThat(list("sort=MANNER")).hasStatusOk();
        long withThree = statistics.getPrepareStatementCount();

        postsWithOwnTeamAndStadium(27);
        statistics.clear();
        assertThat(list("sort=MANNER")).hasStatusOk();
        long withThirty = statistics.getPrepareStatementCount();

        assertThat(withThirty).isEqualTo(withThree);
    }

    private void postsWithOwnTeamAndStadium(int count) {
        for (int i = 0; i < count; i++) {
            var n = ++seq;
            Team team = team("팀" + n, SkillLevel.INTERMEDIATE);
            Stadium stadium = newStadium("구장" + n, "서울 중구", 37.55 + n * 0.0001, 126.97);
            newPost(team, stadium, inHours(10 + n));
        }
    }
}
