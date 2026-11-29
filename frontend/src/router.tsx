import type { RouteObject } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { ErrorPage } from './pages/ErrorPage'
import { HomePage } from './pages/HomePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

/** 화면 주소 목록. 아직 만들지 않은 화면은 PlaceholderPage로 둔다. */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'requests', element: <PlaceholderPage title="보낸 신청" /> },
      { path: 'games', element: <PlaceholderPage title="경기" /> },
      { path: 'me', element: <PlaceholderPage title="내 정보" /> },
      { path: 'login', element: <PlaceholderPage title="로그인" /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
