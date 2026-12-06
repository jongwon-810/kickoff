-- 경기 결과(스코어 제안·확인·이의)와 취소 정보. 경기 설계(2026-12-06) 5.1, 5.4, 5.5, 6.1.
-- result_status: NONE, PROPOSED, DISPUTED, CONFIRMED. 확정되면 status가 FINISHED가 된다.
ALTER TABLE game
    ADD COLUMN result_status       VARCHAR(20) NOT NULL DEFAULT 'NONE',
    -- 제안된 값. 이의 중에도 남겨 "이의가 제기된 스코어"로 보여 준다.
    ADD COLUMN home_score          INT         NULL,
    ADD COLUMN away_score          INT         NULL,
    -- 마지막으로 스코어를 제안한 팀과 시각. 72시간 자동 확정의 기준이다.
    ADD COLUMN result_proposed_by  BIGINT      NULL,
    ADD COLUMN result_proposed_at  DATETIME(6) NULL,
    ADD COLUMN canceled_by_team_id BIGINT      NULL,
    ADD COLUMN canceled_at         DATETIME(6) NULL,
    ADD CONSTRAINT fk_game_result_proposed_by FOREIGN KEY (result_proposed_by) REFERENCES team (id),
    ADD CONSTRAINT fk_game_canceled_by FOREIGN KEY (canceled_by_team_id) REFERENCES team (id);

-- 자동 확정이 "제안 후 72시간이 지난 PROPOSED"를 찾는다.
CREATE INDEX idx_game_result_proposed ON game (result_status, result_proposed_at);
