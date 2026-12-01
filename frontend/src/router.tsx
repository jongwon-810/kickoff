import type { RouteObject } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { GuestOnly } from './components/GuestOnly'
import { RequireAuth } from './components/RequireAuth'
import { ErrorPage } from './pages/ErrorPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { MePage } from './pages/MePage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PlaceholderPage } from './pages/PlaceholderPage'
import { SignupPage } from './pages/SignupPage'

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
      {
        element: <RequireAuth />,
        children: [{ path: 'me', element: <MePage /> }],
      },
      {
        element: <GuestOnly />,
        children: [
          { path: 'login', element: <LoginPage />, handle: { hideNav: true } },
          { path: 'signup', element: <SignupPage />, handle: { hideNav: true } },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]
