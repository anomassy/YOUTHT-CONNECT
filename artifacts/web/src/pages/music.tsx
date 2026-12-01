import { useState } from 'react';
import { useAppContext } from '@/context/AppContext';
import { formatTime } from '@/lib/format';
import {
  Play, Pause, SkipBack, SkipForward, Music, Music2, Shuffle, Repeat, Repeat1,
  ThumbsUp, ThumbsDown, MoreVertical, ListMusic, Bookmark, Download,
  Share2, ListPlus, PlayCircle, X, Heart, Search, Headphones, Sparkles,
} from 'lucide-react';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useSettings } from '@/context/SettingsContext';
import { cn } from '@/lib/utils';
import type { GospelTrack } from '@/context/AppContext';

function TrackActions({ track }: { track: GospelTrack }) {
  const {
    enqueueNext,
    enqueueTrack,
    removeFromQueue,
    saveTrack,
    savedTrackIds,
    likedTrackIds,
    rateTrack,
    queuedTrackIds,
  } = useAppContext();
  const { toast } = useToast();
  const inQueue = queuedTrackIds.includes(track.id);
  const isSaved = savedTrackIds.includes(track.id);
  const isLiked = likedTrackIds.includes(track.id);

  const shareTrack = async () => {
    const url = new URL(track.audioUrl ?? window.location.href, window.location.href).href;
    try {
      if (navigator.share) {
        await navigator.share({ title: track.title, text: `Listen to ${track.title} by ${track.artist}`, url });
      } else {
        await navigator.clipboard.writeText(url);
        toast({ description: 'Song link copied to clipboard.' });
      }
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return;
      toast({ title: 'Could not share song', description: 'Please try again.', variant: 'destructive' });
    }
  };

  const closeMenu = (event: React.SyntheticEvent<HTMLElement>) => {
    event.currentTarget.closest('details')?.removeAttribute('open');
  };

  return (
    <details className="relative shrink-0">
      <summary
        aria-label={`More options for ${track.title}`}
        className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden"
      >
        <MoreVertical className="size-5" />
      </summary>
      <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
        <button className="player-menu-item" onClick={(event) => { enqueueNext(track.id); closeMenu(event); }}> <PlayCircle /> Play next</button>
        <button className="player-menu-item" onClick={(event) => { enqueueTrack(track.id); closeMenu(event); }}><ListPlus /> {inQueue ? 'Already in queue' : 'Add to queue'}</button>
        <button className="player-menu-item" onClick={(event) => { saveTrack(track.id); closeMenu(event); }}><Bookmark /> {isSaved ? 'Remove from library' : 'Save to library'}</button>
        <button className="player-menu-item" onClick={(event) => { rateTrack(track.id, 'like'); closeMenu(event); }}><ThumbsUp /> {isLiked ? 'Remove from liked songs' : 'Add to liked songs'}</button>
        {track.audioUrl && (
          <a className="player-menu-item" href={track.audioUrl} download onClick={closeMenu}><Download /> Download</a>
        )}
        {inQueue && <button className="player-menu-item" onClick={(event) => { removeFromQueue(track.id); closeMenu(event); }}><X /> Remove from queue</button>}
        <button className="player-menu-item" onClick={(event) => { closeMenu(event); void shareTrack(); }}><Share2 /> Share</button>
      </div>
    </details>
  );
}

const artworkStyles = [
  'from-amber-500/80 via-orange-600 to-rose-900',
  'from-cyan-500/80 via-blue-700 to-indigo-950',
  'from-emerald-500/80 via-teal-700 to-slate-950',
  'from-fuchsia-500/80 via-violet-700 to-indigo-950',
  'from-rose-500/80 via-red-700 to-amber-950',
];

function TrackArtwork({ track, className }: { track: GospelTrack | null; className?: string }) {
  const key = track?.id ?? 'worship';
  const styleIndex = [...key].reduce((sum, character) => sum + character.charCodeAt(0), 0) % artworkStyles.length;
  return (
    <div
      aria-hidden="true"
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br text-white shadow-inner',
        artworkStyles[styleIndex],
        className,
      )}
    >
      <div className="absolute -right-8 -top-8 size-36 rounded-full border-[18px] border-white/10" />
      <div className="absolute -bottom-12 -left-8 size-40 rounded-full border border-white/20" />
      <Music2 className="relative size-12 drop-shadow sm:size-16" />
    </div>
  );
}

