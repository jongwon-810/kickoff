package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.post.service.PostService;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.request.dto.ApplyRequest;
import com.kickoff.request.service.RequestService;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import com.kickoff.team.dto.DelegateLeaderRequest;
import com.kickoff.team.service.TeamService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/**
 * 수락이 다른 요청과 겹칠 때의 결과를 {@code whileHolding}으로 만든다. 먼저 시작한 요청이 잠금을 쥔 채
 * 두 번째 요청을 기다리게 하므로, 락이 없으면 두 번째가 기다리지 않아 테스트가 실패한다.
 */
class RequestAcceptConcurrencyTest extends RequestTestSupport {

    @Autowired
    RequestService requestService;

    @Autowired
    PostService postService;

    @Autowired
    TeamService teamService;

    long hostLeaderId;
    long aLeaderId;
    long cLeaderId;
    Team host;
    Team a;
    Team c;
    MatchPost post;
    MatchRequest requestOfA;

    @BeforeEach
    void 준비한다() {
        hostLeaderId = signup("host@example.com", "정주최", "01044443333");
        aLeaderId = signup("a@example.com", "김에이", "01012345678");
        cLeaderId = signup("c@example.com", "박씨", "01055556666");
        host = newTeam(hostLeaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "HOST2345");
        a = newTeam(aLeaderId, "FC 에이", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        c = newTeam(cLeaderId, "FC 씨", "서울 송파구", SkillLevel.BEGINNER, "QRST2345");
        post = newPost(host, newStadium(), inHours(48));
        requestOfA = newRequest(post, a);
    }

    private static void assertFailsWith(Future<?> future, ErrorCode code) {
        assertThatThrownBy(() -> future.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class, e -> assertThat(e.code()).isEqualTo(code));
    }

    private RequestStatus statusOfRequest() {
        return matchRequests.findById(requestOfA.getId()).orElseThrow().getStatus();
    }

    @Test
    void 수락이_먼저면_신청_취소는_REQUEST_NOT_PENDING() {
        var second = whileHolding(
                () -> requestService.accept(hostLeaderId, requestOfA.getId()),
                () -> {
                    requestService.cancel(aLeaderId, requestOfA.getId());
                    return null;
                });

        assertFailsWith(second, ErrorCode.REQUEST_NOT_PENDING);
        assertThat(statusOfRequest()).isEqualTo(RequestStatus.ACCEPTED);
        assertThat(games.count()).isEqualTo(1);
    }

    @Test
    void 취소가_먼저면_수락은_REQUEST_NOT_PENDING이고_경기는_없다() {
        var second = whileHolding(
                () -> requestService.cancel(aLeaderId, requestOfA.getId()),
                () -> requestService.accept(hostLeaderId, requestOfA.getId()));

        assertFailsWith(second, ErrorCode.REQUEST_NOT_PENDING);
        assertThat(statusOfRequest()).isEqualTo(RequestStatus.CANCELED);
        assertThat(games.count()).isZero();
    }

    @Test
    void 수락이_먼저면_글_삭제는_POST_NOT_OPEN() {
        var second = whileHolding(
                () -> requestService.accept(hostLeaderId, requestOfA.getId()),
                () -> {
                    postService.cancel(hostLeaderId, post.getId());
                    return null;
                });

        assertFailsWith(second, ErrorCode.POST_NOT_OPEN);
        assertThat(matchPosts.findById(post.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.CLOSED);
        assertThat(games.count()).isEqualTo(1);
    }

    @Test
    void 글_삭제가_먼저면_수락은_REQUEST_NOT_PENDING이고_경기는_없다() {
        var second = whileHolding(
                () -> postService.cancel(hostLeaderId, post.getId()),
                () -> requestService.accept(hostLeaderId, requestOfA.getId()));

        assertFailsWith(second, ErrorCode.REQUEST_NOT_PENDING);
        assertThat(matchPosts.findById(post.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.CANCELED);
        assertThat(games.count()).isZero();
    }

    @Test
    void 수락이_먼저면_새_신청은_POST_NOT_OPEN이고_마감된_글에_대기_신청이_남지_않는다() {
        var second = whileHolding(
                () -> requestService.accept(hostLeaderId, requestOfA.getId()),
                () -> requestService.apply(cLeaderId, post.getId(), new ApplyRequest(c.getId(), null)));

        assertFailsWith(second, ErrorCode.POST_NOT_OPEN);
        assertThat(matchRequests.existsByPostIdAndStatus(post.getId(), RequestStatus.PENDING)).isFalse();
    }

    @Test
    void 수락이_먼저면_주최_팀_삭제는_TEAM_HAS_SCHEDULED_GAME() {
        var second = whileHolding(
                () -> requestService.accept(hostLeaderId, requestOfA.getId()),
                () -> {
                    teamService.delete(hostLeaderId, host.getId());
                    return null;
                });

        assertFailsWith(second, ErrorCode.TEAM_HAS_SCHEDULED_GAME);
        assertThat(teams.findById(host.getId()).orElseThrow().getDeletedAt()).isNull();
        assertThat(games.count()).isEqualTo(1);
    }

    @Test
    void 수락이_먼저면_신청_팀_삭제는_TEAM_HAS_SCHEDULED_GAME() {
        var second = whileHolding(
                () -> requestService.accept(hostLeaderId, requestOfA.getId()),
                () -> {
                    teamService.delete(aLeaderId, a.getId());
                    return null;
                });

        assertFailsWith(second, ErrorCode.TEAM_HAS_SCHEDULED_GAME);
        assertThat(teams.findById(a.getId()).orElseThrow().getDeletedAt()).isNull();
    }

    @Test
    void 주최_팀_삭제가_먼저면_수락은_404이고_경기는_없다() {
        var second = whileHolding(
                () -> teamService.delete(hostLeaderId, host.getId()),
                () -> requestService.accept(hostLeaderId, requestOfA.getId()));

        assertFailsWith(second, ErrorCode.NOT_FOUND);
        assertThat(games.count()).isZero();
        assertThat(teams.existsById(host.getId())).isFalse();
    }

    /** 수락이 주최 팀 행을 잠그므로 팀장 위임과 차례로 처리된다. 수락하는 순간 팀장이 바뀌는 일이 없다. */
    @Test
    void 수락이_먼저면_팀장_위임은_이어서_성공한다() throws Exception {
        long newLeaderId = signup("next@example.com", "차기팀장", "01077778888");
        addMember(host, newLeaderId, TeamRole.MANAGER);

        var second = whileHolding(
                () -> requestService.accept(hostLeaderId, requestOfA.getId()),
                () -> {
                    teamService.delegate(hostLeaderId, host.getId(), new DelegateLeaderRequest(newLeaderId));
                    return null;
                });

        second.get(10, TimeUnit.SECONDS);
        assertThat(games.count()).isEqualTo(1);
        assertThat(teamMembers.findByTeamIdAndMemberId(host.getId(), newLeaderId).orElseThrow().getRole())
                .isEqualTo(TeamRole.LEADER);
    }

    @Test
    void 위임이_먼저면_옛_팀장의_수락은_FORBIDDEN이고_경기는_없다() {
        long newLeaderId = signup("next@example.com", "차기팀장", "01077778888");
        addMember(host, newLeaderId, TeamRole.MANAGER);

        var second = whileHolding(
                () -> teamService.delegate(hostLeaderId, host.getId(), new DelegateLeaderRequest(newLeaderId)),
                () -> requestService.accept(hostLeaderId, requestOfA.getId()));

        assertFailsWith(second, ErrorCode.FORBIDDEN);
        assertThat(games.count()).isZero();
        assertThat(statusOfRequest()).isEqualTo(RequestStatus.PENDING);
    }
}
