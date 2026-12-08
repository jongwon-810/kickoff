"""로컬 개발용 경기·신청 시드(seed-1 계정의 새벽FC 12, 올빼미FC 13 기준)를 SQL로 만든다.
쓰는 법은 README가 아니라 이 파일 맨 아래 주석을 본다. 시각은 모두 UTC다."""
NOTE = "seed:games"

# (홈, 원정, 시작, 길이(분), 구장, 상태, 결과상태, 홈점수, 원정점수, 제안팀, 제안시각, 취소팀, 취소시각)
G = []
def g(home, away, start, dur, stadium, status="SCHEDULED", rs="NONE", hs=None, as_=None,
      by=None, by_at=None, cb=None, cb_at=None):
    G.append(dict(home=home, away=away, start=start, dur=dur, stadium=stadium, status=status,
                  rs=rs, hs=hs, as_=as_, by=by, by_at=by_at, cb=cb, cb_at=cb_at))

# --- 예정: 진행 중 / 오늘 / 며칠 뒤
g(12, 15, "2026-12-08 01:00", 180, 20)
g(13, 17, "2026-12-08 08:00", 120, 15)
g(18, 13, "2026-12-11 09:00", 120, 23)
# --- 결과 대기
g(12, 17, "2026-12-07 05:00", 120, 17)                                    # 스코어 입력 대기
g(13, 15, "2026-12-07 00:00", 120, 3, rs="PROPOSED", hs=2, as_=3, by=15, by_at="2026-12-07 03:00")  # 상대가 제안
g(18, 12, "2026-12-06 10:00", 120, 18, rs="DISPUTED", hs=1, as_=0, by=18, by_at="2026-12-06 13:00")  # 이의 제기
g(12, 16, "2026-12-07 07:00", 120, 9, rs="PROPOSED", hs=3, as_=1, by=12, by_at="2026-12-07 09:30")   # 내가 제안
g(13, 14, "2026-12-07 03:00", 120, 10)                                    # 노쇼 신고(내가 신고)
g(15, 12, "2026-12-06 06:00", 120, 13)                                    # 노쇼 신고(내가 받음)
# --- 지난 경기
def done(home, away, start, hs, as_, stadium):
    g(home, away, start, 120, stadium, status="FINISHED", rs="CONFIRMED", hs=hs, as_=as_, by=home,
      by_at=start[:11] + "10:00")
done(12, 14, "2026-11-28 05:00", 3, 1, 20)
done(15, 12, "2026-11-21 06:00", 4, 2, 17)
done(13, 16, "2026-11-24 06:00", 2, 2, 23)
done(18, 13, "2026-11-14 07:00", 0, 1, 18)
g(12, 17, "2026-12-05 05:00", 120, 24, status="CANCELED", cb=17, cb_at="2026-12-03 02:00")
g(14, 12, "2026-11-30 06:00", 120, 25, status="NO_SHOW")
done(12, 16, "2026-11-12 05:00", 2, 0, 3)
done(13, 14, "2026-11-10 05:00", 1, 1, 9)
done(18, 12, "2026-11-08 05:00", 2, 1, 10)
done(15, 13, "2026-11-05 05:00", 1, 4, 15)
done(12, 15, "2026-11-03 05:00", 0, 1, 13)
done(17, 12, "2026-10-31 05:00", 0, 2, 17)
done(13, 18, "2026-10-29 05:00", 5, 0, 23)

def q(v):
    return "NULL" if v is None else (f"'{v}'" if isinstance(v, str) else str(v))

out = ["SET NAMES utf8mb4;", "START TRANSACTION;",
       # 지난번 시드를 지우고 다시 넣는다. 평가가 올린 매너 합계를 먼저 되돌린다(자식 → 부모 순서).
       "UPDATE team t JOIN (SELECT r.target_team_id AS tid, SUM(r.manner_score) AS s, COUNT(*) AS c FROM review r "
       "JOIN game g ON g.id = r.game_id JOIN match_post p ON p.id = g.post_id "
       f"WHERE p.note = '{NOTE}' AND r.manner_score IS NOT NULL GROUP BY r.target_team_id) x ON x.tid = t.id "
       "SET t.manner_score_sum = t.manner_score_sum - x.s, t.review_count = t.review_count - x.c;",
       f"DELETE r FROM review r JOIN game g ON g.id = r.game_id JOIN match_post p ON p.id = g.post_id WHERE p.note = '{NOTE}';",
       f"DELETE g FROM game g JOIN match_post p ON p.id = g.post_id WHERE p.note = '{NOTE}';",
       f"DELETE m FROM match_request m JOIN match_post p ON p.id = m.post_id WHERE p.note = '{NOTE}';",
       f"DELETE FROM match_post WHERE note = '{NOTE}';"]
