package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.request.dto.ApplyRequest;
import com.kickoff.request.service.RequestService;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import com.kickoff.team.service.TeamService;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;

/** 팀을 지울 때 그 팀이 낸 신청과 그 팀 글의 신청도 함께 정리된다(경기가 생기기 전까지의 규칙). */
class RequestTeamDeleteTest extends RequestTestSupport {

    @Autowired
    TeamService teamService;

    @Autowired
    RequestService requestService;

    long applicantLeaderId;
    long hostLeaderId;
    Team applicant;
    Team host;

    @BeforeEach
    void 팀을_준비한다() {
        applicantLeaderId = signup("kim@example.com", "김팀장", "01012345678");
        hostLeaderId = signup("jung@example.com", "정주최", "01044443333");
        applicant = newTeam(applicantLeaderId, "FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        host = newTeam(hostLeaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "WXYZ2345");
    }

    @Test
    void 신청을_낸_팀을_삭제하면_신청_행이_사라지고_글은_남는다() {
        var post = newPost(host, newStadium(), inHours(48));
        newRequest(post, applicant);

        var result = call(HttpMethod.DELETE, "/api/v1/teams/" + applicant.getId(), applicantLeaderId, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(matchRequests.count()).isZero();
        assertThat(matchPosts.count()).isEqualTo(1);
        assertThat(teams.existsById(host.getId())).isTrue();
    }

    @Test
    void 주최_팀을_삭제하면_글과_그_신청이_사라지고_신청한_팀은_남는다() {
        var post = newPost(host, newStadium(), inHours(48));
        newRequest(post, applicant);

        var result = call(HttpMethod.DELETE, "/api/v1/teams/" + host.getId(), hostLeaderId, null);

        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(matchRequests.count()).isZero();
        assertThat(matchPosts.count()).isZero();
        assertThat(teams.existsById(applicant.getId())).isTrue();
    }

    /** 삭제가 글을 지운 뒤에 시작한 신청은 글 잠금을 기다렸다가 사라진 글을 만난다. */
    @Test
    void 팀_삭제가_먼저_끝나면_신청은_404로_끝난다() {
        var post = newPost(host, newStadium(), inHours(48));

        var second = whileHolding(
                () -> teamService.delete(hostLeaderId, host.getId()),
                () -> requestService.apply(applicantLeaderId, post.getId(), new ApplyRequest(applicant.getId(), null)));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.NOT_FOUND));
        assertThat(matchRequests.count()).isZero();
        assertThat(teams.existsById(host.getId())).isFalse();
    }

    /**
     * 신청이 글 잠금을 쥔 채 커밋되기 전에 시작한 삭제는, 글을 먼저 잠그지 않으면 새 신청을 지우지 못하고
     * 글을 지우다 외래 키에 걸린다. 글을 먼저 잠그면 신청이 커밋된 뒤에 신청까지 지운다.
     */
    @Test
    void 신청이_먼저_끝나면_팀_삭제는_그_신청까지_지우고_성공한다() throws Exception {
        var post = newPost(host, newStadium(), inHours(48));

        var second = whileHolding(
                () -> requestService.apply(applicantLeaderId, post.getId(), new ApplyRequest(applicant.getId(), null)),
                () -> {
                    teamService.delete(hostLeaderId, host.getId());
                    return null;
                });

        second.get(10, TimeUnit.SECONDS);

        assertThat(matchRequests.count()).isZero();
        assertThat(matchPosts.count()).isZero();
        assertThat(teams.existsById(host.getId())).isFalse();
        assertThat(teams.existsById(applicant.getId())).isTrue();
    }
}
