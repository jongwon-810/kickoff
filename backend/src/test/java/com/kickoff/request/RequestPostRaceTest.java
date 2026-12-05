package com.kickoff.request;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.kickoff.global.error.BusinessException;
import com.kickoff.global.error.ErrorCode;
import com.kickoff.post.domain.MatchPost;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.post.dto.UpdatePostRequest;
import com.kickoff.post.service.PostService;
import com.kickoff.request.domain.RequestStatus;
import com.kickoff.request.dto.ApplyRequest;
import com.kickoff.request.service.RequestService;
import com.kickoff.team.domain.SkillLevel;
import com.kickoff.team.domain.Team;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** 신청과 글 수정·삭제가 겹칠 때. 모두 글 행의 잠금에서 차례로 처리된다. */
class RequestPostRaceTest extends RequestTestSupport {

    @Autowired
    RequestService requestService;

    @Autowired
    PostService postService;

    long applicantLeaderId;
    long hostLeaderId;
    Team applicant;
    MatchPost post;
    ApplyRequest apply;

    @BeforeEach
    void 글을_준비한다() {
        applicantLeaderId = signup("kim@example.com", "김팀장", "01012345678");
        hostLeaderId = signup("jung@example.com", "정주최", "01044443333");
        applicant = newTeam(applicantLeaderId, "FC 번개", "서울 마포구", SkillLevel.INTERMEDIATE, "ABCD2345");
        var host = newTeam(hostLeaderId, "FC 주최", "서울 중구", SkillLevel.ADVANCED, "WXYZ2345");
        post = newPost(host, newStadium(), inHours(48));
        apply = new ApplyRequest(applicant.getId(), null);
    }

    private RequestStatus onlyRequestStatus() {
        return matchRequests.findAll().getFirst().getStatus();
    }

    @Test
    void 신청이_먼저_끝나고_삭제가_이어지면_신청이_거절_상태가_된다() throws Exception {
        var second = whileHolding(
                () -> requestService.apply(applicantLeaderId, post.getId(), apply),
                () -> {
                    postService.cancel(hostLeaderId, post.getId());
                    return null;
                });

        second.get(10, TimeUnit.SECONDS);

        assertThat(matchPosts.findById(post.getId()).orElseThrow().getStatus()).isEqualTo(PostStatus.CANCELED);
        assertThat(onlyRequestStatus()).isEqualTo(RequestStatus.REJECTED);
    }

    @Test
    void 삭제가_먼저_끝나면_신청은_POST_NOT_OPEN으로_실패하고_신청이_남지_않는다() {
        var second = whileHolding(
                () -> postService.cancel(hostLeaderId, post.getId()),
                () -> requestService.apply(applicantLeaderId, post.getId(), apply));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.POST_NOT_OPEN));
        assertThat(matchRequests.count()).isZero();
    }

    @Test
    void 신청이_먼저_끝나면_일시_수정은_POST_HAS_PENDING_REQUESTS로_실패한다() {
        var newTime = inHours(72);

        var second = whileHolding(
                () -> requestService.apply(applicantLeaderId, post.getId(), apply),
                () -> postService.update(hostLeaderId, post.getId(), new UpdatePostRequest(null, newTime, null, null, null)));

        assertThatThrownBy(() -> second.get(10, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause().isInstanceOfSatisfying(BusinessException.class,
                        e -> assertThat(e.code()).isEqualTo(ErrorCode.POST_HAS_PENDING_REQUESTS));
        assertThat(matchPosts.findById(post.getId()).orElseThrow().getMatchAt()).isEqualTo(post.getMatchAt());
    }
}
