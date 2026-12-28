import {
  LayoutDashboard,
  CheckSquare,
  CalendarClock,
  MessageSquare,
  BarChart3,
  Settings,
  LogOut,
  X,
} from 'lucide-react';
import type { AppPage } from '../types/lifeflow';

interface SidebarProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  overdueCount: number;
  userName: string;
  userEmail: string;
  userRole: string;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: AppPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'schedule', label: 'AI Schedule', icon: CalendarClock },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquare },
  { id: 'analytics', label: 'Insights', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activePage,
  onNavigate,
  overdueCount,
  userName,
  userEmail,
  userRole,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  function handleNav(page: AppPage) {
    onNavigate(page);
    onCloseMobile();
  }

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8F0]">
      <div className="h-16 px-5 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
        <span className="text-base font-semibold tracking-tight text-[#0F172A] font-display whitespace-nowrap">
          LifeFlow AI
        </span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activePage === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleNav(id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                  : 'text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#1D4ED8]' : 'text-[#64748B]'}`} />
                <span className="truncate">{label}</span>
              </span>
              {id === 'tasks' && overdueCount > 0 && (
                <span className="text-xs font-mono font-semibold text-[#B91C1C] tabular-nums">
                  {overdueCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#E2E8F0] space-y-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-[#0F172A] truncate">{userName}</p>
          <p className="text-xs text-[#64748B] truncate">
            {userRole} · {userEmail}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 h-screen sticky top-0">
        {content}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10 shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
