CREATE TABLE member (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    -- 이메일은 코드에서 소문자로 정리한다. 기본 정렬 규칙은 악센트도 무시하므로 글자 그대로 비교한다.
    email      VARCHAR(255) COLLATE utf8mb4_0900_bin NOT NULL,
    password   VARCHAR(100) NOT NULL,
    nickname   VARCHAR(20)  NOT NULL,
    phone      VARCHAR(11)  NULL,
    created_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    CONSTRAINT uk_member_email UNIQUE (email)
);
