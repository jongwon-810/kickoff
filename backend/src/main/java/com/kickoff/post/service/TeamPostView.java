package com.kickoff.post.service;

import com.kickoff.post.domain.MatchPost;

/** 팀의 글 목록의 한 건. requestCount는 취소를 뺀 받은 신청 수, pendingCount는 그중 답하지 않은 수. */
public record TeamPostView(MatchPost post, long requestCount, long pendingCount) {
}
