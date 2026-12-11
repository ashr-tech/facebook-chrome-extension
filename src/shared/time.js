export const MINUTE_MS = 60 * 1000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export function startOfDay(timestamp) {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);

  return date.getTime();
}

export function startOfWeek(timestamp) {
  const date = new Date(startOfDay(timestamp));
  date.setDate(date.getDate() - mondayBasedWeekday(date.getTime()));

  return date.getTime();
}

export function addDays(timestamp, days) {
  const date = new Date(timestamp);
  date.setDate(date.getDate() + days);

  return date.getTime();
}

export function mondayBasedWeekday(timestamp) {
  return (new Date(timestamp).getDay() + 6) % 7;
}

export function toDayKey(timestamp) {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${date.getFullYear()}-${month}-${day}`;
}

export function fromDayKey(dayKey) {
  const [year, month, day] = dayKey.split('-').map(Number);

  return new Date(year, month - 1, day).getTime();
}
