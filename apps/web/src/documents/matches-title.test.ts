import { describe, expect, it } from 'vitest';
import { matchesTitle } from './matches-title';

describe('matchesTitle', () => {
  it.each([
    ['', true],
    ['rfc', true],
    ['webhooks payment', true],
    ['  pay  ', true],
    ['invoice', false],
    ['payment invoice', false],
  ])('searching for "%s" in "RFC: Idempotent payment webhooks" gives %s', (search, expected) => {
    expect(matchesTitle('RFC: Idempotent payment webhooks', search)).toBe(expected);
  });

  it('ignores accents on both sides', () => {
    expect(matchesTitle('Notas da reunião', 'reuniao')).toBe(true);
    expect(matchesTitle('Notas da reuniao', 'reunião')).toBe(true);
  });
});
