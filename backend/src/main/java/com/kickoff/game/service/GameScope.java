package com.kickoff.game.service;

import com.kickoff.game.domain.GameStatus;
import java.util.Set;

/** 경기 목록의 범위. ACTIVE는 예정 경기(끝났지만 결과가 확정되지 않은 경기 포함), PAST는 끝났거나 취소된 경기. */
public enum GameScope {
    ACTIVE(Set.of(GameStatus.SCHEDULED)),
    PAST(Set.of(GameStatus.FINISHED, GameStatus.CANCELED, GameStatus.NO_SHOW));

    private final Set<GameStatus> statuses;

    GameScope(Set<GameStatus> statuses) {
        this.statuses = statuses;
    }

    public Set<GameStatus> statuses() {
        return statuses;
    }
}
