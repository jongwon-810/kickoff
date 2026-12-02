package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.dto.DelegateLeaderRequest;
import com.kickoff.team.service.TeamService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** 위임은 팀장이 정확히 1명이고 번호가 있는 사람이어야 한다는 규칙을 겹치는 요청에서도 지켜야 한다. */
class TeamDelegateConcurrencyTest extends TeamTestSupport {

    @Autowired
    TeamService teamService;

    long a;
    long b;
    long c;
    Team team;

    @BeforeEach
    void 팀을_준비한다() {
        a = signup("kim@example.com", "김팀장", "01012345678");
        b = signup("lee@example.com", "이선수", "01099998888");
        c = signup("choi@example.com", "최선수", "01077776666");
        team = newTeam(a, "ABCD2345");
        addMember(team, b, TeamRole.MEMBER);
        addMember(team, c, TeamRole.MEMBER);
    }

    private TeamRole roleOf(long id) {
        return teamMembers.findByTeamIdAndMemberId(team.getId(), id).orElseThrow().getRole();
    }

    private long leaderRows() {
        return teamMembers.findAll().stream().filter(tm -> tm.getRole() == TeamRole.LEADER).count();
    }

    @Test
    void 서로_다른_대상에게_위임이_겹쳐도_팀장은_한_명() {
        var second = whileHolding(
                () -> teamService.delegate(a, team.getId(), new DelegateLeaderRequest(b)),
                () -> {
                    teamService.delegate(a, team.getId(), new DelegateLeaderRequest(c));
                    return null;
                });

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.FORBIDDEN));
        assertThat(leaderRows()).isOne();
        assertThat(roleOf(b)).isEqualTo(TeamRole.LEADER);
        assertThat(roleOf(c)).isEqualTo(TeamRole.MEMBER);
    }

    @Test
    void 위임과_대상의_번호_삭제가_겹치면_위임은_실패() {
        var second = whileHolding(
                () -> {
                    var locked = members.findByIdForUpdate(b).orElseThrow();
                    locked.changePhone(null);
                    members.saveAndFlush(locked);
                },
                () -> {
                    teamService.delegate(a, team.getId(), new DelegateLeaderRequest(b));
                    return null;
                });

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.TARGET_PHONE_REQUIRED));
        assertThat(roleOf(a)).isEqualTo(TeamRole.LEADER);
        assertThat(leaderRows()).isOne();
    }

    @Test
    void 위임과_대상의_탈퇴가_겹치면_위임은_404() {
        var second = whileHolding(
                () -> teamService.removeMember(b, team.getId(), b),
                () -> {
                    teamService.delegate(a, team.getId(), new DelegateLeaderRequest(b));
                    return null;
                });

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.NOT_FOUND));
        assertThat(leaderRows()).isOne();
        assertThat(roleOf(a)).isEqualTo(TeamRole.LEADER);
    }
}
