const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MINUTES_IN_DAY = 24 * 60;

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

// Локальные методы, а не toISOString: тот вернул бы дату по UTC.
export function toLocalDate(date: Date): string {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseTime(value: string): number | null {
  const match = TIME_PATTERN.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function formatTime(minutes: number): string {
  if (!Number.isInteger(minutes) || minutes < 0 || minutes >= MINUTES_IN_DAY) {
    throw new RangeError(`Минуты вне суток: ${minutes}`);
  }
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

/** Местный момент: дата YYYY-MM-DD плюс минуты от полуночи. */
export function toMoment(date: string, minutes: number): Date {
  const [year = NaN, month = NaN, day = NaN] = date.split('-').map(Number);
  return new Date(year, month - 1, day, 0, minutes);
}

export function isValidDate(value: string): boolean {
  // Date переносит 30 февраля на март, поэтому сверяем результат с исходной строкой.
  return DATE_PATTERN.test(value) && toLocalDate(toMoment(value, 0)) === value;
}
