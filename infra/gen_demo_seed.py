"""배포 사이트에서 보여 줄 데모 데이터(팀 8개, 모집글, 신청, 경기, 평가)를 SQL로 만든다. DB에는 직접 붙지 않는다.

- 날짜는 실행한 날(한국 시간) 기준이다. 시간이 지나 모집글이 만료되면 다시 실행한다.
- 다시 실행하면 지난번 데모 데이터만 지우고 새로 넣는다. 전체가 트랜잭션 하나라 중간에 실패하면 아무것도 바뀌지 않는다.
- 데모 계정(README에 공개) 하나만 로그인할 수 있고 데모 팀의 팀장이 된다. 나머지 데모 회원은 로그인할 수 없다.
- 쓰는 법은 docs/pr/13-demo-data.md에 있다.

  python3 gen_demo_seed.py            # 넣기(다시 넣기)
  python3 gen_demo_seed.py --delete   # 데모 데이터만 지우기
"""
import argparse
import sys
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
PHONE = "01000000000"
# README에 공개하는 데모 계정. 비밀번호는 kickoff-demo이고, 아래는 그 BCrypt 해시다(공개하려고 만든 값이라 비밀이 아니다).
ACCOUNT_EMAIL = "demo@example.com"
ACCOUNT_NICKNAME = "데모계정"
ACCOUNT_PASSWORD_HASH = "$2y$10$AjS3E1v9att3a.FMhuOJXe27KOhZuAmtrHZX5a65QtpW2UNvgZ7o2"
# .invalid는 실제로 존재할 수 없는 도메인이다. 데모 회원은 이 도메인으로 알아본다.
MEMBER_DOMAIN = "demo.kickoff.invalid"
# 데모 팀은 만든 시각으로 알아본다. 이름과 초대 코드는 데모 계정이 바꿀 수 있지만 만든 시각은 앱이 고치지 않는다.
TEAM_CREATED = "2026-11-01 00:00:00.00000{}"

# 번호: (이름, 지역, 실력, 소개, 11인 포메이션, 6인 포메이션, 요일, 시간대, 팀원 닉네임 - 첫 번째가 팀장)
# 1번 팀은 팀장이, 2번 팀은 운영진이 데모 계정이다.
TEAMS = {
    1: ("새벽이슬FC", "서울 마포구", "INTERMEDIATE", "주말 아침을 여는 팀이에요. 매너 좋은 팀과 뛰고 싶어요.",
        "4-4-2,4-3-3", "2-1-2", "SATURDAY,SUNDAY", "DAWN,MORNING",
        ["새벽골키퍼", "망원윙어", "이슬수비수", "합정미드필더", "주말공격수"]),
    2: ("한강브라더스", "서울 영등포구", "INTERMEDIATE", "퇴근하고 한강에서 뛰는 직장인 팀이에요.",
        "4-3-3", "2-2-1", "TUESDAY,THURSDAY", "EVENING,NIGHT",
        ["한강주장", "여의도풀백", "칼퇴스트라이커", "양평동센터백", "선유도윙백"]),
    3: ("관악메아리FC", "서울 관악구", "BEGINNER", "시작한 지 얼마 안 됐어요. 즐겁게 뛸 팀을 찾아요.",
        "4-4-2", "2-2-1", "SATURDAY", "DAY",
        ["메아리주장", "낙성대수비", "봉천동드리블", "신림패스왕"]),
    4: ("송파밤올빼미", "서울 송파구", "ADVANCED", "밤 경기 전문이에요. 빠른 템포를 좋아해요.",
        "4-3-3,3-5-2", "1-3-1", "FRIDAY,SATURDAY", "NIGHT,EVENING",
        ["올빼미대장", "잠실날개", "석촌중원", "방이동철벽", "야간골잡이"]),
    5: ("노원불도저", "서울 노원구", "ADVANCED", "앞으로만 가는 공격 축구! 상급 팀 환영해요.",
        "3-5-2", None, "SUNDAY", "MORNING,DAY",
        ["불도저주장", "마들공격수", "중계동엔진", "상계골키퍼"]),
    6: ("성동레인저스", "서울 성동구", "INTERMEDIATE", "약속 시간은 꼭 지켜요. 노쇼 없는 팀이에요.",
        "4-4-2", "2-1-2", "SATURDAY,SUNDAY", "MORNING",
        ["레인저주장", "서울숲윙어", "응봉수비대장", "왕십리패서", "금호동조커"]),
    7: ("은평새싹FC", "서울 은평구", "BEGINNER", "초보도 환영하는 팀이에요. 천천히 같이 커요.",
        None, "2-2-1,1-3-1", "SUNDAY", "DAY",
        ["새싹주장", "불광동초보", "연신내풀백", "응암미드필더"]),
    8: ("강서번개축구단", "서울 강서구", "INTERMEDIATE", "번개처럼 모여서 뛰어요. 평일 저녁도 좋아요.",
        "4-4-2,3-5-2", None, "WEDNESDAY,SATURDAY", "EVENING",
        ["번개주장", "가양날쌘돌이", "우장산수비", "발산동포워드"]),
}

