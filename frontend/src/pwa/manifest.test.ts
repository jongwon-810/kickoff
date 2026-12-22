// 앱 tsconfig에는 node 타입이 없어서 파일을 Vite 가져오기로 읽는다(글은 ?raw, 그림은 ?inline의 base64).
import html from '../../index.html?raw'
import manifestText from '../../public/manifest.webmanifest?raw'
import appleIcon from '../../public/icons/apple-touch-icon.png?inline'
import icon192 from '../../public/icons/icon-192.png?inline'
import icon512 from '../../public/icons/icon-512.png?inline'

/** data URL의 PNG 시그니처를 확인하고 IHDR의 너비·높이를 읽는다. */
function pngSize(dataUrl: string) {
  const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), (char) => char.charCodeAt(0))
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(bytes.buffer)
  return { width: view.getUint32(16), height: view.getUint32(20) }
}

test('매니페스트가 홈 화면 앱으로 열리게 한다', () => {
  const manifest = JSON.parse(manifestText)
  expect(manifest).toMatchObject({
    name: '킥오프',
    short_name: '킥오프',
    start_url: '/',
    display: 'standalone',
  })
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }),
    ]),
  )
})

test.each([
  ['icon-192.png', icon192, 192],
  ['icon-512.png', icon512, 512],
  ['apple-touch-icon.png', appleIcon, 180],
])('%s는 정사각형 PNG다', (_, dataUrl, size) => {
  expect(pngSize(dataUrl)).toEqual({ width: size, height: size })
})

test('index.html이 매니페스트와 애플 아이콘을 연결한다', () => {
  expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest"')
  expect(html).toContain('<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"')
  expect(html).toContain('<meta name="apple-mobile-web-app-title" content="킥오프"')
})
