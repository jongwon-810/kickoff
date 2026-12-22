import type { RouteObject } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { GuestOnly } from './components/GuestOnly'
import { RequireAuth } from './components/RequireAuth'
import { ErrorPage } from './pages/ErrorPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { MePage } from './pages/MePage'
import { MyPostsPage } from './pages/MyPostsPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { NotificationsPage } from './pages/NotificationsPage'
import { PostDetailPage } from './pages/PostDetailPage'
import { PostCreatePage, PostEditPage } from './pages/PostFormPage'
import { RequestsPage } from './pages/RequestsPage'
import { SignupPage } from './pages/SignupPage'
import { GameDetailPage } from './pages/GameDetailPage'
import { GamesPage } from './pages/GamesPage'
import { StadiumsPage } from './pages/StadiumsPage'
import { TeamCreatePage } from './pages/TeamCreatePage'
import { TeamDetailPage } from './pages/TeamDetailPage'
import { TeamEditPage } from './pages/TeamEditPage'
import { TeamProfilePage } from './pages/TeamProfilePage'
import { TeamsPage } from './pages/TeamsPage'
import { TeamStartPage } from './pages/TeamStartPage'

/** 화면 주소 목록. */
export const routes: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    errorElement: <ErrorPage />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'stadiums', element: <StadiumsPage /> },
      { path: 'posts/:postId', element: <PostDetailPage />, handle: { hideNav: true } },
      { path: 'teams', element: <TeamsPage /> },
      { path: 'teams/:teamId', element: <TeamProfilePage /> },
      {
        element: <RequireAuth />,
        children: [
          { path: 'requests', element: <RequestsPage /> },
          { path: 'games', element: <GamesPage /> },
          { path: 'games/:gameId', element: <GameDetailPage /> },
          { path: 'me', element: <MePage /> },
          { path: 'me/teams/:teamId', element: <TeamDetailPage /> },
          { path: 'posts/mine', element: <MyPostsPage /> },
          { path: 'notifications', element: <NotificationsPage />, handle: { hideNav: true } },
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
