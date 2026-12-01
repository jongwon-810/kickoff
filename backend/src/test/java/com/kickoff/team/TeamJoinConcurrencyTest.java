package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamMember;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.dto.JoinTeamRequest;
import com.kickoff.team.service.TeamService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

class TeamJoinConcurrencyTest extends TeamTestSupport {

    @Autowired
    TeamService teamService;

    @Autowired
    JdbcTemplate jdbc;

    long memberId;
    Team team;

    @BeforeEach
    void 팀과_가입할_회원을_준비한다() {
        memberId = signup("lee@example.com", "이선수", null);
        team = teams.save(new Team("FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345"));
    }

    @Test
    void 같은_회원의_가입이_겹쳐도_한_번만_저장() {
        var second = whileHolding(
                () -> {
                    var locked = teams.findByIdForUpdate(team.getId()).orElseThrow();
                    var member = members.findById(memberId).orElseThrow();
                    teamMembers.saveAndFlush(new TeamMember(locked, member, TeamRole.MEMBER));
                },
                () -> teamService.join(memberId, new JoinTeamRequest("ABCD2345")));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.ALREADY_TEAM_MEMBER));
        assertThat(teamMembers.count()).isOne();
    }

    /** 추방 때의 코드 교체(PR 05-3)와 겹쳐도 옛 코드로 들어오지 못해야 한다. */
    @Test
    void 가입_중에_코드가_바뀌면_옛_코드는_실패() {
        var second = whileHolding(
                () -> {
                    teams.findByIdForUpdate(team.getId()).orElseThrow();
                    jdbc.update("UPDATE team SET invite_code = ? WHERE id = ?", "WXYZ6789", team.getId());
                },
                () -> teamService.join(memberId, new JoinTeamRequest("ABCD2345")));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.INVITE_CODE_NOT_FOUND));
        assertThat(teamMembers.count()).isZero();
    }
}