MANGWON, WORLDCUP = "망원유수지 대축구장", "월드컵 인조잔디축구장"
YANGPYEONG, EOKSAE = "양평누리체육공원 제1축구장", "영롱이억새1구장"
NAKSEONG, GWANAK = "낙성대축구전용구장", "관악구민운동장"
JAMSIL, SONGPA = "잠실어울림축구장", "성내유수지 축구장"
MADEUL, GONGNEUNG = "마들스타디움 축구장", "공릉배수지 축구장"
SALGOJI, EUNGBONG = "살곶이축구장", "응봉축구장"
EUNPYEONG, GAYANG, BORAMAE = "은평구립축구장", "가양레포츠센터 내 축구장", "보라매공원인조잔디구장"

# 모집글: (주최 팀, 며칠 뒤, 시작, 구장, 비용, 메모, [(신청 팀, 메시지, 상태)])
POSTS = [
    (1, 5, "07:00", MANGWON, "SPLIT", "주차 가능해요. 조끼는 저희가 준비할게요.",
     [(3, "초보 팀이지만 열심히 뛸게요!", "PENDING"), (6, "시간 약속 잘 지키는 팀입니다.", "PENDING"),
      (8, None, "PENDING")]),
    (1, 12, "08:00", WORLDCUP, "NEGOTIABLE", "실력 비슷한 팀이면 좋겠어요.", [(7, "한 수 배우고 싶어요.", "PENDING")]),
    (4, 3, "21:00", JAMSIL, "SPLIT", "야간 조명 있는 구장이에요.", [(1, "야간 경기 해 보고 싶어요.", "PENDING")]),
    (6, 9, "09:00", SALGOJI, "HOST", "구장비는 저희가 낼게요. 음료만 부탁드려요.", [(1, None, "REJECTED")]),
    (5, 13, "10:00", MADEUL, "SPLIT", "상급 팀 위주로 찾고 있어요.", [(1, "일정이 겹칠 수도 있어요.", "CANCELED")]),
    (2, 7, "20:00", YANGPYEONG, "SPLIT", "퇴근하고 가볍게 한 경기 해요.", [(8, "평일 저녁 좋습니다!", "PENDING")]),
    (3, 11, "13:00", NAKSEONG, "NEGOTIABLE", "초급 팀끼리 재미있게 뛰어요.", []),
    (7, 8, "14:00", EUNPYEONG, "SPLIT", "처음 하시는 분이 많아요. 살살 부탁드려요.", []),
    (8, 10, "19:00", GAYANG, "GUEST", None, []),
    (4, 17, "20:00", SONGPA, "SPLIT", "빠른 템포로 뛸 팀 구해요.", []),
    (6, 19, "08:00", EUNGBONG, "SPLIT", "매너 최우선입니다.", []),
    (2, 21, "20:00", EOKSAE, "HOST", "평일 저녁에 꾸준히 뛸 상대를 찾아요.", []),
    (5, 24, "11:00", GONGNEUNG, "NEGOTIABLE", None, []),
    (3, 26, "14:00", GWANAK, "SPLIT", "끝나고 같이 식사해요.", []),
]

