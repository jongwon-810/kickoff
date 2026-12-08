package com.kickoff.post.dto;

import com.kickoff.post.domain.FeePolicy;
import com.kickoff.post.domain.PostFormat;
import com.kickoff.post.domain.PostStatus;
import com.kickoff.post.service.TeamPostView;
import java.time.Instant;

/** 팀의 글 목록의 한 건. {@link PostResponse}의 필드에 받은 신청 수와 답하지 않은 신청 수를 더했다. */
public record TeamPostResponse(
        Long id,
        PostStatus status,
        Instant matchAt,
        int durationMin,
        PostFormat format,
        FeePolicy feePolicy,
        String note,
        PostResponse.Host host,
        PostResponse.StadiumInfo stadium,
        long requestCount,
        long pendingCount) {

    public static TeamPostResponse from(TeamPostView view) {
        var post = view.post();
        return new TeamPostResponse(post.getId(), post.getStatus(), post.getMatchAt(), post.getDurationMin(),
                post.getFormat(), post.getFeePolicy(), post.getNote(), PostResponse.Host.from(post.getHostTeam()),
                PostResponse.StadiumInfo.from(post.getStadium()), view.requestCount(), view.pendingCount());
    }
}
