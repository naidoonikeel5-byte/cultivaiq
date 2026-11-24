import { describe, expect, it } from 'vitest';
import { advanceDecision, assessments, inspectionActions, newDecision } from '../decision';
import { demoCases, demoDecisions } from '../engine';

const at = '2026-11-24T07:00:00.000Z';
const pending = newDecision(demoCases[0], inspectionActions[0], 'DP-test', at)!;
const approval = { kind: 'approval', status: 'Approved' } as const;
const inspection = { kind: 'inspection', actor: ' Demo operator ', notes: ' Probe and substrate compared. ' } as const;

describe('simulated decision lifecycle', () => {
  it('snapshots case evidence and allows only listed inspection actions', () => {
    expect(pending.context?.caseId).toBe(demoCases[0].id);
    expect(pending.context?.evidence).toEqual(demoCases[0].evidence);
    expect(pending.context?.evidence).not.toBe(demoCases[0].evidence);
    expect(newDecision(demoCases[0], 'Start the pump', 'DP-other', at)).toBeUndefined();
    const invalid = { ...pending, action: 'Start the pump' };
    expect(advanceDecision(invalid, approval, at)).toBe(invalid);
  });

  it('requires approval and preserves a rejected decision', () => {
    expect(advanceDecision(pending, inspection, at)).toBe(pending);
    const rejected = advanceDecision(pending, { kind: 'approval', status: 'Rejected' }, at);
    expect(rejected.approval).toEqual({ status: 'Rejected', at });
    expect(advanceDecision(rejected, approval, at)).toBe(rejected);
    expect(advanceDecision(rejected, inspection, at)).toBe(rejected);
  });

  it.each(assessments)('records a %s assessment only after a valid inspection', assessment => {
    const outcome = { kind: 'outcome', assessment, evidence: 'Follow-up probe comparison' } as const;
    const approved = advanceDecision(pending, approval, at);
    expect(advanceDecision(approved, outcome, at)).toBe(approved);
    expect(advanceDecision(approved, { ...inspection, notes: ' ' }, at)).toBe(approved);
    const inspected = advanceDecision(approved, inspection, at);
    expect(inspected.inspection).toEqual({ at, actor: 'Demo operator', notes: 'Probe and substrate compared.' });
    expect(advanceDecision(inspected, inspection, at)).toBe(inspected);
    expect(advanceDecision(inspected, { ...outcome, evidence: 'x'.repeat(1001) }, at)).toBe(inspected);
    const complete = advanceDecision(inspected, outcome, at);
    expect(complete.outcome).toEqual({ assessment, evidence: outcome.evidence, at });
    expect(advanceDecision(complete, outcome, at)).toBe(complete);
    expect(advanceDecision(JSON.parse(JSON.stringify(complete)), outcome, at)).toEqual(complete);
  });

  it('accepts follow-up on an approved record saved by the preview', () => {
    expect(advanceDecision(demoDecisions[1], inspection, at).inspection?.actor).toBe('Demo operator');
  });
});
