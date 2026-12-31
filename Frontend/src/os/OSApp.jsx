import { lazy, Suspense, useState } from 'react';
import { Routes, Route, NavLink, Navigate, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Target, ListChecks, NotebookPen, Clock3, GraduationCap,
  Cpu, BarChart3, History, Rocket, Trophy, FolderOpen, Bot, Settings as SettingsIcon, Zap, LogOut, ArrowLeft, Menu,
} from 'lucide-react';
import { getToken, getUser, clearSession } from './osAuth.js';
import { OSTimerProvider } from './context/OSTimerContext.jsx';
const OSLogin = lazy(() => import('./pages/OSLogin.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Goals = lazy(() => import('./pages/Goals.jsx'));
const GoalDetail = lazy(() => import('./pages/GoalDetail.jsx'));
const Tasks = lazy(() => import('./pages/Tasks.jsx'));
const DailyLog = lazy(() => import('./pages/DailyLog.jsx'));
const TimePage = lazy(() => import('./pages/TimePage.jsx'));
const Learning = lazy(() => import('./pages/Learning.jsx'));
const SkillsOS = lazy(() => import('./pages/SkillsOS.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const TimelineOS = lazy(() => import('./pages/TimelineOS.jsx'));
const FounderLab = lazy(() => import('./pages/FounderLab.jsx'));
const AchievementsOS = lazy(() => import('./pages/AchievementsOS.jsx'));
const DocumentsOS = lazy(() => import('./pages/DocumentsOS.jsx'));
const PersonalAI = lazy(() => import('./pages/PersonalAI.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));

const NAV = [
  { to: '/os', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/os/goals', label: 'Goals', icon: Target },
  { to: '/os/tasks', label: 'Tasks', icon: ListChecks },
  { to: '/os/daily-log', label: 'Daily Log', icon: NotebookPen },
  { to: '/os/time', label: 'Time', icon: Clock3 },
  { to: '/os/learning', label: 'Learning', icon: GraduationCap },
  { to: '/os/skills', label: 'Skills', icon: Cpu },
  { to: '/os/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/os/timeline', label: 'Timeline', icon: History },
  { to: '/os/founder-lab', label: 'Founder Lab', icon: Rocket },
  { to: '/os/achievements', label: 'Achievements', icon: Trophy },
  { to: '/os/documents', label: 'Documents', icon: FolderOpen },
  { to: '/os/ai', label: 'Personal AI', icon: Bot },
  { to: '/os/settings', label: 'Settings', icon: SettingsIcon },
];

function OSShell({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const user = getUser();
  const navigate = useNavigate();

  const logout = () => {
    clearSession();
    navigate('/os/login');
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Sidebar (desktop) */}
      <aside className="hidden lg:flex flex-col w-56 flex-shrink-0 border-r border-border bg-card sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-5 py-5 border-b border-border">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-cyan-400 flex items-center justify-center">
            <Zap size={15} className="text-white" />
          </div>
          <div>
            <div className="text-sm font-bold text-foreground" style={{ fontFamily: 'Inter, system-ui' }}>TOSIF OS</div>
            <div className="text-[9px] text-muted-foreground mono">PRIVATE MODE</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors ${
                  isActive
                    ? 'bg-primary/15 text-primary border border-primary/20'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/40 border border-transparent'
                }`
              }
            >
              <item.icon size={15} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="px-3 py-4 border-t border-border space-y-1">
          <div className="px-3 text-[10px] text-muted-foreground mono truncate">
            {user?.email || 'logged in'}
          </div>
          <button
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[12px] text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft size={14} /> Public Portfolio
          </button>
          <button
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[12px] text-muted-foreground hover:text-red-500 transition-colors"
          >
            <LogOut size={14} /> Log out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0">
        {/* Mobile top bar */}
        <div className="lg:hidden sticky top-0 z-40 h-12 bg-card/95 backdrop-blur-xl border-b border-border flex items-center justify-between px-3">
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  navigate('/os');
                }
              }}
              className="p-1 -ml-1 text-foreground/80 hover:text-foreground transition-colors"
              aria-label="Back"
            >
              <ArrowLeft size={18} />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-blue-600 flex items-center justify-center shadow-xs">
                <Zap size={14} className="text-white fill-white" />
              </div>
              <span className="text-sm font-bold text-foreground tracking-tight" style={{ fontFamily: 'Inter, system-ui' }}>
                TOSIF OS
              </span>
            </div>
          </div>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border text-xs font-medium text-foreground shadow-2xs hover:bg-muted/50 transition-colors"
          >
            <Menu size={13} />
            <span>{menuOpen ? 'Close' : 'Menu'}</span>
          </button>
        </div>
        {menuOpen && (
          <div className="lg:hidden sticky top-12 z-40 bg-card border-b border-border p-3 grid grid-cols-2 gap-1.5">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2 rounded-lg text-xs ${isActive ? 'bg-primary/15 text-primary' : 'text-muted-foreground'}`
                }
              >
                <item.icon size={13} /> {item.label}
              </NavLink>
            ))}
            <button onClick={logout} className="col-span-2 flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-red-500/80">
              <LogOut size={13} /> Log out
            </button>
          </div>
        )}
        <main className="px-3 py-3 sm:p-6 lg:p-8 xl:p-10 w-full min-w-0">{children}</main>
      </div>
    </div>
  );
}

export default function OSApp() {
  // Auth state is reactive: OSLogin calls onLogin after storing the session,
  // so the shell renders in the same React tree without relying on a
  // localStorage re-read racing the router transition.
  const [authed, setAuthed] = useState(() => !!getToken());

  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground" role="status">Loading workspace?</p>}>
    <Routes>
      <Route
        path="login"
        element={
          authed ? (
            <Navigate to="/os" replace />
          ) : (
            <OSLogin onLogin={() => setAuthed(true)} />
          )
        }
      />
      <Route
        path="*"
        element={
          authed ? (
            <OSTimerProvider>
              <OSShell>
                <OSRoutes />
              </OSShell>
            </OSTimerProvider>
          ) : (
            <Navigate to="login" replace />
          )
        }
      />
    </Routes>
    </Suspense>
  );
}

function OSRoutes() {
  return (
    <Routes>
      <Route index element={<Dashboard />} />
      <Route path="goals" element={<Goals />} />
      <Route path="goals/:id" element={<GoalDetail />} />
      <Route path="tasks" element={<Tasks />} />
      <Route path="daily-log" element={<DailyLog />} />
      <Route path="time" element={<TimePage />} />
      <Route path="learning" element={<Learning />} />
      <Route path="skills" element={<SkillsOS />} />
      <Route path="analytics" element={<Analytics />} />
      <Route path="timeline" element={<TimelineOS />} />
      <Route path="founder-lab" element={<FounderLab />} />
      <Route path="achievements" element={<AchievementsOS />} />
      <Route path="documents" element={<DocumentsOS />} />
      <Route path="ai" element={<PersonalAI />} />
      <Route path="settings" element={<Settings />} />
      <Route path="*" element={<Navigate to="/os" replace />} />
    </Routes>
  );
}
