import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

describe('demo reset setting', () => {
  it('is off unless configured, so no installation loses data by default', () => {
    expect(loadConfig({}).demoResetHours).toBeUndefined();
    expect(loadConfig({ DEMO_RESET_HOURS: '' }).demoResetHours).toBeUndefined();
  });

  it('reads the number of hours', () => {
    expect(loadConfig({ DEMO_RESET_HOURS: '24' }).demoResetHours).toBe(24);
  });

  it.each(['0', '-1', 'daily'])('rejects %s', (value) => {
    expect(() => loadConfig({ DEMO_RESET_HOURS: value })).toThrow('DEMO_RESET_HOURS');
  });
});
