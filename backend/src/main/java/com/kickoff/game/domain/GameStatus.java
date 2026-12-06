package com.kickoff.game.domain;

/** 경기 상태. 수락으로 만들어진 경기는 SCHEDULED이고, 나머지 전이는 경기 기능(PR 10, 11)이 만든다. */
public enum GameStatus {
    SCHEDULED,
    FINISHED,
    CANCELED,
    NO_SHOW
}
