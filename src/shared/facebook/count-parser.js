const LOCALE_RULES = Object.freeze({
  en: { decimal: '.', multipliers: { k: 1e3, m: 1e6, b: 1e9 } },
  id: { decimal: ',', multipliers: { rb: 1e3, ribu: 1e3, jt: 1e6, juta: 1e6, m: 1e9, miliar: 1e9 } },
  ms: { decimal: '.', multipliers: { k: 1e3, ribu: 1e3, j: 1e6, juta: 1e6, b: 1e9, bilion: 1e9 } },
  ar: { decimal: '.', multipliers: { 'ألف': 1e3, 'آلاف': 1e3, 'مليون': 1e6, 'ملايين': 1e6, 'مليار': 1e9 } },
  es: { decimal: ',', multipliers: { k: 1e3, mil: 1e3, m: 1e6, 'mill.': 1e6 } },
  pt: { decimal: ',', multipliers: { mil: 1e3, mi: 1e6, bi: 1e9 } },
  fr: { decimal: ',', multipliers: { k: 1e3, m: 1e6, md: 1e9 } },
  de: { decimal: ',', multipliers: { tsd: 1e3, 'tsd.': 1e3, mio: 1e6, 'mio.': 1e6, mrd: 1e9, 'mrd.': 1e9 } },
});

const NUMBER_TOKEN = /\d[\d.,\s]*/;
const SUFFIX_WORD = /^\s*([\p{L}]+\.?)/u;
const EASTERN_DIGITS = /[\u0660-\u0669\u06f0-\u06f9]/g;
const SPACE_VARIANTS = /[\u00a0\u2009\u202f]/g;
const INVISIBLE_CHARACTERS = /[\u200b-\u200f\u2066-\u2069]/g;

export function resolveLocaleRules(locale) {
  const language = String(locale ?? '').toLowerCase().split(/[-_]/)[0];

  return LOCALE_RULES[language] ?? LOCALE_RULES.en;
}

export function parseCompactCount(text, locale) {
  if (typeof text !== 'string') {
    return null;
  }

  const rules = resolveLocaleRules(locale);
  const normalized = normalizeText(text);
  const match = NUMBER_TOKEN.exec(normalized);

  if (!match) {
    return null;
  }

  const value = toNumber(match[0], rules.decimal);

  if (!Number.isFinite(value)) {
    return null;
  }

  const suffix = SUFFIX_WORD.exec(normalized.slice(match.index + match[0].length))?.[1]?.toLowerCase();
  const multiplier = (suffix && rules.multipliers[suffix]) || 1;

  return {
    value: Math.round(value * multiplier),
    compact: multiplier > 1,
  };
}

function normalizeText(text) {
  return text
    .replace(INVISIBLE_CHARACTERS, '')
    .replace(SPACE_VARIANTS, ' ')
    .replace(EASTERN_DIGITS, (digit) => String(digit.charCodeAt(0) & 0xf))
    .replace(/\u066b/g, '.')
    .replace(/\u066c/g, ',');
}

function toNumber(token, decimalSeparator) {
  const groupSeparator = decimalSeparator === '.' ? ',' : '.';
  const digits = token
    .trim()
    .replace(/\s/g, '')
    .split(groupSeparator)
    .join('')
    .replace(decimalSeparator, '.');

  return Number(digits.replace(/\.$/, ''));
}
