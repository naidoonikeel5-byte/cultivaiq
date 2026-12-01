import type { FarmBrainReply } from './api';
import type { CaseItem, Reading } from './engine';

/** Conservative browser-only FarmBrain fallback for the public demo. */
export function answerFarmBrainLocally(question: string, readings: Reading[], cases: CaseItem[]): FarmBrainReply {
  const lower = question.toLowerCase();
  const zoneHint = readings.find(reading => lower.includes(reading.zone.toLowerCase().replaceAll(' · ', ' ')) || lower.includes(reading.zone.toLowerCase().split(' · ')[0]));
  const ranked = [...readings].sort((a,b) => score(b)-score(a));
  const focus = zoneHint || ranked[0];
  if (!focus) return {answer:'I do not have readings for this farm yet. Refresh the demo or add current observations, then ask again.',mode:'rules',model:null,evidence:[],actions:['Collect a current measurement and inspect the affected plants.'],uncertainty:'Missing data prevents a condition assessment.',provider_disclosure:null};
  const issue = cases.find(item=>item.zone===focus.zone);
  const evidence = [`${focus.zone}: ${focus.temp.toFixed(1)}°C temperature, ${focus.humidity}% relative humidity, ${focus.moisture}% substrate moisture, EC ${focus.ec.toFixed(1)} mS/cm (${focus.quality==='suspect'?'suspect':'simulated demo'} reading).`,...(issue?.evidence||[])];
  let answer:string;let actions:string[];
  if (focus.quality==='suspect') {
    answer=`The ${focus.zone} reading is marked suspect. A sensor fault or placement issue is possible, but the reading does not establish crop condition. Verify it independently and inspect the plants before changing irrigation or climate settings.`;
    actions=['Compare the probe with an independent manual measurement.','Check calibration, placement and connection.'];
  } else if (focus.temp>=30&&focus.moisture<40) {
    answer=`${focus.zone} shows elevated temperature together with low substrate moisture in the simulated readings. Heat or water stress is plausible, but this is not a confirmed diagnosis. Check irrigation flow, verify moisture manually, and inspect the plants before choosing an intervention.`;
    actions=['Manually verify substrate moisture and check irrigation flow.','Inspect plants and sensor placement.','Record findings in RootTrace before changing a setpoint.'];
  } else if (focus.humidity>=82) {
    answer=`Relative humidity in ${focus.zone} is high in the simulated readings. Ventilation, sensor placement or local air movement could explain it. Humidity alone cannot diagnose disease; compare the sensor and inspect leaves.`;
    actions=['Compare with another hygrometer and check sensor location.','Inspect leaves and ventilation; do not treat a disease as confirmed.'];
  } else {
    answer=`The selected zone’s demo readings do not cross the current generic watch rules. These are illustrative rules, not validated tomato thresholds. Check crop stage, local baselines and plant observations before concluding conditions are safe.`;
    actions=['Compare readings with calibrated instruments and reviewed crop-stage guidance.','Monitor follow-up readings and record plant observations.'];
  }
  return {answer,mode:'rules',model:null,evidence,actions,uncertainty:'This demo uses simulated values and generic rules. It does not estimate yield, cost, diagnosis or causal effect.',provider_disclosure:null};
}
function score(reading:Reading){return (reading.quality==='suspect'?100:0)+(reading.temp>=30&&reading.moisture<40?80:0)+(reading.humidity>=82?40:0);}
