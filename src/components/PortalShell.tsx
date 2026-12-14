import React, { useState } from 'react';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  Check,
} from 'lucide-react';
import type { AuthMeResponse, NotificationItem } from '../types/portal.ts';

export interface NavSectionItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  colorDot?: string;
  themeBadge?: string;
  badgeClass?: string;
  activeNavClass?: string;
}

interface PortalShellProps {
  profile: AuthMeResponse;
  navItems: NavSectionItem[];
  activeSection: string;
  onSelectSection: (id: string) => void;
  onMarkNotificationRead: (id: number) => Promise<void>;
  onSignOut: () => Promise<void>;
  semesterLabel?: string | null;
  backgroundImage?: string;
  backgroundAlt?: string;
  sectionThemeClass?: string;
  headerThemeBadge?: React.ReactNode;
  children: React.ReactNode;
}

export const PortalShell: React.FC<PortalShellProps> = ({
  profile,
  navItems,
  activeSection,
  onSelectSection,
  onMarkNotificationRead,
  onSignOut,
  semesterLabel,
  backgroundImage,
  backgroundAlt,
  sectionThemeClass,
  headerThemeBadge,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [emblemFailed, setEmblemFailed] = useState(false);
  const [failedBgSrc, setFailedBgSrc] = useState<string | null>(null);
  const showBackground = Boolean(backgroundImage && failedBgSrc !== backgroundImage);

  const unreadCount = profile.notifications.filter((n) => !n.isRead).length;
  const activeItem = navItems.find((n) => n.id === activeSection);

  const roleLabel =
    profile.user.role === 'accommodation_officer'
      ? 'Accommodation Officer'
      : profile.user.role === 'caretaker'
        ? 'Hall Caretaker'
        : 'Student';

  const handleNavClick = (id: string) => {
    onSelectSection(id);
    setMobileOpen(false);
  };

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0D2545] to-[#08172C] text-slate-100 shadow-[4px_0_24px_-6px_rgba(7,21,41,0.4)]">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-4">
        <div className="flex items-center gap-3 overflow-hidden">
          {!emblemFailed ? (
            <img
              src="/src/assets/images/kisii_logo_3d_1797080234089.jpg"
              alt="Kisii University 3D Crest"
              referrerPolicy="no-referrer"
              onError={() => setEmblemFailed(true)}
              className="h-10 w-10 shrink-0 rounded-lg object-cover border border-white/25 shadow-[0_6px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.35)]"
            />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-700 font-display text-sm font-bold text-white shadow-md">
              KU
            </div>
          )}
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="truncate font-display text-sm font-bold tracking-tight text-white heading-3d-light">
                Kisii University
              </div>
              <div className="truncate text-xs text-slate-300">Hostel Booking</div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
        >
          {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 space-y-1.5 px-3 py-4 overflow-y-auto" aria-label="Portal Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = item.id === activeSection;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all whitespace-nowrap ${
                isActive
                  ? item.activeNavClass ||
                    'nav-item-3d-active border border-blue-400/30 bg-gradient-to-b from-blue-600 to-blue-700 text-white shadow-md'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="relative flex items-center justify-center shrink-0">
                <Icon className="h-4 w-4" />
                {item.colorDot && (
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full ring-1 ring-slate-900 ${item.colorDot}`}
                  />
                )}
              </span>
              {!isCollapsed && (
                <span className="truncate flex-1 text-left flex items-center justify-between gap-1.5">
                  <span className="truncate">{item.label}</span>
                  {item.themeBadge && (
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 shadow-2xs ${
                        item.badgeClass || 'bg-white/20 text-white'
                      }`}
                    >
                      {item.themeBadge}
                    </span>
                  )}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3">
        {!isCollapsed && (
          <div className="mb-3 px-2">
            <div className="truncate text-sm font-semibold text-white">{profile.user.fullName}</div>
            <div className="truncate text-xs text-slate-300">
              {roleLabel}
              {profile.user.identifier ? ` · ${profile.user.identifier}` : ''}
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors whitespace-nowrap"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:block shrink-0 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(collapsed)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-[264px] max-w-[85vw] h-full shadow-xl">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3.5 z-20 rounded-md p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent(false)}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md header-3d">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open menu"
                className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 btn-3d-secondary"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="truncate">{profile.portalTitle}</span>
                  {semesterLabel && (
                    <>
                      <span aria-hidden="true">/</span>
                      <span className="truncate font-medium text-blue-700">{semesterLabel}</span>
                    </>
                  )}
                  {headerThemeBadge}
                  {activeItem?.themeBadge && !headerThemeBadge && (
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold shadow-2xs ${
                        activeItem.badgeClass || 'bg-slate-100 text-slate-800 border border-slate-300'
                      }`}
                    >
                      {activeItem.themeBadge}
                    </span>
                  )}
                </div>
                <h1 className="truncate font-display text-lg sm:text-xl font-extrabold text-slate-900 heading-3d-hero">
                  {activeItem?.label ?? profile.portalTitle}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="View notifications"
                  className="btn-3d-secondary relative inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Bell className="h-4 w-4 text-slate-600" />
                  <span className="hidden sm:inline">Notifications</span>
                  <span className="font-mono-tabular text-xs font-semibold text-blue-700">
                    {unreadCount}
                  </span>
                </button>

                {notifOpen && (
                  <div className="surface-3d absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 bg-white p-3 z-40">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                      <span className="font-display text-sm font-semibold text-slate-900">
                        Account Notifications
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs text-slate-500 hover:text-slate-800"
                      >
                        Close
                      </button>
                    </div>
                    {profile.notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        No notifications recorded yet.
                      </p>
                    ) : (
                      <ul className="max-h-80 space-y-2 overflow-y-auto">
                        {profile.notifications.map((n: NotificationItem) => (
                          <li
                            key={n.id}
                            className={`rounded-lg border p-2.5 text-xs ${
                              n.isRead
                                ? 'border-slate-100 bg-slate-50 text-slate-600'
                                : 'border-blue-100 bg-blue-50/50 text-slate-800'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-slate-900">{n.title}</span>
                              {!n.isRead && (
                                <button
                                  type="button"
                                  onClick={() => void onMarkNotificationRead(n.id)}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline shrink-0"
                                >
                                  <Check className="h-3 w-3" />
                                  Mark read
                                </button>
                              )}
                            </div>
                            <p className="mt-1 leading-relaxed">{n.message}</p>
                            <div className="mt-1.5 text-[11px] text-slate-500">
                              {n.category} · {new Date(n.createdAt).toLocaleString()}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <div className="hidden md:flex flex-col items-end text-right">
                <span className="text-sm font-semibold text-slate-900">
                  {profile.user.fullName}
                </span>
                <span className="text-xs text-slate-500">{roleLabel}</span>
              </div>
            </div>
          </div>
        </header>

        <main
          className={`relative flex-1 p-4 sm:p-6 lg:p-8 print-full transition-colors duration-300 ${
            sectionThemeClass ? sectionThemeClass : showBackground ? 'bg-[#081326]' : 'bg-slate-50'
          }`}
        >
          {showBackground && backgroundImage && (
            <div
              aria-hidden="true"
              className="no-print pointer-events-none absolute inset-0 z-0 overflow-clip"
            >
              <img
                src={backgroundImage}
                alt={backgroundAlt ?? ''}
                referrerPolicy="no-referrer"
                onError={() => setFailedBgSrc(backgroundImage)}
                className={`sticky top-0 h-screen w-full object-cover object-center ${
                  sectionThemeClass ? 'opacity-20 mix-blend-multiply' : ''
                }`}
              />
              <div
                className={`absolute inset-0 ${
                  sectionThemeClass
                    ? 'bg-gradient-to-b from-white/30 via-white/10 to-white/40'
                    : 'bg-gradient-to-b from-[#081326]/30 via-[#0B1F3A]/20 to-[#081326]/45'
                }`}
              />
            </div>
          )}
          <div className="relative z-10">{children}</div>
        </main>
      </div>
    </div>
  );
};
