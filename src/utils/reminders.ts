import type { Operation, Schedule } from './finance';
import { occurrenceDates, occurrenceId, repeats } from './occurrences';
import { localDateKey, parseDate } from './schedule';

export interface Reminder {
  id: string;
  sourceId: string;
  at: number;
  message: string;
}

export const reminderPrefix = 'moneymap:';
const maxPending = 48;

export function remindersFor(sources: (Operation | Schedule)[], now: Date) {
  const today = localDateKey(now);
  const items: Reminder[] = [];
  let noFuture = false;
  let invalidTime = false;
  for (const source of sources) {
    const settings = source.notifications;
    if (!settings?.enabled || !source.type) continue;
    const { startDate, endDate, time, message } = settings;
    const from = [today, source.date, startDate ?? ''].sort().at(-1) ?? today;
    const first = parseDate(from);
    if (!first) continue;
    // Ограничиваем поиск и системную очередь. При возврате в приложение окно сдвигается.
    const horizon = localDateKey(new Date(first.getFullYear() + 2, first.getMonth(), first.getDate()));
    const to = endDate && endDate < horizon ? endDate : horizon;
    const excluded = new Set('confirmed' in source ? source.confirmed : []);
    let count = 0;
    for (const date of occurrenceDates(source.date, source.recurrence, from, to)) {
      if (excluded.has(date)) continue;
      const at = parseDate(date);
      if (!at) continue;
      at.setHours(time.hours, time.minutes, 0, 0);
      if (at.getHours() !== time.hours || at.getMinutes() !== time.minutes || localDateKey(at) !== date) {
        invalidTime = true;
        continue;
      }
      if (at <= now) continue;
      items.push({
        id: reminderPrefix + occurrenceId(source.id, date),
        sourceId: source.id, at: at.getTime(),
        message: message.trim() || 'Проверьте финансовую операцию',
      });
      if (++count === maxPending) break;
    }
    if (!count && !repeats(source.recurrence)) noFuture = true;
  }
  items.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
  return { desired: items.slice(0, maxPending), noFuture, invalidTime };
}

export interface ReminderDriver {
  allowed: () => Promise<boolean>;
  list: () => Promise<{ id: string; at: unknown; message: unknown }[]>;
  cancel: (id: string) => Promise<void>;
  schedule: (item: Reminder) => Promise<string>;
}

// Системная очередь хранит устойчивые идентификаторы и параметры для сверки.
export async function reconcileReminders(driver: ReminderDriver, desired: Reminder[]) {
  const problems = new Set<string>();
  const pending = await driver.list();
  const allowed = !desired.length || await driver.allowed();
  if (!allowed) problems.add('Нет разрешения на уведомления. Проверьте настройки устройства.');
  const wanted = new Map((allowed ? desired : []).map(item => [item.id, item]));
  for (const old of pending) {
    if (!old.id.startsWith(reminderPrefix)) continue;
    const next = wanted.get(old.id);
    if (next && old.at === next.at && old.message === next.message) {
      wanted.delete(old.id);
      continue;
    }
    try {
      await driver.cancel(old.id);
    } catch {
      wanted.delete(old.id);
      problems.add('Не удалось отменить напоминание. Возможно, оно еще сработает.');
    }
  }
  for (const item of wanted.values()) {
    try {
      const identifier = await driver.schedule(item);
      if (identifier !== item.id) {
        await driver.cancel(identifier);
        problems.add('Система не сохранила идентификатор напоминания.');
      }
    } catch {
      problems.add('Не удалось запланировать напоминание.');
    }
  }
  return [...problems];
}
