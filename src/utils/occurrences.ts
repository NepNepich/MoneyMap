import { frequencies, localDateKey, parseDate, validTime, type RecurrenceRule, type NotificationSettings } from './schedule';

const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const validDate = (key: string) => {
  const d = parseDate(key);
  return !!d && localDateKey(d) === key;
};
const validDays = (days: number[], max: number) =>
  Array.isArray(days) && days.length > 0 && days.every(day => positive(day) && day <= max);

export function scheduleError(date: string, rule?: RecurrenceRule, settings?: NotificationSettings) {
  if (!validDate(date)) return 'Проверьте дату операции';
  if (settings && (typeof settings.enabled !== 'boolean' || typeof settings.message !== 'string')) {
    return 'Проверьте параметры уведомления';
  }
  if (settings?.enabled) {
    const { startDate, endDate, time } = settings;
    if (!time || !validTime(time)) return 'Выберите корректное время';
    if ((startDate && !validDate(startDate)) || (endDate && !validDate(endDate)) ||
        (startDate && endDate && startDate > endDate)) return 'Проверьте даты уведомлений';
  }
  if (!rule) return null;
  if (typeof rule.custom !== 'boolean' || !Object.prototype.hasOwnProperty.call(frequencies, rule.frequency) ||
      (rule.frequency === 'none' && Boolean(rule.custom))) return 'Проверьте вид повторения';
  if (!positive(rule.interval) || (!rule.custom && rule.interval !== 1)) return 'Проверьте интервал повторения';
  if (!rule.custom) return null;
  if (!validDate(rule.startDate) || date !== rule.startDate) return 'Проверьте дату начала серии';
  if (rule.frequency === 'weekly' && !validDays(rule.weekdays, 7)) return 'Выберите дни недели';
  if (rule.frequency === 'monthly' && !validDays(rule.monthDays, 31)) return 'Выберите дни месяца от 1 до 31';
  const end = rule.end;
  if (!end || !['date', 'count', 'never'].includes(end.kind)) return 'Проверьте окончание серии';
  if (end.kind === 'date' && (!validDate(end.endDate) || end.endDate < date)) return 'Проверьте дату окончания серии';
  if (end.kind === 'count' && !positive(end.occurrenceCount)) return 'Проверьте число повторений';
  return null;
}

export function scheduleSaveError(date: string, rule?: RecurrenceRule, settings?: NotificationSettings) {
  const error = scheduleError(date, rule, settings);
  if (error || !rule?.custom || rule.end.kind !== 'date') return error;

  // Ищем только первое событие в пределах выбранных дат.
  const dates = occurrenceDates(date, { ...rule, end: { kind: 'count', occurrenceCount: 1 } }, date, rule.end.endDate);
  return dates.length ? null : 'В выбранном периоде нет ни одной даты повторения';
}

export const repeats = (rule?: RecurrenceRule) => !!rule && rule.frequency !== 'none';
export const occurrenceId = (id: string, date: string) => id + '@' + date;

// Включительные границы. Нумерация с понедельника. Несуществующие дни пропускаем.
// UTC здесь служит только для арифметики календарных дат без времени и переходов DST.
export function occurrenceDates(start: string, rule: RecurrenceRule | undefined, from: string, to: string) {
  if (from > to || start > to || scheduleError(start, rule) || !validDate(from) || !validDate(to)) return [];
  if (!rule || rule.frequency === 'none') return start >= from ? [start] : [];
  const ending = rule.custom ? rule.end : undefined;
  const last = ending?.kind === 'date' && ending.endDate < to ? ending.endDate : to;
  if (last < from) return [];
  const ordinal = (key: string) => Date.parse(key + 'T00:00:00Z') / 86400000;
  const base = ordinal(start);
  const limit = ordinal(last);
  const first = Math.max(base, ordinal(from));
  const result: string[] = [];
  let remaining = ending?.kind === 'count' ? ending.occurrenceCount : Infinity;
  const add = (day: number) => {
    if (day < base || day > limit || remaining <= 0) return;
    remaining--;
    if (day >= first) result.push(new Date(day * 86400000).toISOString().slice(0, 10));
  };
  const sorted = (days: number[]) => [...new Set(days)].sort((a, b) => a - b);
  const [year, month, day] = start.split('-').map(Number);
  if (rule.frequency === 'daily' || rule.frequency === 'weekly') {
    const weekly = rule.frequency === 'weekly';
    const weekday = new Date(base * 86400000).getUTCDay() || 7;
    const origin = weekly ? base - weekday + 1 : base;
    const step = rule.interval * (weekly ? 7 : 1);
    const days = rule.custom && rule.frequency === 'weekly' ? sorted(rule.weekdays) : [weekly ? weekday : 1];
    const skip = remaining === Infinity ? Math.floor((first - origin) / step) : 0;
    for (let cursor = origin + skip * step; cursor <= limit && remaining > 0; cursor += step) {
      for (const n of days) add(cursor + n - 1);
    }
  } else {
    const days = rule.custom && rule.frequency === 'monthly' ? sorted(rule.monthDays) : [day];
    const step = rule.interval * (rule.frequency === 'yearly' ? 12 : 1);
    const origin = year * 12 + month - 1;
    const monthIndex = (key: string) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1;
    const skip = remaining === Infinity ? Math.max(0, Math.floor((monthIndex(from) - origin) / step)) : 0;
    const endMonth = monthIndex(last);
    for (let m = origin + skip * step; m <= endMonth && remaining > 0; m += step) {
      const y = Math.floor(m / 12);
      for (const n of days) {
        const d = new Date(Date.UTC(y, m % 12, n));
        if (d.getUTCDate() === n) add(d.getTime() / 86400000);
      }
    }
  }
  return result;
}
