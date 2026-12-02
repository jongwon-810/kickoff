package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.team.dto.JoinTeamRequest;
import com.kickoff.team.service.TeamService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class TeamDeleteConcurrencyTest extends TeamTestSupport {

    @Autowired
    TeamService teamService;

    /** 삭제가 커밋되기 전에 시작한 가입은 팀 행의 잠금을 기다렸다가 사라진 팀을 만난다. */
    @Test
    void 팀_삭제와_가입이_겹치면_가입은_404() {
        long leaderId = signup("kim@example.com", "김팀장", "01012345678");
        long joinerId = signup("lee@example.com", "이선수", null);
        var team = newTeam(leaderId, "ABCD2345");

        var second = whileHolding(
                () -> teamService.delete(leaderId, team.getId()),
                () -> teamService.join(joinerId, new JoinTeamRequest("ABCD2345")));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.INVITE_CODE_NOT_FOUND));
        assertThat(teams.count()).isZero();
        assertThat(teamMembers.count()).isZero();
    }
}
