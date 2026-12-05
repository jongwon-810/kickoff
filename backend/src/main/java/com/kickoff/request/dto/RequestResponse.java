package com.kickoff.request.dto;

import com.kickoff.post.dto.PostResponse;
import com.kickoff.request.domain.MatchRequest;
import com.kickoff.request.domain.RequestStatus;
import java.time.Instant;

/**
 * 신청 한 건. 신청 팀의 신뢰 지표와 대상 글을 함께 담는다. 전화번호와 초대 코드는 넣지 않는다.
 * 신청 팀, 글, 글의 주최 팀과 구장을 미리 읽어 둔 신청만 바꿀 수 있다(트랜잭션 밖에서는 지연 로딩이 안 된다).
 */
public record RequestResponse(
        Long id,
        RequestStatus status,
        String message,
        Instant createdAt,
        PostResponse.Host applicant,
        PostResponse post) {

    public static RequestResponse from(MatchRequest request) {
        return new RequestResponse(request.getId(), request.getStatus(), request.getMessage(),
                request.getCreatedAt(), PostResponse.Host.from(request.getApplicantTeam()),
                PostResponse.from(request.getPost(), null, null));
    }
}