for i, x in enumerate(G):
    s = f"'{x['start']}:00'"
    out.append(
        "INSERT INTO match_post (host_team_id, stadium_id, match_at, duration_min, format, fee_policy, note, status, created_at, version) "
        f"VALUES ({x['home']}, {x['stadium']}, {s}, {x['dur']}, 'ELEVEN', 'SPLIT', '{NOTE}', 'CLOSED', "
        f"DATE_SUB({s}, INTERVAL 7 DAY), 1);")
    out.append("SET @post = LAST_INSERT_ID();")
    out.append(
        "INSERT INTO match_request (post_id, applicant_team_id, message, status, created_at) "
        f"VALUES (@post, {x['away']}, NULL, 'ACCEPTED', DATE_SUB({s}, INTERVAL 6 DAY));")
    out.append(
        "INSERT INTO game (post_id, home_team_id, away_team_id, match_at, end_at, status, created_at, result_status, "
        "home_score, away_score, result_proposed_by, result_proposed_at, canceled_by_team_id, canceled_at) VALUES "
        f"(@post, {x['home']}, {x['away']}, {s}, DATE_ADD({s}, INTERVAL {x['dur']} MINUTE), '{x['status']}', "
        f"DATE_SUB({s}, INTERVAL 6 DAY), '{x['rs']}', {q(x['hs'])}, {q(x['as_'])}, {q(x['by'])}, "
        f"{q(x['by_at'] + ':00') if x['by_at'] else 'NULL'}, {q(x['cb'])}, {q(x['cb_at'] + ':00') if x['cb_at'] else 'NULL'});")
    # 이 경기에 붙일 평가·노쇼 신고는 아래에서 시작 시각으로 찾는다.

def review(home, start, writer, target, score, no_show, created):
    sc = "NULL" if score is None else score
    out.append(
        "INSERT INTO review (game_id, writer_team_id, target_team_id, manner_score, no_show, disputed_at, created_at) "
        f"SELECT g.id, {writer}, {target}, {sc}, {1 if no_show else 0}, NULL, '{created}:00' FROM game g "
        f"JOIN match_post p ON p.id = g.post_id WHERE p.note = '{NOTE}' AND g.home_team_id = {home} "
        f"AND g.match_at = '{start}:00';")
    if not no_show:
        out.append(f"UPDATE team SET manner_score_sum = manner_score_sum + {score}, review_count = review_count + 1 WHERE id = {target};")

# 노쇼 신고 두 건(대기 중)과 확정된 노쇼 한 건
review(13, "2026-12-07 03:00", 13, 14, None, True, "2026-12-07 06:00")   # 내가 신고
review(15, "2026-12-06 06:00", 15, 12, None, True, "2026-12-07 02:00")   # 내가 신고받음
review(14, "2026-11-30 06:00", 12, 14, None, True, "2026-12-01 02:00")   # 확정(경기는 NO_SHOW)
# 평가: 11/28 경기는 양쪽, 11/14 경기는 우리만 남겼다
review(12, "2026-11-28 05:00", 12, 14, 4, False, "2026-11-28 09:00")
review(12, "2026-11-28 05:00", 14, 12, 5, False, "2026-11-28 09:30")
review(18, "2026-11-14 07:00", 13, 18, 5, False, "2026-11-14 10:00")

# --- 신청·모집글 탭용: 받은 신청, 보낸 신청, 새 모집글
def post(host, start, stadium, status="OPEN", fee="NEGOTIABLE"):
    s = f"'{start}:00'"
    out.append(
        "INSERT INTO match_post (host_team_id, stadium_id, match_at, duration_min, format, fee_policy, note, status, created_at, version) "
        f"VALUES ({host}, {stadium}, {s}, 120, 'ELEVEN', '{fee}', '{NOTE}', '{status}', '2026-12-07 13:00:00', 0);")
    out.append("SET @post = LAST_INSERT_ID();")
def req(team, msg, status="PENDING"):
    out.append(
        "INSERT INTO match_request (post_id, applicant_team_id, message, status, created_at) "
        f"VALUES (@post, {team}, {q(msg)}, '{status}', '2026-12-07 14:00:00');")

post(13, "2026-12-22 06:00", 20, fee="SPLIT")      # 올빼미FC 모집글: 받은 신청 2건
req(14, "저희 팀 실력이 비슷해 보여요. 한 판 해요!")
req(16, "초보지만 열심히 뛰겠습니다")
post(12, "2026-12-24 08:00", 25)                    # 새벽FC 모집글: 받은 신청 3건
req(16, "크리스마스이브에 한 판 어때요?")
req(17, None)
req(18, "잘 부탁드립니다")
post(17, "2026-12-26 05:00", 15, fee="SPLIT")       # 남의 글에 보낸 신청: 대기/거절/취소
req(13, "올빼미FC입니다. 가능할까요?")
post(18, "2026-12-27 05:00", 23)
req(12, "새벽FC도 신청합니다", "REJECTED")
post(15, "2026-12-28 05:00", 3)
req(13, None, "CANCELED")

out.append("COMMIT;")
print("\n".join(out))

# 쓰는 법(저장소 루트에서, 로컬 MySQL 컨테이너가 떠 있을 때). 여러 번 실행해도 같은 결과가 된다.
#   python -X utf8 infra/gen_dev_seed_games.py | docker exec -i kickoff-local-mysql-1 mysql --default-character-set=utf8mb4 -ukickoff -pkickoff-local kickoff
