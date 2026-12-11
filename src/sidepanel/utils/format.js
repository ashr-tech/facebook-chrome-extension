const FULL_NUMBER_LIMIT = 10_000;
const WEEKDAY_REFERENCE_MONDAY = new Date(2024, 0, 1);
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const HOURS_BEFORE_DAYS = 48;

const integerFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
const compactFormat = new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 });
const oneDecimalFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const twoDecimalFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const significantFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 2 });
const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const shortDateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const longDateTimeFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const shortWeekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const longWeekdayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long' });

export function formatCount(value) {
  if (value == null || Number.isNaN(value)) {
    return '–';
  }

  return Math.abs(value) < FULL_NUMBER_LIMIT ? integerFormat.format(value) : compactFormat.format(value);
}

export function formatFullCount(value) {
  return value == null || Number.isNaN(value) ? '–' : integerFormat.format(value);
}

export function formatAverage(value) {
  if (value == null || Number.isNaN(value)) {
    return '–';
  }

  if (Math.abs(value) < 10) {
    return oneDecimalFormat.format(value);
  }

  return formatCount(value);
}

export function formatPercent(value) {
  if (value == null || Number.isNaN(value)) {
    return '–';
  }

  if (value === 0) {
    return '0%';
  }

  if (Math.abs(value) >= 10) {
    return `${oneDecimalFormat.format(value)}%`;
  }

  if (Math.abs(value) >= 1) {
    return `${twoDecimalFormat.format(value)}%`;
  }

  return `${significantFormat.format(value)}%`;
}

export function formatSignedCount(value) {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';

  return `${sign}${formatCount(Math.abs(value))}`;
}

export function formatDate(timestamp) {
  return timestamp == null ? '–' : dateFormat.format(timestamp);
}

export function formatShortDate(timestamp) {
  return timestamp == null ? '–' : shortDateFormat.format(timestamp);
}

export function formatDateTime(timestamp) {
  return timestamp == null ? 'Unknown date' : dateTimeFormat.format(timestamp);
}

export function formatLongDateTime(timestamp) {
  return timestamp == null ? 'Unknown date' : longDateTimeFormat.format(timestamp);
}

export function formatDuration(milliseconds) {
  if (milliseconds == null || Number.isNaN(milliseconds)) {
    return '–';
  }

  if (milliseconds < MINUTE_MS) {
    return 'under a minute';
  }

  if (milliseconds < HOUR_MS) {
    return `${integerFormat.format(Math.round(milliseconds / MINUTE_MS))} min`;
  }

  if (milliseconds < HOURS_BEFORE_DAYS * HOUR_MS) {
    return `${oneDecimalFormat.format(milliseconds / HOUR_MS)} h`;
  }

  return `${oneDecimalFormat.format(milliseconds / DAY_MS)} days`;
}

export function formatMultiplier(value) {
  return value == null || !Number.isFinite(value) ? '–' : `${oneDecimalFormat.format(value)}×`;
}

export function formatHourRange(hour) {
  return `${padHour(hour)}:00–${padHour((hour + 1) % 24)}:00`;
}

export function formatHour(hour) {
  return `${padHour(hour)}:00`;
}

export function weekdayName(mondayBasedIndex, style = 'short') {
  const date = new Date(WEEKDAY_REFERENCE_MONDAY);
  date.setDate(date.getDate() + mondayBasedIndex);

  return (style === 'long' ? longWeekdayFormat : shortWeekdayFormat).format(date);
}

export function pluralize(count, singular, plural = `${singular}s`) {
  return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}

export function initials(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : words;

  return letters.map((word) => [...word][0]).join('').toUpperCase() || '?';
}

function padHour(hour) {
  return String(hour).padStart(2, '0');
}
