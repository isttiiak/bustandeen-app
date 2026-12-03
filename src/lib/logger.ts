// Development logging. Nothing is logged in release builds, and what is logged is redacted first: tokens,
// emails, coordinates, and any field whose name says it is private (doc 05, rule 7).

const PRIVATE_FIELD =
  /token|authorization|password|secret|email|phone|^lat$|^lng$|^lon$|latitude|longitude|coord|location|cycle|rayhanah|wellness|body|name$|uid/i;
const MAX_DEPTH = 4;

export function redactText(text: string): string {
  return (
    text
      .replace(/Bearer\s+\S+/gi, 'Bearer <token>')
      .replace(/eyJ[\w-]+(?:\.[\w-]*){0,2}/g, '<token>')
      .replace(/[^\s@'"<>/?&=]+@[^\s@'"<>]+\.[a-z]{2,}/gi, '<email>')
      .replace(/-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\.\d+/g, '<coord>')
      .replace(/-?\d{1,3}\.\d{3,}/g, '<coord>')
      // Cycle paths say what they are about even without their values.
      .replace(/\/cycle\b\S*/gi, '/<private>')
      .replace(/\?\S*/g, '?<query>')
  );
}

export function redact(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return redactText(value);
  if (value instanceof Error) return redactText(`${value.name}: ${value.message}`);
  if (typeof value !== 'object' || value === null) return value;
  if (depth >= MAX_DEPTH) return '<deep>';
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k,
      PRIVATE_FIELD.test(k) ? '<private>' : redact(v, depth + 1),
    ])
  );
}

export function log(event: string, fields: Record<string, unknown> = {}): void {
  if (!__DEV__) return;
  // eslint-disable-next-line no-console -- the one development log, redacted above
  console.log(`[${event}]`, JSON.stringify(redact(fields)));
}
