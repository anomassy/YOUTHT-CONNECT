import { Navigation } from './navigation';
import { useSettings } from '@/context/SettingsContext';
import { useAppContext } from '@/context/AppContext';
import { MiniMusicPlayer } from './mini-music-player';
import { cn } from '@/lib/utils';
import { useNotifications } from '@/hooks/use-notifications';

export function Layout({ children }: { children: React.ReactNode }) {
  useNotifications();
  const { navigationLayout } = useSettings();
  const { currentTrack } = useAppContext();
  return (
    <div className={cn(
      'app-shell-background min-h-[100dvh] bg-background flex flex-col',
      navigationLayout === 'compact' && 'lg:pl-20',
      navigationLayout === 'expanded' && 'lg:pl-64',
    )}>
      <Navigation />
      <main className={cn('flex-1 pb-20 lg:pb-8', currentTrack && 'pb-36 lg:pb-24')}>
        {children}
      </main>
      <MiniMusicPlayer />
    </div>
  );
}
