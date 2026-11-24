import { useState, type FormEvent } from 'react';
import { assessments, decisionDate, isInspection, type Assessment, type DecisionEvent } from './lib/decision';
import type { Decision } from './lib/engine';
import type { MemoryEntry } from './lib/api';

export function DecisionFollowUp({ decision, onEvent }: {
  decision: Decision;
  onEvent: (id: string, event: DecisionEvent) => void;
}) {
  const { id, approval, inspection, outcome } = decision;

  function submitInspection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onEvent(id, { kind: 'inspection', actor: String(data.get('actor')), notes: String(data.get('notes')) });
  }

  function submitOutcome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    onEvent(id, { kind: 'outcome', assessment: data.get('assessment') as Assessment, evidence: String(data.get('evidence')) });
  }

  return <div className="decision-follow-up">
    {approval && <p>{approval.status} · {decisionDate(approval.at)}</p>}
    {inspection && <p><strong>Inspection by {inspection.actor}</strong> · {decisionDate(inspection.at)}<br/>{inspection.notes}</p>}
    {outcome && <p><strong>{outcome.assessment}</strong> · {decisionDate(outcome.at)}<br/>{outcome.evidence}<br/><small>Farmer assessment of the demo inspection. Causal effect has not been established.</small></p>}
    {decision.status === 'Approved' && !inspection && isInspection(decision.action) &&
      <form onSubmit={submitInspection}>
        <h3>Record simulated inspection</h3>
        <label>Responsible person<input name="actor" required maxLength={100}/></label>
        <label>Action taken and observations<textarea name="notes" required maxLength={1000} rows={3}/></label>
        <button className="button secondary" type="submit">Save inspection</button>
      </form>}
    {decision.status === 'Approved' && inspection && !outcome &&
      <form onSubmit={submitOutcome}>
        <h3>Evaluate the inspection</h3>
        <label>Effectiveness assessment<select name="assessment" defaultValue="Inconclusive">
          {assessments.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>Follow-up readings or evidence gaps<textarea name="evidence" required maxLength={1000} rows={3}/></label>
        <button className="button secondary" type="submit">Save to Farm Memory</button>
      </form>}
  </div>;
}

export function FarmMemory({ decisions, serverEntries, loading, error, onSearch }: {
  decisions: Decision[];
  serverEntries?: MemoryEntry[];
  loading?: boolean;
  error?: string;
  onSearch?: (query: string) => void;
}) {
  const [query, setQuery] = useState('');
  const localEntries = decisions.filter(d => d.outcome).filter(d =>
    [d.id, d.caseTitle, d.context?.zone, d.outcome?.assessment, d.outcome?.evidence]
      .join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  );

  return <section className="panel passport-panel">
    <div className="panel-header"><div><h2>Recorded outcomes</h2><p>{serverEntries ? 'Synced organisation records' : `${localEntries.length} local demo evaluations`}</p></div></div>
    <div className="decision-follow-up">
      <label>Search Farm Memory<input type="search" value={query} onChange={event => {
        const value = event.target.value;
        setQuery(value);
        onSearch?.(value);
      }}/></label>
      {loading && <p role="status">Loading recorded outcomes…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && (serverEntries ?? localEntries).length === 0 && <p>{query ? 'No outcomes match your search.' : 'Record an outcome in DecisionPassport to add it here.'}</p>}
      {serverEntries ? serverEntries.map(entry => <article className="passport-card memory-entry" key={entry.passport_id}>
        <h3>{entry.case_title}</h3>
        <p>{entry.passport_id} · {entry.zone} · {decisionDate(entry.evaluated_at)}</p>
        <p><strong>{entry.assessment}</strong> · {entry.action}</p>
        <p>{entry.evidence}</p>
      </article>) : localEntries.map(d => <article className="passport-card memory-entry" key={d.id}>
        <h3>{d.caseTitle}</h3>
        <p>{d.id} · {d.context?.zone ?? 'Legacy demo record'} · {decisionDate(d.outcome!.at)}</p>
        <p><strong>{d.outcome!.assessment}</strong> · {d.action}</p>
        <p>{d.outcome!.evidence}</p>
      </article>)}
    </div>
  </section>;
}
