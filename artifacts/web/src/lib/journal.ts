export type JournalEntryKind = 'reflection' | 'prayer' | 'answered-prayer' | 'sermon' | 'takeaway';

export interface JournalEntry {
  id: string;
  kind: JournalEntryKind;
  title: string;
  content: string;
  scriptureRef: string;
  createdAt: string;
}

function storageKey(userId: number) {
  return `yc_journal_${userId}`;
}

export function readJournalEntries(userId: number): JournalEntry[] {
  const saved = localStorage.getItem(storageKey(userId));
  if (!saved) return [];
  const parsed: unknown = JSON.parse(saved);
  if (
    !Array.isArray(parsed)
    || parsed.some((entry) => (
      typeof entry !== 'object'
      || entry === null
      || typeof entry.id !== 'string'
      || typeof entry.title !== 'string'
      || typeof entry.content !== 'string'
      || typeof entry.createdAt !== 'string'
      || typeof entry.scriptureRef !== 'string'
      || !['reflection', 'prayer', 'answered-prayer', 'sermon', 'takeaway'].includes(entry.kind)
    ))
  ) {
    throw new Error('Saved journal data is invalid. Your existing entries were left unchanged.');
  }
  return parsed as JournalEntry[];
}

export function saveJournalEntry(userId: number, entry: JournalEntry) {
  const entries = readJournalEntries(userId);
  localStorage.setItem(storageKey(userId), JSON.stringify([entry, ...entries]));
}

export function deleteJournalEntry(userId: number, entryId: string) {
  const entries = readJournalEntries(userId);
  localStorage.setItem(
    storageKey(userId),
    JSON.stringify(entries.filter((entry) => entry.id !== entryId)),
  );
}

export function createJournalEntry(
  kind: JournalEntryKind,
  title: string,
  content: string,
  scriptureRef = '',
): JournalEntry {
  return {
    id: crypto.randomUUID(),
    kind,
    title: title.trim(),
    content: content.trim(),
    scriptureRef: scriptureRef.trim(),
    createdAt: new Date().toISOString(),
  };
}
