package com.kickoff.team;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.dto.JoinTeamRequest;
import com.kickoff.team.service.TeamService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class TeamKickConcurrencyTest extends TeamTestSupport {

    @Autowired
    TeamService teamService;

    /** 추방이 커밋되기 전에 시작한 옛 코드 가입은 잠금을 기다렸다가 바뀐 코드를 만나 실패한다. */
    @Test
    void 추방과_옛_코드_가입이_겹치면_가입은_404() {
        long leaderId = signup("kim@example.com", "김팀장", "01012345678");
        long kickedId = signup("lee@example.com", "이선수", null);
        var team = newTeam(leaderId, "ABCD2345");
        addMember(team, kickedId, TeamRole.MEMBER);

        var second = whileHolding(
                () -> teamService.removeMember(leaderId, team.getId(), kickedId),
                () -> teamService.join(kickedId, new JoinTeamRequest("ABCD2345")));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.INVITE_CODE_NOT_FOUND));
        assertThat(teamMembers.existsByTeamIdAndMemberId(team.getId(), kickedId)).isFalse();
    }
}