# 경기: (홈, 원정, 며칠 뒤, 시작, 구장, 종류, 값). 음수는 지난 경기다.
#   NONE 예정이거나 스코어 입력 전 / PROPOSED·DISPUTED (홈 점수, 원정 점수, 제안 팀)
#   DONE (홈 점수, 원정 점수, 홈이 준 매너 점수, 원정이 준 매너 점수) - 매너 점수가 None이면 평가하지 않음
#   CANCELED (취소 팀, 시작 몇 시간 전에) / REPORTED·NO_SHOW (신고한 팀)
GAMES = [
    (2, 5, 1, "20:00", YANGPYEONG, "NONE", None),
    (1, 4, 2, "07:00", MANGWON, "NONE", None),
    (3, 8, 4, "13:00", NAKSEONG, "NONE", None),
    (6, 1, 6, "08:00", SALGOJI, "NONE", None),
    (1, 3, -1, "07:00", WORLDCUP, "NONE", None),
    (7, 4, -1, "14:00", EUNPYEONG, "REPORTED", (7,)),
    (5, 1, -2, "08:00", MADEUL, "PROPOSED", (3, 2, 5)),
    (1, 8, -3, "16:00", MANGWON, "DISPUTED", (2, 2, 1)),
    (6, 2, -5, "09:00", EUNGBONG, "DONE", (2, 1, 5, 5)),
    (1, 7, -8, "08:00", WORLDCUP, "CANCELED", (7, 5)),
    (4, 5, -9, "20:00", JAMSIL, "DONE", (3, 3, 4, 4)),
    (1, 6, -11, "07:00", MANGWON, "DONE", (2, 1, 5, 5)),
    (2, 8, -12, "20:00", EOKSAE, "CANCELED", (2, 72)),
    (3, 7, -14, "13:00", GWANAK, "DONE", (1, 2, 5, 4)),
    (3, 8, -16, "14:00", NAKSEONG, "NO_SHOW", (3,)),
    (4, 1, -18, "20:00", SONGPA, "DONE", (3, 1, 4, 5)),
    (5, 6, -20, "10:00", GONGNEUNG, "DONE", (0, 1, 4, 3)),
    (1, 2, -22, "08:00", WORLDCUP, "DONE", (4, 2, 5, 4)),
    (8, 4, -24, "19:00", GAYANG, "DONE", (1, 4, 4, None)),
    (7, 1, -27, "14:00", EUNPYEONG, "DONE", (0, 3, 5, 5)),
    (2, 3, -29, "20:00", YANGPYEONG, "DONE", (2, 0, 4, 5)),
    (6, 4, -31, "09:00", SALGOJI, "DONE", (1, 1, 5, 4)),
    (1, 5, -34, "07:00", MANGWON, "DONE", (1, 2, 3, 4)),
    (8, 7, -36, "19:00", BORAMAE, "DONE", (3, 1, 5, 4)),
    (3, 6, -39, "13:00", NAKSEONG, "DONE", (0, 2, 5, 5)),
    (5, 2, -41, "11:00", MADEUL, "DONE", (2, 2, None, 4)),
    (8, 1, -43, "19:00", GAYANG, "DONE", (1, 1, 4, 5)),
]
DURATION = 120


def q(value):
    if value is None:
        return "NULL"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, datetime):
        return "'" + value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S") + "'"
    return "'" + value.replace("\\", "\\\\").replace("'", "''").replace("\n", "\\n") + "'"


def subject(name):
    """이/가. 한글은 받침을 보고, 영문으로 끝나는 이름(FC)은 "가"다."""
    code = ord(name[-1]) - 0xAC00
    return "이" if 0 <= code < 11172 and code % 28 else "가"


