package com.kickoff.post;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.request.domain.MatchRequest;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 모집글 상세. 로그인 없이 볼 수 있고, 로그인했으면 관리할 수 있는지가 함께 온다. */
class PostDetailTest extends PostTestSupport {

    long leaderId;
    long managerId;
    long memberId;
    long outsiderId;
    Team team;
    String uri;
    com.kickoff.post.domain.MatchPost post;

    @BeforeEach
    void 글을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        managerId = signup("lee@example.com", "이운영", "01099998888");
        memberId = signup("choi@example.com", "최멤버", "01077776666");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        team = newTeam(leaderId, "번개FC", "서울 마포구", SkillLevel.ADVANCED, "ABCD2345");
        addMember(team, managerId, TeamRole.MANAGER);
        addMember(team, memberId, TeamRole.MEMBER);
        post = newPost(team, newStadium(), inHours(48));
        uri = "/api/v1/posts/" + post.getId();
    }

    @Test
    void 로그인하지_않아도_보이고_관리할_수_없다고_나온다() {
        var result = call(HttpMethod.GET, uri, null, null);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("OPEN");
        assertThat(result).bodyJson().extractingPath("$.host.name").isEqualTo("번개FC");
        assertThat(result).bodyJson().extractingPath("$.host.region").isEqualTo("서울 마포구");
        assertThat(result).bodyJson().extractingPath("$.host.skillLevel").isEqualTo("ADVANCED");
        assertThat(result).bodyJson().extractingPath("$.stadium.name").isEqualTo("손기정체육공원");
        assertThat(result).bodyJson().extractingPath("$.stadium.latitude").isEqualTo(37.5555);
        assertThat(result).bodyJson().extractingPath("$.canManage").isEqualTo(false);
    }

    @Test
    void 받은_신청_수가_누구에게나_보이고_취소한_신청은_세지_않는다() {
        var guestA = newTeam(signup("a@example.com", "가감독", "01011110001"), "FC 가", "서울 중구",
                SkillLevel.BEGINNER, "AAAA2345");
        var guestB = newTeam(signup("b@example.com", "나감독", "01011110002"), "FC 나", "서울 중구",
                SkillLevel.BEGINNER, "BBBB2345");
        assertThat(call(HttpMethod.GET, uri, null, null)).bodyJson().extractingPath("$.requestCount").isEqualTo(0);

        matchRequests.save(new MatchRequest(post, guestA, null));
        var canceled = matchRequests.save(new MatchRequest(post, guestB, null));
        canceled.cancel();
        matchRequests.save(canceled);

        assertThat(call(HttpMethod.GET, uri, null, null)).bodyJson().extractingPath("$.requestCount").isEqualTo(1);
        assertThat(call(HttpMethod.GET, uri, leaderId, null)).bodyJson().extractingPath("$.requestCount")
                .isEqualTo(1);
    }

    @Test
    void 팀장과_운영진은_관리할_수_있다고_나온다() {
        assertThat(call(HttpMethod.GET, uri, leaderId, null)).bodyJson().extractingPath("$.canManage").isEqualTo(true);
        assertThat(call(HttpMethod.GET, uri, managerId, null)).bodyJson().extractingPath("$.canManage")
                .isEqualTo(true);
    }

    @Test
    void 일반_멤버와_다른_팀_사람은_관리할_수_없다고_나온다() {
        assertThat(call(HttpMethod.GET, uri, memberId, null)).bodyJson().extractingPath("$.canManage")
                .isEqualTo(false);
        assertThat(call(HttpMethod.GET, uri, outsiderId, null)).bodyJson().extractingPath("$.canManage")
                .isEqualTo(false);
    }

    @Test
    void 응답에_전화번호와_초대_코드가_없다() throws Exception {
        var body = call(HttpMethod.GET, uri, leaderId, null).getResponse().getContentAsString();

        assertThat(body).doesNotContain("01012345678").doesNotContain("ABCD2345").doesNotContainIgnoringCase("phone")
                .doesNotContainIgnoringCase("inviteCode");
    }

    @Test
    void 평가가_없는_팀은_매너_점수가_null이고_횟수는_0이다() {
        var result = call(HttpMethod.GET, uri, null, null);

        assertThat(result).bodyJson().extractingPath("$.host.mannerScore").isNull();
        assertThat(result).bodyJson().extractingPath("$.host.reviewCount").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.host.noShowCount").isEqualTo(0);
        assertThat(result).bodyJson().extractingPath("$.host.lateCancelCount").isEqualTo(0);
    }

    @Test
    void 매너_점수는_합계를_건수로_나눈_평균이다() {
        setReputation(team, 9, 2, 1, 3);

        var result = call(HttpMethod.GET, uri, null, null);

        assertThat(result).bodyJson().extractingPath("$.host.mannerScore").isEqualTo(4.5);
        assertThat(result).bodyJson().extractingPath("$.host.reviewCount").isEqualTo(2);
        assertThat(result).bodyJson().extractingPath("$.host.lateCancelCount").isEqualTo(1);
        assertThat(result).bodyJson().extractingPath("$.host.noShowCount").isEqualTo(3);
    }

    @Test
    void 매너_점수_평균은_소수_둘째_자리에서_반올림한다() {
        setReputation(team, 14, 3, 0, 0);

        assertThat(call(HttpMethod.GET, uri, null, null)).bodyJson().extractingPath("$.host.mannerScore")
                .isEqualTo(4.67);
    }

    @Test
    void 삭제된_글도_열리고_상태가_나온다() {
        var post = matchPosts.findAll().get(0);
        post.cancel();
        matchPosts.save(post);

        var result = call(HttpMethod.GET, uri, null, null);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("CANCELED");
    }

    @Test
    void 없는_글은_404이다() {
        assertThat(call(HttpMethod.GET, "/api/v1/posts/999999", null, null)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 번호가_숫자가_아니면_400이다() {
        assertThat(call(HttpMethod.GET, "/api/v1/posts/abc", null, null)).hasStatus(HttpStatus.BAD_REQUEST);
    }
}
