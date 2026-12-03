"""공공체육시설 상세 정보 API의 응답에서 서울 축구장을 거르고, 구장 시드 SQL을 만든다.

네트워크와 파일을 다루지 않는 순수한 함수만 둔다(호출과 파일 쓰기는 collect.py).
"""
import hashlib
import json
from typing import Any, Dict, List, NamedTuple, Optional, Tuple

# backend/src/main/java/com/kickoff/team/domain/Regions.java 와 같은 목록
SEOUL_DISTRICTS = (
    '종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구',
    '도봉구', '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구',
    '영등포구', '동작구', '관악구', '서초구', '강남구', '송파구', '강동구',
)

# 서울이 들어가는 위도·경도 범위. 공공 데이터에는 세종 부근 한 점(36.4979, 127.2654)이 가짜 좌표로 들어 있다.
LAT_MIN, LAT_MAX = 37.4, 37.72
LON_MIN, LON_MAX = 126.75, 127.2

REASON_DELETED = '삭제 표시'
REASON_OUTSIDE_SEOUL = '서울 밖 주소'
REASON_NO_COORDINATES = '좌표 없음'
REASON_COORDINATES_OUT_OF_RANGE = '좌표가 서울 범위 밖'
REASON_NO_ROAD_ADDRESS = '도로명주소 없음'

Item = Dict[str, Any]


class StadiumRow(NamedTuple):
    name: str
    address: str
    region: str
    latitude: float
    longitude: float
    external_key: str


def decode_body(raw: bytes) -> str:
    """응답이 UTF-8이면 그대로, 아니면 cp949로 읽는다."""
    try:
        return raw.decode('utf-8')
    except UnicodeDecodeError:
        return raw.decode('cp949')


def parse_items(text: str) -> List[Item]:
    response = json.loads(text)['response']
    code = response['header']['resultCode']
    if code != '00':
        raise ValueError('API가 오류 코드를 돌려줬습니다: %s' % code)
    items = response['body'].get('items')
    # 항목이 없으면 items가 빈 문자열로 오고, 한 건이면 item이 목록이 아닌 객체로 온다.
    if not isinstance(items, dict):
        return []
    item = items.get('item')
    if isinstance(item, dict):
        return [item]
    return list(item or [])


def external_key(name: str, address: str) -> str:
    """공공 데이터에 시설 식별자가 없어 이름과 도로명주소로 만든다. 같은 구장은 같은 값이다."""
    return hashlib.sha256((name + '|' + address).encode('utf-8')).hexdigest()


def _coordinates(item: Item) -> Optional[Tuple[float, float]]:
    try:
        return float(item.get('faci_lat')), float(item.get('faci_lot'))
    except (TypeError, ValueError):
        return None


def classify(item: Item) -> Tuple[Optional[StadiumRow], Optional[str]]:
    """통과하면 (행, None), 걸리면 (None, 이유). 검사는 삭제, 상태, 주소, 좌표, 도로명주소 순이다."""
    if item.get('del_yn') != 'N':
        return None, REASON_DELETED
    status = item.get('faci_stat_cd')
    if status != '00':
        return None, '상태 코드 %s' % status
    district = item.get('addr_cpb_nm')
    if item.get('addr_ctpv_nm') != '서울특별시' or district not in SEOUL_DISTRICTS:
        return None, REASON_OUTSIDE_SEOUL
    coordinates = _coordinates(item)
    if coordinates is None:
        return None, REASON_NO_COORDINATES
    latitude, longitude = coordinates
    if not (LAT_MIN <= latitude <= LAT_MAX and LON_MIN <= longitude <= LON_MAX):
        return None, REASON_COORDINATES_OUT_OF_RANGE
    address = (item.get('faci_road_addr') or '').strip()
    if not address:
        return None, REASON_NO_ROAD_ADDRESS
    name = (item.get('faci_nm') or '').strip()
    return StadiumRow(name, address, '서울 ' + district, latitude, longitude, external_key(name, address)), None


def _quote(value: str) -> str:
    # MySQL 기본 모드에서는 백슬래시도 이스케이프 문자라서 함께 막는다.
    return "'" + value.replace('\\', '\\\\').replace("'", "''") + "'"


def render_sql(rows: List[StadiumRow]) -> str:
    """같은 구장 목록이면 입력 순서와 상관없이 같은 SQL이 나온다. Flyway 체크섬이 바뀌지 않게 하기 위해서다."""
    header = [
        '-- 공공체육시설 상세 정보 API(서울올림픽기념국민체육진흥공단)에서 받은 서울 축구장 %d곳.' % len(rows),
        '-- 자동 생성 파일이므로 고치지 않는다. 다시 받으려면 tools/stadium-seed/collect.py로 새 마이그레이션을 만든다.',
        '-- 거른 기준: 삭제 표시 제외, 상태 코드 00만, 서울 25개 구, 서울 좌표 범위, 도로명주소 있음.',
    ]
    lines = []
    for row in sorted(rows, key=lambda r: (r.name, r.address)):
        lines.append("(%s, %s, %s, %r, %r, 'UNKNOWN', 'PUBLIC', %s, UTC_TIMESTAMP(6))" % (
            _quote(row.name), _quote(row.address), _quote(row.region),
            row.latitude, row.longitude, _quote(row.external_key)))
    insert = ('INSERT INTO stadium (name, address, region, latitude, longitude, surface, source, '
              'external_key, created_at) VALUES')
    return '\n'.join(header + [insert, ',\n'.join(lines) + ';']) + '\n'


def build_seed(items: List[Item]) -> Tuple[str, List[StadiumRow], List[Tuple[str, str]]]:
    """(SQL, 적재할 행, [(제외한 이름, 이유)])를 돌려준다. 적재할 행이 없으면 실패한다."""
    rows: List[StadiumRow] = []
    excluded: List[Tuple[str, str]] = []
    for item in items:
        row, reason = classify(item)
        if row is None:
            excluded.append((item.get('faci_nm') or '', reason))
        else:
            rows.append(row)
    if not rows:
        raise ValueError('적재할 구장이 없습니다')
    keys = [row.external_key for row in rows]
    if len(set(keys)) != len(keys):
        raise ValueError('이름과 도로명주소가 같은 구장이 둘 이상입니다')
    return render_sql(rows), rows, excluded