def cleanup():
    created = ", ".join(q(TEAM_CREATED.format(n)) for n in TEAMS)
    return [
        # 데모 팀 번호. 임시 테이블은 이 접속에서만 보이고, 만들어도 트랜잭션이 끊기지 않는다.
        "CREATE TEMPORARY TABLE demo_team AS SELECT id FROM team WHERE created_at IN (" + created + ");",
        "CREATE TEMPORARY TABLE demo_post AS SELECT id FROM match_post WHERE host_team_id IN (SELECT id FROM demo_team);",
        # 진짜 팀과 데모 팀의 경기도 함께 지운다.
        "CREATE TEMPORARY TABLE demo_game AS SELECT g.id, g.post_id, g.status, g.home_team_id, g.away_team_id FROM game g "
        "WHERE EXISTS (SELECT 1 FROM demo_team d WHERE d.id IN (g.home_team_id, g.away_team_id));",
        # 매너 점수·노쇼·당일 취소를 다시 셀 팀. 데모 팀과 경기한 진짜 팀도 들어간다.
        "CREATE TEMPORARY TABLE recount_team AS SELECT home_team_id AS id FROM demo_game;",
        "INSERT INTO recount_team SELECT away_team_id FROM demo_game;",
        # 진짜 팀의 글로 잡힌 경기를 지우면 글이 "마감"으로만 남는다. 아직 안 뛴 경기면 다시 모집 중으로, 아니면 만료로 둔다.
        "UPDATE match_post p JOIN demo_game g ON g.post_id = p.id "
        "SET p.status = IF(g.status = 'SCHEDULED' AND p.match_at > UTC_TIMESTAMP(6), 'OPEN', 'EXPIRED'), "
        "p.version = p.version + 1 WHERE p.host_team_id NOT IN (SELECT id FROM demo_team);",
        "DELETE FROM notification WHERE link IN (SELECT CONCAT('/games/', id) FROM demo_game);",
        "DELETE FROM notification WHERE link IN (SELECT CONCAT('/posts/', id) FROM demo_post);",
        "DELETE FROM notification WHERE link IN (SELECT CONCAT('/requests?post=', id) FROM demo_post);",
        "DELETE FROM review WHERE game_id IN (SELECT id FROM demo_game);",
        "DELETE FROM game WHERE id IN (SELECT id FROM demo_game);",
        "DELETE FROM match_request WHERE post_id IN (SELECT id FROM demo_post);",
        "DELETE FROM match_request WHERE applicant_team_id IN (SELECT id FROM demo_team);",
        "DELETE FROM match_post WHERE id IN (SELECT id FROM demo_post);",
        "DELETE FROM team_member WHERE team_id IN (SELECT id FROM demo_team);",
        "DELETE FROM team WHERE id IN (SELECT id FROM demo_team);",
        f"DELETE FROM notification WHERE member_id IN (SELECT id FROM member WHERE email LIKE '%@{MEMBER_DOMAIN}');",
        f"DELETE FROM member WHERE email LIKE '%@{MEMBER_DOMAIN}';",
        recount("t.id IN (SELECT id FROM recount_team)"),
    ]


def delete_account():
    """데모 계정을 지운다. 데모 팀이 아닌 팀에 들어가 있으면 그 팀이 깨지므로 남긴다."""
    target = (f"(SELECT id FROM member WHERE email = {q(ACCOUNT_EMAIL)} "
              "AND id NOT IN (SELECT member_id FROM team_member))")
    return [f"DELETE FROM notification WHERE member_id IN {target};",
            f"DELETE FROM push_subscription WHERE member_id IN {target};",
            f"DELETE FROM member WHERE email = {q(ACCOUNT_EMAIL)} AND id NOT IN (SELECT member_id FROM team_member);"]


def recount(where):
    """평판 숫자를 평가와 경기 행에서 다시 센다. 앱은 같은 행을 만들 때마다 1씩 더하므로 결과가 같다."""
    return (
        "UPDATE team t SET "
        "t.manner_score_sum = (SELECT COALESCE(SUM(r.manner_score), 0) FROM review r WHERE r.target_team_id = t.id), "
        "t.review_count = (SELECT COUNT(r.manner_score) FROM review r WHERE r.target_team_id = t.id), "
        "t.no_show_count = (SELECT COUNT(*) FROM review r JOIN game g ON g.id = r.game_id "
        "WHERE r.target_team_id = t.id AND r.no_show AND g.status = 'NO_SHOW'), "
        "t.late_cancel_count = (SELECT COUNT(*) FROM game g WHERE g.canceled_by_team_id = t.id "
        "AND g.canceled_at >= g.match_at - INTERVAL 24 HOUR) "
        f"WHERE {where};")


def check_overlap():
    """앱의 규칙대로, 한 팀의 경기와 모집글이 서로 겹치지 않는지 본다. 데이터를 고칠 때의 실수를 막는다."""
    busy = [((h, a), day, at) for h, a, day, at, *_ in GAMES] + [((host,), day, at) for host, day, at, *_ in POSTS]
    seen = {}
    for teams, day, at in busy:
        start = day * 1440 + int(at[:2]) * 60 + int(at[3:])
        for team in teams:
            for other in seen.setdefault(team, []):
                if abs(start - other) < DURATION:
                    raise SystemExit(f"{TEAMS[team][0]}의 일정이 겹칩니다: {day}일 {at}")
            seen[team].append(start)


