package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.member.dto.UpdateMemberRequest;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.dto.CreateTeamRequest;
import com.kickoff.team.service.TeamService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 팀장은 전화번호를 가져야 한다. */
class LeaderPhoneRuleTest extends TeamTestSupport {

    private static final CreateTeamRequest NEW_TEAM =
            new CreateTeamRequest("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE);

    @Autowired
    TeamService teamService;

    @Test
    void 팀장은_전화번호를_지울_수_없다() {
        long leaderId = signup("kim@example.com", "김팀장", "01012345678");
        teamService.create(leaderId, NEW_TEAM);

        var result = patch(leaderId, "{\"nickname\":\"새이름\",\"phone\":\"\"}");

        assertThat(result).hasStatus(HttpStatus.CONFLICT)
                .bodyJson().extractingPath("$.code").isEqualTo("LEADER_PHONE_REQUIRED");
        var saved = members.findById(leaderId).orElseThrow();
        assertThat(saved.getPhone()).isEqualTo("01012345678");
        assertThat(saved.getNickname()).isEqualTo("김팀장");
    }

    @Test
    void 팀장은_번호를_바꿀_수_있다() {
        long leaderId = signup("kim@example.com", "김팀장", "01012345678");
        teamService.create(leaderId, NEW_TEAM);

        assertThat(patch(leaderId, "{\"phone\":\"010-9999-8888\"}")).hasStatusOk();

        assertThat(members.findById(leaderId).orElseThrow().getPhone()).isEqualTo("01099998888");
    }

    @Test
    void 멤버는_번호를_지울_수_있다() {
        long memberId = signup("lee@example.com", "이선수", "01099998888");
        var team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
        teamMembers.save(new TeamMember(team, members.findById(memberId).orElseThrow(), TeamRole.MEMBER));

        assertThat(patch(memberId, "{\"phone\":\"\"}")).hasStatusOk();

        assertThat(members.findById(memberId).orElseThrow().getPhone()).isNull();
    }

    @Test
    void 팀_만들기_중에_번호_삭제는_기다렸다가_실패() {
        long memberId = signup("kim@example.com", "김팀장", "01012345678");

        var deletion = whileHolding(
                () -> {
                    var member = members.findByIdForUpdate(memberId).orElseThrow();
                    var team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
                    teamMembers.saveAndFlush(new TeamMember(team, member, TeamRole.LEADER));
                },
                () -> memberService.update(memberId, new UpdateMemberRequest(null, "")));

        assertRejected(deletion, ErrorCode.LEADER_PHONE_REQUIRED);
        assertThat(members.findById(memberId).orElseThrow().getPhone()).isEqualTo("01012345678");
    }

    @Test
    void 번호_삭제_중에_팀_만들기는_기다렸다가_실패() {
        long memberId = signup("kim@example.com", "김팀장", "01012345678");

        var creation = whileHolding(
                () -> {
                    members.findByIdForUpdate(memberId).orElseThrow().changePhone(null);
                    members.flush();
                },
                () -> teamService.create(memberId, NEW_TEAM));

        assertRejected(creation, ErrorCode.PHONE_REQUIRED);
        assertThat(teams.count()).isZero();
    }

    private static void assertRejected(Future<?> request, ErrorCode expected) {
        assertThatThrownBy(() -> request.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(expected));
    }

    private MvcTestResult patch(long memberId, String body) {
        return mvc.patch().uri("/api/v1/members/me")
                .header(HttpHeaders.AUTHORIZATION, bearer(memberId))
                .contentType(MediaType.APPLICATION_JSON).content(body)
                .exchange();
    }
}
