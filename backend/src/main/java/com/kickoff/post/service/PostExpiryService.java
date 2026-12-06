package com.kickoff.post.service;

import com.kickoff.post.domain.PostStatus;
import com.kickoff.post.repository.MatchPostRepository;
import com.kickoff.request.repository.MatchRequestRepository;
import java.time.Clock;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** 시작 시각이 지난 모집글의 마감. 글 한 건씩 별도 트랜잭션이라 한 건의 실패가 나머지를 막지 않는다. */
@Service
public class PostExpiryService {

    private final MatchPostRepository posts;
    private final MatchRequestRepository requests;
    private final Clock clock;

    public PostExpiryService(MatchPostRepository posts, MatchRequestRepository requests, Clock clock) {
        this.posts = posts;
        this.requests = requests;
        this.clock = clock;
    }

    /**
     * 글 행을 잠근 뒤 아직 OPEN이고 시작 시각이 지났는지 다시 확인해 EXPIRED로 바꾸고, 대기 신청은 거절 처리한다
     * (글 삭제 때와 같은 처리). 그 사이 수락되었거나 삭제되었으면 아무것도 하지 않고 false를 돌려준다.
     * 수락과 같은 글 행 잠금에서 차례로 처리되므로 둘 중 하나만 적용된다.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public boolean expire(long postId) {
        var post = posts.findByIdForUpdate(postId).orElse(null);
        if (post == null || post.getStatus() != PostStatus.OPEN || post.getMatchAt().isAfter(clock.instant())) {
            return false;
        }
        post.expire();
        // 글을 먼저 반영해 두고 대기 신청을 거절한다.
        posts.flush();
        requests.rejectPendingByPostId(postId);
        return true;
    }
}
