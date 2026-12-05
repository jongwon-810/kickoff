package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.request.dto.ApplyRequest;
import com.kickoff.request.service.RequestService;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.TeamRole;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class RequestApplyConcurrencyTest extends RequestTestSupport {

    @Autowired
    RequestService requestService;

    /** 같은 팀의 팀장과 운영진이 같은 때에 신청해도, 먼저 끝난 한 건만 남고 늦은 쪽은 이미 신청한 것으로 본다. */
    @Test
    void 같은_팀의_두_사람이_동시에_신청해도_한_건만_생긴다() {
        long leaderId = signup("kim@example.com", "김팀장", "01012345678");
        long managerId = signup("lee@example.com", "이운영", "01099998888");
        var team = newTeam(leaderId, "FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        addMember(team, managerId, TeamRole.MANAGER);
        var host = newTeam(signup("jung@example.com", "정주최", "01044443333"), "FC 주최", "서울 중구",
                SkillLevel.ADVANCED, "WXYZ2345");
        var post = newPost(host, newStadium(), inHours(48));
        var apply = new ApplyRequest(team.getId(), null);

        var second = whileHolding(
                () -> requestService.apply(leaderId, post.getId(), apply),
                () -> requestService.apply(managerId, post.getId(), apply));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.ALREADY_REQUESTED));
        assertThat(matchRequests.count()).isEqualTo(1);
    }
}
