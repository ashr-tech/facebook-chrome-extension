const XSSI_PREFIX = 'for (;;);';

export function readJsonPayloads(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return [];
  }

  const body = text.startsWith(XSSI_PREFIX) ? text.slice(XSSI_PREFIX.length) : text;
  const whole = tryParse(body);

  if (whole !== undefined) {
    return [whole];
  }

  return body
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{'))
    .map(tryParse)
    .filter((payload) => payload !== undefined);
}

function tryParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
