import { useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  readNotificationPreferences,
  showYouthConnectNotification,
} from '@/lib/notifications';

type MessageNotification = {
  id: number;
  room: string;
  displayName: string;
  content: string;
};

const POLL_INTERVAL_MS = 15_000;

function notificationCursorKey(userId: number) {
  return `yc_last_notified_message:${userId}`;
}

function localDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function useNotifications() {
  const { user, token, getToken } = useAuth();
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !token) return;

    const cursorKey = notificationCursorKey(userId);
    const storedCursor = localStorage.getItem(cursorKey);
    const savedCursor = storedCursor === null ? null : Number(storedCursor);
    let cursor = savedCursor !== null && Number.isSafeInteger(savedCursor) && savedCursor >= 0
      ? savedCursor
      : null;
    let active = true;

    const checkDevotionReminder = async () => {
      const preferences = readNotificationPreferences(userId);
      if (!preferences.devotionReminder || !('Notification' in window) || Notification.permission !== 'granted') return;

      const now = new Date();
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dayKey = localDateKey(now);
      if (currentTime !== preferences.devotionTime || localStorage.getItem(`yc_devotion_notified:${userId}`) === dayKey) return;

      await showYouthConnectNotification(
        'A moment for devotion',
        'Take a few minutes to read, reflect, and grow.',
        '/devotion',
        `devotion-${dayKey}`,
      );
      localStorage.setItem(`yc_devotion_notified:${userId}`, dayKey);
    };

    const poll = async () => {
      try {
        const preferences = readNotificationPreferences(userId);
        if (!preferences.messages && !preferences.devotionReminder) return;
        if (preferences.devotionReminder) await checkDevotionReminder();
        if (!preferences.messages) return;
        const freshToken = await getToken();
        if (!freshToken) return;
        const response = await fetch(`/api/chat/notifications?after_id=${cursor ?? 0}`, {
          headers: { Authorization: `Bearer ${freshToken}` },
        });
        if (!response.ok) throw new Error(`Could not check for new messages (HTTP ${response.status}).`);
        const result: {
          latestMessageId: number;
          nextMessageId?: number;
          messages: MessageNotification[];
        } = await response.json();
        if (!active) return;

        if (cursor === null) {
          cursor = result.latestMessageId;
        } else {
          const preferences = readNotificationPreferences(userId);
          if (preferences.messages && 'Notification' in window && Notification.permission === 'granted') {
            for (const message of result.messages) {
              if (message.id <= cursor) continue;
              const anonymous = message.room === 'anonymous';
              const preview = message.content.trim().slice(0, 120);
              await showYouthConnectNotification(
                anonymous ? 'New message in the anonymous room' : `New message from ${message.displayName}`,
                preview || 'You received an attachment.',
                '/community',
                `message-${message.id}`,
              );
            }
          }
          cursor = Math.max(cursor, result.nextMessageId ?? result.latestMessageId);
        }
        localStorage.setItem(cursorKey, String(cursor));
      } catch (error) {
        if (active) console.error('Could not check Youth Connect notifications.', error);
      }
    };

    void poll();
    const intervalId = window.setInterval(() => void poll(), POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [getToken, token, userId]);
}
