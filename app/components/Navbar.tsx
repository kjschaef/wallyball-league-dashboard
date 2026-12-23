'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Lock,
  Unlock,
  LayoutDashboard,
  ListChecks,
  Trophy,
  CalendarCheck,
  Settings,
  Plus,
  MessageSquare,
  MoreHorizontal,
  Users,
  UserPlus,
  Camera,
} from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { useAppActions } from './AppActionsProvider';

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/games', label: 'Matches', icon: ListChecks },
  { href: '/results', label: 'Results', icon: Trophy },
  { href: '/signups', label: 'Signups', icon: CalendarCheck },
  { href: '/settings', label: 'Settings', icon: Settings, adminOnly: true },
];

function WallyballCrest() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="2" y="2" width="28" height="28" rx="6" fill="#1D4ED8" stroke="#191D23" strokeWidth="2" />
      <line x1="16" y1="6" x2="16" y2="26" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="2.5 2.5" />
      <circle cx="16" cy="16" r="5" fill="#F59E0B" stroke="#191D23" strokeWidth="1.5" />
    </svg>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { isAdmin, login, logout } = useAdmin();
  const { openRecordMatch, openAddPlayer, openTeamSuggestions, openCoachAI } = useAppActions();

  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!toolsOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [toolsOpen]);

  const isActive = (path: string) => pathname === path;

  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <>
      {/* Sticky Top Header */}
      <nav
        aria-label="Main Navigation"
        className="sticky top-0 z-40 bg-white border-b-2 border-[#191D23]"
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          {/* Brand Crest & Wordmark */}
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 shrink-0"
          >
            <WallyballCrest />
            <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-[#191D23]">
              CFA Wallyball
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-1">
            {visibleItems.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 ${
                    active
                      ? 'bg-[#191D23] text-white'
                      : 'text-[#525866] hover:text-[#191D23] hover:bg-[#F1ECE1]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>

          {/* Global Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openRecordMatch()}
              className="varsity-btn inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden xs:inline sm:inline">Log Match</span>
              <span className="sm:hidden sr-only">Log Match</span>
            </button>

            <button
              type="button"
              onClick={() => openCoachAI()}
              aria-label="Coach AI"
              className="varsity-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold bg-[#FAF7F2] hover:bg-[#F1ECE1] text-[#191D23] cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Coach AI</span>
            </button>

            {/* Tools Dropdown (Team Suggestions & Add Player) */}
            <div className="relative" ref={toolsRef}>
              <button
                type="button"
                onClick={() => setToolsOpen((prev) => !prev)}
                aria-label="League tools"
                aria-haspopup="menu"
                aria-expanded={toolsOpen}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-bold border-[1.5px] border-[#191D23] bg-white hover:bg-[#F1ECE1] text-[#191D23] cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4" />
                <span className="hidden lg:inline">Tools</span>
              </button>

              {toolsOpen && (
                <div
                  role="menu"
                  aria-label="League tools menu"
                  className="absolute right-0 mt-2 w-48 bg-white border-[1.5px] border-[#191D23] shadow-[3px_3px_0_#191D23] rounded-[10px] py-1.5 z-50 overflow-hidden"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      openRecordMatch({ initialMode: 'whiteboard' });
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#191D23] hover:bg-[#F1ECE1] flex items-center gap-2.5 transition-colors"
                  >
                    <Camera className="w-4 h-4 text-[#D97706]" />
                    <span>Upload Whiteboard</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      openTeamSuggestions();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#191D23] hover:bg-[#F1ECE1] flex items-center gap-2.5 transition-colors"
                  >
                    <Users className="w-4 h-4 text-[#1D4ED8]" />
                    <span>Team Suggestions</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setToolsOpen(false);
                      openAddPlayer();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[#191D23] hover:bg-[#F1ECE1] flex items-center gap-2.5 transition-colors"
                  >
                    <UserPlus className="w-4 h-4 text-[#15803D]" />
                    <span>Add Player</span>
                  </button>
                </div>
              )}
            </div>

            {/* Admin Mode Toggle */}
            <button
              type="button"
              onClick={isAdmin ? logout : login}
              aria-label={isAdmin ? 'Admin Mode On' : 'Admin Login'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-bold border-[1.5px] border-[#191D23] transition-colors cursor-pointer ${
                isAdmin
                  ? 'bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A]'
                  : 'bg-white text-[#525866] hover:bg-[#F1ECE1] hover:text-[#191D23]'
              }`}
            >
              {isAdmin ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span className="hidden lg:inline">{isAdmin ? 'Admin Mode On' : 'Admin Login'}</span>
            </button>
          </div>
        </div>
      </nav>

      {/* Mobile Bottom Tab Bar — includes Matches! */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t-2 border-[#191D23] pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <div className="flex items-center justify-around h-16 px-1">
          {visibleItems.map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center flex-1 h-full py-1 px-1 text-[11px] font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] ${
                  active ? 'text-[#1D4ED8]' : 'text-[#525866] hover:text-[#191D23]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 left-3 right-3 h-[3px] bg-[#1D4ED8] rounded-b-sm" />
                )}
                <Icon className={`w-5 h-5 mb-0.5 ${active ? 'text-[#1D4ED8]' : 'text-[#525866]'}`} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
