export function localDateKey(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// Calendar dates are local YYYY-MM-DD values, without a time zone.
// Weekdays follow ISO 8601 (Monday = 1, Sunday = 7). Month days are 1–31.
export const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

export function parseDate(value?: string | null): Date | undefined {
  if (!value) return;
  const [year, month, day] = (value.includes('.') ? value.split('.').reverse() : value.split('-')).map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day) return date;
}

export function displayDate(value: string) {
  return value.split('-').reverse().join('.');
}

export interface TimeValue {
  hours: number;
  minutes: number;
}

export function validTime({ hours, minutes }: TimeValue) {
  return Number.isInteger(hours) && hours >= 0 && hours < 24 &&
    Number.isInteger(minutes) && minutes >= 0 && minutes < 60;
}

export function displayTime({ hours, minutes }: TimeValue) {
  return [hours, minutes].map(n => String(n).padStart(2, '0')).join(':');
}

export interface NotificationSettings {
  enabled: boolean;
  message: string;
  startDate: string | null;
  endDate: string | null;
  time: TimeValue;
}

export const frequencies = {
  none: 'Не повторять',
  daily: 'Каждый день',
  weekly: 'Каждую неделю',
  monthly: 'Каждый месяц',
  yearly: 'Каждый год',
};
export type Frequency = keyof typeof frequencies;
export type RepeatUnit = Exclude<Frequency, 'none'>;
export type Ending =
  | { kind: 'never' }
  | { kind: 'date'; endDate: string }
  | { kind: 'count'; occurrenceCount: number };

export type RecurrenceRule =
  | { frequency: Frequency; custom: false; interval: 1 }
  | ({
      custom: true;
      interval: number;
      startDate: string;
      end: Ending;
    } & (
      | { frequency: 'weekly'; weekdays: number[] }
      | { frequency: 'monthly'; monthDays: number[] }
      | { frequency: 'daily' | 'yearly' }
    ));

export const units = { daily: 'День', weekly: 'Неделя', monthly: 'Месяц', yearly: 'Год' };

export function recurrenceLabel(rule: RecurrenceRule) {
  if (!rule.custom) return frequencies[rule.frequency];
  const short = { daily: 'дн.', weekly: 'нед.', monthly: 'мес.', yearly: 'г.' };
  return `Интервал ${rule.interval} ${short[rule.frequency]}`;
}
