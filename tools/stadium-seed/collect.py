"""공공데이터포털에서 서울 축구장을 받아 구장 시드 마이그레이션(SQL)을 만든다.

저장소 루트에서 실행한다: python tools/stadium-seed/collect.py [출력 파일]
출력 파일을 주지 않으면 V4 시드 파일(SEED_PATH)에 쓰고, 이미 있는 파일과 내용이 다르면 실패한다.
키는 루트 .env의 DATA_GO_KR_KEY에서 읽는다. 키와 요청 주소(키가 들어 있다)는 출력하지 않는다.
구장을 새로 받을 때만 쓰는 도구이고 CI에는 넣지 않는다. 한 번 적용된 시드 파일은 고치지 않으므로,
다시 받으면 새 버전의 마이그레이션 파일로 만든다.
"""
import collections
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Callable, List

import stadium_seed

ENDPOINT = 'https://apis.data.go.kr/B551014/SRVC_SFMS_FACIL_INFO/TODZ_SFMS_FACIL_INFO'
PAGE_SIZE = 100
ROOT = Path(__file__).resolve().parents[2]
SEED_PATH = ROOT / 'backend' / 'src' / 'main' / 'resources' / 'db' / 'seed' / 'V4__seed_public_stadiums.sql'


def read_key(env_path: str) -> str:
    """.env에서 키를 읽는다. 이 PC의 .env는 BOM이 있다. 인코딩된 키(%)는 한 번 풀어 둔다."""
    with open(env_path, encoding='utf-8-sig') as f:
        for line in f:
            if line.startswith('DATA_GO_KR_KEY='):
                value = line.split('=', 1)[1].strip()
                if value:
                    # 이미 인코딩된 키를 한 번 더 인코딩하면 오류 없이 0건이 온다.
                    return urllib.parse.unquote(value) if '%' in value else value
    raise ValueError('.env에 DATA_GO_KR_KEY 값이 없습니다')


def fetch_page_text(key: str, page: int, page_size: int) -> str:
    query = urllib.parse.urlencode({
        'serviceKey': key, 'pageNo': page, 'numOfRows': page_size, 'resultType': 'JSON',
        'fcob_nm': '축구장', 'fmng_cp_nm': '서울특별시',
    })
    try:
        with urllib.request.urlopen(ENDPOINT + '?' + query, timeout=30) as response:
            return stadium_seed.decode_body(response.read())
    except urllib.error.HTTPError as e:
        raise RuntimeError('API 호출 실패: HTTP %d' % e.code) from None
    except urllib.error.URLError as e:
        raise RuntimeError('API 연결 실패: %s' % type(e.reason).__name__) from None


def fetch_all(key: str, fetch_page: Callable[..., str] = fetch_page_text, page_size: int = PAGE_SIZE) -> List[dict]:
    """전체 건수만큼 페이지를 이어 받는다. 0건이거나 건수가 맞지 않으면 실패한다."""
    items: List[dict] = []
    page = 1
    while True:
        text = fetch_page(key, page, page_size)
        total = int(json.loads(text)['response']['body']['totalCount'])
        batch = stadium_seed.parse_items(text)
        items.extend(batch)
        if not batch or len(items) >= total:
            break
        page += 1
    if total == 0:
        raise ValueError('API가 0건을 돌려줬습니다. 키나 요청 조건을 확인하세요')
    if len(items) != total:
        raise ValueError('전체 %d건 중 %d건만 받았습니다' % (total, len(items)))
    return items


def write_seed(path: Path, sql: str) -> None:
    """시드 SQL을 UTF-8, LF로 쓴다. 이미 있는 파일과 내용이 다르면 실패한다(적용된 시드를 고치지 않기 위해서)."""
    data = sql.encode('utf-8')
    if path.exists():
        if path.read_bytes() == data:
            return
        raise ValueError('%s가 이미 있고 내용이 다릅니다. 적용된 시드는 고치지 않으니 새 파일 경로를 주세요' % path.name)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix('.tmp')
    temp.write_bytes(data)
    os.replace(temp, path)


def main(argv: List[str]) -> int:
    out = Path(argv[0]) if argv else SEED_PATH
    try:
        items = fetch_all(read_key(str(ROOT / '.env')))
        sql, rows, excluded = stadium_seed.build_seed(items)
        write_seed(out, sql)
    except (ValueError, RuntimeError, OSError) as e:
        print('실패:', e if not isinstance(e, OSError) else type(e).__name__)
        return 1
    print('받은 구장 %d건, 적재 %d건, 제외 %d건' % (len(items), len(rows), len(excluded)))
    for reason, count in collections.Counter(reason for _, reason in excluded).most_common():
        print('  %-20s %d건' % (reason, count))
    for name, reason in excluded:
        print('  제외: %s (%s)' % (name or '(이름 없음)', reason))
    print('쓴 파일:', out)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
