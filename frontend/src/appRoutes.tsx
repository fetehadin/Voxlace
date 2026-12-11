import { Navigate, type RouteObject } from 'react-router'
import { AdminLayout } from './pages/Admin/AdminLayout'
import { AuditTab } from './pages/Admin/AuditTab'
import { FeedbackTab } from './pages/Admin/FeedbackTab'
import { AITab } from './pages/Admin/AITab'
import { OverviewTab } from './pages/Admin/OverviewTab'
import { SystemTab } from './pages/Admin/SystemTab'
import { UserPage } from './pages/Admin/UserPage'
import { UsersTab } from './pages/Admin/UsersTab'
import { CalendarPage } from './pages/Calendar/CalendarPage'
import { ChatsPage } from './pages/Chats/ChatsPage'
import { CheckinsPage } from './pages/Checkins/CheckinsPage'
import { DraftRedirect } from './pages/Chat/DraftRedirect'
import { NewChatPage } from './pages/Chat/NewChatPage'
import { ThreadPage } from './pages/Chat/ThreadPage'
import { DraftsPage } from './pages/Drafts/DraftsPage'
import { GitHubCallbackPage } from './pages/GitHub/GitHubCallbackPage'
import { ProfilePage } from './pages/Profile/ProfilePage'
import { StatusPage } from './pages/Status/StatusPage'
import { UploadPage } from './pages/Upload/UploadPage'

/** Where Profile floats: it opens over the page you were on, never as a page of its own. */
export const PROFILE = '/profile'

/** The pages inside the app's frame (AppShell), behind the login. */
export const appPages: RouteObject[] = [
  { path: '/', element: <NewChatPage /> },
  // Trying it as a guest (FR-47) is for logged-out visitors; logged in, you write in the app.
  { path: '/try', element: <Navigate to="/" replace /> },
  { path: '/import', element: <UploadPage /> },
  { path: '/chats', element: <ChatsPage /> },
  { path: '/chat/:id', element: <ThreadPage /> },
  { path: '/checkins', element: <CheckinsPage /> },
  { path: '/drafts', element: <Navigate to="/drafts/x" replace /> },
  { path: '/drafts/x', element: <DraftsPage platform="x" /> },
  { path: '/drafts/linkedin', element: <DraftsPage platform="linkedin" /> },
  { path: '/drafts/telegram', element: <DraftsPage platform="telegram" /> },
  { path: '/drafts/:id', element: <DraftRedirect /> },
  { path: '/calendar', element: <CalendarPage /> },
  { path: PROFILE, element: <ProfilePage /> },
  { path: '/voice', element: <Navigate to={PROFILE} replace /> },
  { path: '/status', element: <StatusPage /> },
  { path: '/github/callback', element: <GitHubCallbackPage /> },
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      { index: true, element: <OverviewTab /> },
      { path: 'users', element: <UsersTab /> },
      { path: 'users/:id', element: <UserPage /> },
      { path: 'feedback', element: <FeedbackTab /> },
      { path: 'ai', element: <AITab /> },
      { path: 'audit', element: <AuditTab /> },
      { path: 'system', element: <SystemTab /> },
    ],
  },
]

/** The same pages without Profile: what can sit behind it. */
export const backgroundPages = appPages.filter((r) => r.path !== PROFILE)
