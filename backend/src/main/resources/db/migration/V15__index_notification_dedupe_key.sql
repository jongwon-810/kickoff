-- 주기 작업이 경기마다 "이미 보냈는지"를 dedupe_key로만 찾는다(유일 키는 member_id가 앞이라 쓰지 못한다).
CREATE INDEX idx_notification_dedupe_key ON notification (dedupe_key);
