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
import { PostDetailPage } from './pages/PostDetailPage'
import { PostCreatePage, PostEditPage } from './pages/PostFormPage'
import { RequestsPage } from './pages/RequestsPage'
import { SignupPage } from './pages/SignupPage'
import { StadiumsPage } from './pages/StadiumsPage'
import { TeamCreatePage } from './pages/TeamCreatePage'
import { TeamDetailPage } from './pages/TeamDetailPage'
import { TeamEditPage } from './pages/TeamEditPage'
import { TeamStartPage } from './pages/TeamStartPage'

/** 화면 주소 목록. 아직 만들지 않은 화면은 PlaceholderPage로 둔다. */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'games', element: <PlaceholderPage title="경기" /> },
      { path: 'stadiums', element: <StadiumsPage /> },
      { path: 'posts/:postId', element: <PostDetailPage /> },
      { path: 'teams/:teamId', element: <TeamDetailPage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: 'requests', element: <RequestsPage /> },
          { path: 'me', element: <MePage /> },
          { path: 'posts/new', element: <PostCreatePage />, handle: { hideNav: true } },
          { path: 'posts/:postId/edit', element: <PostEditPage />, handle: { hideNav: true } },
          { path: 'teams/join', element: <TeamStartPage />, handle: { hideNav: true } },
          { path: 'teams/new', element: <TeamCreatePage />, handle: { hideNav: true } },
          { path: 'teams/:teamId/edit', element: <TeamEditPage />, handle: { hideNav: true } },
        ],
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
