-- 알림(N-2). 받는 사람마다 한 행이고, 문구와 링크는 만들 때 완성해 저장한다(나중에 팀 이름이 바뀌어도 그대로).
CREATE TABLE notification (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    -- 받는 회원. 일부러 FK를 걸지 않는다: 알림 insert가 회원 행에 공유 잠금을 걸지 않게 하고(review의 팀 컬럼과
    -- 같은 판단), 신청·경기 트랜잭션이 회원 행 잠금에 묶이지 않게 한다.
    member_id  BIGINT       NOT NULL,
    type       VARCHAR(30)  NOT NULL,
    message    VARCHAR(200) NOT NULL,
    -- 눌렀을 때 갈 앱 안 경로(예: /games/3).
    link       VARCHAR(100) NOT NULL,
    -- 주기 작업 알림(경기 전날, 평가 마감)이 두 번 만들어지지 않게 하는 키. 사건 알림은 NULL(여러 개 허용).
    dedupe_key VARCHAR(60)  NULL,
    read_at    DATETIME(6)  NULL,
    created_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_notification_member_dedupe (member_id, dedupe_key),
    INDEX idx_notification_member_created (member_id, created_at),
    INDEX idx_notification_created (created_at)
);
