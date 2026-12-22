package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.notification.domain.Notification;
import com.kickoff.notification.domain.NotificationType;
import com.kickoff.post.service.PostExpiryService;
import com.kickoff.team.domain.Team;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 신청·수락·거절·글 삭제가 알림을 만드는지(알림 설계 5장). 홈 팀이 글을 올리고 원정 팀이 신청한다. */
class RequestNotificationTest extends GameTestBase {

    @Autowired
    PostExpiryService postExpiry;

    long thirdLeaderId;
    Team third;
    Instant matchAt;

    @BeforeEach
    void 세_번째_팀을_준비한다() {
        thirdLeaderId = signup("third@example.com", "셋팀장", "01077778888");
        third = newTeam(thirdLeaderId, "THIRD234");
        matchAt = inHours(48);
    }

    MvcTestResult apply(long caller, Team team, long postId) {
        return call(HttpMethod.POST, "/api/v1/posts/" + postId + "/requests", caller,
                "{\"applicantTeamId\":%d}".formatted(team.getId()));
    }

    List<Notification> of(long memberId) {
        return notifications.findAll().stream().filter(n -> n.getMemberId() == memberId).toList();
    }

    @Test
    void 신청하면_글_팀_팀장과_운영진이_받는다() {
        var post = newPost(home, stadium, matchAt);
        assertThat(apply(awayLeaderId, away, post.getId())).hasStatus(HttpStatus.CREATED);

        assertThat(notifications.findAll()).extracting(Notification::getMemberId)
                .containsExactlyInAnyOrder(homeLeaderId, homeManagerId);
        assertThat(of(homeLeaderId).get(0).getType()).isEqualTo(NotificationType.REQUEST_RECEIVED);
    }

    @Test
    void 이미_신청해_409이면_알림이_더_생기지_않는다() {
        var post = newPost(home, stadium, matchAt);
        apply(awayLeaderId, away, post.getId());
        assertThat(apply(awayManagerId, away, post.getId())).hasStatus(HttpStatus.CONFLICT);

        assertThat(notifications.count()).isEqualTo(2);
    }

    @Test
    void 거절하면_신청_팀이_받는다() {
        var request = newRequest(newPost(home, stadium, matchAt), away);
        assertThat(post("/api/v1/requests/" + request.getId() + "/reject", homeLeaderId)).hasStatus(HttpStatus.OK);

        assertThat(notifications.findAll()).extracting(Notification::getMemberId)
                .containsExactlyInAnyOrder(awayLeaderId, awayManagerId);
        assertThat(of(awayLeaderId).get(0).getMessage()).isEqualTo("FC 홈이 신청을 거절했어요");
    }

    @Test
    void 수락하면_두_팀이_경기_확정을_받고_다른_대기_팀은_마감을_받는다() {
        var post = newPost(home, stadium, matchAt);
        var request = newRequest(post, away);
        newRequest(post, third);
        assertThat(post("/api/v1/requests/" + request.getId() + "/accept", homeLeaderId)).hasStatus(HttpStatus.OK);

        assertThat(of(awayLeaderId)).extracting(Notification::getType)
                .containsExactly(NotificationType.GAME_CONFIRMED);
        assertThat(of(homeMemberId)).extracting(Notification::getType)
                .containsExactly(NotificationType.GAME_CONFIRMED);
        assertThat(of(homeLeaderId)).isEmpty();
        assertThat(of(thirdLeaderId)).singleElement().satisfies(n -> {
            assertThat(n.getType()).isEqualTo(NotificationType.REQUEST_REJECTED);
            assertThat(n.getMessage()).startsWith("다른 팀과 경기가 잡혀 ").endsWith(" 신청이 마감됐어요");
        });
    }

    @Test
    void 모집글을_지우면_대기_팀이_받는다() {
        var post = newPost(home, stadium, matchAt);
        newRequest(post, away);
        assertThat(call(HttpMethod.DELETE, "/api/v1/posts/" + post.getId(), homeLeaderId, null))
                .hasStatus(HttpStatus.NO_CONTENT);

        assertThat(of(awayLeaderId)).singleElement()
                .satisfies(n -> assertThat(n.getMessage()).startsWith("FC 홈이 ").endsWith(" 모집글을 내렸어요"));
        assertThat(of(homeManagerId)).isEmpty();
    }

    @Test
    void 글이_만료되면_알림이_없다() {
        var post = newPost(home, stadium, inHours(-1));
        newRequest(post, away);
        assertThat(postExpiry.expire(post.getId())).isTrue();

        assertThat(notifications.count()).isZero();
    }
}
