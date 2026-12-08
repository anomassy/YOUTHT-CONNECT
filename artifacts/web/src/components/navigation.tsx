import { useEffect, useState } from 'react';
import { Link, useLocation } from 'wouter';
import {
  BookOpen,
  CalendarDays,
  Heart,
  Home,
  MessageCircle,
  MoreHorizontal,
  LogOut,
  Moon,
  Music2,
  Settings,
  Sun,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { BrandMark } from './brand-mark';

export function Navigation() {
  const [location] = useLocation();
  const { navigationLayout, theme, updateSettings } = useSettings();
  const { logout } = useAuth();
  const [systemPrefersDark, setSystemPrefersDark] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const isDark = theme === 'dark' || (theme === 'system' && systemPrefersDark);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-color-scheme: dark)');
    const updateSystemPreference = () => setSystemPrefersDark(preference.matches);
    preference.addEventListener('change', updateSystemPreference);
    return () => preference.removeEventListener('change', updateSystemPreference);
  }, []);

  const navItems = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/devotion', label: 'Devotion', icon: BookOpen },
    { href: '/prayer', label: 'Prayer', icon: Heart },
    { href: '/community', label: 'Community', icon: MessageCircle },
    { href: '/music', label: 'Music', icon: Music2 },
    { href: '/events', label: 'Events', icon: CalendarDays },
    { href: '/reading-plans', label: 'Study guides', icon: BookOpen },
    { href: '/more', label: 'More', icon: MoreHorizontal },
  ];

  const mobileNavItems = navItems.filter(({ href }) =>
    ['/', '/devotion', '/prayer', '/community', '/music', '/more'].includes(href),
  );

  return (
    <>
      <header className={cn(
        'sticky top-0 z-40 hidden items-center gap-3 border-b border-sidebar-border bg-sidebar/90 px-3 text-sidebar-foreground backdrop-blur-lg',
        navigationLayout === 'top' ? 'lg:flex' : 'lg:hidden',
      )}>
        <Link href="/" className="flex shrink-0 items-center gap-2 rounded-lg p-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring">
          <span className="flex size-9 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
            <BrandMark className="size-9 text-sidebar-primary-foreground" />
          </span>
          <span className="hidden lg:block">
            <span className="block text-sm font-semibold">Youth Connect</span>
            <span className="block text-[10px] text-sidebar-foreground/60">Faith. Friends. Fellowship.</span>
          </span>
        </Link>
        <nav aria-label="Main navigation" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-2">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors lg:text-sm',
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
                )}
              >
                <item.icon className="size-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <Link
          href="/settings"
          aria-current={location === '/settings' ? 'page' : undefined}
          aria-label="Settings"
          className={cn(
            'inline-flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors',
            location === '/settings'
              ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
              : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
          )}
        >
          <Settings className="size-4" aria-hidden="true" />
          <span className="hidden lg:inline">Settings</span>
        </Link>
      </header>

      <aside className={cn(
        'flex-col fixed inset-y-0 left-0 bg-sidebar/90 text-sidebar-foreground border-r border-sidebar-border z-40 backdrop-blur-lg transition-[width] duration-200',
        navigationLayout === 'top' ? 'hidden' : 'hidden lg:flex',
        navigationLayout === 'compact' ? 'w-20' : 'w-64',
      )}>
        <div className={cn('flex items-center gap-3 px-5 py-6', navigationLayout === 'compact' && 'justify-center px-3')}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground">
            <BrandMark className="size-10 text-sidebar-primary-foreground" />
          </span>
          <div className={cn('min-w-0', navigationLayout === 'compact' && 'sr-only')}>
            <p className="truncate font-semibold tracking-tight">Youth Connect</p>
            <p className="mt-0.5 text-xs text-sidebar-foreground/60">Faith. Friends. Fellowship.</p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {navItems.map((item) => {
            const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors',
                  navigationLayout === 'compact' && 'justify-center px-2',
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                    : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
                )}
              >
                <item.icon className="size-5 shrink-0" aria-hidden="true" />
                <span className={cn(navigationLayout === 'compact' && 'sr-only')}>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-sidebar-border">
          <Link
            href="/settings"
            aria-current={location === '/settings' ? 'page' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition-colors',
              location === '/settings'
                ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                : 'text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
              navigationLayout === 'compact' && 'justify-center px-2',
            )}
          >
            <Settings className="size-5 shrink-0" />
            <span className={cn(navigationLayout === 'compact' && 'sr-only')}>Settings</span>
          </Link>
          <div className={cn(
            'mt-3 flex items-center justify-between gap-2 border-t border-sidebar-border pt-3',
            navigationLayout === 'compact' && 'flex-col',
          )}>
            <button
              type="button"
              role="switch"
              aria-label="Dark mode"
              aria-checked={isDark}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => updateSettings({ theme: isDark ? 'light' : 'dark' })}
              className="inline-flex h-9 w-[52px] shrink-0 items-center rounded-full border border-sidebar-border bg-sidebar-accent/70 px-1 transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
            >
              <span className={cn(
                'flex size-6 items-center justify-center rounded-full bg-sidebar-foreground text-sidebar shadow-sm transition-transform duration-200',
                isDark && 'translate-x-5',
              )}>
                {isDark
                  ? <Moon className="size-3.5" aria-hidden="true" />
                  : <Sun className="size-3.5" aria-hidden="true" />}
              </span>
            </button>
            <button
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={logout}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-sidebar-foreground/70 transition-colors hover:bg-destructive/15 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            >
              <LogOut className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/90 pb-safe backdrop-blur-lg lg:hidden">
        <div className="mx-auto flex h-16 max-w-xl items-center justify-around px-1">
          {mobileNavItems.map((item) => {
            const isActive = location === item.href || (item.href !== '/' && location.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'mobile-nav-item flex h-full w-full flex-col items-center justify-center gap-1',
                  isActive ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                <item.icon className={cn('mobile-nav-icon size-5', isActive && 'fill-primary/10')} aria-hidden="true" />
                <span className="mobile-nav-label whitespace-nowrap text-[10px] font-medium leading-none">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
