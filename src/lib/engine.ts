import type { Approval, Inspection, Outcome } from './decision';

export type Reading = { zone: string; temp: number; humidity: number; moisture: number; ec: number; status: 'Stable'|'Watch'|'Critical' };
export type CaseItem = { id: string; title: string; zone: string; severity: 'High'|'Medium'; status: string; evidence: string[]; hypothesis: string; confidence: number };
export type Decision = { id: string; caseTitle: string; action: string; status: 'Pending approval'|'Approved'|'Rejected'; costZar: number; createdAt: string;
  context?: { caseId: string; zone: string; evidence: string[]; hypothesis: string; ruleset: string };
  approval?: Approval;
  inspection?: Inspection;
  outcome?: Outcome;
};

export const initialReadings: Reading[] = [
  { zone:'GH-01 · North', temp:31.8, humidity:76, moisture:34, ec:2.4, status:'Critical' },
  { zone:'GH-01 · South', temp:28.2, humidity:71, moisture:52, ec:2.2, status:'Stable' },
  { zone:'GH-02 · East', temp:29.4, humidity:83, moisture:43, ec:2.1, status:'Watch' },
  { zone:'GH-03 · West', temp:27.6, humidity:68, moisture:59, ec:2.3, status:'Stable' },
];
export const demoCases: CaseItem[] = [
  { id:'RT-2041', title:'Elevated heat and low moisture', zone:'GH-01 · North', severity:'High', status:'Evidence review', evidence:['Temperature 31.8°C (simulated sensor)','Substrate moisture 34% (simulated sensor)','Irrigation flow normal in last 15 min (simulated)'], hypothesis:'Heat stress is plausible; verify substrate manually and inspect sensor calibration before action.', confidence:68 },
  { id:'RT-2038', title:'Humidity above zone baseline', zone:'GH-02 · East', severity:'Medium', status:'Farmer inspection requested', evidence:['Relative humidity 83% (simulated sensor)','Ventilation event not recorded (demo history)'], hypothesis:'Ventilation schedule or sensor placement may explain the reading. Disease is not diagnosed.', confidence:54 },
];
export const demoDecisions: Decision[] = [
  { id:'DP-0182', caseTitle:'Elevated heat and low moisture', action:'Inspect substrate and verify probe reading', status:'Pending approval', costZar:0, createdAt:'Today · 10:42' },
  { id:'DP-0179', caseTitle:'Humidity above zone baseline', action:'Check vent position and inspect leaves', status:'Approved', costZar:0, createdAt:'Today · 09:15' },
];

export function assessReadings(readings: Reading[]): CaseItem[] {
  const results: CaseItem[] = [];
  for (const r of readings) {
    if (r.temp >= 30 && r.moisture < 40) results.push({ id:`RT-${crypto.randomUUID()}`, title:'Elevated heat and low moisture', zone:r.zone, severity:'High', status:'Evidence review', evidence:[`Temperature ${r.temp.toFixed(1)}°C (simulated sensor)`,`Substrate moisture ${r.moisture}% (simulated sensor)`], hypothesis:'Combined heat and moisture readings indicate possible crop stress. Confirm readings and inspect plants before intervention.', confidence:Math.min(90, Math.round(50 + (r.temp-30)*5 + (40-r.moisture)*1.2)) });
    else if (r.humidity >= 82) results.push({ id:`RT-${crypto.randomUUID()}`, title:'Humidity above configured watch level', zone:r.zone, severity:'Medium', status:'Evidence review', evidence:[`Relative humidity ${r.humidity}% (simulated sensor)`], hypothesis:'High humidity can increase crop risk, but this reading alone cannot establish disease. Inspect ventilation and leaves.', confidence:58 });
  }
  return results;
}
export function chainReaction(caseItem: CaseItem) {
  return [
    {step:'Observed condition',detail:caseItem.title,impact:'Current',kind:'watch'},
    {step:'Crop response',detail:'Stress is possible; verify with a plant inspection.',impact:'Uncertain',kind:'watch'},
    {step:'Harvest outlook',detail:'Yield effect cannot be estimated from current demo evidence.',impact:'Unknown',kind:'neutral'},
    {step:'Business exposure',detail:'No verified order or revenue linkage in this demo.',impact:'Not calculated',kind:'neutral'},
  ];
}
export function compareScenarios(costPerAction=350) {
  return [
    {name:'No action',cost:0,water:'No change',risk:'Risk may persist',basis:'Qualitative simulation'},
    {name:'Inspect & verify',cost:0,water:'No change',risk:'Improves evidence quality',basis:'Manual task · cost not estimated'},
    {name:'Adjust irrigation',cost:costPerAction,water:'May increase',risk:'Requires farmer approval',basis:'Illustrative cost only'},
  ];
}
