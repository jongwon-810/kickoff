"""collect의 키 읽기와 페이지 모으기를 확인한다(실제 API는 부르지 않는다)."""
import json
import os
import tempfile
import unittest
from pathlib import Path

import collect


def write_env(content: bytes) -> str:
    handle, path = tempfile.mkstemp(suffix='.env')
    with os.fdopen(handle, 'wb') as f:
        f.write(content)
    return path


def page_text(total, items):
    body = {'pageNo': 1, 'numOfRows': 100, 'totalCount': total, 'items': {'item': items} if items else ''}
    return json.dumps({'response': {'header': {'resultCode': '00', 'resultMsg': 'x'}, 'body': body}},
                      ensure_ascii=False)


class ReadKeyTest(unittest.TestCase):

    def read(self, content: bytes) -> str:
        path = write_env(content)
        self.addCleanup(os.remove, path)
        return collect.read_key(path)

    def test_키를_읽는다(self):
        self.assertEqual('abc123', self.read(b'\xef\xbb\xbfDATA_GO_KR_KEY=abc123\r\n'))

    def test_인코딩된_키는_한_번_푼다(self):
        self.assertEqual('a+b=', self.read(b'DATA_GO_KR_KEY=a%2Bb%3D\n'))

    def test_키가_없으면_실패한다(self):
        for content in (b'OTHER=secretvalue\n', b'DATA_GO_KR_KEY=\n', b'DATA_GO_KR_KEY=   \r\n', b''):
            with self.subTest(content=content):
                with self.assertRaises(ValueError) as caught:
                    self.read(content)
                self.assertNotIn('secretvalue', str(caught.exception))


class FetchAllTest(unittest.TestCase):

    def test_페이지를_이어_붙인다(self):
        pages = {1: page_text(3, [{'faci_nm': 'a'}, {'faci_nm': 'b'}]), 2: page_text(3, [{'faci_nm': 'c'}])}
        items = collect.fetch_all('key', lambda key, page, size: pages[page], page_size=2)
        self.assertEqual(['a', 'b', 'c'], [i['faci_nm'] for i in items])

    def test_응답이_0건이면_실패한다(self):
        # 키를 두 번 인코딩하면 오류 코드 없이 0건이 온다. 빈 시드로 덮어쓰지 않는다.
        with self.assertRaises(ValueError):
            collect.fetch_all('key', lambda key, page, size: page_text(0, []))

    def test_전체_건수와_받은_건수가_다르면_실패한다(self):
        with self.assertRaises(ValueError):
            collect.fetch_all('key', lambda key, page, size: page_text(5, [{'faci_nm': 'a'}]) if page == 1 else page_text(5, []))


class WriteSeedTest(unittest.TestCase):

    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.addCleanup(self.dir.cleanup)
        self.path = Path(self.dir.name) / 'sub' / 'V9__seed.sql'

    def test_새_파일을_UTF8과_LF로_쓴다(self):
        collect.write_seed(self.path, 'a\n한글\n')

        self.assertEqual('a\n한글\n'.encode('utf-8'), self.path.read_bytes())

    def test_같은_내용이면_그대로_둔다(self):
        collect.write_seed(self.path, 'a\n')
        collect.write_seed(self.path, 'a\n')

        self.assertEqual(b'a\n', self.path.read_bytes())

    def test_다른_내용이_이미_있으면_실패한다(self):
        # 이미 적용된 시드를 고치면 Flyway 체크섬이 어긋나 서버가 시작되지 않는다.
        collect.write_seed(self.path, 'a\n')

        with self.assertRaises(ValueError):
            collect.write_seed(self.path, 'b\n')
        self.assertEqual(b'a\n', self.path.read_bytes())


if __name__ == '__main__':
    unittest.main()
