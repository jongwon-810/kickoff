package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.request.service.RequestService;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.domain.TeamRole;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 신청 취소(신청 팀의 팀장·운영진)와 거절(주최 팀장). 대기 중인 신청만 바뀐다. */
class RequestCancelRejectTest extends RequestTestSupport {

    @Autowired
    RequestService requestService;

    long leaderId;
    long managerId;
    long memberId;
    long hostLeaderId;
    long hostManagerId;
    long outsiderId;
    Team team;
    Team host;
    MatchRequest request;
    String cancelUri;
    String rejectUri;

    @BeforeEach
    void 신청을_준비한다() {
        leaderId = signup("kim@example.com", "김팀장", "01012345678");
        managerId = signup("lee@example.com", "이운영", "01099998888");
        memberId = signup("choi@example.com", "최멤버", "01077776666");
        hostLeaderId = signup("jung@example.com", "정주최", "01044443333");
        hostManagerId = signup("han@example.com", "한운영", "01022221111");
        outsiderId = signup("park@example.com", "박감독", "01055556666");
        team = newTeam(leaderId, "FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        addMember(team, managerId, TeamRole.MANAGER);
        addMember(team, memberId, TeamRole.MEMBER);
        host = newTeam(hostLeaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "WXYZ2345");
        addMember(host, hostManagerId, TeamRole.MANAGER);
        var post = newPost(host, newStadium(), inHours(48));
        request = newRequest(post, team);
        cancelUri = "/api/v1/requests/" + request.getId();
        rejectUri = cancelUri + "/reject";
    }

    private RequestStatus statusInDb() {
        return matchRequests.findById(request.getId()).orElseThrow().getStatus();
    }

    // ---- 취소 ----

    @Test
    void 신청_팀의_팀장은_대기_신청을_취소한다() {
        assertThat(call(HttpMethod.DELETE, cancelUri, leaderId, null)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(statusInDb()).isEqualTo(RequestStatus.CANCELED);
        assertThat(matchRequests.count()).isEqualTo(1);
    }

    @Test
    void 신청_팀의_운영진도_취소할_수_있다() {
        assertThat(call(HttpMethod.DELETE, cancelUri, managerId, null)).hasStatus(HttpStatus.NO_CONTENT);

        assertThat(statusInDb()).isEqualTo(RequestStatus.CANCELED);
    }

    @Test
    void 멤버와_주최_팀장과_다른_팀은_취소할_수_없다() {
        assertThat(call(HttpMethod.DELETE, cancelUri, memberId, null)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(call(HttpMethod.DELETE, cancelUri, hostLeaderId, null)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(call(HttpMethod.DELETE, cancelUri, outsiderId, null)).hasStatus(HttpStatus.FORBIDDEN);

        assertThat(statusInDb()).isEqualTo(RequestStatus.PENDING);
    }

    @Test
    void 대기가_아닌_신청의_취소는_409_REQUEST_NOT_PENDING이다() {
        for (var status : new RequestStatus[] {RequestStatus.CANCELED, RequestStatus.REJECTED,
                RequestStatus.ACCEPTED}) {
            setRequestStatus(request, status);

            var result = call(HttpMethod.DELETE, cancelUri, leaderId, null);

            assertThat(result).hasStatus(HttpStatus.CONFLICT);
            assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("REQUEST_NOT_PENDING");
        }
    }

    @Test
    void 없는_신청의_취소는_404이고_비로그인은_401이다() {
        assertThat(call(HttpMethod.DELETE, "/api/v1/requests/999999", leaderId, null))
                .hasStatus(HttpStatus.NOT_FOUND);
        assertThat(call(HttpMethod.DELETE, cancelUri, null, null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    // ---- 거절 ----

    @Test
    void 주최_팀장이_거절하면_200과_거절_상태를_돌려준다() {
        var result = call(HttpMethod.POST, rejectUri, hostLeaderId, null);

        assertThat(result).hasStatusOk();
        assertThat(result).bodyJson().extractingPath("$.status").isEqualTo("REJECTED");
        assertThat(result).bodyJson().extractingPath("$.applicant.name").isEqualTo("FC 번개");
        assertThat(statusInDb()).isEqualTo(RequestStatus.REJECTED);
    }

    @Test
    void 주최_운영진과_신청_팀_사람은_거절할_수_없다() {
        assertThat(call(HttpMethod.POST, rejectUri, hostManagerId, null)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(call(HttpMethod.POST, rejectUri, leaderId, null)).hasStatus(HttpStatus.FORBIDDEN);
        assertThat(call(HttpMethod.POST, rejectUri, outsiderId, null)).hasStatus(HttpStatus.FORBIDDEN);

        assertThat(statusInDb()).isEqualTo(RequestStatus.PENDING);
    }

    @Test
    void 대기가_아닌_신청의_거절은_409_REQUEST_NOT_PENDING이다() {
        setRequestStatus(request, RequestStatus.CANCELED);

        var result = call(HttpMethod.POST, rejectUri, hostLeaderId, null);

        assertThat(result).hasStatus(HttpStatus.CONFLICT);
        assertThat(result).bodyJson().extractingPath("$.code").isEqualTo("REQUEST_NOT_PENDING");
    }

    @Test
    void 없는_신청의_거절은_404이고_비로그인은_401이다() {
        assertThat(call(HttpMethod.POST, "/api/v1/requests/999999/reject", hostLeaderId, null))
                .hasStatus(HttpStatus.NOT_FOUND);
        assertThat(call(HttpMethod.POST, rejectUri, null, null)).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    // ---- 확인 순서: 권한이 상태보다 먼저다 ----

    @Test
    void 거절된_신청을_권한_없는_사람이_취소하면_409가_아니라_403이다() {
        setRequestStatus(request, RequestStatus.REJECTED);

        assertThat(call(HttpMethod.DELETE, cancelUri, outsiderId, null)).hasStatus(HttpStatus.FORBIDDEN);
    }

    @Test
    void 취소된_신청을_권한_없는_사람이_거절하면_403이다() {
        setRequestStatus(request, RequestStatus.CANCELED);

        assertThat(call(HttpMethod.POST, rejectUri, outsiderId, null)).hasStatus(HttpStatus.FORBIDDEN);
    }

    // ---- 겹침 ----

    /** 취소가 글 잠금을 쥔 채 커밋되기 전에 시작한 거절은 기다렸다가 이미 취소된 신청을 만난다. */
    @Test
    void 취소와_거절이_겹치면_한쪽만_성공한다() {
        var second = whileHolding(
                () -> requestService.cancel(leaderId, request.getId()),
                () -> requestService.reject(hostLeaderId, request.getId()));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.REQUEST_NOT_PENDING));
        assertThat(statusInDb()).isEqualTo(RequestStatus.CANCELED);
    }
}
