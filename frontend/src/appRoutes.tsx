import { Navigate, type RouteObject } from 'react-router'
import { lazyPage } from './lib/lazyPage'

// Each page is its own file, downloaded the first time it opens (audit P1-1).
const AdminLayout = lazyPage(() => import('./pages/Admin/AdminLayout'), 'AdminLayout')
const AuditTab = lazyPage(() => import('./pages/Admin/AuditTab'), 'AuditTab')
const FeedbackTab = lazyPage(() => import('./pages/Admin/FeedbackTab'), 'FeedbackTab')
const AITab = lazyPage(() => import('./pages/Admin/AITab'), 'AITab')
const OverviewTab = lazyPage(() => import('./pages/Admin/OverviewTab'), 'OverviewTab')
const SystemTab = lazyPage(() => import('./pages/Admin/SystemTab'), 'SystemTab')
const UserPage = lazyPage(() => import('./pages/Admin/UserPage'), 'UserPage')
const UsersTab = lazyPage(() => import('./pages/Admin/UsersTab'), 'UsersTab')
const CalendarPage = lazyPage(() => import('./pages/Calendar/CalendarPage'), 'CalendarPage')
const ChatsPage = lazyPage(() => import('./pages/Chats/ChatsPage'), 'ChatsPage')
const CheckinsPage = lazyPage(() => import('./pages/Checkins/CheckinsPage'), 'CheckinsPage')
const DraftRedirect = lazyPage(() => import('./pages/Chat/DraftRedirect'), 'DraftRedirect')
const NewChatPage = lazyPage(() => import('./pages/Chat/NewChatPage'), 'NewChatPage')
const ThreadPage = lazyPage(() => import('./pages/Chat/ThreadPage'), 'ThreadPage')
const DraftsPage = lazyPage(() => import('./pages/Drafts/DraftsPage'), 'DraftsPage')
const GitHubCallbackPage = lazyPage(
  () => import('./pages/GitHub/GitHubCallbackPage'),
  'GitHubCallbackPage',
)
const ProfilePage = lazyPage(() => import('./pages/Profile/ProfilePage'), 'ProfilePage')
const StatusPage = lazyPage(() => import('./pages/Status/StatusPage'), 'StatusPage')
const UploadPage = lazyPage(() => import('./pages/Upload/UploadPage'), 'UploadPage')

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
