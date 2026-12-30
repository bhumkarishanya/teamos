import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { WorkspaceProvider } from './context/WorkspaceContext.jsx';
import { Loading, LoadError, Logo } from './components/ui.jsx';
import AppLayout from './layouts/AppLayout.jsx';
import Landing from './pages/Landing.jsx';
import { Login, Signup, ForgotPassword, ResetPassword, AcceptInvite, CreateWorkspace, InviteTeam } from './pages/AuthPages.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Messenger from './pages/Messenger.jsx';
import Projects from './pages/Projects.jsx';
import ProjectDetail from './pages/ProjectDetail.jsx';
import Tasks from './pages/Tasks.jsx';
import Calendar from './pages/Calendar.jsx';
import Meetings from './pages/Meetings.jsx';
import Documents from './pages/Documents.jsx';
import Team from './pages/Team.jsx';
import Assistant from './pages/Assistant.jsx';
import Settings from './pages/Settings.jsx';

const Reports = lazy(() => import('./pages/Reports.jsx'));
const Splash = () => <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading"><span className="animate-pulse"><Logo size={44} /></span></div>;

function Protected({ needsWorkspace = true }) {
  const { status, user, workspace, error, refresh, isAdmin, logout } = useAuth();
  const loc = useLocation();
  if (status === 'loading') return <Splash />;
  if (status === 'error') return <div className="mx-auto mt-24 max-w-md px-4"><LoadError error={error} retry={refresh} /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  if (!needsWorkspace) return <Outlet />;
  if (!workspace) return isAdmin ? <Navigate to="/create-workspace" replace /> : <div className="mx-auto mt-24 max-w-md px-4"><LoadError error={{ message: 'You are not a member of any workspace yet. Ask an admin to add you.' }} retry={refresh} /><button className="mx-auto mt-4 block text-sub underline" onClick={logout}>Log out</button></div>;
  return <WorkspaceProvider key={workspace._id + user._id}><AppLayout /></WorkspaceProvider>;
}
function Guest({ children }) {
  const { status, user } = useAuth(); const loc = useLocation();
  if (status === 'loading') return <Splash />;
  return user ? <Navigate to={loc.state?.from || '/dashboard'} replace /> : children;
}

export default function App() {
  return (
    <Suspense fallback={<div className="p-6"><Loading /></div>}>
      <Routes>
        <Route path="/" element={<Guest><Landing /></Guest>} />
        <Route path="/login" element={<Guest><Login /></Guest>} />
        <Route path="/signup" element={<Guest><Signup /></Guest>} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/invite/:token" element={<AcceptInvite />} />
        <Route element={<Protected needsWorkspace={false} />}>
          <Route path="/create-workspace" element={<CreateWorkspace />} />
          <Route path="/invite-team" element={<InviteTeam />} />
        </Route>
        <Route element={<Protected />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/messenger/:channelId?" element={<Messenger />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/meetings/:id?" element={<Meetings />} />
          <Route path="/documents" element={<Documents />} />
          <Route path="/team" element={<Team />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/reports" element={<Suspense fallback={<Loading />}><Reports /></Suspense>} />
          <Route path="/settings/:section?" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
