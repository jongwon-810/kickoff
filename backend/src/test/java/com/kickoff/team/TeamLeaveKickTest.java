package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 스스로 탈퇴(본인)와 추방(팀장이 다른 팀원). 추방할 때만 초대 코드가 바뀐다. */
class TeamLeaveKickTest extends TeamTestSupport {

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

    private String uri(long targetId) {
        return "/api/v1/teams/" + team.getId() + "/members/" + targetId;
    }

    private boolean isMember(long id) {
        return teamMembers.existsByTeamIdAndMemberId(team.getId(), id);
    }

    private String code() {
        return teams.findById(team.getId()).orElseThrow().getInviteCode();
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "MEMBER"})
    void 운영진과_멤버는_스스로_탈퇴한다(String role) {
        long self = role.equals("MANAGER") ? managerId : memberId;
        long other = role.equals("MANAGER") ? memberId : managerId;

        var result = call(HttpMethod.DELETE, uri(self), self, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(isMember(self)).isFalse();
        assertThat(isMember(other)).isTrue();
        assertThat(isMember(leaderId)).isTrue();
        assertThat(code()).isEqualTo("ABCD2345");
    }

    @Test
    void 탈퇴한_회원은_같은_코드로_다시_가입할_수_있다() {
        call(HttpMethod.DELETE, uri(memberId), memberId, null);

        var result = call(HttpMethod.POST, "/api/v1/teams/join", memberId, "{\"inviteCode\":\"ABCD2345\"}");

        assertThat(result).hasStatusOk();
        assertThat(isMember(memberId)).isTrue();
    }

    @Test
    void 팀장은_팀원이_있어도_탈퇴할_수_없다() {
        var result = call(HttpMethod.DELETE, uri(leaderId), leaderId, null);

        assertThat(result).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("LEADER_CANNOT_LEAVE");
        assertThat(isMember(leaderId)).isTrue();
    }

    @Test
    void 혼자인_팀장도_탈퇴할_수_없다() {
        long soloId = signup("jung@example.com", "정혼자", "01011112222");
        var solo = newTeam(soloId, "WXYZ6789");

        var result = call(HttpMethod.DELETE, "/api/v1/teams/" + solo.getId() + "/members/" + soloId, soloId, null);

        assertThat(result).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("LEADER_CANNOT_LEAVE");
        assertThat(teamMembers.existsByTeamIdAndMemberId(solo.getId(), soloId)).isTrue();
    }

    @Test
    void 위임한_팀장은_탈퇴할_수_있다() {
        call(HttpMethod.POST, "/api/v1/teams/" + team.getId() + "/leader", leaderId,
                "{\"memberId\":" + memberId + "}");

        var result = call(HttpMethod.DELETE, uri(leaderId), leaderId, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(isMember(leaderId)).isFalse();
    }

    @Test
    void 팀장은_팀원을_추방하고_코드가_바뀐다() {
        var result = call(HttpMethod.DELETE, uri(memberId), leaderId, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(isMember(memberId)).isFalse();
        assertThat(isMember(managerId)).isTrue();
        assertThat(isMember(leaderId)).isTrue();
        assertThat(code()).isNotEqualTo("ABCD2345").matches("[A-HJKMNP-Z2-9]{8}");
    }

    @Test
    void 추방된_회원은_옛_코드로_들어오지_못한다() {
        call(HttpMethod.DELETE, uri(memberId), leaderId, null);

        var result = call(HttpMethod.POST, "/api/v1/teams/join", memberId, "{\"inviteCode\":\"ABCD2345\"}");

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("INVITE_CODE_NOT_FOUND");
        assertThat(isMember(memberId)).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "MEMBER"})
    void 운영진이나_멤버는_다른_팀원을_추방할_수_없다(String role) {
        long requester = role.equals("MANAGER") ? managerId : memberId;
        long target = role.equals("MANAGER") ? memberId : managerId;

        var result = call(HttpMethod.DELETE, uri(target), requester, null);

        assertThat(result).hasStatus(HttpStatus.FORBIDDEN)
                .bodyJson().extractingPath("$.code").isEqualTo("FORBIDDEN");
        assertThat(isMember(target)).isTrue();
        assertThat(code()).isEqualTo("ABCD2345");
    }

    @Test
    void 팀원이_아닌_회원은_403() {
        var self = call(HttpMethod.DELETE, uri(outsiderId), outsiderId, null);
        var other = call(HttpMethod.DELETE, uri(memberId), outsiderId, null);

        assertThat(self).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(other).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(isMember(memberId)).isTrue();
        assertThat(code()).isEqualTo("ABCD2345");
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void 팀에_없는_대상은_404(boolean existingMember) {
        long targetId = existingMember ? outsiderId : 999999L;

        var result = call(HttpMethod.DELETE, uri(targetId), leaderId, null);

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
        assertThat(code()).isEqualTo("ABCD2345");
    }

    @Test
    void 없는_팀은_404() {
        var result = call(HttpMethod.DELETE, "/api/v1/teams/999999/members/" + memberId, memberId, null);

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson().extractingPath("$.code").isEqualTo("NOT_FOUND");
    }

    @Test
    void 토큰_없이는_401() {
        var result = call(HttpMethod.DELETE, uri(memberId), null, null);

        assertThat(result).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(isMember(memberId)).isTrue();
    }
}
