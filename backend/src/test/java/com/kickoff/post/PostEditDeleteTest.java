package com.kickoff.post;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.post.domain.FeePolicy;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 모집글 수정과 삭제. 주최 팀의 팀장·운영진만, 모집 중인 글만 할 수 있다. */
class PostEditDeleteTest extends PostTestSupport {

    long leaderId;
    long managerId;
    long memberId;
    long outsiderId;
    Team team;
    Stadium stadium;
    MatchPost post;
    Instant matchAt;
    String uri;

    @BeforeEach
    void 글을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        managerId = signup("lee@example.com", "이운영", "01099998888");
        memberId = signup("choi@example.com", "최멤버", "01077776666");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        team = newTeam(leaderId, "ABCD2345");
        addMember(team, managerId, TeamRole.MANAGER);
        addMember(team, memberId, TeamRole.MEMBER);
        stadium = newStadium();
        matchAt = inHours(48);
        post = matchPosts.save(new MatchPost(team, stadium, matchAt, 120, FeePolicy.NEGOTIABLE, "처음 메모"));
        uri = "/api/v1/posts/" + post.getId();
    }

    private MatchPost saved() {
        return matchPosts.findById(post.getId()).orElseThrow();
    }

    private void markClosed() {
        jdbc.update("update match_post set status = 'CLOSED' where id = ?", post.getId());
    }

    // ---- 수정 ----

    @Test
    void 팀장이_수정하면_값이_바뀌고_본문에_돌아온다() {
        var other = newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368);
        var newTime = inHours(72);

        var result = call(HttpMethod.PATCH, uri, leaderId, """
                {"stadiumId":%d,"matchAt":"%s","durationMin":150,"feePolicy":"HOST","note":"바뀐 메모"}
                """.formatted(other.getId(), newTime));

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.stadium.name").isEqualTo("연희구장");
        assertThat(result).bodyJson().extractingPath("$.durationMin").isEqualTo(150);
        assertThat(result).bodyJson().extractingPath("$.canManage").isEqualTo(true);
        var after = saved();
        assertThat(after.getMatchAt()).isEqualTo(newTime);
        assertThat(after.getDurationMin()).isEqualTo(150);
        assertThat(after.getFeePolicy()).isEqualTo(FeePolicy.HOST);
        assertThat(after.getNote()).isEqualTo("바뀐 메모");
    }

    @Test
    void 보내지_않은_항목은_그대로다() {
        var result = call(HttpMethod.PATCH, uri, leaderId, "{\"feePolicy\":\"SPLIT\"}");

        assertThat(result).hasStatusOk();
        var after = saved();
        assertThat(after.getFeePolicy()).isEqualTo(FeePolicy.SPLIT);
        assertThat(after.getMatchAt()).isEqualTo(matchAt);
        assertThat(after.getDurationMin()).isEqualTo(120);
        assertThat(after.getNote()).isEqualTo("처음 메모");
        assertThat(after.getStadium().getId()).isEqualTo(stadium.getId());
    }

    @Test
    void 운영진도_수정할_수_있다() {
        assertThat(call(HttpMethod.PATCH, uri, managerId, "{\"durationMin\":90}")).hasStatusOk();
        assertThat(saved().getDurationMin()).isEqualTo(90);
    }

    @Test
    void 빈_메모를_보내면_메모가_지워진다() {
        assertThat(call(HttpMethod.PATCH, uri, leaderId, "{\"note\":\"  \"}")).hasStatusOk();
        assertThat(saved().getNote()).isNull();
    }

    @Test
    void 주최_팀은_바꿀_수_없다() {
        var other = newTeam(outsiderId, "별FC", "서울 중구", com.kickoff.team.domain.SkillLevel.BEGINNER, "WXYZ6789");

        var result = call(HttpMethod.PATCH, uri, leaderId, "{\"hostTeamId\":%d,\"durationMin\":90}".formatted(other.getId()));

        assertThat(result).hasStatusOk();
        assertThat(saved().getHostTeam().getId()).isEqualTo(team.getId());
    }

    @Test
    void 일시를_과거로_바꾸면_400이다() {
        assertThat(call(HttpMethod.PATCH, uri, leaderId, "{\"matchAt\":\"%s\"}".formatted(inHours(-1))))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(saved().getMatchAt()).isEqualTo(matchAt);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"durationMin\":45}", "{\"durationMin\":210}", "{\"feePolicy\":\"FREE\"}"})
    void 올바르지_않은_값은_400이다(String body) {
        assertThat(call(HttpMethod.PATCH, uri, leaderId, body)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 메모가_200자를_넘으면_400이다() {
        assertThat(call(HttpMethod.PATCH, uri, leaderId, "{\"note\":\"" + "가".repeat(201) + "\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 없는_구장으로_바꾸면_404이다() {
        assertThat(call(HttpMethod.PATCH, uri, leaderId, "{\"stadiumId\":%d}".formatted(stadium.getId() + 999)))
                .hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 이미_시작_시각이_지난_글은_일시를_다시_잡지_않으면_수정할_수_없다() {
        var started = newPost(team, stadium, inHours(-2));
        var startedUri = "/api/v1/posts/" + started.getId();

        assertThat(call(HttpMethod.PATCH, startedUri, leaderId, "{\"note\":\"뒤늦은 메모\"}"))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(call(HttpMethod.PATCH, startedUri, leaderId, "{\"matchAt\":\"%s\"}".formatted(inHours(24))))
                .hasStatusOk();
    }

    // ---- 삭제 ----

    @Test
    void 삭제하면_행은_남고_상태만_삭제됨이_된다() {
        var result = call(HttpMethod.DELETE, uri, leaderId, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(matchPosts.count()).isOne();
        assertThat(saved().getStatus()).isEqualTo(PostStatus.CANCELED);
        assertThat(mvc.get().uri("/api/v1/posts").exchange()).bodyJson().extractingPath("$.totalElements")
                .isEqualTo(0);
        assertThat(call(HttpMethod.GET, uri, null, null)).bodyJson().extractingPath("$.status")
                .isEqualTo("CANCELED");
    }

    @Test
    void 운영진도_삭제할_수_있다() {
        assertThat(call(HttpMethod.DELETE, uri, managerId, null)).hasStatus(HttpStatus.NO_CONTENT);
    }

    @Test
    void 이미_시작_시각이_지난_글도_삭제할_수_있다() {
        var started = newPost(team, stadium, inHours(-2));

        assertThat(call(HttpMethod.DELETE, "/api/v1/posts/" + started.getId(), leaderId, null))
                .hasStatus(HttpStatus.NO_CONTENT);
    }

    // ---- 권한과 상태 ----

    @ParameterizedTest
    @ValueSource(strings = {"PATCH", "DELETE"})
    void 일반_멤버와_다른_팀_사람은_403이다(String method) {
        var body = method.equals("PATCH") ? "{\"durationMin\":90}" : null;

        assertThat(call(HttpMethod.valueOf(method), uri, memberId, body)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(call(HttpMethod.valueOf(method), uri, outsiderId, body)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(saved().getStatus()).isEqualTo(PostStatus.OPEN);
        assertThat(saved().getDurationMin()).isEqualTo(120);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PATCH", "DELETE"})
    void 토큰이_없으면_401이다(String method) {
        var body = method.equals("PATCH") ? "{\"durationMin\":90}" : null;

        assertThat(call(HttpMethod.valueOf(method), uri, null, body)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PATCH", "DELETE"})
    void 마감된_글은_409이다(String method) {
        markClosed();
        var body = method.equals("PATCH") ? "{\"durationMin\":90}" : null;

        assertThat(call(HttpMethod.valueOf(method), uri, leaderId, body)).hasStatus(HttpStatus.CONFLICT);
        assertThat(call(HttpMethod.valueOf(method), uri, leaderId, body)).bodyJson().extractingPath("$.code")
                .isEqualTo("POST_NOT_OPEN");
    }

    @Test
    void 삭제한_글을_다시_삭제하거나_수정하면_409이다() {
        assertThat(call(HttpMethod.DELETE, uri, leaderId, null)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(call(HttpMethod.DELETE, uri, leaderId, null)).hasStatus(HttpStatus.CONFLICT);
        assertThat(call(HttpMethod.PATCH, uri, leaderId, "{\"durationMin\":90}")).hasStatus(HttpStatus.CONFLICT);
    }

    @Test
    void 마감된_글은_권한이_없는_사람에게는_403이다() {
        markClosed();

        assertThat(call(HttpMethod.DELETE, uri, memberId, null)).hasStatus(HttpStatus.FORBIDDEN);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PATCH", "DELETE"})
    void 없는_글은_404이다(String method) {
        var body = method.equals("PATCH") ? "{\"durationMin\":90}" : null;

        assertThat(call(HttpMethod.valueOf(method), "/api/v1/posts/999999", leaderId, body))
                .hasStatus(HttpStatus.NOT_FOUND);
    }

    // ---- 신청이 있을 때 ----

    int seq;

    /** 다른 팀이 이 글에 낸 신청을 만든다. */
    private MatchRequest requestFrom(RequestStatus status) {
        var n = ++seq;
        var applicantLeader = signup("applicant" + n + "@example.com", "신청장" + n,
                "0108000" + String.format("%04d", n));
        var applicant = newTeam(applicantLeader, "FC 신청" + n, "서울 강남구", SkillLevel.BEGINNER,
                "APLC" + String.format("%04d", n));
        var request = matchRequests.save(new MatchRequest(post, applicant, null));
        if (status != RequestStatus.PENDING) {
            jdbc.update("update match_request set status = ? where id = ?", status.name(), request.getId());
        }
        return request;
    }

    @Test
    void 대기_신청이_있으면_일시와_진행_시간과_구장은_바꿀_수_없다() {
        requestFrom(RequestStatus.PENDING);
        var other = newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368);
        var bodies = List.of(
                "{\"matchAt\":\"%s\"}".formatted(inHours(72)),
                "{\"durationMin\":90}",
                "{\"stadiumId\":%d}".formatted(other.getId()));

        for (var body : bodies) {
            var result = call(HttpMethod.PATCH, uri, leaderId, body);

            assertThat(result).hasStatus(HttpStatus.CONFLICT);
            assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("POST_HAS_PENDING_REQUESTS");
        }
        var after = saved();
        assertThat(after.getMatchAt()).isEqualTo(matchAt);
        assertThat(after.getDurationMin()).isEqualTo(120);
        assertThat(after.getStadium().getId()).isEqualTo(stadium.getId());
    }

    @Test
    void 대기_신청이_있어도_비용과_메모는_바꿀_수_있다() {
        requestFrom(RequestStatus.PENDING);

        var result = call(HttpMethod.PATCH, uri, leaderId, "{\"feePolicy\":\"HOST\",\"note\":\"바뀐 메모\"}");

        assertThat(result).hasStatusOk();
        assertThat(saved().getFeePolicy()).isEqualTo(FeePolicy.HOST);
        assertThat(saved().getNote()).isEqualTo("바뀐 메모");
    }

    /** 수정 화면은 바뀌지 않은 항목도 함께 보내므로, 값이 바뀔 때만 막아야 한다. */
    @Test
    void 대기_신청이_있어도_바뀌지_않은_값을_함께_보낸_전체_수정은_비용만_바뀌면_통과한다() {
        requestFrom(RequestStatus.PENDING);

        var result = call(HttpMethod.PATCH, uri, leaderId, """
                {"stadiumId":%d,"matchAt":"%s","durationMin":120,"feePolicy":"SPLIT","note":"처음 메모"}
                """.formatted(stadium.getId(), matchAt));

        assertThat(result).hasStatusOk();
        assertThat(saved().getFeePolicy()).isEqualTo(FeePolicy.SPLIT);
    }

    @Test
    void 취소되거나_거절된_신청만_있으면_일시를_바꿀_수_있다() {
        requestFrom(RequestStatus.CANCELED);
        requestFrom(RequestStatus.REJECTED);

        var result = call(HttpMethod.PATCH, uri, leaderId, "{\"matchAt\":\"%s\"}".formatted(inHours(72)));

        assertThat(result).hasStatusOk();
    }

    @Test
    void 마감된_글은_대기_신청이_있어도_POST_NOT_OPEN이_먼저다() {
        requestFrom(RequestStatus.PENDING);
        markClosed();

        var result = call(HttpMethod.PATCH, uri, leaderId, "{\"durationMin\":90}");

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("POST_NOT_OPEN");
    }

    @Test
    void 글을_삭제하면_대기_신청은_거절되고_취소된_신청은_그대로다() {
        var pending = requestFrom(RequestStatus.PENDING);
        var canceled = requestFrom(RequestStatus.CANCELED);

        assertThat(call(HttpMethod.DELETE, uri, leaderId, null)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(matchRequests.findById(pending.getId()).orElseThrow().getStatus())
                .isEqualTo(RequestStatus.REJECTED);
        assertThat(matchRequests.findById(canceled.getId()).orElseThrow().getStatus())
                .isEqualTo(RequestStatus.CANCELED);
        assertThat(saved().getStatus()).isEqualTo(PostStatus.CANCELED);
    }
}
