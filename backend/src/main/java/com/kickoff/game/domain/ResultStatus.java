package com.kickoff.game.domain;

/** 스코어의 진행 상태. 확정(CONFIRMED)되면 경기 상태가 FINISHED가 된다. */
public enum ResultStatus {
    /** 아직 제안된 스코어가 없다. */
    NONE,
    /** 한 팀이 제안했고 상대의 확인을 기다린다. */
    PROPOSED,
    /** 상대가 이의를 냈다. 어느 쪽이든 새 스코어를 다시 제안할 수 있다. */
    DISPUTED,
    CONFIRMED
}
