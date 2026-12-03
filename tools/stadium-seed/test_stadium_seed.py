"""stadium_seed의 거르는 규칙과 SQL 생성을 확인한다."""
import json
import unittest

import stadium_seed as seed
from stadium_seed import StadiumRow


def make_item(**overrides):
    item = {
        'del_yn': 'N',
        'faci_stat_cd': '00',
        'addr_ctpv_nm': '서울특별시',
        'addr_cpb_nm': '송파구',
        'faci_nm': '잠실어울림축구장',
        'faci_road_addr': '서울특별시 송파구 탄천동로 211 (잠실동)',
        'faci_lat': '37.50293647245028',
        'faci_lot': '127.07945987310832',
    }
    item.update(overrides)
    return item


def without(item, *keys):
    """값을 비운 것이 아니라 키 자체가 응답에서 빠진 항목을 만든다."""
    return {k: v for k, v in item.items() if k not in keys}


def make_row(name, address='서울특별시 송파구 가나로 1', region='서울 송파구', lat=37.5, lon=127.0):
    return StadiumRow(name, address, region, lat, lon, seed.external_key(name, address))


def make_response(items, result_code='00'):
    body = {'pageNo': 1, 'numOfRows': 100, 'totalCount': 0, 'items': items}
    header = {'resultCode': result_code, 'resultMsg': 'x'}
    return json.dumps({'response': {'header': header, 'body': body}}, ensure_ascii=False)


class ClassifyTest(unittest.TestCase):

    def test_기본_항목은_행으로_바뀐다(self):
        row, reason = seed.classify(make_item())

        self.assertIsNone(reason)
        self.assertEqual('잠실어울림축구장', row.name)
        self.assertEqual('서울특별시 송파구 탄천동로 211 (잠실동)', row.address)
        self.assertEqual('서울 송파구', row.region)
        self.assertEqual(37.50293647245028, row.latitude)
        self.assertEqual(127.07945987310832, row.longitude)
        self.assertEqual(64, len(row.external_key))

    def test_제외_이유(self):
        cases = [
            ({'del_yn': 'Y'}, '삭제 표시'),
            ({'faci_stat_cd': '99'}, '상태 코드 99'),
            ({'addr_ctpv_nm': '경기도'}, '서울 밖 주소'),
            ({'addr_cpb_nm': '고양시'}, '서울 밖 주소'),
            ({'faci_lat': '36.49787652957536', 'faci_lot': '127.26543401552541'}, '좌표가 서울 범위 밖'),
            ({'faci_road_addr': ''}, '도로명주소 없음'),
        ]
        for overrides, expected in cases:
            with self.subTest(overrides=overrides):
                row, reason = seed.classify(make_item(**overrides))
                self.assertIsNone(row)
                self.assertEqual(expected, reason)

    def test_검사_순서는_삭제_상태_주소_좌표_도로명주소(self):
        far = {'faci_lat': '36.49787652957536', 'faci_lot': '127.26543401552541'}
        cases = [
            ({'del_yn': 'Y', 'faci_stat_cd': '99'}, '삭제 표시'),
            ({'faci_stat_cd': '99', 'addr_ctpv_nm': '경기도'}, '상태 코드 99'),
            (dict(far, addr_ctpv_nm='경기도'), '서울 밖 주소'),
            (dict(far, faci_road_addr=''), '좌표가 서울 범위 밖'),
        ]
        for overrides, expected in cases:
            with self.subTest(overrides=overrides):
                self.assertEqual(expected, seed.classify(make_item(**overrides))[1])

    def test_키가_빠진_항목도_이유로_남는다(self):
        base = make_item()
        cases = [
            (without(base, 'faci_lat', 'faci_lot'), '좌표 없음'),
            (without(base, 'faci_lat'), '좌표 없음'),
            (without(base, 'faci_road_addr'), '도로명주소 없음'),
            (without(base, 'addr_cpb_nm'), '서울 밖 주소'),
            (without(base, 'addr_ctpv_nm'), '서울 밖 주소'),
            (make_item(faci_lat='abc'), '좌표 없음'),
            (make_item(faci_lat=None, faci_lot=None), '좌표 없음'),
        ]
        for item, expected in cases:
            with self.subTest(item=item):
                row, reason = seed.classify(item)
                self.assertIsNone(row)
                self.assertEqual(expected, reason)

    def test_공백뿐인_도로명주소는_없는_것으로_본다(self):
        self.assertEqual('도로명주소 없음', seed.classify(make_item(faci_road_addr='  '))[1])

    def test_서울_범위_경계(self):
        inside = [('37.4', '127.0'), ('37.72', '127.0'), ('37.5', '126.75'), ('37.5', '127.2')]
        outside = [('37.3999', '127.0'), ('37.7201', '127.0'), ('37.5', '126.7499'), ('37.5', '127.2001')]
        for lat, lon in inside:
            with self.subTest(lat=lat, lon=lon):
                self.assertIsNone(seed.classify(make_item(faci_lat=lat, faci_lot=lon))[1])
        for lat, lon in outside:
            with self.subTest(lat=lat, lon=lon):
                self.assertEqual('좌표가 서울 범위 밖', seed.classify(make_item(faci_lat=lat, faci_lot=lon))[1])

    def test_서울_구는_25개(self):
        self.assertEqual(25, len(set(seed.SEOUL_DISTRICTS)))
        self.assertIn('송파구', seed.SEOUL_DISTRICTS)


