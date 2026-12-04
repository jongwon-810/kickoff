CREATE TABLE match_post (
    id           BIGINT       NOT NULL AUTO_INCREMENT,
    host_team_id BIGINT       NOT NULL,
    stadium_id   BIGINT       NOT NULL,
    -- UTC로 저장하고 화면에서 KST로 보여 준다.
    match_at     DATETIME(6)  NOT NULL,
    duration_min INT          NOT NULL,
    -- 지금은 11:11뿐이다. 풋살 등을 넣을 때 값을 추가한다.
    format       VARCHAR(20)  NOT NULL,
    fee_policy   VARCHAR(20)  NOT NULL,
    note         VARCHAR(200) NULL,
    -- OPEN, CLOSED(수락됨), CANCELED(삭제). 삭제해도 행은 남긴다.
    status       VARCHAR(20)  NOT NULL,
    created_at   DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_match_post_team FOREIGN KEY (host_team_id) REFERENCES team (id),
    CONSTRAINT fk_match_post_stadium FOREIGN KEY (stadium_id) REFERENCES stadium (id),
    -- 목록은 모집 중인 글을 경기 시각 순으로 읽는다.
    INDEX idx_match_post_status_match_at (status, match_at)
);
