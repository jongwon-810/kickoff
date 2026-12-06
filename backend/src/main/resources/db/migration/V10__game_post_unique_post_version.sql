-- 마지막 방어선. 한 글로는 경기를 하나만 만들 수 있다(수락 동시성 단계 2).
ALTER TABLE game ADD CONSTRAINT uk_game_post UNIQUE (post_id);

-- 낙관적 락용 버전. 같은 글을 읽은 두 요청이 모두 마감하려 하면 늦은 쪽의 UPDATE가 0행이라 실패한다.
ALTER TABLE match_post ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
