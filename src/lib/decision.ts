import type { CaseItem, Decision } from './engine';

export const inspectionActions = [
  'Inspect substrate and verify probe reading',
  'Check vent position and inspect leaves',
  'Confirm irrigation line and flow meter',
  'Record a manual plant health observation',
] as const;

export const assessments = ['Successful', 'Unsuccessful', 'Inconclusive'] as const;
export type Assessment = typeof assessments[number];
export type Approval = { status: 'Approved' | 'Rejected'; at: string };
export type Inspection = { at: string; actor: string; notes: string };
export type Outcome = { at: string; assessment: Assessment; evidence: string };
export type DecisionEvent =
  | { kind: 'approval'; status: Approval['status'] }
  | { kind: 'inspection'; actor: string; notes: string }
  | { kind: 'outcome'; assessment: Assessment; evidence: string };

export const ruleset = 'demo-inspections-v1';

export function isInspection(action: string): boolean {
  return inspectionActions.some(allowed => allowed === action);
}

export function newDecision(caseItem: CaseItem, action: string, id: string, at: string): Decision | undefined {
  if (!isInspection(action)) return;
  return {
    id,
    caseTitle: caseItem.title,
    action,
    status: 'Pending approval',
    costZar: 0,
    createdAt: at,
    context: {
      caseId: caseItem.id,
      zone: caseItem.zone,
      evidence: [...caseItem.evidence],
      hypothesis: caseItem.hypothesis,
      ruleset,
    },
  };
}

function clean(value: string, max: number): string {
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : '';
}

export function advanceDecision(decision: Decision, event: DecisionEvent, at: string): Decision {
  switch (event.kind) {
    case 'approval':
      if (decision.status !== 'Pending approval') return decision;
      if (event.status === 'Approved' && !isInspection(decision.action)) return decision;
      return { ...decision, status: event.status, approval: { status: event.status, at } };
    case 'inspection': {
      if (decision.status !== 'Approved' || decision.inspection || !isInspection(decision.action)) return decision;
      const actor = clean(event.actor, 100);
      const notes = clean(event.notes, 1000);
      if (!actor || !notes) return decision;
      return { ...decision, inspection: { actor, notes, at } };
    }
    case 'outcome': {
      if (decision.status !== 'Approved' || !decision.inspection || decision.outcome) return decision;
      const evidence = clean(event.evidence, 1000);
      if (!evidence || !assessments.includes(event.assessment)) return decision;
      return { ...decision, outcome: { assessment: event.assessment, evidence, at } };
    }
  }
}

export function decisionDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}
