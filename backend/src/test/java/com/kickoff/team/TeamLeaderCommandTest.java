package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.post.domain.FeePolicy;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.stadium.domain.Stadium;
import com.kickoff.stadium.domain.StadiumSource;
import com.kickoff.stadium.domain.Surface;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 팀장만 할 수 있는 요청: 정보 수정, 초대 코드 재발급, 팀 삭제. */
class TeamLeaderCommandTest extends TeamTestSupport {

    long leaderId;
    long managerId;
    long memberId;
    long outsiderId;
    Team team;

    @BeforeEach
    void 팀을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        managerId = signup("lee@example.com", "이운영", "01099998888");
        memberId = signup("choi@example.com", "최멤버", "01077776666");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        team = newTeam(leaderId, "ABCD2345");
        addMember(team, managerId, TeamRole.MANAGER);
        addMember(team, memberId, TeamRole.MEMBER);
    }

    private String teamUri() {
        return "/api/v1/teams/" + team.getId();
    }

    private Team saved() {
        return teams.findById(team.getId()).orElseThrow();
    }

    // ---- 정보 수정 ----

    @Test
    void 팀장은_보낸_항목만_수정한다() {
        var result = call(HttpMethod.PATCH, teamUri(), leaderId, "{\"name\":\" 새 이름 \"}");

        assertThat(result).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                {"id":%d,"name":"새 이름","region":"서울 마포구","skillLevel":"INTERMEDIATE"}
                """.formatted(team.getId()));
        assertThat(saved().getName()).isEqualTo("새 이름");
    }

    @Test
    void 세_항목을_함께_수정한다() {
        var result = call(HttpMethod.PATCH, teamUri(), leaderId,
                "{\"name\":\"FC 천둥\",\"region\":\"서울 강남구\",\"skillLevel\":\"ADVANCED\"}");

        assertThat(result).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                {"id":%d,"name":"FC 천둥","region":"서울 강남구","skillLevel":"ADVANCED"}
                """.formatted(team.getId()));
        var saved = saved();
        assertThat(saved.getName()).isEqualTo("FC 천둥");
        assertThat(saved.getRegion()).isEqualTo("서울 강남구");
        assertThat(saved.getSkillLevel()).isEqualTo(SkillLevel.ADVANCED);
    }

    @Test
    void 빈_본문은_아무것도_바꾸지_않는다() {
        var result = call(HttpMethod.PATCH, teamUri(), leaderId, "{}");

        assertThat(result).hasStatusOk();
        var saved = saved();
        assertThat(saved.getName()).isEqualTo("FC 번개");
        assertThat(saved.getRegion()).isEqualTo("서울 마포구");
        assertThat(saved.getSkillLevel()).isEqualTo(SkillLevel.INTERMEDIATE);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"name\":\"가\"}",
            "{\"name\":\"123456789012345678901\"}",
            "{\"name\":\"  \"}",
            "{\"region\":\"부산 해운대구\"}",
            "{\"region\":\"마포구\"}",
            "{\"skillLevel\":\"PRO\"}"})
    void 잘못된_수정값은_400(String body) {
        var result = call(HttpMethod.PATCH, teamUri(), leaderId, body);

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
        var saved = saved();
        assertThat(saved.getName()).isEqualTo("FC 번개");
        assertThat(saved.getRegion()).isEqualTo("서울 마포구");
        assertThat(saved.getSkillLevel()).isEqualTo(SkillLevel.INTERMEDIATE);
    }

    // ---- 재발급 ----

    @Test
    void 재발급하면_새_코드가_나오고_옛_코드는_실패() {
        var result = call(HttpMethod.POST, teamUri() + "/invite-code", leaderId, null);

        assertThat(result).hasStatusOk();
        var saved = saved();
        assertThat(saved.getInviteCode()).isNotEqualTo("ABCD2345").matches("[A-HJKMNP-Z2-9]{8}");
        assertThat(result).bodyJson().extractingPath("$.inviteCode").isEqualTo(saved.getInviteCode());

        assertThat(call(HttpMethod.POST, "/api/v1/teams/join", outsiderId, "{\"inviteCode\":\"ABCD2345\"}"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("INVITE_CODE_NOT_FOUND");
        assertThat(call(HttpMethod.POST, "/api/v1/teams/join", outsiderId,
                "{\"inviteCode\":\"" + saved.getInviteCode() + "\"}")).hasStatusOk();
    }

    // ---- 팀 삭제 ----

    @Test
    void 팀을_지우면_팀원_행도_사라진다() {
        var other = newTeam(outsiderId, "WXYZ6789");

        var result = call(HttpMethod.DELETE, teamUri(), leaderId, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(teams.findAll()).extracting(Team::getId).containsExactly(other.getId());
        assertThat(teamMembers.count()).isOne();
        assertThat(call(HttpMethod.GET, teamUri(), null, null)).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 팀을_지우면_그_팀의_모집글도_사라진다() {
        var other = newTeam(outsiderId, "WXYZ6789");
        var stadium = stadiums.save(new Stadium("손기정체육공원", "서울특별시 중구 손기정로 101", "서울 중구",
                37.5555, 126.9666, Surface.UNKNOWN, StadiumSource.PUBLIC, "key-son"));
        var matchAt = Instant.now().plus(2, ChronoUnit.DAYS);
        matchPosts.save(new MatchPost(team, stadium, matchAt, 120, FeePolicy.NEGOTIABLE, null));
        var kept = matchPosts.save(new MatchPost(other, stadium, matchAt, 120, FeePolicy.NEGOTIABLE, null));

        var result = call(HttpMethod.DELETE, teamUri(), leaderId, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(matchPosts.findAll()).extracting(MatchPost::getId).containsExactly(kept.getId());
    }

    @Test
    void 팀을_지우면_번호를_지울_수_있다() {
        assertThat(call(HttpMethod.DELETE, teamUri(), leaderId, null)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(call(HttpMethod.PATCH, "/api/v1/members/me", leaderId, "{\"phone\":\"\"}")).hasStatusOk();
    }

    // ---- 팀장이 아니면 모두 거부 ----

    @ParameterizedTest
    @ValueSource(strings = {"PATCH", "POST", "DELETE"})
    void 팀장이_아니면_수정_재발급_삭제_모두_403(String method) {
        var uri = "POST".equals(method) ? teamUri() + "/invite-code" : teamUri();
        var body = "PATCH".equals(method) ? "{\"name\":\"해킹\"}" : null;

        for (long requester : new long[] {managerId, memberId, outsiderId}) {
            var result = call(HttpMethod.valueOf(method), uri, requester, body);

            assertThat(result).hasStatus(HttpStatus.FORBIDDEN)
                    .bodyJson().extractingPath("$.code").isEqualTo("FORBIDDEN");
        }
        assertThat(saved().getName()).isEqualTo("FC 번개");
        assertThat(saved().getInviteCode()).isEqualTo("ABCD2345");
        assertThat(teamMembers.count()).isEqualTo(3);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PATCH", "POST", "DELETE"})
    void 없는_팀은_404(String method) {
        var uri = "POST".equals(method) ? "/api/v1/teams/999999/invite-code" : "/api/v1/teams/999999";
        var body = "PATCH".equals(method) ? "{\"name\":\"새 이름\"}" : null;

        var result = call(HttpMethod.valueOf(method), uri, leaderId, body);

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
    }

    @ParameterizedTest
    @ValueSource(strings = {"PATCH", "POST", "DELETE"})
    void 토큰_없이는_401(String method) {
        var uri = "POST".equals(method) ? teamUri() + "/invite-code" : teamUri();
        var body = "PATCH".equals(method) ? "{\"name\":\"해킹\"}" : null;

        var result = call(HttpMethod.valueOf(method), uri, null, body);

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("UNAUTHORIZED");
        assertThat(teams.count()).isOne();
    }

    // ---- 역할 변경 ----

    private String roleUri(long targetId) {
        return teamUri() + "/members/" + targetId + "/role";
    }

    private TeamRole roleOf(long id) {
        return teamMembers.findByTeamIdAndMemberId(team.getId(), id).orElseThrow().getRole();
    }

    @Test
    void 팀장은_다른_팀원의_역할을_바꾼다() {
        var promote = call(HttpMethod.PATCH, roleUri(memberId), leaderId, "{\"role\":\"MANAGER\"}");

        assertThat(promote).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                {"memberId":%d,"nickname":"최멤버","role":"MANAGER"}
                """.formatted(memberId));
        assertThat(roleOf(memberId)).isEqualTo(TeamRole.MANAGER);

        var demote = call(HttpMethod.PATCH, roleUri(managerId), leaderId, "{\"role\":\"MEMBER\"}");

        assertThat(demote).hasStatusOk();
        assertThat(roleOf(managerId)).isEqualTo(TeamRole.MEMBER);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"role\":\"LEADER\"}", "{}", "{\"role\":\"BOSS\"}"})
    void 역할_변경의_잘못된_요청은_400(String body) {
        var result = call(HttpMethod.PATCH, roleUri(memberId), leaderId, body);

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
        assertThat(roleOf(memberId)).isEqualTo(TeamRole.MEMBER);
    }

    @Test
    void 자기_역할은_바꿀_수_없다() {
        var result = call(HttpMethod.PATCH, roleUri(leaderId), leaderId, "{\"role\":\"MANAGER\"}");

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
        assertThat(roleOf(leaderId)).isEqualTo(TeamRole.LEADER);
    }

    @Test
    void 역할_변경_대상이_팀원이_아니면_404() {
        newTeam(outsiderId, "WXYZ6789");

        var result = call(HttpMethod.PATCH, roleUri(outsiderId), leaderId, "{\"role\":\"MANAGER\"}");

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
    }

    // ---- 위임 ----

    private String delegateBody(long targetId) {
        return "{\"memberId\":" + targetId + "}";
    }

    private long leaderRows() {
        return teamMembers.findAll().stream()
                .filter(tm -> tm.getTeam().getId().equals(team.getId()) && tm.getRole() == TeamRole.LEADER)
                .count();
    }

    @Test
    void 위임하면_이전_팀장은_운영진이_된다() {
        var result = call(HttpMethod.POST, teamUri() + "/leader", leaderId, delegateBody(memberId));

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(roleOf(memberId)).isEqualTo(TeamRole.LEADER);
        assertThat(roleOf(leaderId)).isEqualTo(TeamRole.MANAGER);
        assertThat(roleOf(managerId)).isEqualTo(TeamRole.MANAGER);
        assertThat(leaderRows()).isOne();
    }

    @Test
    void 위임_뒤_이전_팀장은_번호를_지울_수_있다() {
        call(HttpMethod.POST, teamUri() + "/leader", leaderId, delegateBody(memberId));

        assertThat(call(HttpMethod.PATCH, "/api/v1/members/me", leaderId, "{\"phone\":\"\"}")).hasStatusOk();
    }

    @Test
    void 위임_뒤_새_팀장은_번호를_지울_수_없다() {
        call(HttpMethod.POST, teamUri() + "/leader", leaderId, delegateBody(memberId));

        assertThat(call(HttpMethod.PATCH, "/api/v1/members/me", memberId, "{\"phone\":\"\"}"))
                .hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("LEADER_PHONE_REQUIRED");
    }

    @Test
    void 번호_없는_팀원에게는_위임할_수_없다() {
        long noPhoneId = signup("jung@example.com", "정무번", null);
        addMember(team, noPhoneId, TeamRole.MEMBER);

        var result = call(HttpMethod.POST, teamUri() + "/leader", leaderId, delegateBody(noPhoneId));

        assertThat(result).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("TARGET_PHONE_REQUIRED");
        assertThat(roleOf(leaderId)).isEqualTo(TeamRole.LEADER);
        assertThat(roleOf(noPhoneId)).isEqualTo(TeamRole.MEMBER);
    }

    @Test
    void 자신에게_위임하면_400() {
        var result = call(HttpMethod.POST, teamUri() + "/leader", leaderId, delegateBody(leaderId));

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
        assertThat(roleOf(leaderId)).isEqualTo(TeamRole.LEADER);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 팀원이_아닌_회원에게_위임하면_404(boolean existingMember) {
        long targetId = existingMember ? outsiderId : 999999L;

        var result = call(HttpMethod.POST, teamUri() + "/leader", leaderId, delegateBody(targetId));

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
        assertThat(roleOf(leaderId)).isEqualTo(TeamRole.LEADER);
    }

    @Test
    void 위임_본문이_없으면_400() {
        var result = call(HttpMethod.POST, teamUri() + "/leader", leaderId, "{}");

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
    }

    @Test
    void 역할_변경과_위임도_팀장이_아니면_403() {
        for (long requester : new long[] {managerId, memberId, outsiderId}) {
            var role = call(HttpMethod.PATCH, roleUri(memberId == requester ? managerId : memberId),
                    requester, "{\"role\":\"MANAGER\"}");
            var delegate = call(HttpMethod.POST, teamUri() + "/leader", requester,
                    delegateBody(requester == memberId ? managerId : memberId));

            assertThat(role).hasStatus(HttpStatus.FORBIDDEN);
            assertThat(delegate).hasStatus(HttpStatus.FORBIDDEN);
        }
        assertThat(roleOf(leaderId)).isEqualTo(TeamRole.LEADER);
        assertThat(roleOf(managerId)).isEqualTo(TeamRole.MANAGER);
        assertThat(roleOf(memberId)).isEqualTo(TeamRole.MEMBER);
    }

    @Test
    void 역할_변경과_위임도_토큰_없이는_401() {
        var role = call(HttpMethod.PATCH, roleUri(memberId), null, "{\"role\":\"MANAGER\"}");
        var delegate = call(HttpMethod.POST, teamUri() + "/leader", null, delegateBody(memberId));

        assertThat(role).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(delegate).hasStatus(HttpStatus.UNAUTHORIZED);
    }
}
