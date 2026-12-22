import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

/**
 * 테스트에서 백엔드를 대신하는 가짜 서버. 각 테스트가 server.use로 응답을 정한다.
 * 로그인하면 모집 탭 머리의 종 버튼이 안읽은 알림 개수를 묻는다. 알림을 보지 않는 테스트를 위해 0을 기본으로 둔다.
 * 푸시 공개 키는 null(서버에서 꺼짐)을 기본으로 둔다.
 */
export const server = setupServer(
  http.get('*/api/v1/notifications/unread-count', () => HttpResponse.json({ count: 0 })),
  // 내 정보의 알림 칸이 공개 키를 묻는다. 서버에서 푸시가 꺼진 것을 기본으로 둔다.
  http.get('*/api/v1/push/public-key', () => HttpResponse.json({ publicKey: null })),
)
