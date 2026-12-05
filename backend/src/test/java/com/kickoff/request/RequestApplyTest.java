package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;

import com.kickoff.post.domain.MatchPost;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** 신청과 재신청. 신청 팀의 팀장·운영진만, 모집 중이고 시작 전인 남의 글에만 할 수 있다. */
class RequestApplyTest extends RequestTestSupport {

    long leaderId;
    long managerId;
    long memberId;
    long outsiderId;
    long hostLeaderId;
    Team team;
    Team host;
    MatchPost post;
    String uri;

    @BeforeEach
    void 글을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        managerId = signup("lee@example.com", "이운영", "01099998888");
        memberId = signup("choi@example.com", "최멤버", "01077776666");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        hostLeaderId = signup("jung@example.com", "정주최", "01044443333");
        team = newTeam(leaderId, "FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        addMember(team, managerId, TeamRole.MANAGER);
        addMember(team, memberId, TeamRole.MEMBER);
        host = newTeam(hostLeaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "WXYZ2345");
        post = newPost(host, newStadium(), inHours(48));
        uri = "/api/v1/posts/" + post.getId() + "/requests";
    }

    private MvcTestResult apply(Long caller, long teamId, String message) {
        var body = message == null
                ? "{\"applicantTeamId\":%d}".formatted(teamId)
                : "{\"applicantTeamId\":%d,\"message\":\"%s\"}".formatted(teamId, message);
        return call(HttpMethod.POST, uri, caller, body);
    }

    @Test
    void 팀장이_신청하면_201과_대기_상태를_돌려준다() {
        var result = apply(leaderId, team.getId(), "같이 해요");

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("PENDING");
        assertThat(result).bodyJson().extractingPath("$.message").isEqualTo("같이 해요");
        assertThat(result).bodyJson().extractingPath("$.applicant.name").isEqualTo("FC 번개");
        assertThat(result).bodyJson().extractingPath("$.post.id").isEqualTo(post.getId().intValue());
        assertThat(result).bodyText()
                .doesNotContain("01012345678").doesNotContain("ABCD2345").doesNotContain("inviteCode");
        assertThat(matchRequests.count()).isEqualTo(1);
    }

    @Test
    void 운영진도_신청할_수_있다() {
        assertThat(apply(managerId, team.getId(), null)).hasStatus(HttpStatus.CREATED);
    }

    @Test
    void 멤버와_다른_팀_사람과_없는_팀으로는_403이다() {
        assertThat(apply(memberId, team.getId(), null)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(apply(outsiderId, team.getId(), null)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(apply(leaderId, team.getId() + 1000, null)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(matchRequests.count()).isZero();
    }

    @Test
    void 비로그인은_401이다() {
        assertThat(apply(null, team.getId(), null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void 없는_글이면_404이다() {
        var result = call(HttpMethod.POST, "/api/v1/posts/999999/requests", leaderId,
                "{\"applicantTeamId\":%d}".formatted(team.getId()));

        assertThat(result).hasStatus(HttpStatus.NOT_FOUND);
    }

    @Test
    void 자기_팀_글에는_409_OWN_POST_REQUEST이다() {
        var result = apply(hostLeaderId, host.getId(), null);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("OWN_POST_REQUEST");
    }

    @Test
    void 마감된_글과_삭제된_글에는_409_POST_NOT_OPEN이다() {
        setPostStatus(post, "CLOSED");
        var closed = apply(leaderId, team.getId(), null);
        setPostStatus(post, "CANCELED");
        var canceled = apply(leaderId, team.getId(), null);

        assertThat(closed).hasStatus(HttpStatus.CONFLICT);
        assertThat(closed).bodyJson().extractingPath("$.code").isEqualTo("POST_NOT_OPEN");
        assertThat(canceled).hasStatus(HttpStatus.CONFLICT);
        assertThat(canceled).bodyJson().extractingPath("$.code").isEqualTo("POST_NOT_OPEN");
    }

    @Test
    void 시작_시각이_막_지난_모집_중인_글에는_409_POST_NOT_OPEN이다() {
        var started = newPost(host, newStadium("연희구장", "서울 서대문구", 37.5791, 126.9368), inHours(-1));

        var result = call(HttpMethod.POST, "/api/v1/posts/" + started.getId() + "/requests", leaderId,
                "{\"applicantTeamId\":%d}".formatted(team.getId()));

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("POST_NOT_OPEN");
    }

    @Test
    void 이미_신청한_팀의_두_번째_신청은_409_ALREADY_REQUESTED이다() {
        apply(leaderId, team.getId(), null);

        var second = apply(managerId, team.getId(), null);

        assertThat(second).hasStatus(HttpStatus.CONFLICT);
        assertThat(second).bodyJson().extractingPath("$.code").isEqualTo("ALREADY_REQUESTED");
        assertThat(matchRequests.count()).isEqualTo(1);
    }

    @Test
    void 수락된_신청이_있는_팀의_신청도_409_ALREADY_REQUESTED이다() {
        var existing = newRequest(post, team);
        setRequestStatus(existing, RequestStatus.ACCEPTED);

        var result = apply(leaderId, team.getId(), null);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("ALREADY_REQUESTED");
    }

    @Test
    void 다른_팀은_같은_글에_둘_다_신청할_수_있다() {
        var otherLeader = signup("han@example.com", "한팀장", "01022221111");
        var other = newTeam(otherLeader, "FC 질풍", "서울 강남구", SkillLevel.BEGINNER, "QRST2345");

        assertThat(apply(leaderId, team.getId(), null)).hasStatus(HttpStatus.CREATED);
        assertThat(apply(otherLeader, other.getId(), null)).hasStatus(HttpStatus.CREATED);
        assertThat(matchRequests.count()).isEqualTo(2);
    }

    @Test
    void 취소한_뒤_다시_신청하면_같은_행이_대기가_되고_메시지가_바뀐다() {
        var existing = newRequest(post, team);
        setRequestStatus(existing, RequestStatus.CANCELED);

        var result = apply(leaderId, team.getId(), "다시 신청해요");

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(result).bodyJson().extractingPath("$.id").isEqualTo(existing.getId().intValue());
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("PENDING");
        assertThat(result).bodyJson().extractingPath("$.message").isEqualTo("다시 신청해요");
        assertThat(matchRequests.count()).isEqualTo(1);
    }

    @Test
    void 거절된_팀은_다시_신청할_수_없다() {
        var existing = newRequest(post, team);
        setRequestStatus(existing, RequestStatus.REJECTED);

        var result = apply(leaderId, team.getId(), null);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("REQUEST_REJECTED");
    }

    @Test
    void 메시지가_201자이면_400이다() {
        assertThat(apply(leaderId, team.getId(), "가".repeat(201))).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(apply(leaderId, team.getId(), "가".repeat(200))).hasStatus(HttpStatus.CREATED);
    }

    @Test
    void 신청_팀_id가_없으면_400이다() {
        assertThat(call(HttpMethod.POST, uri, leaderId, "{}")).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void 공백뿐인_메시지는_없는_것으로_저장한다() {
        var result = apply(leaderId, team.getId(), "   ");

        assertThat(result).hasStatus(HttpStatus.CREATED);
        assertThat(matchRequests.findAll().getFirst().getMessage()).isNull();
    }
}
