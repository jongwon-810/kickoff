-- 목록 성능 측정용 더미. 팀 1만, 글 15만(모집 중 2만), 경기 10만, 신청 14만, 평가 약 19만, 알림 20만.
-- 값은 CRC32로 흩어 실행할 때마다 같은 분포가 된다. 팀 1은 경기가 많은 팀(약 300경기), 회원 1은 그 팀장이다.
SET SESSION cte_max_recursion_depth = 200000;
CREATE TABLE perf_n (n INT PRIMARY KEY);
INSERT INTO perf_n WITH RECURSIVE c (n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM c WHERE n < 200000) SELECT n FROM c;

INSERT INTO member (id, email, password, nickname, phone, created_at)
SELECT n, CONCAT('perf', n, '@example.com'), '!', CONCAT('회원', n), '01000000000', '2026-01-01' FROM perf_n WHERE n <= 20000;

INSERT INTO team (id, name, region, skill_level, sport_type, invite_code, created_at, manner_score_sum, review_count,
                  formations_eleven)
SELECT n, CONCAT('팀', n),
       CONCAT('서울 ', ELT(1 + CRC32(CONCAT('r', n)) % 5, '마포구', '중구', '송파구', '노원구', '강서구')),
       ELT(1 + n % 3, 'BEGINNER', 'INTERMEDIATE', 'ADVANCED'), 'SOCCER', LPAD(HEX(n), 8, '0'), '2026-01-01',
       IF(n % 10 = 0, 0, 20 + CRC32(CONCAT('m', n)) % 31), IF(n % 10 = 0, 0, 10), '4-4-2'
FROM perf_n WHERE n <= 10000;

INSERT INTO team_member (team_id, member_id, role, joined_at)
SELECT n, n, 'LEADER', '2026-01-01' FROM perf_n WHERE n <= 10000;
INSERT INTO team_member (team_id, member_id, role, joined_at)
SELECT t.n, 1 + (t.n + k.n * 1237) % 20000, 'MEMBER', '2026-01-01'
FROM perf_n t JOIN perf_n k ON k.n <= 7 WHERE t.n <= 10000;

INSERT INTO stadium (id, name, address, region, latitude, longitude, surface, source, created_at)
SELECT n, CONCAT('구장', n), '주소',
       CONCAT('서울 ', ELT(1 + n % 5, '마포구', '중구', '송파구', '노원구', '강서구')),
       37.4 + (CRC32(CONCAT('a', n)) % 32000) / 100000, 126.75 + (CRC32(CONCAT('b', n)) % 45000) / 100000,
       'UNKNOWN', 'PUBLIC', '2026-01-01'
FROM perf_n WHERE n <= 500;

-- 1~97000 지난 경기의 글, ~100000 예정 경기의 글, ~120000 모집 중, ~150000 만료
INSERT INTO match_post (id, host_team_id, stadium_id, match_at, duration_min, format, fee_policy, status, created_at)
SELECT n, IF(n % 600 = 0, 1, 1 + CRC32(CONCAT('h', n)) % 10000), 1 + CRC32(CONCAT('s', n)) % 500,
       CASE WHEN n <= 97000 OR n > 120000
            THEN UTC_TIMESTAMP() - INTERVAL (360 + CRC32(CONCAT('t', n)) % 1000000) MINUTE
            ELSE UTC_TIMESTAMP() + INTERVAL (60 + CRC32(CONCAT('t', n)) % 86400) MINUTE END,
       120, 'ELEVEN', 'SPLIT',
       CASE WHEN n <= 100000 THEN 'CLOSED' WHEN n <= 120000 THEN 'OPEN' ELSE 'EXPIRED' END, '2026-01-01'
FROM perf_n WHERE n <= 150000;

-- 원정 팀은 홈 팀과 다른 팀(홈 번호에서 1~9999만큼 돌린 번호)
INSERT INTO game (id, post_id, home_team_id, away_team_id, match_at, end_at, status, created_at, result_status,
                  home_score, away_score)
SELECT p.id, p.id, p.host_team_id,
       IF(p.id % 750 = 1 AND p.host_team_id <> 1, 1, 1 + (p.host_team_id + CRC32(CONCAT('w', p.id)) % 9999) % 10000),
       p.match_at, p.match_at + INTERVAL 120 MINUTE,
       CASE WHEN p.id > 97000 THEN 'SCHEDULED' WHEN p.id % 20 = 0 THEN 'CANCELED' ELSE 'FINISHED' END, '2026-01-01',
       CASE WHEN p.id > 97000 OR p.id % 20 = 0 THEN 'NONE' ELSE 'CONFIRMED' END,
       IF(p.id > 97000 OR p.id % 20 = 0, NULL, p.id % 5), IF(p.id > 97000 OR p.id % 20 = 0, NULL, p.id % 4)
FROM match_post p WHERE p.id <= 100000;

INSERT INTO match_request (post_id, applicant_team_id, status, created_at)
SELECT id, away_team_id, 'ACCEPTED', '2026-01-01' FROM game;
INSERT INTO match_request (post_id, applicant_team_id, status, created_at)
SELECT p.id, 1 + (p.host_team_id + k.n * 777 + p.id) % 10000, 'PENDING', UTC_TIMESTAMP() - INTERVAL p.id % 5000 MINUTE
FROM match_post p JOIN perf_n k ON k.n <= 2 WHERE p.status = 'OPEN';

INSERT INTO review (game_id, writer_team_id, target_team_id, manner_score, created_at)
SELECT id, home_team_id, away_team_id, 1 + id % 5, end_at FROM game WHERE status = 'FINISHED' AND id % 15 <> 0;
INSERT INTO review (game_id, writer_team_id, target_team_id, manner_score, created_at)
SELECT id, away_team_id, home_team_id, 1 + id % 4, end_at FROM game WHERE status = 'FINISHED' AND id % 15 <> 0;

INSERT INTO notification (member_id, type, message, link, dedupe_key, read_at, created_at)
SELECT IF(n % 400 = 0, 1, 1 + CRC32(CONCAT('n', n)) % 20000), 'GAME_EVE', '내일 경기해요', CONCAT('/games/', 1 + n % 100000),
       CONCAT('game:', n, ':eve-old'), IF(n % 3 = 0, NULL, UTC_TIMESTAMP()), UTC_TIMESTAMP() - INTERVAL n % 43000 MINUTE
FROM perf_n;

DROP TABLE perf_n;
-- 방금 넣은 행이 통계에 반영되기 전에는 옵티마이저가 행이 거의 없다고 본다.
ANALYZE TABLE member, team, team_member, stadium, match_post, game, match_request, review, notification;
