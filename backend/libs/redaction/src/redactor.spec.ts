import { DEFAULT_REDACTOR_CONFIG, redact } from './redactor';

describe('redact', () => {
  describe('keys', () => {
    it('strips top-level password / token / authorization', () => {
      const out = redact({ password: 'p', token: 't', authorization: 'Bearer x', name: 'ok' }) as Record<
        string,
        unknown
      >;
      expect(out.password).toBe(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out.token).toBe(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out.authorization).toBe(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out.name).toBe('ok');
    });

    it('strips deny-listed keys at any nesting depth', () => {
      const out = redact({ user: { creditCard: '4111111111111111', name: 'a' } }) as {
        user: { creditCard: unknown; name: string };
      };
      expect(out.user.creditCard).toBe(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out.user.name).toBe('a');
    });

    it('redacts inside arrays of objects', () => {
      const out = redact([{ password: 'p1' }, { password: 'p2' }]) as Array<{ password: unknown }>;
      expect(out[0]!.password).toBe(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out[1]!.password).toBe(DEFAULT_REDACTOR_CONFIG.redactedToken);
    });
  });

  describe('value patterns', () => {
    it('redacts emails embedded in strings', () => {
      const out = redact({ note: 'contact me at user@example.com please' }) as { note: string };
      expect(out.note).toBe(`contact me at ${DEFAULT_REDACTOR_CONFIG.redactedToken} please`);
    });

    it('redacts a card-like sequence', () => {
      const out = redact({ memo: 'card 4111 1111 1111 1111 ending' }) as { memo: string };
      expect(out.memo).toContain(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out.memo).not.toContain('4111 1111 1111 1111');
    });

    it('redacts an SSN-like sequence', () => {
      const out = redact({ memo: 'ssn 123-45-6789 here' }) as { memo: string };
      expect(out.memo).toContain(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out.memo).not.toContain('123-45-6789');
    });

    it('redacts bearer tokens in strings', () => {
      const out = redact({ msg: 'Bearer abc.def.ghi was used' }) as { msg: string };
      expect(out.msg).toContain(DEFAULT_REDACTOR_CONFIG.redactedToken);
      expect(out.msg).not.toContain('abc.def.ghi');
    });
  });

  describe('limits', () => {
    it('truncates strings longer than maxStringLength', () => {
      const cfg = { ...DEFAULT_REDACTOR_CONFIG, maxStringLength: 10 };
      const out = redact({ s: 'a'.repeat(50) }, cfg) as { s: string };
      expect(out.s.startsWith('aaaaaaaaaa')).toBe(true);
      expect(out.s).toContain('[truncated]');
    });

    it('replaces values past maxDepth with the redaction token', () => {
      const cfg = { ...DEFAULT_REDACTOR_CONFIG, maxDepth: 2 };
      const out = redact({ a: { b: { c: { d: 'deep' } } } }, cfg) as {
        a: { b: { c: unknown } };
      };
      expect(out.a.b.c).toBe(cfg.redactedToken);
    });

    it('returns primitives untouched (other than strings)', () => {
      expect(redact(42)).toBe(42);
      expect(redact(true)).toBe(true);
      expect(redact(null)).toBeNull();
      expect(redact(undefined)).toBeUndefined();
    });
  });

  describe('shape preservation', () => {
    it('does not mutate the input object', () => {
      const input = { password: 'p', name: 'ok' };
      redact(input);
      expect(input.password).toBe('p');
      expect(input.name).toBe('ok');
    });

    it('preserves array order and length', () => {
      const out = redact(['a', 'b', 'c']) as string[];
      expect(out).toEqual(['a', 'b', 'c']);
    });
  });
});
