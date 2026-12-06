CREATE TABLE game (
    id           BIGINT      NOT NULL AUTO_INCREMENT,
    post_id      BIGINT      NOT NULL,
    home_team_id BIGINT      NOT NULL,
    away_team_id BIGINT      NOT NULL,
    -- UTC. 종료 시각은 글의 시작 시각 + 진행 시간이다. 겹침은 [match_at, end_at) 구간으로 본다.
    match_at     DATETIME(6) NOT NULL,
    end_at       DATETIME(6) NOT NULL,
    -- SCHEDULED, FINISHED, CANCELED, NO_SHOW. 스코어·취소 정보 컬럼은 경기 기능(PR 10)이 추가한다.
    status       VARCHAR(20) NOT NULL,
    created_at   DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_game_post FOREIGN KEY (post_id) REFERENCES match_post (id),
    CONSTRAINT fk_game_home_team FOREIGN KEY (home_team_id) REFERENCES team (id),
    CONSTRAINT fk_game_away_team FOREIGN KEY (away_team_id) REFERENCES team (id),
    -- 팀의 예정 경기가 시간대와 겹치는지 홈·원정 각각에서 찾는다.
    INDEX idx_game_home_status_match (home_team_id, status, match_at),
    INDEX idx_game_away_status_match (away_team_id, status, match_at)
);