class ParseTest(unittest.TestCase):

    def test_두_가지_인코딩을_읽는다(self):
        self.assertEqual('한강', seed.decode_body('한강'.encode('utf-8')))
        self.assertEqual('한강', seed.decode_body('한강'.encode('cp949')))

    def test_항목_목록을_해석한다(self):
        text = make_response({'item': [make_item(), make_item(faci_nm='다른구장')]})
        self.assertEqual(['잠실어울림축구장', '다른구장'], [i['faci_nm'] for i in seed.parse_items(text)])

    def test_항목이_하나면_객체로_온다(self):
        self.assertEqual(1, len(seed.parse_items(make_response({'item': make_item()}))))

    def test_항목이_없으면_빈_목록(self):
        self.assertEqual([], seed.parse_items(make_response('')))
        self.assertEqual([], seed.parse_items(make_response({})))
        self.assertEqual([], seed.parse_items(make_response({'item': []})))

    def test_결과_코드가_00이_아니면_실패한다(self):
        with self.assertRaises(ValueError):
            seed.parse_items(make_response({'item': [make_item()]}, result_code='30'))


class ExternalKeyTest(unittest.TestCase):

    def test_이름과_주소로_정해진다(self):
        key = seed.external_key('가', '나')
        self.assertEqual(64, len(key))
        self.assertEqual(key, seed.external_key('가', '나'))
        self.assertNotEqual(key, seed.external_key('가', '다'))
        self.assertNotEqual(key, seed.external_key('라', '나'))


class RenderSqlTest(unittest.TestCase):

    def test_글자를_이스케이프한다(self):
        sql = seed.render_sql([
            make_row("O'Brien"),
            make_row('백슬래시', address='a\\b'),
            make_row("x'); DROP TABLE stadium; --"),
        ])

        self.assertIn("'O''Brien'", sql)
        self.assertIn("'a\\\\b'", sql)
        self.assertIn("'x''); DROP TABLE stadium; --'", sql)
        self.assertEqual(1, sql.count('INSERT INTO'))
        self.assertEqual(1, len([line for line in sql.splitlines() if line.endswith(';')]))
        self.assertTrue(sql.endswith(');\n'))

    def test_입력_순서와_상관없이_같다(self):
        a, b, c = make_row('가'), make_row('나'), make_row('다')
        self.assertEqual(seed.render_sql([a, b, c]), seed.render_sql([c, a, b]))

    def test_모양(self):
        sql = seed.render_sql([make_row('잠실어울림축구장', lat=37.50293647245028, lon=127.07945987310832)])

        self.assertTrue(sql.startswith('--'))
        self.assertIn('INSERT INTO stadium (name, address, region, latitude, longitude, surface, source, '
                      'external_key, created_at) VALUES', sql)
        self.assertIn("'서울 송파구', 37.50293647245028, 127.07945987310832, 'UNKNOWN', 'PUBLIC', '", sql)
        self.assertIn('UTC_TIMESTAMP(6)', sql)
        self.assertNotIn('\r', sql)


class BuildSeedTest(unittest.TestCase):

    def test_제외_목록을_돌려준다(self):
        items = [
            make_item(),
            make_item(faci_nm='지운구장', del_yn='Y'),
            make_item(faci_nm='모르는구장', faci_stat_cd='99'),
        ]

        sql, rows, excluded = seed.build_seed(items)

        self.assertEqual(['잠실어울림축구장'], [r.name for r in rows])
        self.assertEqual([('지운구장', '삭제 표시'), ('모르는구장', '상태 코드 99')], excluded)
        self.assertIn('잠실어울림축구장', sql)

    def test_같은_이름과_주소가_두_번_오면_실패한다(self):
        # 외부 키가 같으면 DB의 unique 제약에 걸리므로 시드를 만들기 전에 알린다.
        with self.assertRaises(ValueError):
            seed.build_seed([make_item(), make_item()])

    def test_적재할_행이_없으면_실패한다(self):
        with self.assertRaises(ValueError):
            seed.build_seed([])
        with self.assertRaises(ValueError):
            seed.build_seed([make_item(del_yn='Y')])


if __name__ == '__main__':
    unittest.main()
