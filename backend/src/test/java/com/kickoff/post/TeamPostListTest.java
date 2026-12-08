package com.kickoff.post;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.post.domain.MatchPost;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 팀의 글 목록(GET /teams/{teamId}/posts). 팀장·운영진이 우리 팀 글과 받은 신청 수를 모아 본다. */
class TeamPostListTest extends PostTestSupport {

    @Autowired
    EntityManagerFactory entityManagerFactory;

    long leaderId;
    long managerId;
    long memberId;
    long outsiderId;
    Team host;
    Team applicant;
    Stadium stadium;
    int seq;

    @BeforeEach
    void 팀을_준비한다() {
        leaderId = signup("jung@example.com", "정주최", "01044443333");
        managerId = signup("han@example.com", "한운영", "01022221111");
        memberId = signup("choi@example.com", "최멤버", "01077776666");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        host = newTeam(leaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "WXYZ2345");
        addMember(host, managerId, TeamRole.MANAGER);
        addMember(host, memberId, TeamRole.MEMBER);
        applicant = newTeam(outsiderId, "FC 신청", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        stadium = newStadium();
    }

    private MvcTestResult list(Long caller, Team team, String query) {
        return call(HttpMethod.GET, "/api/v1/teams/" + team.getId() + "/posts" + query, caller, null);
    }

    private MvcTestResult list(Long caller) {
        return list(caller, host, "");
    }

    private MatchPost closed(MatchPost post) {
        post.close();
        return matchPosts.save(post);
    }

    private MatchRequest request(MatchPost post, Team team) {
        return matchRequests.save(new MatchRequest(post, team, null));
    }

    private static int idOf(MatchPost post) {
        return post.getId().intValue();
    }

    @Test
    void 팀장과_운영진은_팀의_모집_중_글을_시작이_이른_순으로_본다() {
        var later = newPost(host, stadium, inHours(48));
        var sooner = newPost(host, stadium, inHours(24));

        for (var caller : new long[] {leaderId, managerId}) {
            var result = list(caller);

            assertThat(result).hasStatusOk();
            assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
            assertThat(result).bodyJson().extractingPath("$.items[0].id").isEqualTo(idOf(sooner));
            assertThat(result).bodyJson().extractingPath("$.items[1].id").isEqualTo(idOf(later));
            assertThat(result).bodyJson().extractingPath("$.items[0].status").isEqualTo("OPEN");
            assertThat(result).bodyJson().extractingPath("$.items[0].host.name").isEqualTo("FC 주최");
            assertThat(result).bodyJson().extractingPath("$.items[0].stadium.name").isEqualTo("손기정체육공원");
            assertThat(result).bodyText().doesNotContain("inviteCode").doesNotContain("01044443333");
        }
    }

    @Test
    void 마감된_글은_30일_안만_나오고_삭제와_만료_글은_나오지_않는다() {
        var open = newPost(host, stadium, inHours(24));
        var recentlyClosed = closed(newPost(host, stadium, inHours(-24 * 10)));
        closed(newPost(host, stadium, inHours(-24 * 31)));
        var canceled = newPost(host, stadium, inHours(30));
        canceled.cancel();
        matchPosts.save(canceled);
        var expired = newPost(host, stadium, inHours(-5));
        expired.expire();
        matchPosts.save(expired);

        var result = list(leaderId);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.items[0].id").isEqualTo(idOf(recentlyClosed));
        assertThat(result).bodyJson().extractingPath("$.items[0].status").isEqualTo("CLOSED");
        assertThat(result).bodyJson().extractingPath("$.items[1].id").isEqualTo(idOf(open));
    }

    @Test
    void 글마다_신청_수와_답하지_않은_신청_수가_붙고_취소한_신청은_세지_않는다() {
        var withRequests = newPost(host, stadium, inHours(24));
        var other = newTeam(signup("lee@example.com", "이감독", "01099998888"), "FC 셋째", "서울 중구",
                SkillLevel.BEGINNER, "EFGH2345");
        var third = newTeam(signup("kim@example.com", "김감독", "01011112222"), "FC 넷째", "서울 중구",
                SkillLevel.BEGINNER, "JKLM2345");
        request(withRequests, applicant);
        var rejected = request(withRequests, other);
        rejected.reject();
        matchRequests.save(rejected);
        var canceled = request(withRequests, third);
        canceled.cancel();
        matchRequests.save(canceled);
        var quiet = newPost(host, stadium, inHours(48));

        var result = list(leaderId);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.items[0].id").isEqualTo(idOf(withRequests));
        assertThat(result).bodyJson().extractingPath("$.items[0].requestCount").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.items[0].pendingCount").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.items[1].id").isEqualTo(idOf(quiet));
        assertThat(result).bodyJson().extractingPath("$.items[1].requestCount").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.items[1].pendingCount").isEqualTo(0);
    }

    @Test
    void 일반_멤버와_다른_팀과_로그인하지_않은_사용자는_볼_수_없다() {
        newPost(host, stadium, inHours(24));

        assertThat(list(memberId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(list(outsiderId)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(list(null)).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(call(HttpMethod.GET, "/api/v1/teams/999999/posts", leaderId, null)).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void 다른_팀의_글은_섞이지_않는다() {
        var mine = newPost(host, stadium, inHours(24));
        newPost(applicant, stadium, inHours(12));

        var result = list(leaderId);

        assertThat(result).bodyJson().extractingPath("$.totalElements").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.items[0].id").isEqualTo(idOf(mine));
        assertThat(list(outsiderId, applicant, "")).hasStatusOk();
    }

    @Test
    void 페이지로_나누어_돌려주고_잘못된_페이지_값은_거절한다() {
        newPost(host, stadium, inHours(10));
        var second = newPost(host, stadium, inHours(20));
        newPost(host, stadium, inHours(30));

        var page = list(leaderId, host, "?size=1&page=1");

        assertThat(page).hasStatusOk();
        assertThat(page).bodyJson().extractingPath("$.items[0].id").isEqualTo(idOf(second));
        assertThat(page).bodyJson().extractingPath("$.totalElements").isEqualTo(3);
        assertThat(list(leaderId, host, "?size=0")).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(list(leaderId, host, "?size=51")).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(list(leaderId, host, "?page=-1")).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 글이_늘어도_조회_횟수는_늘지_않는다() {
        postsWithRequests(1);
        var statistics = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        statistics.setStatisticsEnabled(true);

        statistics.clear();
        assertThat(list(leaderId)).hasStatusOk();
        long withOne = statistics.getPrepareStatementCount();

        postsWithRequests(5);
        statistics.clear();
        assertThat(list(leaderId)).hasStatusOk();
        long withSix = statistics.getPrepareStatementCount();

        assertThat(withSix).isEqualTo(withOne);
    }

    private void postsWithRequests(int count) {
        for (int i = 0; i < count; i++) {
            var post = newPost(host, stadium, inHours(10 + ++seq));
            request(post, applicant);
        }
    }
}
