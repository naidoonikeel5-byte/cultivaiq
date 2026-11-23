import { describe, expect, it } from 'vitest';
import { assessReadings, chainReaction, compareScenarios, initialReadings } from '../engine';

describe('CultivaIQ deterministic demo engine', () => {
  it('flags combined high temperature and low moisture as an unconfirmed case', () => {
    const cases = assessReadings(initialReadings);
    expect(cases.some((c) => c.zone === 'GH-01 · North' && c.severity === 'High')).toBe(true);
    expect(cases.find((c) => c.zone === 'GH-01 · North')?.hypothesis).toContain('possible crop stress');
  });

  it('does not label humidity alone as a disease diagnosis', () => {
    const item = assessReadings(initialReadings).find((c) => c.zone === 'GH-02 · East');
    expect(item?.hypothesis).toContain('cannot establish disease');
  });

  it('keeps downstream consequences qualitative when evidence is missing', () => {
    const item = assessReadings(initialReadings)[0];
    const chain = chainReaction(item);
    expect(chain[2].impact).toBe('Unknown');
    expect(chain[3].impact).toBe('Not calculated');
  });

  it('labels all future comparisons with basis and avoids a fabricated yield estimate', () => {
    const scenarios = compareScenarios();
    expect(scenarios).toHaveLength(3);
    expect(scenarios.every((s) => s.basis.length > 0)).toBe(true);
    expect(scenarios.every((s) => !('yield' in s))).toBe(true);
  });
});
