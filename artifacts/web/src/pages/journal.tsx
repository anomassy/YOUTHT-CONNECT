import { useEffect, useState } from 'react';
import { BookOpen, CalendarDays, Heart, NotebookPen, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import {
  createJournalEntry,
  deleteJournalEntry,
  readJournalEntries,
  saveJournalEntry,
  type JournalEntry,
  type JournalEntryKind,
} from '@/lib/journal';

const entryKinds: { value: JournalEntryKind; label: string }[] = [
  { value: 'reflection', label: 'Reflection' },
  { value: 'prayer', label: 'Prayer' },
  { value: 'answered-prayer', label: 'Answered prayer' },
  { value: 'sermon', label: 'Sermon / AY notes' },
  { value: 'takeaway', label: 'Key takeaway' },
];

export default function Journal() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [kind, setKind] = useState<JournalEntryKind>('reflection');
  const [title, setTitle] = useState('');
  const [scriptureRef, setScriptureRef] = useState('');
  const [content, setContent] = useState('');
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    setEntries([]);
    try {
      setEntries(readJournalEntries(user.id));
      setLoadError('');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load your journal.';
      setLoadError(message);
      console.error('Could not load the private journal.', error);
    }
  }, [user?.id]);

  const addEntry = (event: React.FormEvent) => {
    event.preventDefault();
    if (!user?.id || !title.trim() || !content.trim()) return;
    try {
      const entry = createJournalEntry(kind, title, content, scriptureRef);
      saveJournalEntry(user.id, entry);
      setEntries((current) => [entry, ...current]);
      setTitle('');
      setScriptureRef('');
      setContent('');
      toast({ description: 'Saved privately in My Walk on this device.' });
    } catch (error) {
      toast({
        title: 'Could not save your journal entry',
        description: error instanceof Error ? error.message : 'Check device storage and try again.',
        variant: 'destructive',
      });
    }
  };

  const removeEntry = (entryId: string) => {
    if (!user?.id) return;
    try {
      deleteJournalEntry(user.id, entryId);
      setEntries((current) => current.filter((entry) => entry.id !== entryId));
      toast({ description: 'Journal entry deleted.' });
    } catch (error) {
      toast({
        title: 'Could not delete the entry',
        description: error instanceof Error ? error.message : 'Please try again.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6 md:px-8 md:py-10">
      <header className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <NotebookPen className="size-6" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-primary">Just for you</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Journal / My Walk</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Private to your account on this device. These entries are not shared to chat or the prayer wall.
          </p>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg"><Plus className="size-5" /> New entry</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={addEntry} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium">
                Entry type
                <select
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  value={kind}
                  onChange={(event) => setKind(event.target.value as JournalEntryKind)}
                >
                  {entryKinds.map((entryKind) => (
                    <option key={entryKind.value} value={entryKind.value}>{entryKind.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Title
                <Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required />
              </label>
            </div>
            <label className="block space-y-1.5 text-sm font-medium">
              Bible reference <span className="font-normal text-muted-foreground">(optional)</span>
              <Input value={scriptureRef} onChange={(event) => setScriptureRef(event.target.value)} maxLength={100} placeholder="e.g. 1 Timothy 4:12" />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Your notes
              <Textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={10000} required className="min-h-32 resize-y" placeholder="Write what is on your heart..." />
            </label>
            <Button type="submit" disabled={!title.trim() || !content.trim()}><Plus /> Save privately</Button>
          </form>
        </CardContent>
      </Card>

      <section aria-labelledby="journal-entries-heading" className="space-y-3">
        <h2 id="journal-entries-heading" className="text-xl font-semibold">Your entries</h2>
        {loadError ? (
          <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{loadError}</p>
        ) : entries.length ? entries.map((entry) => (
          <Card key={entry.id}>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">{entryKinds.find((item) => item.value === entry.kind)?.label ?? 'Journal'}</p>
                <CardTitle className="mt-1 text-lg">{entry.title}</CardTitle>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {new Date(entry.createdAt).toLocaleString()}
                  {entry.scriptureRef && <><BookOpen className="ml-2 size-3.5" aria-hidden="true" />{entry.scriptureRef}</>}
                </p>
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label={`Delete ${entry.title}`} onClick={() => removeEntry(entry.id)}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent>
              {entry.kind === 'answered-prayer' && <Heart className="mb-2 size-4 fill-current text-rose-500" aria-label="Answered prayer" />}
              <p className="whitespace-pre-wrap text-sm leading-6 text-foreground/90">{entry.content}</p>
            </CardContent>
          </Card>
        )) : (
          <Card className="border-dashed">
            <CardContent className="p-8 text-center text-sm text-muted-foreground">
              Your journal is ready when you are. Add a reflection, prayer, or note above.
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
