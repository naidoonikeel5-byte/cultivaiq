import { describe, expect, it } from 'vitest';
import { assessReadings, chainReaction, compareScenarios, demoIncidents, initialReadings, sensorFreshness, simulateIncident } from '../engine';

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

  it('creates clearly hypothetical records for every supported demo incident', () => {
    for (const [index, name] of demoIncidents.entries()) {
      const { incident } = simulateIncident(name, initialReadings[0], `RT-${index}`);
      expect(incident.title).toBe(name);
      expect(incident.status).toContain('Scenario simulation');
      expect(incident.confidence).toBe(0);
      expect(incident.evidence[0]).toContain('not an observed event');
      expect(incident.hypothesis).toContain('not a diagnosis');
    }
  });

  it('keeps unrelated sensor fields and unknown business impacts explicit', () => {
    const { reading, incident } = simulateIncident('Supplier delay', initialReadings[0], 'RT-supplier');
    expect(reading).toEqual(initialReadings[0]);
    expect(incident.evidence.at(-1)).toContain('business impact is unknown');
  });

  it('distinguishes fresh, stale, missing, invalid, future and suspect sensor timestamps', () => {
    const now = Date.parse('2026-11-24T10:00:00Z');
    const base = initialReadings[0];
    expect(sensorFreshness({...base, observedAt:'2026-11-24T09:55:00Z'}, now)).toBe('fresh');
    expect(sensorFreshness({...base, observedAt:'2026-11-24T09:00:00Z'}, now)).toBe('stale');
    expect(sensorFreshness(base, now)).toBe('missing timestamp');
    expect(sensorFreshness({...base, observedAt:'not a date'}, now)).toBe('invalid timestamp');
    expect(sensorFreshness({...base, observedAt:'2026-11-24T11:00:00Z'}, now)).toBe('future timestamp');
    expect(sensorFreshness({...base, observedAt:'2026-11-24T09:59:00Z', quality:'suspect'}, now)).toBe('suspect');
  });
});
