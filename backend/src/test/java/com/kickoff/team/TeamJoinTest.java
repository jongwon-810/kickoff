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
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

class TeamJoinTest extends TeamTestSupport {

    long leaderId;
    long memberId;
    Team team;

    @BeforeEach
    void 팀과_가입할_회원을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        memberId = signup("lee@example.com", "이선수", null);
        team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
        teamMembers.save(new TeamMember(team, members.findById(leaderId).orElseThrow(), TeamRole.LEADER));
    }

    @Test
    void 코드로_가입하면_멤버가_된다() {
        var result = join(memberId, "{\"inviteCode\":\"ABCD2345\"}");

        assertThat(result).hasStatusOk().bodyJson().extractingPath("$.id").isEqualTo(team.getId().intValue());
        assertThat(result).bodyText().doesNotContain("inviteCode");
        assertThat(teamMembers.findAll()).extracting(TeamMember::getRole)
                .containsExactlyInAnyOrder(TeamRole.LEADER, TeamRole.MEMBER);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"inviteCode\":\" abcd 2345\\n\"}",
            // 메신저에서 복사하면 줄바꿈 없는 공백이나 전각 공백이 섞일 수 있다.
            "{\"inviteCode\":\"\\u00a0abcd\\u30002345\"}"
    })
    void 소문자와_공백이_섞여도_가입된다(String body) {
        assertThat(join(memberId, body)).hasStatusOk();

        assertThat(teamMembers.count()).isEqualTo(2);
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"inviteCode\":\"ZZZZ9999\"}", "{\"inviteCode\":\"ABCD234\"}"})
    void 틀린_코드는_404(String body) {
        var result = join(memberId, body);

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("INVITE_CODE_NOT_FOUND");
        assertThat(teamMembers.count()).isOne();
    }

    @ParameterizedTest
    @ValueSource(strings = {"{\"inviteCode\":\"\"}", "{\"inviteCode\":\"   \"}", "{}"})
    void 빈_코드는_400(String body) {
        var result = join(memberId, body);

        assertThat(result).hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson().extractingPath("$.code").isEqualTo("INVALID_INPUT");
    }

    @Test
    void 이미_가입한_팀은_409() {
        var result = join(leaderId, "{\"inviteCode\":\"ABCD2345\"}");

        assertThat(result).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("ALREADY_TEAM_MEMBER");
        assertThat(teamMembers.count()).isOne();
    }

    @Test
    void 사라진_회원의_토큰은_401() {
        members.deleteById(memberId);

        var result = join(memberId, "{\"inviteCode\":\"ABCD2345\"}");

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED)
                .bodyJson().extractingPath("$.code").isEqualTo("UNAUTHORIZED");
        assertThat(teamMembers.count()).isOne();
    }

    @Test
    void 토큰이_없으면_401() {
        var result = mvc.post().uri("/api/v1/teams/join")
                .contentType(MediaType.APPLICATION_JSON).content("{\"inviteCode\":\"ABCD2345\"}")
                .exchange();

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(teamMembers.count()).isOne();
    }

    private MvcTestResult join(long memberId, String body) {
        return mvc.post().uri("/api/v1/teams/join")
                .header(HttpHeaders.AUTHORIZATION, bearer(memberId))
                .contentType(MediaType.APPLICATION_JSON).content(body)
                .exchange();
    }
}
