CREATE TABLE match_request (
    id                BIGINT       NOT NULL AUTO_INCREMENT,
    post_id           BIGINT       NOT NULL,
    applicant_team_id BIGINT       NOT NULL,
    message           VARCHAR(200) NULL,
    -- PENDING, ACCEPTED(수락됨), REJECTED(거절됨), CANCELED(신청 팀이 취소). 취소한 신청은 같은 행을 PENDING으로 되돌려 다시 낸다.
    status            VARCHAR(20)  NOT NULL,
    created_at        DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT fk_match_request_post FOREIGN KEY (post_id) REFERENCES match_post (id),
    CONSTRAINT fk_match_request_team FOREIGN KEY (applicant_team_id) REFERENCES team (id),
    -- 한 팀은 한 글에 한 행만 가진다. 글의 신청 목록 조회에도 쓰인다.
    CONSTRAINT uk_match_request_post_team UNIQUE (post_id, applicant_team_id),
    -- 팀이 보낸 신청을 최신순으로 읽는다.
    INDEX idx_match_request_team_created (applicant_team_id, created_at)
);