def seed(now):
    today = now.astimezone(KST).replace(hour=0, minute=0, second=0, microsecond=0)

    def at(day, time):
        return today + timedelta(days=day, hours=int(time[:2]), minutes=int(time[3:]))

    def stadium(name):
        return f"(SELECT id FROM stadium WHERE source = 'PUBLIC' AND name = {q(name)})"

    # 이미 있으면 같은 행을 쓰고, 누군가 바꿨을 수 있는 닉네임과 전화번호, 비밀번호를 되돌린다.
    out = ["INSERT INTO member (email, password, nickname, phone, created_at) "
           f"VALUES ({q(ACCOUNT_EMAIL)}, '{ACCOUNT_PASSWORD_HASH}', {q(ACCOUNT_NICKNAME)}, '{PHONE}', UTC_TIMESTAMP(6)) "
           "AS new ON DUPLICATE KEY UPDATE password = new.password, nickname = new.nickname, phone = new.phone;",
           f"SET @account = (SELECT id FROM member WHERE email = {q(ACCOUNT_EMAIL)});"]

    number = 0
    for n, (name, region, skill, intro, eleven, six, days, times, nicknames) in TEAMS.items():
        created = TEAM_CREATED.format(n)
        # 0은 앱이 만드는 초대 코드에 없는 글자라 진짜 팀과 겹치지 않는다.
        out.append(
            "INSERT INTO team (name, region, skill_level, sport_type, invite_code, created_at, intro, formations_eleven, "
            f"formations_six, play_days, play_times) VALUES ({q(name)}, {q(region)}, '{skill}', 'SOCCER', 'DEMO000{n}', "
            f"'{created}', {q('[데모 팀] ' + intro)}, {q(eleven)}, {q(six)}, {q(days)}, {q(times)});")
        out.append(f"SET @t{n} = LAST_INSERT_ID();")
        roles = ["LEADER", "MANAGER"] + ["MEMBER"] * (len(nicknames) - 2)
        if n == 1:
            roles[0] = "MANAGER"
            out.append("INSERT INTO team_member (team_id, member_id, role, joined_at) "
                       f"VALUES (@t{n}, @account, 'LEADER', '{created}');")
        if n == 2:
            out.append("INSERT INTO team_member (team_id, member_id, role, joined_at) "
                       f"VALUES (@t{n}, @account, 'MANAGER', '{created}');")
        for nickname, role in zip(nicknames, roles):
            number += 1
            # 비밀번호 칸이 BCrypt 값이 아니라 어떤 비밀번호로도 로그인되지 않는다.
            out.append("INSERT INTO member (email, password, nickname, phone, created_at) "
                       f"VALUES ('demo{number:02d}@{MEMBER_DOMAIN}', '!', {q(nickname)}, '{PHONE}', '{created}');")
            out.append("INSERT INTO team_member (team_id, member_id, role, joined_at) "
                       f"VALUES (@t{n}, LAST_INSERT_ID(), '{role}', '{created}');")

    def post(host, start, place, fee, note, status, created):
        out.append("INSERT INTO match_post (host_team_id, stadium_id, match_at, duration_min, format, fee_policy, note, "
                   f"status, created_at, version) VALUES (@t{host}, {stadium(place)}, {q(start)}, {DURATION}, 'ELEVEN', "
                   f"'{fee}', {q(note)}, '{status}', {q(created)}, {1 if status == 'CLOSED' else 0});")
        out.append("SET @post = LAST_INSERT_ID();")

    def request(team, message, status, created):
        out.append("INSERT INTO match_request (post_id, applicant_team_id, message, status, created_at) "
                   f"VALUES (@post, @t{team}, {q(message)}, '{status}', {q(created)});")

    def notify(kind, message, link, created):
        out.append("INSERT INTO notification (member_id, type, message, link, created_at) "
                   f"VALUES (@account, '{kind}', {q(message)}, {link}, {q(created)});")

    def when(start):
        return f"{start.month}/{start.day}({'월화수목금토일'[start.weekday()]}) {start:%H:%M}"

    for i, (host, day, time, place, fee, note, requests) in enumerate(POSTS):
        start = at(day, time)
        post(host, start, place, fee, note, "OPEN", now - timedelta(days=2, hours=i))
        for j, (team, message, status) in enumerate(requests):
            sent = now - timedelta(hours=20 - 3 * j, minutes=7 * i)
            request(team, message, status, sent)
            if host == 1:
                name = TEAMS[team][0]
                notify("REQUEST_RECEIVED", f"{name}{subject(name)} {when(start)} 경기에 신청했어요",
                       "CONCAT('/requests?post=', @post)", sent)

    for home, away, day, time, place, kind, value in GAMES:
        start, end = at(day, time), at(day, time) + timedelta(minutes=DURATION)
        accepted = start - timedelta(days=7)
        post(home, start, place, "SPLIT", None, "CLOSED", accepted - timedelta(days=2))
        request(away, None, "ACCEPTED", accepted - timedelta(days=1))
        status, result, scores, proposer, proposed_at, canceler, canceled_at = (
            "SCHEDULED", "NONE", (None, None), None, None, None, None)
        if kind in ("PROPOSED", "DISPUTED", "DONE"):
            result, scores = ("CONFIRMED" if kind == "DONE" else kind), value[:2]
            proposer = home if kind == "DONE" else value[2]
            # 확인을 기다리는 스코어는 72시간 뒤 자동 확정되므로 방금 낸 것으로 둔다.
            proposed_at = now - timedelta(hours=3) if kind == "PROPOSED" else end + timedelta(hours=1)
        if kind == "DONE":
            status = "FINISHED"
        elif kind == "NO_SHOW":
            status = "NO_SHOW"
        elif kind == "CANCELED":
            status, canceler, canceled_at = "CANCELED", value[0], start - timedelta(hours=value[1])

        def team_id(n):
            return "NULL" if n is None else f"@t{n}"

        out.append("INSERT INTO game (post_id, home_team_id, away_team_id, match_at, end_at, status, created_at, "
                   "result_status, home_score, away_score, result_proposed_by, result_proposed_at, canceled_by_team_id, "
                   f"canceled_at) VALUES (@post, @t{home}, @t{away}, {q(start)}, {q(end)}, '{status}', {q(accepted)}, "
                   f"'{result}', {q(scores[0])}, {q(scores[1])}, {team_id(proposer)}, {q(proposed_at)}, "
                   f"{team_id(canceler)}, {q(canceled_at)});")
        out.append("SET @game = LAST_INSERT_ID();")

        reviews = []
        if kind == "DONE":
            reviews = [(home, away, value[2]), (away, home, value[3])]
        elif kind in ("REPORTED", "NO_SHOW"):
            reviews = [(value[0], away if value[0] == home else home, None)]
        for writer, target, score in reviews:
            if kind == "DONE" and score is None:
                continue
            out.append("INSERT INTO review (game_id, writer_team_id, target_team_id, manner_score, no_show, created_at) "
                       f"VALUES (@game, @t{writer}, @t{target}, {q(score)}, {'FALSE' if kind == 'DONE' else 'TRUE'}, "
                       f"{q(end + timedelta(hours=2))});")
        if kind == "PROPOSED" and 1 in (home, away) and proposer != 1:
            mine, theirs = scores if home == 1 else scores[::-1]
            name = TEAMS[proposer][0]
            notify("RESULT_PROPOSED",
                   f"{name}{subject(name)} 스코어를 입력했어요. 확인해 주세요\n{TEAMS[1][0]} {mine} : {theirs} {name}",
                   "CONCAT('/games/', @game)", proposed_at)

    out.append(recount("t.created_at IN (" + ", ".join(q(TEAM_CREATED.format(n)) for n in TEAMS) + ")"))
    out.append("SELECT COUNT(*) AS 데모_팀 FROM team WHERE id IN (" + ", ".join(f"@t{n}" for n in TEAMS) + ");")
    return out


def main():
    parser = argparse.ArgumentParser(description="데모 데이터 SQL을 만든다.")
    parser.add_argument("--delete", action="store_true", help="데모 데이터만 지운다")
    args = parser.parse_args()

    check_overlap()
    out = ["SET NAMES utf8mb4;", "START TRANSACTION;"] + cleanup()
    out += delete_account() if args.delete else seed(datetime.now(timezone.utc))
    out.append("COMMIT;")
    # 서버의 언어 설정이나 Windows와 관계없이 UTF-8로 낸다.
    sys.stdout.buffer.write(("\n".join(out) + "\n").encode("utf-8"))


if __name__ == "__main__":
    main()
