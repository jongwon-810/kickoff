package com.kickoff.post;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.stadium.domain.Stadium;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 모집글 등록. 팀장과 운영진만 할 수 있다. */
class PostCreateTest extends PostTestSupport {

    static final String POSTS = "/api/v1/posts";

    long leaderId;
    long managerId;
    long memberId;
    long outsiderId;
    Team team;
    Stadium stadium;

    @BeforeEach
    void 팀과_구장을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        managerId = signup("lee@example.com", "이운영", "01099998888");
        memberId = signup("choi@example.com", "최멤버", "01077776666");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        team = newTeam(leaderId, "ABCD2345");
        addMember(team, managerId, TeamRole.MANAGER);
        addMember(team, memberId, TeamRole.MEMBER);
        stadium = newStadium();
    }

    private String body(Long hostTeamId, Long stadiumId, Instant matchAt, String extra) {
        return """
                {"hostTeamId":%s,"stadiumId":%s,"matchAt":%s%s}
                """.formatted(hostTeamId, stadiumId, matchAt == null ? "null" : "\"" + matchAt + "\"",
                extra.isEmpty() ? "" : "," + extra);
    }

    private String validBody(String extra) {
        return body(team.getId(), stadium.getId(), inHours(48), extra);
    }

    @Test
    void 팀장이_만들면_201이고_기본값이_채워진다() {
        var matchAt = inHours(48);

        var result = call(HttpMethod.POST, POSTS, leaderId, body(team.getId(), stadium.getId(), matchAt, ""));

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("OPEN");
        assertThat(result).bodyJson().extractingPath("$.format").isEqualTo("ELEVEN");
        assertThat(result).bodyJson().extractingPath("$.durationMin").isEqualTo(120);
        assertThat(result).bodyJson().extractingPath("$.feePolicy").isEqualTo("NEGOTIABLE");
        assertThat(result).bodyJson().extractingPath("$.note").isNull();
        assertThat(result).bodyJson().extractingPath("$.host.name").isEqualTo("FC 번개");
        assertThat(result).bodyJson().extractingPath("$.stadium.name").isEqualTo("손기정체육공원");
        assertThat(matchPosts.count()).isOne();
        assertThat(matchPosts.findAll().get(0).getMatchAt()).isEqualTo(matchAt);
    }

    @Test
    void 입력한_비용_분담과_진행_시간과_메모가_저장되고_메모의_앞뒤_공백은_정리된다() {
        var result = call(HttpMethod.POST, POSTS, leaderId,
                validBody("\"durationMin\":90,\"feePolicy\":\"SPLIT\",\"note\":\"  아침 같이 먹어요  \""));

        assertThat(result).hasStatus(HttpStatus.CREATED);
        var saved = matchPosts.findAll().get(0);
        assertThat(saved.getDurationMin()).isEqualTo(90);
        assertThat(saved.getFeePolicy().name()).isEqualTo("SPLIT");
        assertThat(saved.getNote()).isEqualTo("아침 같이 먹어요");
    }

    @Test
    void 공백뿐인_메모는_없는_것으로_저장한다() {
        var result = call(HttpMethod.POST, POSTS, leaderId, validBody("\"note\":\"   \""));

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(matchPosts.findAll().get(0).getNote()).isNull();
    }

    @Test
    void 운영진도_만들_수_있다() {
        assertThat(call(HttpMethod.POST, POSTS, managerId, validBody(""))).hasStatus(HttpStatus.CREATED);
    }

    @Test
    void 일반_멤버는_403이다() {
        assertThat(call(HttpMethod.POST, POSTS, memberId, validBody(""))).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(matchPosts.count()).isZero();
    }

    @Test
    void 팀원이_아닌_사람은_403이다() {
        assertThat(call(HttpMethod.POST, POSTS, outsiderId, validBody(""))).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void 없는_팀_번호는_403이다() {
        var result = call(HttpMethod.POST, POSTS, leaderId, body(team.getId() + 999, stadium.getId(), inHours(48), ""));

        assertThat(result).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void 토큰이_없으면_401이다() {
        assertThat(call(HttpMethod.POST, POSTS, null, validBody(""))).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void 없는_구장은_404이다() {
        var result = call(HttpMethod.POST, POSTS, leaderId, body(team.getId(), stadium.getId() + 999, inHours(48), ""));

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 과거_시각은_400이다() {
        var result = call(HttpMethod.POST, POSTS, leaderId, body(team.getId(), stadium.getId(), inHours(-1), ""));

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @ParameterizedTest
    @ValueSource(strings = {"\"durationMin\":45", "\"durationMin\":30", "\"durationMin\":210", "\"durationMin\":100",
            "\"feePolicy\":\"FREE\""})
    void 올바르지_않은_진행_시간과_비용_분담은_400이다(String extra) {
        assertThat(call(HttpMethod.POST, POSTS, leaderId, validBody(extra))).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 메모가_200자를_넘으면_400이다() {
        var longNote = "가".repeat(201);

        assertThat(call(HttpMethod.POST, POSTS, leaderId, validBody("\"note\":\"" + longNote + "\"")))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 메모가_200자면_저장된다() {
        var note = "가".repeat(200);

        assertThat(call(HttpMethod.POST, POSTS, leaderId, validBody("\"note\":\"" + note + "\"")))
                .hasStatus(HttpStatus.CREATED);
    }

    @Test
    void 필수_값이_빠지면_400이다() {
        assertThat(call(HttpMethod.POST, POSTS, leaderId, body(null, stadium.getId(), inHours(48), "")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(call(HttpMethod.POST, POSTS, leaderId, body(team.getId(), null, inHours(48), "")))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(call(HttpMethod.POST, POSTS, leaderId, body(team.getId(), stadium.getId(), null, "")))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }
}
