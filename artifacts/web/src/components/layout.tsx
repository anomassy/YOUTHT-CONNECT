import { Navigation } from './navigation';
import { useSettings } from '@/context/SettingsContext';
import { useAppContext } from '@/context/AppContext';
import { MiniMusicPlayer } from './mini-music-player';
import { cn } from '@/lib/utils';

export function Layout({ children }: { children: React.ReactNode }) {
  const { navigationLayout } = useSettings();
  const { currentTrack } = useAppContext();
  return (
    <div className={cn(
      'app-shell-background min-h-[100dvh] bg-background flex flex-col',
      navigationLayout === 'compact' && 'md:pl-20',
      navigationLayout === 'expanded' && 'md:pl-64',
    )}>
      <Navigation />
      <main className={cn('flex-1 pb-20 md:pb-8', currentTrack && 'pb-36 md:pb-24')}>
        {children}
      </main>
      <MiniMusicPlayer />
    </div>
  );
}
