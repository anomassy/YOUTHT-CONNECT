import { Link } from 'wouter';
import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useAppContext } from '@/context/AppContext';
import { useSettings } from '@/context/SettingsContext';
import { formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';

export function MiniMusicPlayer() {
  const { navigationLayout } = useSettings();
  const {
    currentTrack,
    currentTime,
    isPlaying,
    playNext,
    playPrev,
    togglePlayPause,
    seekTo,
  } = useAppContext();

  if (!currentTrack) return null;

  return (
    <aside
      aria-label="Music player"
      className={cn(
        'fixed inset-x-0 bottom-16 z-30 border-t bg-card/95 shadow-lg backdrop-blur lg:bottom-0',
        navigationLayout === 'compact'
          ? 'lg:left-20'
          : navigationLayout === 'expanded'
            ? 'lg:left-64'
            : '',
      )}
    >
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-2 px-2 sm:h-16 sm:gap-3 sm:px-5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:size-10">
          <Music2 className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 w-24 sm:w-44">
          <p className="truncate text-xs font-semibold sm:text-sm">{currentTrack.title}</p>
          <p className="truncate text-xs text-muted-foreground">{currentTrack.artist}</p>
        </div>
        <div className="hidden min-w-0 flex-1 items-center gap-2 sm:flex">
          <span className="w-10 text-right text-[11px] tabular-nums text-muted-foreground">
            {formatTime(currentTime)}
          </span>
          <Slider
            aria-label="Seek through current song"
            value={[currentTime]}
            max={currentTrack.duration || 100}
            step={1}
            onValueChange={(value) => seekTo(value[0])}
          />
          <span className="w-10 text-[11px] tabular-nums text-muted-foreground">
            {formatTime(currentTrack.duration)}
          </span>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-0 sm:gap-1">
          <Button type="button" size="icon" variant="ghost" className="size-10" aria-label="Previous song" onClick={playPrev}>
            <SkipBack className="size-4" />
          </Button>
          <Button
            type="button"
            size="icon"
            variant="secondary"
            className="size-10"
            aria-label={isPlaying ? 'Pause song' : 'Play song'}
            onClick={togglePlayPause}
          >
            {isPlaying ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
          </Button>
          <Button type="button" size="icon" variant="ghost" className="size-10" aria-label="Next song" onClick={playNext}>
            <SkipForward className="size-4" />
          </Button>
          <Button asChild type="button" size="sm" variant="ghost" className="hidden sm:inline-flex">
            <Link href="/music">Open player</Link>
          </Button>
        </div>
      </div>
    </aside>
  );
}
