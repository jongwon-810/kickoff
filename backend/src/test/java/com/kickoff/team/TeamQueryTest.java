package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

class TeamQueryTest extends TeamTestSupport {

    long leaderId;
    long memberId;
    long outsiderId;
    Team team;
    Team otherTeam;

    @BeforeEach
    void 팀_두_개를_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        memberId = signup("lee@example.com", "이선수", "01099998888");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
        otherTeam = teams.save(new Team("FC 천둥", "서울 은평구", SkillLevel.BEGINNER, "WXYZ6789"));
        add(otherTeam, outsiderId, TeamRole.LEADER);
        add(team, leaderId, TeamRole.LEADER);
        add(team, memberId, TeamRole.MEMBER);
    }

    @Test
    void 내_팀을_참여한_순서로_본다() {
        add(otherTeam, leaderId, TeamRole.MEMBER);

        var result = get("/api/v1/members/me/teams", leaderId);

        assertThat(result).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                [
                  {"id":%d,"name":"FC 번개","region":"서울 마포구","skillLevel":"INTERMEDIATE","role":"LEADER"},
                  {"id":%d,"name":"FC 천둥","region":"서울 은평구","skillLevel":"BEGINNER","role":"MEMBER"}
                ]
                """.formatted(team.getId(), otherTeam.getId()));
    }

    @Test
    void 팀이_없으면_빈_목록() {
        long newcomerId = signup("choi@example.com", "최신입", null);

        var result = get("/api/v1/members/me/teams", newcomerId);

        assertThat(result).hasStatusOk().bodyJson().isStrictlyEqualTo("[]");
    }

    @Test
    void 팀원은_명단을_가입한_순서로_본다() {
        var result = get("/api/v1/teams/" + team.getId() + "/members", memberId);

        assertThat(result).hasStatusOk().bodyJson().isStrictlyEqualTo("""
                [
                  {"memberId":%d,"nickname":"김팀장","role":"LEADER"},
                  {"memberId":%d,"nickname":"이선수","role":"MEMBER"}
                ]
                """.formatted(leaderId, memberId));
        assertThat(result).bodyText()
                .doesNotContain("phone", "email", "01012345678", "kim@example.com");
    }

    @Test
    void 팀원은_초대_코드를_본다() {
        var result = get("/api/v1/teams/" + team.getId() + "/invite-code", memberId);

        assertThat(result).hasStatusOk().bodyJson().extractingPath("$.inviteCode").isEqualTo("ABCD2345");
    }

    @ParameterizedTest
    @ValueSource(strings = {"members", "invite-code"})
    void 다른_팀의_팀원은_403(String path) {
        var result = get("/api/v1/teams/" + team.getId() + "/" + path, outsiderId);

        assertThat(result).hasStatus(HttpStatus.FORBIDDEN)
                .bodyJson().extractingPath("$.code").isEqualTo("FORBIDDEN");
        assertThat(result).bodyText().doesNotContain("ABCD2345", "김팀장");
    }

    @ParameterizedTest
    @ValueSource(strings = {"members", "invite-code"})
    void 없는_팀의_명단과_코드는_404(String path) {
        var result = get("/api/v1/teams/999999/" + path, leaderId);

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/v1/teams/1/members", "/api/v1/teams/1/invite-code", "/api/v1/members/me/teams"})
    void 토큰_없이는_401(String uri) {
        var result = mvc.get().uri(uri).exchange();

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("UNAUTHORIZED");
    }

    private void add(Team team, long memberId, TeamRole role) {
        teamMembers.save(new TeamMember(team, members.findById(memberId).orElseThrow(), role));
    }

    private MvcTestResult get(String uri, long memberId) {
        return mvc.get().uri(uri).header(HttpHeaders.AUTHORIZATION, bearer(memberId)).exchange();
    }
}
