-- 평가(매너 점수). 노쇼 신고도 같은 테이블에 남긴다(PR 11-2): no_show, disputed_at, manner_score NULL.
CREATE TABLE review (
    id             BIGINT      NOT NULL AUTO_INCREMENT,
    game_id        BIGINT      NOT NULL,
    -- 평가를 쓴 팀과 받은 팀. 팀 행은 지우지 않고 가리기만 하므로 참조가 끊기지 않는다.
    -- 일부러 FK를 걸지 않는다: InnoDB는 FK가 있는 insert가 부모 팀 행에 공유 잠금을 걸어서,
    -- 이어지는 "상대 팀 합계 갱신"(배타 잠금)으로 승격하는 두 평가가 서로 기다리는 교착이 생긴다.
    writer_team_id BIGINT      NOT NULL,
    target_team_id BIGINT      NOT NULL,
    manner_score   INT         NULL,
    no_show        BOOLEAN     NOT NULL DEFAULT FALSE,
    disputed_at    DATETIME(6) NULL,
    created_at     DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_review_game FOREIGN KEY (game_id) REFERENCES game (id),
    -- 한 경기에 팀당 한 건. 경기 행 잠금이 먼저 막고, 이것은 마지막 방어선이다.
    UNIQUE KEY uk_review_game_writer (game_id, writer_team_id),
    INDEX idx_review_target (target_team_id)
);
