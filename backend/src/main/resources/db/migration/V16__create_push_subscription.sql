-- 푸시 구독(N-3). 기기(브라우저)마다 한 행이고 endpoint가 그 기기다. 같은 기기에서 다른 계정으로 저장하면 회원을 바꾼다.
CREATE TABLE push_subscription (
    id         BIGINT       NOT NULL AUTO_INCREMENT,
    -- 받는 회원. notification과 같은 이유로 FK를 걸지 않는다.
    member_id  BIGINT       NOT NULL,
    -- 푸시 서비스(애플·구글·모질라·윈도우)의 주소. 허용 목록에 있는 https 주소만 저장한다.
    endpoint   VARCHAR(500) NOT NULL,
    -- 기기 공개 키(P-256 비압축 65바이트)와 auth(16바이트)의 base64url.
    p256dh     VARCHAR(100) NOT NULL,
    auth       VARCHAR(30)  NOT NULL,
    created_at DATETIME(6)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uk_push_subscription_endpoint (endpoint),
    INDEX idx_push_subscription_member (member_id)
);
