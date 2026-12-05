package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

class MatchRequestSchemaTest extends RequestTestSupport {

    @Test
    void 신청을_저장하고_다시_읽으면_값이_같다() {
        var host = newTeam(signup("kim@example.com", "김팀장", "01012345678"), "ABCD2345");
        var applicant = newTeam(signup("lee@example.com", "이팀장", "01099998888"), "WXYZ2345");
        var post = newPost(host, newStadium(), inHours(48));

        var saved = matchRequests.save(new MatchRequest(post, applicant, "같이 해요"));

        var found = matchRequests.findById(saved.getId()).orElseThrow();
        assertThat(found.getStatus()).isEqualTo(RequestStatus.PENDING);
        assertThat(found.getMessage()).isEqualTo("같이 해요");
        assertThat(found.getApplicantTeam().getId()).isEqualTo(applicant.getId());
        assertThat(found.getPost().getId()).isEqualTo(post.getId());
        assertThat(found.getCreatedAt()).isNotNull();
    }

    @Test
    void 같은_글에_같은_팀의_신청은_두_건_저장되지_않는다() {
        var host = newTeam(signup("kim@example.com", "김팀장", "01012345678"), "ABCD2345");
        var applicant = newTeam(signup("lee@example.com", "이팀장", "01099998888"), "WXYZ2345");
        var post = newPost(host, newStadium(), inHours(48));
        matchRequests.saveAndFlush(new MatchRequest(post, applicant, null));

        assertThatThrownBy(() -> matchRequests.saveAndFlush(new MatchRequest(post, applicant, null)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void 다른_팀은_같은_글에_신청할_수_있다() {
        var host = newTeam(signup("kim@example.com", "김팀장", "01012345678"), "ABCD2345");
        var first = newTeam(signup("lee@example.com", "이팀장", "01099998888"), "WXYZ2345");
        var second = newTeam(signup("park@example.com", "박팀장", "01055556666"), "QRST2345");
        var post = newPost(host, newStadium(), inHours(48));

        matchRequests.saveAndFlush(new MatchRequest(post, first, null));
        matchRequests.saveAndFlush(new MatchRequest(post, second, null));

        assertThat(matchRequests.count()).isEqualTo(2);
    }
}
