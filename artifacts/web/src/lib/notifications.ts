export interface NotificationPreferences {
  messages: boolean;
  devotionReminder: boolean;
  devotionTime: string;
}

const STORAGE_PREFIX = 'yc_notification_preferences';

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  messages: false,
  devotionReminder: false,
  devotionTime: '08:00',
};

function storageKey(userId: number) {
  return `${STORAGE_PREFIX}:${userId}`;
}

export function readNotificationPreferences(userId: number): NotificationPreferences {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? 'null');
    if (typeof saved !== 'object' || saved === null) return DEFAULT_NOTIFICATION_PREFERENCES;
    const value = saved as Partial<NotificationPreferences>;
    return {
      messages: value.messages === true,
      devotionReminder: value.devotionReminder === true,
      devotionTime: typeof value.devotionTime === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.devotionTime)
        ? value.devotionTime
        : DEFAULT_NOTIFICATION_PREFERENCES.devotionTime,
    };
  } catch (error) {
    console.warn('Could not read notification preferences.', error);
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

export function saveNotificationPreferences(userId: number, preferences: NotificationPreferences) {
  localStorage.setItem(storageKey(userId), JSON.stringify(preferences));
}

export async function showYouthConnectNotification(
  title: string,
  body: string,
  url: string,
  tag: string,
) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    tag,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url },
  };
  const registration = await navigator.serviceWorker?.getRegistration();
  if (registration) {
    await registration.showNotification(title, options);
  } else {
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      window.location.assign(url);
      notification.close();
    };
  }
}
