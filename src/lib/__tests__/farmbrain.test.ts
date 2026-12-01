import { describe, expect, it } from 'vitest';
import { answerFarmBrainLocally } from '../farmbrain';
import { demoCases, initialReadings } from '../engine';

describe('FarmBrain local assistant', () => {
  it('explains simulated heat and moisture evidence without claiming diagnosis', () => {
    const reply = answerFarmBrainLocally('What is happening in GH-01 North?', initialReadings, demoCases);
    expect(reply.mode).toBe('rules');
    expect(reply.evidence[0]).toContain('simulated demo');
    expect(reply.answer).toContain('not a confirmed diagnosis');
    expect(reply.actions.some(action => action.includes('irrigation flow'))).toBe(true);
  });

  it('prioritizes suspect readings and does not treat humidity as disease', () => {
    const suspect = answerFarmBrainLocally('Check this sensor', [{...initialReadings[0],quality:'suspect'}], []);
    expect(suspect.answer).toContain('marked suspect');
    const humid = answerFarmBrainLocally('What about GH-02 East?', initialReadings, demoCases);
    expect(humid.answer).toContain('cannot diagnose disease');
  });

  it('makes no condition claim when readings are missing', () => {
    const reply = answerFarmBrainLocally('What is happening?', [], []);
    expect(reply.answer).toContain('do not have readings');
    expect(reply.evidence).toEqual([]);
  });
});
