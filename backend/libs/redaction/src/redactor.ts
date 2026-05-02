export interface RedactorConfig {
  keyDenyList: RegExp[];
  valuePatterns: RegExp[];
  maxStringLength: number;
  maxDepth: number;
  redactedToken: string;
}

export const DEFAULT_REDACTOR_CONFIG: RedactorConfig = {
  keyDenyList: [
    /^password$/i,
    /^pass$/i,
    /^pwd$/i,
    /^secret$/i,
    /^token$/i,
    /^api[_-]?key$/i,
    /^authorization$/i,
    /^cookie$/i,
    /^set-cookie$/i,
    /^ssn$/i,
    /credit[_-]?card/i,
    /card[_-]?number/i,
    /cvv|cvc/i,
  ],
  valuePatterns: [
    /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g,
    /\b(?:\d[ -]*?){13,19}\b/g,
    /\b\d{3}-\d{2}-\d{4}\b/g,
    /\b(?:Bearer|bearer)\s+[A-Za-z0-9._\-=+/]+\b/g,
  ],
  maxStringLength: 4000,
  maxDepth: 8,
  redactedToken: '[REDACTED]',
};

export function redact(input: unknown, config: RedactorConfig = DEFAULT_REDACTOR_CONFIG): unknown {
  return redactValue(input, config, 0);
}

function redactValue(value: unknown, cfg: RedactorConfig, depth: number): unknown {
  if (depth > cfg.maxDepth) return cfg.redactedToken;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactString(value, cfg);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((v) => redactValue(v, cfg, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (cfg.keyDenyList.some((rx) => rx.test(k))) {
        out[k] = cfg.redactedToken;
      } else {
        out[k] = redactValue(v, cfg, depth + 1);
      }
    }
    return out;
  }
  return cfg.redactedToken;
}

function redactString(s: string, cfg: RedactorConfig): string {
  let out = s;
  for (const rx of cfg.valuePatterns) {
    out = out.replace(rx, cfg.redactedToken);
  }
  if (out.length > cfg.maxStringLength) {
    out = `${out.slice(0, cfg.maxStringLength)}…[truncated]`;
  }
  return out;
}