export default function MusicPage() {
  const [libraryView, setLibraryView] = useState<'all' | 'liked' | 'saved'>('all');
  const [search, setSearch] = useState('');
  const { musicLayout } = useSettings();
  const { 
    tracks, 
    currentTrack, 
    isPlaying, 
    togglePlayPause, 
    currentTime, 
    playNext, 
    playPrev,
    setCurrentTrack,
    seekTo,
    playbackError,
    isShuffle,
    toggleShuffle,
    repeatMode,
    cycleRepeatMode,
    likedTrackIds,
    dislikedTrackIds,
    savedTrackIds,
    rateTrack,
    queuedTrackIds,
    removeFromQueue,
  } = useAppContext();
  const visibleTracks = tracks.filter((track) => (
    libraryView === 'all'
    || (libraryView === 'liked' && likedTrackIds.includes(track.id))
    || (libraryView === 'saved' && savedTrackIds.includes(track.id))
  )).filter((track) => {
    const query = search.trim().toLocaleLowerCase();
    return !query
      || track.title.toLocaleLowerCase().includes(query)
      || track.artist.toLocaleLowerCase().includes(query);
  });

  const startListening = (shuffle = false) => {
    if (visibleTracks.length === 0) return;
    if (shuffle && !isShuffle) toggleShuffle();
    const track = shuffle
      ? visibleTracks[Math.floor(Math.random() * visibleTracks.length)]
      : visibleTracks[0];
    setCurrentTrack(track);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 py-4 sm:px-4 md:px-6 md:py-6">
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary via-primary to-indigo-950 px-5 py-5 text-primary-foreground shadow-sm sm:px-7 sm:py-6">
        <div className="absolute -right-10 -top-24 size-72 rounded-full border-[36px] border-white/[0.06]" />
        <div className="absolute -bottom-32 right-28 size-64 rounded-full border border-white/[0.08]" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-sm font-semibold text-primary-foreground/75">
              <Sparkles className="size-4" aria-hidden="true" /> Songs for every moment
            </p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Worship, your way</h1>
            <p className="mt-2 text-sm text-primary-foreground/75 sm:text-base">
              Find a moment of calm, sing along, and keep the songs you love close.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" variant="secondary" disabled={!visibleTracks.length} onClick={() => startListening()}>
                <Play className="size-4 fill-current" aria-hidden="true" /> Play all
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={!visibleTracks.length}
                onClick={() => startListening(true)}
                className="border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground hover:bg-primary-foreground/20 hover:text-primary-foreground"
              >
                <Shuffle className="size-4" aria-hidden="true" /> Shuffle play
              </Button>
            </div>
          </div>
          <div className="flex w-fit items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/10 px-3 py-2 text-sm backdrop-blur">
            <Headphones className="size-4" aria-hidden="true" />
            {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
          </div>
        </div>
      </header>

      {playbackError && (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {playbackError}
        </p>
      )}

      <div className={cn('grid items-start gap-5', musicLayout === 'split' && 'lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]')}>
        <section
          aria-label="Music player"
          className={cn(
            'flex flex-col rounded-3xl border bg-card p-4 shadow-sm sm:p-5',
            musicLayout === 'library-first' && 'order-2',
          )}
        >
          <div className="mb-3 flex items-center justify-between">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={isShuffle ? 'Turn shuffle off' : 'Turn shuffle on'}
              aria-pressed={isShuffle}
              onClick={toggleShuffle}
              className={cn(isShuffle && 'text-primary')}
            >
              <Shuffle />
            </Button>
            <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Now playing</span>
            {currentTrack ? <TrackActions track={currentTrack} /> : <span className="size-9" />}
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center lg:flex-col xl:flex-row">
            <TrackArtwork track={currentTrack} className="aspect-square w-full max-w-[20rem] self-center rounded-2xl sm:max-w-52 lg:max-w-[20rem] xl:max-w-52" />
            <div className="min-w-0 flex-1 text-center sm:text-left lg:text-center xl:text-left">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">On this moment</p>
              <h2 className="mt-1 truncate text-xl font-bold sm:text-2xl">
                {currentTrack?.title || 'Choose a song to begin'}
              </h2>
              <p className="mt-1 truncate text-sm text-muted-foreground">
                {currentTrack?.artist || 'Your worship library is ready when you are'}
              </p>
            </div>
          </div>

          <div className="mt-4 w-full space-y-1">
            <Slider
              aria-label="Seek through current song"
              value={[currentTime]}
              max={currentTrack?.duration || 100}
              step={1}
              onValueChange={(val) => seekTo(val[0])}
              disabled={!currentTrack}
            />
            <div className="flex justify-between text-[11px] font-medium tabular-nums text-muted-foreground">
              <span>{formatTime(currentTime)}</span>
              <span>{currentTrack ? formatTime(currentTrack.duration) : '--:--'}</span>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-center gap-3">
            <Button type="button" size="icon" variant="ghost" aria-label="Previous song" disabled={!currentTrack} onClick={playPrev}>
              <SkipBack className="size-5" />
            </Button>
            <Button
              type="button"
              size="icon"
              aria-label={isPlaying ? 'Pause song' : 'Play song'}
              disabled={!currentTrack && tracks.length === 0}
              onClick={togglePlayPause}
              className="size-12 rounded-full shadow-sm"
            >
              {isPlaying ? <Pause className="size-5 fill-current" /> : <Play className="ml-0.5 size-5 fill-current" />}
            </Button>
            <Button type="button" size="icon" variant="ghost" aria-label="Next song" disabled={!currentTrack} onClick={playNext}>
              <SkipForward className="size-5" />
            </Button>
          </div>
          <div className="mt-2 flex items-center justify-center gap-2 border-t pt-2">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={currentTrack && likedTrackIds.includes(currentTrack.id) ? 'Unlike this song' : 'Like this song'}
              aria-pressed={Boolean(currentTrack && likedTrackIds.includes(currentTrack.id))}
              disabled={!currentTrack}
              className={cn(currentTrack && likedTrackIds.includes(currentTrack.id) && 'text-primary')}
              onClick={() => currentTrack && rateTrack(currentTrack.id, 'like')}
            >
              <Heart className={cn(currentTrack && likedTrackIds.includes(currentTrack.id) && 'fill-current')} />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={currentTrack && dislikedTrackIds.includes(currentTrack.id) ? 'Remove dislike' : 'Dislike this song'}
              aria-pressed={Boolean(currentTrack && dislikedTrackIds.includes(currentTrack.id))}
              disabled={!currentTrack}
              className={cn(currentTrack && dislikedTrackIds.includes(currentTrack.id) && 'text-destructive')}
              onClick={() => currentTrack && rateTrack(currentTrack.id, 'dislike')}
            >
              <ThumbsDown />
            </Button>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Repeat ${repeatMode}`}
              aria-pressed={repeatMode !== 'off'}
              onClick={cycleRepeatMode}
              className={cn(repeatMode !== 'off' && 'text-primary')}
            >
              {repeatMode === 'one' ? <Repeat1 /> : <Repeat />}
            </Button>
          </div>
        </section>

        <section
          aria-label="Worship music library"
          className={cn(
            'flex min-h-[32rem] flex-col rounded-3xl border bg-card p-3 shadow-sm sm:p-4',
            musicLayout === 'library-first' && 'order-1',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-1 pb-3 pt-1">
            <div>
              <h2 className="text-lg font-semibold">Your music</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">{visibleTracks.length} songs · {queuedTrackIds.length} queued</p>
            </div>
            <div className="relative w-full sm:max-w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Find a song"
                aria-label="Search worship music"
                className="h-9 pl-9"
              />
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto border-b px-1 py-2" role="group" aria-label="Music library filter">
            {([
              { key: 'all', label: 'All songs', icon: ListMusic },
              { key: 'liked', label: 'Liked', icon: Heart },
              { key: 'saved', label: 'Library', icon: Bookmark },
            ] as const).map(({ key, label, icon: Icon }) => (
              <Button
                key={key}
                type="button"
                size="sm"
                variant={libraryView === key ? 'secondary' : 'ghost'}
                aria-pressed={libraryView === key}
                onClick={() => setLibraryView(key)}
              >
                <Icon aria-hidden="true" />
                {label}
              </Button>
            ))}
          </div>
          <div className="min-h-72 flex-1 overflow-y-auto py-1">
            {queuedTrackIds.length > 0 && (
              <div className="mb-2 border-b pb-2">
                <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Up next</p>
                {queuedTrackIds.map((id) => {
                  const queuedTrack = tracks.find((track) => track.id === id);
                  if (!queuedTrack) return null;
                  return (
                    <div key={`queue-${id}`} className="flex items-center gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => {
                          removeFromQueue(id);
                          setCurrentTrack(queuedTrack);
                        }}
                        className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left hover:bg-muted"
                      >
                        <span className="block truncate text-sm font-medium">{queuedTrack.title}</span>
                        <span className="block truncate text-xs text-muted-foreground">{queuedTrack.artist}</span>
                      </button>
                      <TrackActions track={queuedTrack} />
                    </div>
                  );
                })}
              </div>
            )}
            {visibleTracks.length === 0 && (
              <div className="flex flex-col items-center px-4 py-10 text-center">
                <Music className="size-9 text-muted-foreground/60" aria-hidden="true" />
                <p className="mt-3 text-sm text-muted-foreground">
                {tracks.length === 0
                  ? 'Worship music is being prepared. Check back soon.'
                  : search
                    ? 'No songs match your search.'
                  : libraryView === 'liked'
                    ? 'Songs you like will appear here.'
                    : libraryView === 'saved'
                      ? 'Songs saved to your library will appear here.'
                      : 'No songs match this filter.'}
                </p>
              </div>
            )}
            {visibleTracks.map((track) => {
              const isCurrent = currentTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  className={cn(
                    'group flex items-center gap-2 rounded-xl p-1.5 transition-colors',
                    isCurrent ? 'bg-primary/10' : 'hover:bg-muted/70',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setCurrentTrack(track)}
                    aria-label={`Play ${track.title} by ${track.artist}`}
                    className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1 text-left"
                  >
                    <TrackArtwork track={track} className="size-10 rounded-lg transition-transform group-hover:scale-105" />
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium truncate", isCurrent && "text-primary")}>{track.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{track.artist}</p>
                    </div>
                    <div className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {formatTime(track.duration)}
                    </div>
                  </button>
                  <div className="flex items-center gap-1">
                    {likedTrackIds.includes(track.id) && <Heart className="size-4 fill-current text-primary" aria-label="Liked" />}
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Play ${track.title}`}
                      onClick={() => setCurrentTrack(track)}
                      className="size-8 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                    >
                      <Play className="size-4" />
                    </Button>
                    <TrackActions track={track} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
