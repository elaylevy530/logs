import { DEFAULT_REDACTION_CONFIG, redact } from './redactor';

describe('SDK redact', () => {
  it('strips deny-listed keys at top level', () => {
    const out = redact({ password: 'p', token: 't', name: 'ok' }) as Record<string, unknown>;
    expect(out.password).toBe(DEFAULT_REDACTION_CONFIG.redactedToken);
    expect(out.token).toBe(DEFAULT_REDACTION_CONFIG.redactedToken);
    expect(out.name).toBe('ok');
  });

  it('strips deny-listed keys recursively', () => {
    const out = redact({ user: { creditCard: '4111111111111111', email: 'a@b.com' } }) as {
      user: { creditCard: unknown; email: string };
    };
    expect(out.user.creditCard).toBe(DEFAULT_REDACTION_CONFIG.redactedToken);
    expect(out.user.email).toBe(DEFAULT_REDACTION_CONFIG.redactedToken);
  });

  it('redacts emails inside string values', () => {
    const out = redact({ note: 'mail user@example.com now' }) as { note: string };
    expect(out.note).not.toContain('user@example.com');
    expect(out.note).toContain(DEFAULT_REDACTION_CONFIG.redactedToken);
  });

  it('redacts bearer tokens inside strings', () => {
    const out = redact({ msg: 'header Bearer abc.def.ghi' }) as { msg: string };
    expect(out.msg).not.toContain('abc.def.ghi');
  });

  it('truncates strings longer than maxStringLength', () => {
    const cfg = { ...DEFAULT_REDACTION_CONFIG, maxStringLength: 8 };
    const out = redact({ s: 'a'.repeat(40) }, cfg) as { s: string };
    expect(out.s).toContain('[truncated]');
    expect(out.s.length).toBeLessThan(40);
  });

  it('caps recursion depth', () => {
    const cfg = { ...DEFAULT_REDACTION_CONFIG, maxDepth: 1 };
    const out = redact({ a: { b: { c: 'leaf' } } }, cfg) as { a: { b: unknown } };
    expect(out.a.b).toBe(cfg.redactedToken);
  });

  it('does not mutate input', () => {
    const input = { password: 'p' };
    redact(input);
    expect(input.password).toBe('p');
  });

  it('handles primitives, arrays, null, undefined safely', () => {
    expect(redact(1)).toBe(1);
    expect(redact(false)).toBe(false);
    expect(redact(null)).toBeNull();
    expect(redact(undefined)).toBeUndefined();
    expect(redact(['a', 'b'])).toEqual(['a', 'b']);
  });
});
