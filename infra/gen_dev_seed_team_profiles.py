"""로컬 개발용 팀 프로필(소개, 포메이션, 뛰는 요일·시간대) 시드를 SQL로 만든다.
팀 id는 로컬 개발 DB 기준이다. 여러 번 실행해도 같은 결과가 된다. 쓰는 법은 이 파일 맨 아래 주석을 본다."""

# id: (소개, 11인 포메이션, 6인 포메이션, 요일, 시간대) — 포메이션은 먼저 오는 것이 대표다.
P = {
    2: ("매주 일요일 아침에 모여서 가볍게 뛰어요. 처음 오시는 분도 환영해요.", "4-4-2", "2-2-1", "SUNDAY", "MORNING"),
    3: ("이제 막 시작한 팀이에요. 같이 성장할 팀을 찾고 있어요.", None, "2-2-1", "SATURDAY", "DAY"),
    8: ("마포에서 모이는 직장인 팀이에요. 지각과 노쇼 없이 약속을 지켜요.", "4-3-3,4-4-2", None, "SATURDAY,SUNDAY", "MORNING"),
    9: ("데모용 주최 팀이에요.", "4-4-2", None, "SATURDAY", "MORNING"),
    10: ("데모용 신청 팀이에요.", "3-5-2", None, "SUNDAY", "EVENING"),
    11: ("새벽에 뛰는 게 좋은 사람들이 모였어요.", "4-4-2,3-5-2", None, "SATURDAY", "DAWN"),
    12: ("새벽 공기 마시며 승부를 가려요. 매너 좋은 팀과 붙고 싶어요.", "4-4-2,4-3-3", "2-1-2", "SATURDAY,SUNDAY", "DAWN,MORNING"),
    13: ("송파 올빼미들. 밤 경기가 편한 팀이에요.", "4-3-3", "1-3-1", "FRIDAY,SATURDAY", "EVENING,NIGHT"),
    14: ("천둥처럼 빠른 역습이 우리 팀 색깔이에요.", "3-5-2,4-4-2", None, "SUNDAY", "DAY"),
    15: ("퇴근하고 보라매에서 뛰어요. 빠른 템포를 좋아해요.", "4-3-3", "2-2-1,1-3-1", "TUESDAY,THURSDAY", "EVENING"),
    16: ("초보지만 열심히 뛰는 새싹들이에요. 친절한 팀이면 좋겠어요.", None, "2-2-1", "SATURDAY", "DAY"),
    17: ("번개처럼 빠르게! 평일 저녁에도 모여요.", "4-4-2", None, "WEDNESDAY,SATURDAY", "EVENING,MORNING"),
    18: ("마포 상급 팀. 수준 높은 경기를 원해요.", "4-3-3,3-5-2", "2-1-2", "SUNDAY", "MORNING"),
}

def q(v):
    return "NULL" if v is None else "'" + v.replace("'", "''") + "'"

out = ["SET NAMES utf8mb4;", "START TRANSACTION;"]
for team_id, (intro, eleven, six, days, times) in P.items():
    out.append(
        f"UPDATE team SET intro = {q(intro)}, formations_eleven = {q(eleven)}, formations_six = {q(six)}, "
        f"play_days = {q(days)}, play_times = {q(times)} WHERE id = {team_id} AND deleted_at IS NULL;")
out.append("COMMIT;")
print("\n".join(out))

# 쓰는 법(저장소 루트에서, 로컬 MySQL 컨테이너가 떠 있을 때).
#   python -X utf8 infra/gen_dev_seed_team_profiles.py | docker exec -i kickoff-local-mysql-1 mysql --default-character-set=utf8mb4 -ukickoff -pkickoff-local kickoff
