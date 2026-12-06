package com.kickoff.request.dto;

import com.kickoff.game.domain.Game;
import java.time.Instant;

/** 수락 결과. 신청 목록은 화면이 다시 읽으므로 확정된 경기만 알려 준다. 연락처는 경기 화면(PR 10)에서 공개한다. */
public record AcceptResponse(Long gameId, Instant matchAt, Instant endAt) {

    public static AcceptResponse from(Game game) {
        return new AcceptResponse(game.getId(), game.getMatchAt(), game.getEndAt());
    }
}
