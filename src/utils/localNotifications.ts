import { Alert, Platform } from 'react-native';
import type { Operation, Schedule } from './finance';
import { reconcileReminders, remindersFor, type ReminderDriver } from './reminders';

// Минимальный контракт локальных уведомлений Expo SDK 58.
// Metro допускает отсутствие необязательного нативного модуля в текущей сборке.
type Permission = { granted: boolean; canAskAgain: boolean };
interface LocalNotifications {
  AndroidImportance: { DEFAULT: number };
  SchedulableTriggerInputTypes: { DATE: string };
  setNotificationHandler(handler: { handleNotification: () => Promise<{
    shouldShowBanner: boolean; shouldShowList: boolean; shouldPlaySound: boolean; shouldSetBadge: boolean;
  }> }): void;
  setNotificationChannelAsync(id: string, options: { name: string; importance: number }): Promise<unknown>;
  getPermissionsAsync(): Promise<Permission>;
  requestPermissionsAsync(): Promise<Permission>;
  getAllScheduledNotificationsAsync(): Promise<{
    identifier: string; content: { data?: Record<string, unknown>; body?: string | null };
  }[]>;
  cancelScheduledNotificationAsync(id: string): Promise<void>;
  scheduleNotificationAsync(request: {
    identifier: string;
    content: { title: string; body: string; data: { at: number; sourceId: string } };
    trigger: { type: string; date: Date; channelId?: string };
  }): Promise<string>;
}

function loadDriver(): ReminderDriver | undefined {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  let api: LocalNotifications;
  try {
    api = require('expo-notifications');
    api.setNotificationHandler({ handleNotification: async () => ({
      shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
    }) });
  } catch {
    return;
  }
  const channelId = 'money-reminders';
  let asked = false;
  return {
    async allowed() {
      if (Platform.OS === 'android') {
        await api.setNotificationChannelAsync(channelId, {
          name: 'Финансовые напоминания', importance: api.AndroidImportance.DEFAULT,
        });
      }
      const current = await api.getPermissionsAsync();
      if (current.granted || asked || !current.canAskAgain) return current.granted;
      asked = true;
      return (await api.requestPermissionsAsync()).granted;
    },
    async list() {
      return (await api.getAllScheduledNotificationsAsync()).map(({ identifier, content }) => ({
        id: identifier, at: content.data?.at, message: content.body,
      }));
    },
    cancel: id => api.cancelScheduledNotificationAsync(id),
    schedule: item => api.scheduleNotificationAsync({
      identifier: item.id,
      content: { title: 'MoneyMap', body: item.message, data: { sourceId: item.sourceId, at: item.at } },
      trigger: { type: api.SchedulableTriggerInputTypes.DATE, date: new Date(item.at),
        ...(Platform.OS === 'android' ? { channelId } : {}) },
    }),
  };
}

const driver = loadDriver();
export const notificationAvailable = !!driver;
let queue = Promise.resolve();
let version = 0;
let lastWarning = '';

export function syncNotifications(operations: Operation[], schedules: Schedule[]) {
  if (!driver) return;
  const current = ++version;
  const service = driver;
  queue = queue.then(async () => {
    if (version !== current) return;
    const { desired, noFuture, invalidTime } = remindersFor(operations.filter(op => !op.isFact), new Date());
    const errors = await reconcileReminders(service, desired);
    if (invalidTime) errors.push('Некоторые напоминания пропущены из-за перевода часов.');
    if (noFuture) errors.push('Для разового напоминания нет будущей даты в выбранном диапазоне.');
    const warning = errors.join('\n');
    if (warning && warning !== lastWarning) Alert.alert('Напоминания MoneyMap', warning);
    lastWarning = warning;
  }).catch(() => {
    Alert.alert('Напоминания MoneyMap', 'Не удалось проверить системные уведомления. Операции сохранены в памяти приложения.');
  });
}
