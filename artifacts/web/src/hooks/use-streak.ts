import { useEffect, useState } from 'react';

interface StreakRecord {
  count: number;
  lastDate: string;
  gracePassWeek?: string;
}

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateDistance(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function isoWeekKey(date: Date) {
  const thursday = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${thursday.getUTCFullYear()}-${week}`;
}

function readStreak(key: string): StreakRecord | null {
  const saved = localStorage.getItem(key);
  if (!saved) return null;
  const parsed: unknown = JSON.parse(saved);
  if (
    typeof parsed !== 'object'
    || parsed === null
    || !('count' in parsed)
    || typeof parsed.count !== 'number'
    || !('lastDate' in parsed)
    || typeof parsed.lastDate !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(parsed.lastDate)
    || !Number.isFinite(Date.parse(`${parsed.lastDate}T00:00:00Z`))
    || !Number.isInteger(parsed.count)
    || parsed.count < 0
  ) {
    throw new Error('Saved reading streak data is invalid.');
  }
  return parsed as StreakRecord;
}

export function useDevotionalStreak(userId: number | undefined) {
  const [streak, setStreak] = useState(0);
  const [canUseGracePass, setCanUseGracePass] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  const refresh = () => {
    if (!userId) return;
    try {
      const record = readStreak(`yc_streak_${userId}`);
      const today = localDateKey(new Date());
      const gap = record ? dateDistance(record.lastDate, today) : 0;
      const graceAvailable = Boolean(
        record
        && record.count > 0
        && gap === 2
        && record.gracePassWeek !== isoWeekKey(new Date()),
      );
      setStreak(record && gap <= 1 || graceAvailable ? record?.count ?? 0 : 0);
      setCanUseGracePass(graceAvailable);
      setStorageError(null);
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Could not load your reading streak.');
      console.error('Could not read the devotional streak.', error);
    }
  };

  useEffect(() => {
    refresh();
  }, [userId]);

  const updateStreak = () => {
    if (!userId) return;
    try {
      const key = `yc_streak_${userId}`;
      const record = readStreak(key);
      const today = localDateKey(new Date());
      if (record?.lastDate === today) return;
      const gap = record ? dateDistance(record.lastDate, today) : 0;
      const next = {
        count: record && gap === 1 ? record.count + 1 : 1,
        lastDate: today,
        gracePassWeek: record?.gracePassWeek,
      };
      localStorage.setItem(key, JSON.stringify(next));
      setStreak(next.count);
      setCanUseGracePass(false);
      setStorageError(null);
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Could not save your reading streak.');
      console.error('Could not update the devotional streak.', error);
    }
  };

  const useGracePass = () => {
    if (!userId) return false;
    try {
      const key = `yc_streak_${userId}`;
      const record = readStreak(key);
      const today = localDateKey(new Date());
      if (
        !record
        || record.count < 1
        || dateDistance(record.lastDate, today) !== 2
        || record.gracePassWeek === isoWeekKey(new Date())
      ) {
        setCanUseGracePass(false);
        return false;
      }
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      localStorage.setItem(key, JSON.stringify({
        ...record,
        lastDate: localDateKey(yesterday),
        gracePassWeek: isoWeekKey(new Date()),
      }));
      setCanUseGracePass(false);
      setStorageError(null);
      return true;
    } catch (error) {
      setStorageError(error instanceof Error ? error.message : 'Could not use your grace pass.');
      console.error('Could not use the weekly streak grace pass.', error);
      return false;
    }
  };

  return { streak, updateStreak, canUseGracePass, useGracePass, storageError };
}
