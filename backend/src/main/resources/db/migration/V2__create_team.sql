CREATE TABLE team (
    id          BIGINT      NOT NULL AUTO_INCREMENT,
    name        VARCHAR(20) NOT NULL,
    region      VARCHAR(20) NOT NULL,
    skill_level VARCHAR(20) NOT NULL,
    sport_type  VARCHAR(20) NOT NULL,
    -- 코드는 코드에서 대문자로 정리한다. 글자 그대로 비교한다.
    invite_code CHAR(8)     COLLATE utf8mb4_0900_bin NOT NULL,
    created_at  DATETIME(6) NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_team_invite_code UNIQUE (invite_code)
);

CREATE TABLE team_member (
    id             BIGINT      NOT NULL AUTO_INCREMENT,
    team_id        BIGINT      NOT NULL,
    member_id      BIGINT      NOT NULL,
    role           VARCHAR(20) NOT NULL,
    joined_at      DATETIME(6) NOT NULL,
    -- 팀장 행에만 값이 있다. NULL은 unique에 걸리지 않으므로 팀마다 팀장 행은 하나다.
    leader_team_id BIGINT      AS (CASE WHEN role = 'LEADER' THEN team_id END) VIRTUAL,
    PRIMARY KEY (id),
    CONSTRAINT uk_team_member UNIQUE (team_id, member_id),
    CONSTRAINT uk_team_member_leader UNIQUE (leader_team_id),
    CONSTRAINT fk_team_member_team FOREIGN KEY (team_id) REFERENCES team (id),
    CONSTRAINT fk_team_member_member FOREIGN KEY (member_id) REFERENCES member (id),
    INDEX idx_team_member_member (member_id)
);
