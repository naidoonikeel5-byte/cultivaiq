import { advanceDecision, decisionDate, inspectionActions, newDecision, type DecisionEvent } from './lib/decision';
import { DecisionFollowUp, FarmMemory } from './decision-workspace';
import { answerFarmBrainLocally } from './lib/farmbrain';
import { cultivaApi, type CropEvidenceRecord, type CropProfileRecord, type CropProfileReviewRecord, type CropQualificationVerificationRecord, type DeviceRecord, type FarmBrainReply, type InvestigationRecord, type MemoryEntry, type NasaPowerClimate, type OrganisationMember, type OrganisationRole, type ReadingRecord } from './lib/api';
import ownership from '../OWNERSHIP.md?raw';
import { useEffect, useState, type FormEvent } from 'react';
import { Activity, AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, Check, ChevronDown, CircleHelp, CloudSun, Cpu, Droplets, Gauge, Leaf, Menu, MessageCircle, Mic, Microscope, MoreHorizontal, Network, Plus, Search, Send, Shield, ShieldCheck, Sprout, Thermometer, Users, Volume2, Waves, X } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { assessReadings, chainReaction, compareScenarios, demoCases, demoDecisions, demoIncidents, initialReadings, sensorFreshness, simulateIncident, type CaseItem, type Decision, type Reading } from './lib/engine';

type Page = 'Command Centre'|'AI Farm Manager'|'RootTrace'|'FutureSight'|'Weather & Climate'|'Live Sensors'|'Device Management'|'DecisionPassport'|'Farm Digital Twin'|'FarmDNA'|'FarmShield'|'FarmFinance'|'Farm Memory'|'Team Management'|'About CultivaIQ';
const nav: {group:string;items:Page[]}[]=[{group:'INTELLIGENCE',items:['Command Centre','AI Farm Manager','RootTrace','FutureSight','Weather & Climate','FarmDNA','FarmShield']},{group:'OPERATIONS',items:['Live Sensors','Device Management','Farm Digital Twin','FarmFinance']},{group:'ACCOUNTABILITY',items:['DecisionPassport','Farm Memory','Team Management','About CultivaIQ']}];
const iconFor:Record<Page,any>={'Command Centre':Gauge,'AI Farm Manager':MessageCircle,'RootTrace':Microscope,'FutureSight':Activity,'Weather & Climate':CloudSun,'Live Sensors':Waves,'Device Management':Cpu,'DecisionPassport':ShieldCheck,'Farm Digital Twin':Network,'FarmDNA':Sprout,'FarmShield':Shield,'FarmFinance':ArrowUpRight,'Farm Memory':Leaf,'Team Management':Users,'About CultivaIQ':CircleHelp};
const series=[{time:'06:00',temp:22.1,moisture:58},{time:'08:00',temp:24.4,moisture:55},{time:'10:00',temp:28.9,moisture:45},{time:'12:00',temp:31.8,moisture:34},{time:'14:00',temp:30.4,moisture:37},{time:'16:00',temp:28.2,moisture:42}];
function loadState<T>(key:string,fallback:T):T { try { const s=localStorage.getItem(key); return s?JSON.parse(s):fallback; } catch { return fallback; } }
function App(){
 const [apiToken, setApiToken] = useState(() => sessionStorage.getItem('ciq_api_token') || '');
 const [organisations, setOrganisations] = useState<Array<{id:string;name:string;role:string}>>([]);
 const [organisationMembers,setOrganisationMembers] = useState<OrganisationMember[]>([]);
 const [teamError,setTeamError] = useState('');
 const [organisationId, setOrganisationId] = useState(() => sessionStorage.getItem('ciq_organisation') || '');
 const [apiStatus, setApiStatus] = useState('');
 const [memoryEntries, setMemoryEntries] = useState<MemoryEntry[] | undefined>();
 const [devices, setDevices] = useState<DeviceRecord[]>(()=>loadState('ciq_devices', []));
 const [cropProfiles, setCropProfiles] = useState<CropProfileRecord[]>(()=>loadState('ciq_crop_profiles', []));
 const [memoryLoading, setMemoryLoading] = useState(false);
 const [memoryError, setMemoryError] = useState('');
 const [memoryQuery, setMemoryQuery] = useState('');
 const [syncError, setSyncError] = useState('');
 const [apiForm, setApiForm] = useState({email:'',password:'',organisation:''});
 const [page,setPage]=useState<Page>('Command Centre'); const [cases,setCases]=useState<CaseItem[]>(()=>loadState('ciq_cases',demoCases)); const [decisions,setDecisions]=useState<Decision[]>(()=>loadState('ciq_decisions',demoDecisions)); const [readings,setReadings]=useState<Reading[]>(()=>loadState('ciq_readings',initialReadings)); const [selected,setSelected]=useState<string>(cases[0]?.id||''); const [modal,setModal]=useState<'scenario'|'decision'|null>(null); const [mobile,setMobile]=useState(false); const [notice,setNotice]=useState(''); const [futureScenario,setFutureScenario]=useState('');
 useEffect(() => {
  if (!apiToken) { setOrganisations([]); setDecisions(previous=>previous.filter(item=>!item.context)); return; }
  setDevices([]);
  setCropProfiles([]);
  let cancelled = false;
  const load = async () => {
   try {
    const response = await fetch(`${import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')}/api/organisations`, {
     headers: { Authorization: `Bearer ${apiToken}` },
    });
    if (!response.ok) { sessionStorage.removeItem('ciq_api_token'); setApiToken(''); throw new Error('Sign in again to access your organisation.'); }
    const items = await response.json();
    if (cancelled) return;
    setOrganisations(items);
    const selectedOrganisation = items.some((item: {id:string}) => item.id === organisationId) ? organisationId : items[0]?.id || '';
    setOrganisationId(selectedOrganisation);
    sessionStorage.setItem('ciq_organisation', selectedOrganisation);
    if (selectedOrganisation) {
     const [records, memory, serverReadings, serverCases, serverDevices, profiles] = await Promise.all([
      cultivaApi.listPassports(apiToken, selectedOrganisation),
      cultivaApi.listMemory(apiToken, selectedOrganisation),
      cultivaApi.listReadings(apiToken, selectedOrganisation),
      cultivaApi.listInvestigations(apiToken, selectedOrganisation),
      cultivaApi.listDevices(apiToken, selectedOrganisation),
      cultivaApi.listCropProfiles(apiToken, selectedOrganisation),
     ]);
     setMemoryEntries(memory);
     if (!cancelled) {
      setReadings(mapReadings(serverReadings));
      setCases(mapCases(serverCases));
      setDevices(serverDevices);
      setCropProfiles(profiles);
      setSelected(serverCases[0]?.id || '');
      setSyncError('');
     }
     if (!cancelled) setDecisions(previous => {
      const demo = previous.filter(item => !item.context);
      return [...records, ...demo];
     });
    }
    if (!cancelled) setApiStatus('Connected to your organisation');
   } catch (error) {
    if (!cancelled) setApiStatus(error instanceof Error ? error.message : 'Could not connect.');
   }
  };
  void load();
  return () => { cancelled = true; };
 }, [apiToken]);
 useEffect(()=>{
  if(!apiToken||!organisationId){setOrganisationMembers([]);return;}
  let cancelled=false;
  cultivaApi.listOrganisationMembers(apiToken,organisationId).then(items=>{if(!cancelled){setOrganisationMembers(items);setTeamError('');}}).catch(error=>{if(!cancelled)setTeamError(error instanceof Error?error.message:'Could not load organisation members.');});
  return()=>{cancelled=true;};
 },[apiToken,organisationId]);
 useEffect(() => {
  if (!apiToken || !organisationId) return;
  const timer = window.setTimeout(() => {
   setMemoryLoading(true);
   setMemoryError('');
   cultivaApi.listMemory(apiToken, organisationId, {query: memoryQuery})
    .then(setMemoryEntries)
    .catch(error => setMemoryError(error instanceof Error ? error.message : 'Could not load Farm Memory.'))
    .finally(() => setMemoryLoading(false));
  }, 250);
  return () => window.clearTimeout(timer);
 }, [apiToken, organisationId, memoryQuery]);
 useEffect(()=>{localStorage.setItem('ciq_cases',JSON.stringify(cases));},[cases]); useEffect(()=>{localStorage.setItem('ciq_decisions',JSON.stringify(decisions));},[decisions]); useEffect(()=>{localStorage.setItem('ciq_readings',JSON.stringify(readings));},[readings]); useEffect(()=>{localStorage.setItem('ciq_devices',JSON.stringify(devices));},[devices]); useEffect(()=>{localStorage.setItem('ciq_crop_profiles',JSON.stringify(cropProfiles));},[cropProfiles]);
 const activeCase=cases.find(c=>c.id===selected)||cases[0];
 const flash=(s:string)=>{setNotice(s);window.setTimeout(()=>setNotice(''),2800)};
 const simulate = async () => {
  const refreshAt = new Date().toISOString();
  const bumped = readings.map((reading, index) => ({
   ...reading, observedAt: refreshAt,
   temp: Math.max(24, Math.min(34, reading.temp + (index === 0 ? 0.4 : (Math.random() - 0.55) * 1.1))),
   moisture: Math.max(25, Math.min(70, reading.moisture + (index === 0 ? -1 : (Math.random() - 0.5) * 3))),
  }));
  const now = refreshAt;
  const bySignal = new Map(cases.map(item => [`${item.zone}:${item.title}`, item]));
  for (const item of assessReadings(bumped)) {
   const key = `${item.zone}:${item.title}`;
   const previous = bySignal.get(key);
   bySignal.set(key, previous ? { ...item, id: previous.id } : item);
  }
  const updatedCases = [...bySignal.values()];
  if (apiToken && organisationId) {
   try {
    await Promise.all([
     ...bumped.map(reading => cultivaApi.saveReading(apiToken, organisationId, reading, now)),
     ...updatedCases.map(item => cultivaApi.saveInvestigation(apiToken, organisationId, item, now)),
    ]);
    setSyncError('');
   } catch (error) {
    setSyncError(error instanceof Error ? error.message : 'Could not save farm data.');
    flash('Farm data could not be synced. Local demo values remain visible.');
    return;
   }
  }
  setReadings(bumped);
  setCases(updatedCases);
  if (updatedCases.length) setSelected(updatedCases[0].id);
  flash(apiToken && organisationId ? 'Demo readings and investigations saved' : 'Demo sensor readings refreshed');
 };
 const runIncident = async (name: string) => {
  const current = readings[0] || initialReadings[0];
  const {reading: simulatedReading, incident} = simulateIncident(name, current, `RT-SIM-${crypto.randomUUID()}`);
  const at = new Date().toISOString();
  const reading = {...simulatedReading, observedAt: at};
  const nextReadings = readings.some(item => item.zone === reading.zone)
   ? readings.map(item => item.zone === reading.zone ? reading : item) : [reading, ...readings];
  if (apiToken && organisationId) {
   try {
    await Promise.all([
     cultivaApi.saveReading(apiToken, organisationId, reading, at),
     cultivaApi.saveInvestigation(apiToken, organisationId, incident, at),
    ]);
   } catch (error) {
    setSyncError(error instanceof Error ? error.message : 'Could not save scenario data.');
    flash('Scenario was not saved. No local state was changed.');
    return;
   }
  }
  setReadings(nextReadings);
  setCases(previous => [incident, ...previous.filter(item => !(item.title === incident.title && item.zone === incident.zone))]);
  setSelected(incident.id);
  setFutureScenario(name);
  setModal(null);
  setPage('RootTrace');
  flash(`${name} added as a hypothetical RootTrace scenario`);
 };
 const addDevice = async (device: Omit<DeviceRecord, 'id' | 'status' | 'created_at' | 'actor_id'>) => {
  if (apiToken && organisationId) {
   try {
    const saved = await cultivaApi.registerDevice(apiToken, organisationId, device);
    setDevices(previous => [...previous, saved]);
    flash(saved.status === 'simulated' ? 'Simulated device registered' : 'Device registered · connection setup required');
   } catch (error) { flash(error instanceof Error ? error.message : 'Could not register device.'); }
   return;
  }
  if (device.protocol !== 'simulated') { flash('Sign in to register a physical device.'); return; }
  const local: DeviceRecord = { ...device, id: crypto.randomUUID(), status: 'simulated', created_at: new Date().toISOString(), actor_id: 'local-demo' };
  setDevices(previous => [...previous, local]);
  flash('Simulated device registered in this browser');
 };
 const addCropProfile = async (profile: Omit<CropProfileRecord, 'id'|'created_at'|'actor_id'|'reviews'>) => {
  if (apiToken && organisationId) {
   try {
    const saved = await cultivaApi.createCropProfile(apiToken, organisationId, profile);
    setCropProfiles(previous => [saved, ...previous]);
    flash('Crop profile saved as an unreviewed draft');
   } catch (error) { flash(error instanceof Error ? error.message : 'Could not save crop profile.'); }
   return;
  }
  const local: CropProfileRecord = {...profile,id:crypto.randomUUID(),created_at:new Date().toISOString(),actor_id:'local-demo',reviews:[]};
  setCropProfiles(previous=>[local,...previous]);
  flash('Draft saved in this browser. Thresholds remain inactive.');
 };
 const reviewCropProfile = async (profileId:string,review:{outcome:CropProfileReviewRecord['outcome'];notes:string;permission_evidence_reference:string;qualification_claim:string;qualification_evidence_reference:string}) => {
  if (!apiToken || !organisationId) { flash('Sign in to record an organisation source review.'); return; }
  try {
   const saved = await cultivaApi.reviewCropProfile(apiToken,organisationId,profileId,review);
   setCropProfiles(previous=>previous.map(profile=>profile.id===profileId?{...profile,reviews:[...(profile.reviews||[]),saved]}:profile));
   flash('Source review recorded · crop rules remain disabled');
  } catch(error) { flash(error instanceof Error?error.message:'Could not record source review.'); }
 };
 const uploadCropEvidence=async(profileId:string,category:CropEvidenceRecord['category'],file:File)=>{
  if(!apiToken||!organisationId){flash('Sign in to upload organisation evidence.');return;}
  try{const saved=await cultivaApi.uploadCropEvidence(apiToken,organisationId,profileId,category,file);setCropProfiles(previous=>previous.map(profile=>profile.id===profileId?{...profile,evidence_files:[...(profile.evidence_files||[]),saved]}:profile));flash('Private PDF uploaded');}
  catch(error){flash(error instanceof Error?error.message:'Evidence upload failed.');}
 };
 const downloadCropEvidence=async(profileId:string,file:CropEvidenceRecord)=>{
  if(!apiToken||!organisationId)return;
  try{const blob=await cultivaApi.downloadCropEvidence(apiToken,organisationId,profileId,file.id);const url=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=url;anchor.download=file.original_filename;anchor.click();URL.revokeObjectURL(url);}
  catch(error){flash(error instanceof Error?error.message:'Could not download private evidence.');}
 };
 const deleteCropEvidence=async(profileId:string,file:CropEvidenceRecord)=>{
  if(!apiToken||!organisationId)return;
  try{await cultivaApi.deleteCropEvidence(apiToken,organisationId,profileId,file.id);setCropProfiles(previous=>previous.map(profile=>profile.id===profileId?{...profile,evidence_files:profile.evidence_files.filter(item=>item.id!==file.id)}:profile));flash('Unlinked evidence removed');}
  catch(error){flash(error instanceof Error?error.message:'Could not delete evidence.');}
 };
 const verifyCropReviewer = async (profileId:string,reviewId:string,verification:{outcome:CropQualificationVerificationRecord['outcome'];evidence_reference:string;notes:string}) => {
  if (!apiToken || !organisationId) { flash('Sign in to record a qualification check.'); return; }
  try {
   const saved = await cultivaApi.verifyCropReviewerQualification(apiToken,organisationId,profileId,reviewId,verification);
   setCropProfiles(previous=>previous.map(profile=>profile.id===profileId?{...profile,reviews:(profile.reviews||[]).map(review=>review.id===reviewId?{...review,verifications:[...(review.verifications||[]),saved]}:review)}:profile));
   flash('Qualification check recorded by a second organisation account');
  } catch(error) { flash(error instanceof Error?error.message:'Could not record qualification check.'); }
 };
 const addTeamMember=async(email:string,role:Exclude<OrganisationRole,'owner'>)=>{
  if(!apiToken||!organisationId)return;
  try{const saved=await cultivaApi.addOrganisationMember(apiToken,organisationId,email,role);setOrganisationMembers(previous=>[...previous,saved].sort((a,b)=>a.role==='owner'?-1:b.role==='owner'?1:a.email.localeCompare(b.email)));flash('Organisation member added');}
  catch(error){setTeamError(error instanceof Error?error.message:'Could not add member.');}
 };
 const changeTeamRole=async(accountId:string,role:OrganisationRole)=>{
  if(!apiToken||!organisationId)return;
  try{const saved=await cultivaApi.updateOrganisationMemberRole(apiToken,organisationId,accountId,role);setOrganisationMembers(previous=>previous.map(member=>member.account_id===accountId?saved:member));flash('Organisation role updated');}
  catch(error){setTeamError(error instanceof Error?error.message:'Could not update role.');}
 };
 const createDecision = async (caseItem: CaseItem, action: string) => {
  const decision = newDecision(caseItem, action, `DP-${crypto.randomUUID()}`, new Date().toISOString());
  if (!decision) {
   flash('FarmGuardian allows simulated inspections only.');
   return;
  }
  if (apiToken && organisationId) {
   try {
    const saved = await cultivaApi.createPassport(apiToken, organisationId, decision);
    setDecisions(previous => [saved, ...previous.filter(item => item.id !== saved.id)]);
   } catch (error) {
    flash(error instanceof Error ? error.message : 'Could not save Decision Passport.');
    return;
   }
  } else {
   setDecisions(previous => [decision, ...previous]);
  }
  setModal(null);
  setPage('DecisionPassport');
  flash('Decision Passport recorded. Approval required.');
 };
 const recordEvent = async (id: string, event: DecisionEvent) => {
  const at = new Date().toISOString();
  const decision = decisions.find(item => item.id === id);
  if (!decision || advanceDecision(decision, event, at) === decision) {
   flash('Check the required fields and current decision status.');
   return;
  }
  if (apiToken && organisationId && decision.context) {
   try {
    const saved = await cultivaApi.appendDecisionEvent(apiToken, organisationId, id, event, at);
    if (event.kind === 'outcome') setMemoryEntries(await cultivaApi.listMemory(apiToken, organisationId));
    setDecisions(previous => previous.map(item => item.id === id ? saved : item));
   } catch (error) {
    flash(error instanceof Error ? error.message : 'Could not save decision update.');
    return;
   }
  } else {
   setDecisions(previous => previous.map(item => item.id === id ? advanceDecision(item, event, at) : item));
  }
  flash(event.kind === 'outcome' ? 'Simulated outcome added to Farm Memory.' : 'Simulated decision record updated.');
 };
 return <div className="app-shell">
  <aside className={`sidebar ${mobile?'open':''}`}><div className="brand"><div className="brand-mark"><Sprout size={21}/><span/></div><div><b>Cultiva<span>IQ</span></b><small>FARM INTELLIGENCE</small></div><button className="mobile-close" onClick={()=>setMobile(false)}><X size={17}/></button></div><div className="api-account"><strong>Personal workspace</strong>
  <label>API token<input type="password" autoComplete="off" value={apiForm.password && !apiToken ? apiForm.password : apiToken ? 'Connected' : ''} placeholder="Paste API token" onChange={event=>{const token=event.target.value;setApiForm({...apiForm,password:token});}} /></label>
  {!apiToken ? <div className="api-auth-fields"><label>Email<input type="email" autoComplete="username" value={apiForm.email} onChange={event=>setApiForm({...apiForm,email:event.target.value})}/></label><label>Organisation name for new account<input value={apiForm.organisation} onChange={event=>setApiForm({...apiForm,organisation:event.target.value})}/></label><button className="button secondary small" onClick={async()=>{try{const base=import.meta.env.VITE_API_BASE_URL?.replace(/\/$/,'');const response=await fetch(`${base}/api/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:apiForm.email,password:apiForm.password})});if(!response.ok)throw new Error('Sign in failed. Check your details.');const data=await response.json();setApiToken(data.access_token);sessionStorage.setItem('ciq_api_token',data.access_token);setApiForm({...apiForm,password:''});}catch(error){setApiStatus(error instanceof Error?error.message:'Sign in failed.');}}}>Sign in</button><button className="button secondary small" onClick={async()=>{try{const base=import.meta.env.VITE_API_BASE_URL?.replace(/\/$/,'');const response=await fetch(`${base}/api/register`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:apiForm.email,password:apiForm.password,organisation:apiForm.organisation})});if(!response.ok)throw new Error('Registration failed. Use a valid email, 12+ character password and organisation name.');const data=await response.json();setApiToken(data.access_token);sessionStorage.setItem('ciq_api_token',data.access_token);setApiForm({...apiForm,password:''});}catch(error){setApiStatus(error instanceof Error?error.message:'Registration failed.');}}}>Create account</button></div> : <><label>Organisation<select value={organisationId} onChange={event=>{setOrganisationId(event.target.value);setDevices([]);setCropProfiles([]);sessionStorage.setItem('ciq_organisation',event.target.value);Promise.all([
cultivaApi.listPassports(apiToken,event.target.value), cultivaApi.listMemory(apiToken,event.target.value),
cultivaApi.listReadings(apiToken,event.target.value), cultivaApi.listInvestigations(apiToken,event.target.value), cultivaApi.listDevices(apiToken,event.target.value), cultivaApi.listCropProfiles(apiToken,event.target.value),
]).then(([records,memory,samples,investigations,registeredDevices,profiles])=>{
setDecisions(previous=>[...records,...previous.filter(item=>!item.context)]);setMemoryEntries(memory);
setReadings(mapReadings(samples));setCases(mapCases(investigations));setDevices(registeredDevices);setCropProfiles(profiles);setSelected(investigations[0]?.id||'');setSyncError('');
}).catch(error=>setApiStatus(error.message));}}>{organisations.map(item=><option value={item.id} key={item.id}>{item.name} · {item.role}</option>)}</select></label><button className="button secondary small" onClick={async()=>{try{await fetch(`${import.meta.env.VITE_API_BASE_URL?.replace(/\/$/,'')}/api/logout`,{method:'POST',headers:{Authorization:`Bearer ${apiToken}`}});}finally{sessionStorage.removeItem('ciq_api_token');sessionStorage.removeItem('ciq_organisation');setApiToken('');setOrganisationId('');setMemoryEntries(undefined);setDevices([]);setCropProfiles([]);setApiStatus('Signed out');}}}>Sign out</button></>}
  <small role="status">{apiStatus || (apiToken ? 'Server stored DecisionPassports' : 'Demo mode · sign in to sync DecisionPassports')}</small></div>
  <div className="farm-select"><div className="farm-avatar">CR</div><div><strong>CultivaIQ Research Farm</strong><small>DEMONSTRATION ENVIRONMENT</small></div><ChevronDown size={15}/></div><div className="nav-list">{nav.map(g=><section key={g.group}><p className="nav-label">{g.group}</p>{g.items.map(item=>{const Icon=iconFor[item];return <button key={item} className={`nav-item ${page===item?'active':''}`} onClick={()=>{setPage(item);setMobile(false)}}><Icon size={17}/><span>{item}</span>{item==='RootTrace'&&<em>{cases.length}</em>}</button>})}</section>)}</div><div className="sidebar-bottom"><div className="connection"><span className="pulse"/><div><b>Demo environment</b><small>Simulated farm data</small></div><CircleHelp size={15}/></div><button className="user-profile"><div className="user-avatar">NN</div><div><b>Nikeel Naidoo</b><small>Farm owner</small></div><MoreHorizontal size={18}/></button></div></aside>
  {mobile&&<div className="scrim" onClick={()=>setMobile(false)}/>}
  <main className="main"><header className="topbar"><button className="menu-btn" onClick={()=>setMobile(true)}><Menu size={19}/></button><div className="crumb">CultivaIQ <span>/</span> {page==='RootTrace'?'RootTrace Investigations':page}</div><div className="top-actions"><div className="live-pill"><span/> DEMO MODE</div><button className="icon-button" onClick={()=>flash('No new alerts')}><Bell size={18}/><i/></button><div className="top-date">MON, 23 NOV 2026</div></div></header><div className="content">
   <div className="page-heading"><div><div className="eyebrow">MONDAY, 23 NOVEMBER 2026 <span>·</span> CULTIVAIQ RESEARCH FARM</div><h1>{headingFor(page)}</h1><p>{subheadingFor(page)}</p></div><div className="heading-actions"><button className="button secondary" onClick={()=>setModal('scenario')}><Activity size={16}/> Run a scenario</button><button className="button primary" onClick={simulate}><Activity size={16}/> Refresh demo data</button></div></div>
   {page==='Command Centre'&&<>{syncError&&<div className="note-box" role="alert">{syncError}</div>}<CommandCentre readings={readings} cases={cases} decisions={decisions} onSelect={id=>{setSelected(id);setPage('RootTrace')}} onDecision={()=>setPage('DecisionPassport')} onScenario={()=>setModal('scenario')} /></>}
   {page==='AI Farm Manager'&&<FarmBrainChat readings={readings} cases={cases} token={apiToken} organisationId={organisationId}/>}
   {page==='RootTrace'&&<RootTrace cases={cases} activeCase={activeCase} decisions={decisions} onSelect={setSelected} onNew={()=>setModal('decision')}/>}
   {page==='FutureSight'&&<FutureSight activeCase={activeCase} onDecision={()=>setModal('decision')} selectedScenario={futureScenario}/>}
   {page==='Weather & Climate'&&<WeatherClimate token={apiToken} organisationId={organisationId}/>}
   {page==='Live Sensors'&&<>{syncError&&<div className="note-box" role="alert">{syncError}</div>}<Sensors readings={readings} devices={devices} onRefresh={()=>void simulate()}/></>}
   {page==='Device Management'&&<DeviceManagement devices={devices} connected={Boolean(apiToken&&organisationId)} onRegister={addDevice}/>}
   {page==='DecisionPassport'&&<Passports decisions={decisions} onEvent={recordEvent}/>}
   {page==='Farm Digital Twin'&&<Twin readings={readings} onSelect={id=>{setSelected(id);setPage('RootTrace')}}/>}
  {page==='FarmDNA'&&<CropProfiles profiles={cropProfiles} connected={Boolean(apiToken&&organisationId)} onCreate={addCropProfile} onReview={reviewCropProfile} onVerify={verifyCropReviewer} onUpload={uploadCropEvidence} onDownload={downloadCropEvidence} onDelete={deleteCropEvidence}/>}
   {(page==='FarmShield'||page==='FarmFinance')&&<Coming page={page}/>}
   {page==='Farm Memory'&&<FarmMemory decisions={decisions} serverEntries={apiToken && organisationId ? memoryEntries : undefined} loading={memoryLoading} error={memoryError} onSearch={apiToken && organisationId ? setMemoryQuery : undefined}/>}
   {page==='Team Management'&&<TeamManagement connected={Boolean(apiToken&&organisationId)} role={(organisations.find(item=>item.id===organisationId)?.role||'member') as OrganisationRole} members={organisationMembers} error={teamError} onAdd={addTeamMember} onRole={changeTeamRole}/>}
   {page==='About CultivaIQ'&&<About/>}
   <footer><span>© 2026 Nikeel Naidoo · CultivaIQ</span><span>Simulation data is illustrative and is not agronomic advice.</span><button onClick={()=>setPage('About CultivaIQ')}>About CultivaIQ <ArrowRight size={13}/></button></footer>
  </div></main>
  {modal&&<Modal type={modal} activeCase={activeCase} onClose={()=>setModal(null)} onDecision={createDecision} onRunScenario={s=>void runIncident(s)}/ >}{notice&&<div className="toast" role="status"><Check size={16}/>{notice}</div>}
 </div>
}
function mapReadings(records: ReadingRecord[]): Reading[] {
 const latest = new Map<string, Reading>();
 for (const record of [...records].reverse()) {
  const status = record.quality === 'suspect' ? 'Watch' : record.temperature >= 30 && record.moisture < 40 ? 'Critical' : record.humidity >= 82 ? 'Watch' : 'Stable';
  latest.set(record.zone, {zone:record.zone,temp:record.temperature,humidity:record.humidity,moisture:record.moisture,ec:record.ec,status,observedAt:record.observed_at,quality:record.quality});
 }
 return [...latest.values()];
}
function mapCases(records: InvestigationRecord[]): CaseItem[] {
 return records.map(({id,title,zone,severity,status,evidence,hypothesis,confidence})=>({id,title,zone,severity,status,evidence,hypothesis,confidence}));
}
function headingFor(p:Page){return p==='RootTrace'?'RootTrace Investigations':p==='FutureSight'?'FutureSight Simulator':p==='FarmFinance'?'FarmFinance':p==='Farm Digital Twin'?'Farm Digital Twin':p==='FarmDNA'?'FarmDNA':p==='FarmShield'?'FarmShield Risk Centre':p==='Farm Memory'?'Farm Memory':p==='Live Sensors'?'Live Sensor Monitoring':p==='DecisionPassport'?'DecisionPassport Explorer':p}
function subheadingFor(p:Page){const m:Record<Page,string>={'Command Centre':'See what needs attention across your farm today.','AI Farm Manager':'Ask questions by typing or voice; FarmBrain explains evidence and practical verification steps.','RootTrace':'Investigate signals with evidence, competing explanations and farmer checks.','FutureSight':'Compare possible actions and the assumptions behind each scenario.','Weather & Climate':'Review NASA POWER historical daily agroclimate estimates for a location you choose. This is not a forecast.','Live Sensors':'Review simulated sensor health, readings and recent trends.','Device Management':'Register simulated devices or prepare a hardware connection. Physical data ingestion is not active yet.','DecisionPassport':'Review recommendations, approvals and recorded outcomes.','Farm Digital Twin':'Explore zones, simulated devices and active investigations.','FarmDNA':'Record tomato variety, stage, greenhouse context and cited threshold drafts. Nothing activates until qualified review.','FarmShield':'Prepare for operational and climate risks with clear response plans.','FarmFinance':'Illustrative cost and exposure views, pending real farm data.','Farm Memory':'A record of observed conditions, decisions and outcomes.','Team Management':'Assign scoped organisation roles to existing CultivaIQ accounts.','About CultivaIQ':'See the future. Protect the harvest.'};return m[p]}
function FarmBrainChat({readings,cases,token,organisationId}:{readings:Reading[];cases:CaseItem[];token:string;organisationId:string}){
 type Message={id:string;role:'user'|'assistant';text:string;reply?:FarmBrainReply};
 const [messages,setMessages]=useState<Message[]>([{id:'welcome',role:'assistant',text:'I’m FarmBrain. Ask what a reading may indicate, what evidence is missing or what to verify next. I’ll distinguish possibilities from confirmed findings.'}]);
 const [question,setQuestion]=useState('');const [busy,setBusy]=useState(false);const [notice,setNotice]=useState('');const [listening,setListening]=useState(false);
 const ask=async(event:FormEvent)=>{event.preventDefault();const prompt=question.trim();if(prompt.length<2||busy)return;setQuestion('');setNotice('');setMessages(previous=>[...previous,{id:crypto.randomUUID(),role:'user',text:prompt}]);setBusy(true);
  let reply:FarmBrainReply;
  try{reply=token&&organisationId?await cultivaApi.askFarmBrain(token,organisationId,prompt):answerFarmBrainLocally(prompt,readings,cases);}
  catch{reply=answerFarmBrainLocally(prompt,readings,cases);setNotice('The configured FarmBrain service was unavailable; answered with local rules.');}
  setMessages(previous=>[...previous,{id:crypto.randomUUID(),role:'assistant',text:reply.answer,reply}]);setBusy(false);
 };
 const startVoice=()=>{
  const browser=window as Window&{SpeechRecognition?:new()=>any;webkitSpeechRecognition?:new()=>any};const Recognition=browser.SpeechRecognition||browser.webkitSpeechRecognition;
  if(!Recognition){setNotice('Voice input is not available in this browser. You can type your question.');return;}
  const recognition=new Recognition();recognition.lang='en-ZA';recognition.interimResults=false;recognition.maxAlternatives=1;recognition.onresult=(event:any)=>setQuestion(event.results?.[0]?.[0]?.transcript||'');recognition.onerror=()=>setNotice('Voice input failed. You can type your question instead.');recognition.onend=()=>setListening(false);recognition.start();setListening(true);setNotice('Voice transcription uses your browser speech service when supported. Avoid dictating private farm or customer details.');
 };
 const speak=(text:string)=>{if(!('speechSynthesis'in window)){setNotice('Speech playback is not available in this browser.');return;}window.speechSynthesis.cancel();window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));};
 return <div className="farmbrain-workspace"><section className="panel farmbrain-status"><div className="farmbrain-status-icon"><MessageCircle size={21}/></div><div><b>FarmBrain · evidence-led assistant</b><p>{token&&organisationId?'Organisation mode · asks the API using recent organisation readings.':'Demo mode · deterministic local rules; no external AI provider connected.'}</p></div><span className="tag demo">HUMAN DECIDES</span></section>
 <section className="panel farmbrain-chat"><div className="farmbrain-transcript" aria-live="polite">{messages.map(message=><article key={message.id} className={`farmbrain-message ${message.role}`}><div className="farmbrain-message-head"><b>{message.role==='assistant'?'FarmBrain':'You'}</b>{message.role==='assistant'&&<button className="text-button" onClick={()=>speak(message.text)} aria-label="Read answer aloud"><Volume2 size={15}/>Listen</button>}</div><p>{message.text}</p>{message.reply&&<><small className="farmbrain-mode">{message.reply.mode==='rules+language-model'?`Rules plus language model · ${message.reply.model}`:'Deterministic rules · no language model'}</small>{message.reply.evidence.length>0&&<div className="farmbrain-evidence"><b>Evidence used</b><ul>{message.reply.evidence.map((item,index)=><li key={index}>{item}</li>)}</ul></div>}<div className="farmbrain-next"><b>Possible verification steps</b><ul>{message.reply.actions.map((item,index)=><li key={index}>{item}</li>)}</ul></div><small className="farmbrain-uncertainty">{message.reply.uncertainty}</small>{message.reply.provider_disclosure&&<small className="farmbrain-disclosure">{message.reply.provider_disclosure}</small>}</>}</article>)}{busy&&<div className="farmbrain-thinking" role="status">FarmBrain is checking available evidence…</div>}</div>
 {notice&&<div className="note-box" role="status">{notice}</div>}
 <form className="farmbrain-input" onSubmit={ask}><label htmlFor="farmbrain-question">Your question</label><textarea id="farmbrain-question" required minLength={2} maxLength={1000} rows={3} value={question} onChange={event=>setQuestion(event.target.value)} placeholder="What could explain the high temperature in GH-01 North?"/><div><button type="button" className="button secondary" onClick={startVoice} disabled={busy}><Mic size={16}/>{listening?'Listening…':'Ask by voice'}</button><button type="submit" className="button primary" disabled={busy||question.trim().length<2}><Send size={15}/>{busy?'Thinking…':'Ask FarmBrain'}</button></div></form>
 <div className="farmbrain-boundary"><Shield size={16}/><span>FarmBrain cannot control equipment, prescribe chemical treatment or confirm disease. It uses only current readings and generic checks; demo readings are simulated. A language model is used only if the API operator configures one, and then the question plus a small reading summary are sent to that provider.</span></div>
 </section></div>
}
function Metric({label,value,unit,detail,icon:Icon,tone='green',change}:{label:string;value:string;unit?:string;detail:string;icon:any;tone?:string;change?:string}){return <div className="metric-card"><div className="metric-top"><span>{label}</span><span className={`metric-icon ${tone}`}><Icon size={17}/></span></div><div className="metric-value">{value}<small>{unit}</small></div><div className="metric-bottom"><span>{detail}</span>{change&&<em>{change}</em>}</div></div>}
function CommandCentre({readings,cases,decisions,onSelect,onDecision,onScenario}:{readings:Reading[];cases:CaseItem[];decisions:Decision[];onSelect:(id:string)=>void;onDecision:()=>void;onScenario:()=>void}){
 return <><div className="briefing"><div className="brief-icon"><Leaf size={19}/></div><div className="brief-copy"><div><strong>FarmBrain daily briefing</strong><span className="tag demo">SIMULATED</span></div><p>{cases.length?`${cases.length} RootTrace case${cases.length===1?'':'s'} are in the demo queue. Check the evidence and confirm sensor readings before taking action.`:'No RootTrace cases are currently stored for this demo workspace.'}</p><small>Based on {readings.length} simulated zone readings · Demo context · No external AI provider connected</small></div><button onClick={()=>onSelect(cases[0]?.id||'')}>Review investigation <ArrowRight size={15}/></button></div>
  <div className="metrics-grid"><Metric label="SIMULATED ZONES" value={String(readings.length)} detail="Current demo readings" icon={Sprout}/><Metric label="OPEN INVESTIGATIONS" value={String(cases.length)} detail="RootTrace demo queue" icon={Microscope} tone="gold"/><Metric label="HIGH SEVERITY" value={String(cases.filter(item=>item.severity==='High').length)} detail="Unconfirmed demo assessments" icon={AlertTriangle} tone="amber"/><Metric label="ORDER EXPOSURE" value="—" detail="No verified order data linked" icon={ArrowDownRight} tone="amber"/></div>
  <div className="dashboard-grid"><section className="panel trend-panel"><div className="panel-header"><div><h2>Environmental trend</h2><p>GH-01 North · simulated measurements</p></div><button className="select-small">Last 12 hours <ChevronDown size={13}/></button></div><div className="chart-legend"><span><i className="dot temp"/> Temperature °C</span><span><i className="dot moisture"/> Moisture %</span></div><div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series} margin={{top:7,right:7,left:-22,bottom:0}}><defs><linearGradient id="temp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#de9d52" stopOpacity={.20}/><stop offset="100%" stopColor="#de9d52" stopOpacity={0}/></linearGradient><linearGradient id="moist" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#3b9a70" stopOpacity={.18}/><stop offset="100%" stopColor="#3b9a70" stopOpacity={0}/></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e9eee9"/><XAxis dataKey="time" tickLine={false} axisLine={false} tick={{fontSize:10,fill:'#8b978e'}}/><YAxis yAxisId="left" tickLine={false} axisLine={false} tick={{fontSize:10,fill:'#8b978e'}}/><YAxis yAxisId="right" orientation="right" hide/><Tooltip contentStyle={{border:'1px solid #e7ece7',borderRadius:10,fontSize:12}}/><Area yAxisId="left" type="monotone" dataKey="temp" name="Temperature °C" stroke="#d4974b" strokeWidth={2.5} fill="url(#temp)"/><Area yAxisId="right" type="monotone" dataKey="moisture" name="Moisture %" stroke="#318762" strokeWidth={2.5} fill="url(#moist)"/></AreaChart></ResponsiveContainer></div><div className="chart-note"><span><i/> Trend is a fixed illustrative series</span><button onClick={onScenario}>Explore scenarios <ArrowRight size={13}/></button></div></section>
   <section className="panel investigations"><div className="panel-header"><div><h2>Active investigations <span className="count">{cases.length}</span></h2><p>RootTrace · evidence-led review</p></div><button className="text-button" onClick={()=>onSelect(cases[0]?.id||'')}>View all <ArrowRight size={14}/></button></div><div className="case-list">{cases.slice(0,3).map(c=><button className="case-row" key={c.id} onClick={()=>onSelect(c.id)}><span className={`severity ${c.severity.toLowerCase()}`}><AlertTriangle size={16}/></span><span className="case-main"><strong>{c.title}</strong><small>{c.zone} <b>·</b> {c.status}</small></span><span className="confidence">{c.confidence}%<small>confidence</small></span><ArrowRight size={15} className="case-arrow"/></button>)}{cases.length===0&&<Empty text="No open investigation cases."/>}</div><button className="panel-link" onClick={()=>onSelect(cases[0]?.id||'')}>Open RootTrace <ArrowRight size={14}/></button></section>
   <section className="panel zones-panel"><div className="panel-header"><div><h2>Greenhouse zones</h2><p>4 tracked · demo environment</p></div><button className="text-button">View map <ArrowRight size={14}/></button></div><div className="zone-table"><div className="zone-head"><span>ZONE</span><span>TEMP</span><span>MOISTURE</span><span>STATUS</span></div>{readings.map((r,i)=><div className="zone-row" key={r.zone}><div className="zone-name"><span className={`zone-square sq${i+1}`}><Sprout size={13}/></span><b>{r.zone}</b></div><span>{r.temp.toFixed(1)}°</span><span>{r.moisture}%</span><span><i className={`status-dot ${r.status.toLowerCase()}`}/>{r.status}</span></div>)}</div></section>
   <section className="panel decisions-panel"><div className="panel-header"><div><h2>Decisions awaiting you</h2><p>Farmer approval required before action</p></div><button className="text-button" onClick={onDecision}>History <ArrowRight size={14}/></button></div><div className="decision-preview">{decisions.filter(d=>d.status==='Pending approval').slice(0,2).map(d=><div className="decision-row" key={d.id}><span className="decision-icon"><ShieldCheck size={16}/></span><div><strong>{d.action}</strong><small>{d.caseTitle} · {d.id}</small></div><span className="pending-label">Review</span></div>)}{decisions.every(d=>d.status!=='Pending approval')&&<Empty text="No pending decisions."/>}</div><button className="panel-link" onClick={onDecision}>Review DecisionPassport <ArrowRight size={14}/></button></section>
  </div></>;
}
function RootTrace({cases,activeCase,decisions,onSelect,onNew}:{cases:CaseItem[];activeCase?:CaseItem;decisions:Decision[];onSelect:(id:string)=>void;onNew:()=>void}){const [tab,setTab]=useState('Evidence');return <div className="investigation-layout"><section className="panel case-sidebar"><div className="panel-header"><div><h2>Investigation queue</h2><p>{cases.length} open cases</p></div><button className="small-add" onClick={onNew}><Plus size={15}/></button></div>{cases.map(c=><button key={c.id} onClick={()=>onSelect(c.id)} className={`queue-case ${activeCase?.id===c.id?'selected':''}`}><div className="queue-top"><span className={`severity ${c.severity.toLowerCase()}`}><AlertTriangle size={15}/></span><span>{c.id}</span><i className={`status-dot ${c.severity.toLowerCase()}`}/></div><b>{c.title}</b><small>{c.zone} · {c.status}</small></button>)}{cases.length===0&&<Empty text="No investigations yet."/>}<button className="queue-create" onClick={onNew}><Plus size={15}/> Create a Decision Passport</button></section>{activeCase?<section className="panel case-detail"><div className="detail-head"><div><div className="eyebrow">INVESTIGATION {activeCase.id} <span>·</span> {activeCase.zone}</div><h2>{activeCase.title}</h2><p>{activeCase.status.startsWith('Scenario')?'Hypothetical scenario · simulation only':'Opened today at 10:42 · Demo evidence'}</p></div><span className="tag amber">{activeCase.status.toUpperCase()}</span></div><div className="detail-tabs">{['Evidence','Timeline','Consequences'].map(t=><button className={tab===t?'chosen':''} onClick={()=>setTab(t)} key={t}>{t}</button>)}</div>{tab==='Evidence'?<><div className="evidence-grid"><div><h3>{activeCase.status.startsWith('Scenario')?'Scenario assumptions':'Observed evidence'}</h3>{activeCase.evidence.map((e,i)=><div className="evidence-item" key={e}><span className="evidence-check"><Check size={13}/></span><div><b>{e}</b><small>{activeCase.status.startsWith('Scenario')?'Simulation assumption · not observed evidence':i===2?'Device event log · simulated':'Virtual sensor · timestamped demo record'}</small></div></div>)}</div><div className="hypothesis-card"><div className="hypothesis-title"><Microscope size={16}/> ROOTTRACE HYPOTHESIS</div><p>{activeCase.hypothesis}</p><div className="confidence-meter"><div><span>Evidence alignment</span><b>{activeCase.confidence}%</b></div><div className="meter"><i style={{width:`${activeCase.confidence}%`}}/></div><small>Unconfirmed assessment · requires farmer verification</small></div></div></div><div className="question-callout"><div><strong>Targeted inspection requested</strong><p>Check the substrate by hand and compare the affected plants with a nearby zone. Confirm the sensor reading before adjusting irrigation.</p></div><span className="tag neutral">FARMER TASK</span></div><div className="competing"><h3>Other plausible causes</h3><div className="cause-chips"><span>Sensor drift <small>Needs calibration check</small></span><span>Local irrigation issue <small>Flow log not conclusive</small></span><span>Root health <small>Requires plant inspection</small></span></div></div></>:tab==='Timeline'?<div className="timeline">{activeCase.status.startsWith('Scenario')?<TimelineItem time="Simulation" title="Hypothetical incident selected" text="Scenario inputs are assumptions and are not observed farm events."/>:<><TimelineItem time="10:42" title="Signal observed" text="Warm temperature and low substrate moisture readings in the demonstration stream."/><TimelineItem time="10:44" title="RootTrace opened case" text="System gathered nearby environmental readings and checked demo flow events."/></>}<TimelineItem time="Pending" title="Farmer inspection" text="Confirm substrate and inspect plants before intervention."/>{decisions.filter(d => d.context?.caseId === activeCase.id).flatMap(d => [
 [d.createdAt, 'Recommendation recorded', d.action],
 ...(d.approval ? [[d.approval.at, d.approval.status, d.action]] : []),
 ...(d.inspection ? [[d.inspection.at, 'Inspection recorded', d.inspection.notes]] : []),
 ...(d.outcome ? [[d.outcome.at, d.outcome.assessment, d.outcome.evidence]] : []),
].map(([at, title, detail], index) => ({ key: `${d.id}-${index}`, at, title, detail })))
.sort((left, right) => left.at.localeCompare(right.at))
.map(item => <TimelineItem key={item.key} time={decisionDate(item.at)} title={item.title} text={item.detail}/>)}</div>:<Chain caseItem={activeCase}/>}<div className="detail-actions"><span><ShieldCheck size={15}/> FarmGuardian: verify manually before intervention</span><button className="button primary" onClick={onNew}>Create recommendation <ArrowRight size={15}/></button></div></section>:<section className="panel empty-panel"><Empty text="Select an investigation to review evidence."/></section>}</div>}
function TimelineItem({time,title,text}:{time:string;title:string;text:string}){return <div className="timeline-item"><div className="timeline-time">{time}</div><div className="timeline-point"/><div><strong>{title}</strong><p>{text}</p></div></div>}
function Chain({caseItem}:{caseItem:CaseItem}){return <div className="chain-wrap"><h3>Possible consequence chain</h3><p className="muted">Potential links are shown as hypotheses. No crop or revenue impact is calculated from these demo readings.</p><div className="chain-list">{chainReaction(caseItem).map((c,i)=><div className="chain-row" key={c.step}><div className={`chain-node ${c.kind}`}>{i+1}</div><div className="chain-text"><b>{c.step}</b><span>{c.detail}</span></div><span className="chain-impact">{c.impact}</span>{i<3&&<div className="chain-line"/>}</div>)}</div></div>}
function FutureSight({activeCase,onDecision,selectedScenario}:{activeCase?:CaseItem;onDecision:()=>void;selectedScenario:string}){const [selected,setSelected]=useState('Inspect & verify');const scenarios=compareScenarios(420);return <div className="future-layout"><section className="panel future-intro"><div><span className="future-symbol"><Activity size={20}/></span><div><h2>Compare possible futures</h2><p>Scenario results are qualitative illustrations; validated crop response models are not connected.</p></div></div><span className="tag demo">SIMULATION ONLY</span></section><div className="future-context"><b>Scenario context</b><span>{selectedScenario?`${selectedScenario} · CultivaIQ Research Farm · simulated`:(activeCase?`${activeCase.title} · ${activeCase.zone}`:'CultivaIQ Research Farm · general scenario')}</span><button onClick={()=>onDecision()}>Create recommendation <ArrowRight size={14}/></button></div><div className="scenario-cards">{scenarios.map((s,i)=><button className={`scenario-card ${selected===s.name?'picked':''}`} onClick={()=>setSelected(s.name)} key={s.name}><div className="scenario-top"><span className={`scenario-icon sc${i}`}><i>{i===0?<X size={17}/>:i===1?<Microscope size={17}/>:<Droplets size={17}/>}</i></span><span className="radio-dot"/></div><h3>{s.name}</h3><div className="scenario-cost"><small>Illustrative cost</small><b>{s.cost?'R '+s.cost:'Not estimated'}</b></div><div className="scenario-prop"><small>Water use</small><b>{s.water}</b></div><div className="scenario-prop"><small>Risk outlook</small><b>{s.risk}</b></div><div className="scenario-basis">{s.basis}</div></button>)}</div><section className="panel assumptions"><h3>Assumptions and limits</h3><div className="assumption-grid"><div><Check size={15}/><span>Uses current demo readings as context only.</span></div><div><AlertTriangle size={15}/><span>Does not forecast yield, crop recovery or financial exposure.</span></div><div><ShieldCheck size={15}/><span>Equipment commands are not connected; approvals are required in the workflow.</span></div></div></section></div>}
function Sensors({readings,devices,onRefresh}:{readings:Reading[];devices:DeviceRecord[];onRefresh:()=>void}){
 const checkedAt=Date.now();
 const rows=readings.map(reading=>({reading,freshness:sensorFreshness(reading,checkedAt)}));
 const fresh=rows.filter(row=>row.freshness==='fresh').length;
 const stale=rows.filter(row=>row.freshness==='stale').length;
 const unknown=rows.length-fresh-stale;
 return <><div className="metrics-grid sensor-metrics"><Metric label="REGISTERED DEVICES" value={String(devices.length)} detail="Inventory records · not connection status" icon={Cpu}/><Metric label="FRESH READING ZONES" value={`${fresh}/${rows.length}`} detail="Freshness window: 15 minutes" icon={Activity}/><Metric label="STALE READING ZONES" value={String(stale)} detail="Older than 15 minutes" icon={AlertTriangle} tone="gold"/><Metric label="UNKNOWN QUALITY" value={String(unknown)} detail="Missing timestamp or suspect data" icon={Waves}/></div><section className="panel sensor-table-panel"><div className="panel-header"><div><h2>Simulated zone readings</h2><p>Freshness is calculated from each reading timestamp; it does not indicate device connectivity.</p></div><button className="button secondary small" onClick={onRefresh}><Activity size={15}/> Refresh simulation</button></div><div className="device-table"><div className="device-head"><span>VIRTUAL SENSOR / ZONE</span><span>TYPE</span><span>READING</span><span>LAST UPDATE</span><span>FRESHNESS</span></div>{rows.map(({reading:r,freshness},i)=><div className="device-row" key={r.zone}><div><b><span className="online-dot"/> V-SNS-{String(i+1).padStart(3,'0')}</b><small>{r.zone}</small></div><span>Simulated climate</span><span>{r.temp.toFixed(1)}°C <b>·</b> {r.moisture}%</span><span>{r.observedAt?new Date(r.observedAt).toLocaleTimeString(): 'Timestamp missing'}</span><span><i className={`status-dot ${freshness==='fresh'?r.status.toLowerCase():freshness==='stale'?'critical':'watch'}`}/>{freshness}</span></div>)}</div>{rows.length===0&&<Empty text="No sensor readings available. Refresh the simulation to create readings."/>}</section><div className="note-box"><CircleHelp size={17}/><span><b>Data source:</b> simulated values. Freshness uses the browser clock and a 15-minute age limit. Missing, future, malformed or suspect timestamps are reported as unknown quality. No physical devices, MQTT broker, external weather feed or agricultural database is connected.</span></div></>}

function Passports({ decisions, onEvent }: {
 decisions: Decision[];
 onEvent: (id: string, event: DecisionEvent) => void;
}) {
 const [query, setQuery] = useState('');
 const visible = decisions.filter(d => [d.id, d.caseTitle, d.action, d.status, d.outcome?.assessment]
  .join(' ').toLowerCase().includes(query.trim().toLowerCase()));
 return <section className="panel passport-panel">
  <div className="panel-header"><div><h2>Decision record</h2><p>Simulated records · local browser storage</p></div></div>
  <div className="decision-follow-up"><label>Search Decision Passports<input type="search" value={query} onChange={event => setQuery(event.target.value)}/></label></div>
  {visible.map(d => <article className="passport-card" key={d.id}>
   <div className="passport-id"><span><ShieldCheck size={18}/></span><div><b>{d.id}</b><small>{decisionDate(d.createdAt)} · CultivaIQ Research Farm</small></div><span className="status-pill">{d.status}</span></div>
   <div className="passport-body">
    <div><small>ORIGINAL SIGNAL</small><b>{d.caseTitle}</b></div>
    <div><small>PROPOSED ACTION</small><b>{d.action}</b></div>
    <div><small>ESTIMATED COST</small><b>{d.costZar ? 'R ' + d.costZar : 'Not estimated'}</b></div>
    <div><small>OUTCOME</small><b>{d.outcome?.assessment ?? (d.status === 'Rejected' ? 'Closed' : 'Pending follow-up')}</b></div>
   </div>
   {d.context && <details className="decision-follow-up">
    <summary>Evidence and safety review</summary>
    <p>{d.context.zone} · {d.context.ruleset}</p>
    <ul>{d.context.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul>
    <p>{d.context.hypothesis}</p>
    <p>FarmGuardian permits manual inspection in the simulation. Physical equipment is disconnected.</p>
   </details>}
   <DecisionFollowUp decision={d} onEvent={onEvent}/>
   {d.status === 'Pending approval' && <div className="passport-foot"><div>
    <button className="button reject" onClick={() => onEvent(d.id, { kind: 'approval', status: 'Rejected' })}>Reject</button>
    <button className="button approve" onClick={() => onEvent(d.id, { kind: 'approval', status: 'Approved' })}><Check size={14}/> Approve demo task</button>
   </div></div>}
  </article>)}
  {!visible.length && <Empty text={decisions.length ? 'No records match your search.' : 'Decision Passports will appear here when a recommendation is recorded.'}/>}
 </section>;
}

function About() {
 return <section className="panel decision-follow-up">
  {ownership.trim().split('\n\n').slice(1, 5).map(paragraph => <p key={paragraph}>{paragraph}</p>)}
 </section>;
}
function Twin({readings,onSelect}:{readings:Reading[];onSelect:(id:string)=>void}){return <div className="twin-layout"><section className="panel twin-map-panel"><div className="panel-header"><div><h2>Research Farm · greenhouse map</h2><p>Zone status is based on simulated readings</p></div><span className="tag demo">DEMO FARM</span></div><div className="greenhouse-map">{readings.map((r,i)=><button className={`map-zone zone${i+1}`} key={r.zone} onClick={()=>onSelect(i===0?'RT-2041':'RT-2038')}><span className={`map-status ${r.status.toLowerCase()}`}/><Sprout size={21}/><b>{r.zone}</b><small>{r.temp.toFixed(1)}°C · {r.moisture}% moisture</small></button>)}<div className="map-aisle">SERVICE AISLE · SIMULATED</div></div><div className="map-legend"><span><i className="status-dot stable"/> Stable</span><span><i className="status-dot watch"/> Watch</span><span><i className="status-dot critical"/> Attention</span></div></section><section className="panel equipment-panel"><div className="panel-header"><div><h2>Equipment overview</h2><p>Virtual components</p></div></div>{[['Irrigation pump','Running · simulated',Droplets],['Ventilation fans','Online · simulated',Waves],['Sensor gateway','Connected · local',Cpu]].map(([n,s,I]:any)=><div className="equipment-row" key={n}><span><I size={16}/></span><div><b>{n}</b><small>{s}</small></div><i className="status-dot stable"/></div>)}<div className="note-box compact"><Shield size={16}/><span>Physical actuators are not connected. No commands can affect equipment.</span></div></section></div>}
function WeatherClimate({token,organisationId}:{token:string;organisationId:string}){
 const yesterday=new Date(Date.now()-86400000).toISOString().slice(0,10);
 const twoWeeksAgo=new Date(Date.now()-14*86400000).toISOString().slice(0,10);
 const [latitude,setLatitude]=useState('');const [longitude,setLongitude]=useState('');const [start,setStart]=useState(twoWeeksAgo);const [end,setEnd]=useState(yesterday);
 const [data,setData]=useState<NasaPowerClimate>();const [loading,setLoading]=useState(false);const [error,setError]=useState('');
 const submit=async(event:FormEvent)=>{event.preventDefault();setLoading(true);setError('');setData(undefined);try{const result=await cultivaApi.getNasaPowerDaily(token,organisationId,Number(latitude),Number(longitude),start,end);setData(result);}catch(err){setError(err instanceof Error?err.message:'Could not retrieve NASA POWER data.');}finally{setLoading(false);}};
 const connected=Boolean(token&&organisationId);
 return <div className="weather-workspace"><section className="panel weather-intro"><div><span className="weather-icon"><CloudSun size={21}/></span><div><h2>Historical agroclimate context</h2><p>NASA POWER Daily API · historical gridded estimates · not a forecast or greenhouse sensor feed.</p></div></div><span className="tag demo">LIVE DATA ON REQUEST</span></section><section className="panel weather-query"><form onSubmit={submit}><label>Latitude<input type="number" step="any" min="-90" max="90" required value={latitude} onChange={e=>setLatitude(e.target.value)} placeholder="e.g. -26.2041"/></label><label>Longitude<input type="number" step="any" min="-180" max="180" required value={longitude} onChange={e=>setLongitude(e.target.value)} placeholder="e.g. 28.0473"/></label><label>Start date (UTC)<input type="date" required value={start} onChange={e=>setStart(e.target.value)}/></label><label>End date (UTC)<input type="date" required value={end} onChange={e=>setEnd(e.target.value)}/></label><button className="button primary" type="submit" disabled={!connected||loading}>{loading?'Retrieving…':'Retrieve daily data'}</button></form>{!connected&&<div className="note-box" role="status">Sign in to a configured CultivaIQ API organisation to request weather data.</div>}{error&&<div className="note-box" role="alert">{error}</div>}<div className="weather-privacy"><Shield size={15}/><span>On request, the latitude, longitude and date range are sent to NASA POWER through the configured API. CultivaIQ does not save this query or response. Choose a location only if you are comfortable sharing its coordinates with NASA POWER.</span></div></section>{data&&<section className="panel weather-results"><div className="panel-header"><div><h2>{data.source}</h2><p>Grid point {data.location.latitude.toFixed(3)}, {data.location.longitude.toFixed(3)} · Time standard {data.time_standard} · Retrieved {new Date(data.retrieved_at).toLocaleString()}</p></div><span className="tag neutral">{data.records.length} DAILY RECORDS</span></div><div className="device-table weather-table"><div className="device-head"><span>DATE (UTC)</span><span>MEAN TEMP °C</span><span>MIN / MAX °C</span><span>PRECIPITATION MM/DAY</span><span>RELATIVE HUMIDITY %</span></div>{data.records.map(row=><div className="device-row" key={row.date}><b>{row.date}</b><span>{row.temperature_mean_c??'Unavailable'}</span><span>{row.temperature_min_c??'—'} / {row.temperature_max_c??'—'}</span><span>{row.precipitation_mm_day??'Unavailable'}</span><span>{row.relative_humidity_pct??'Unavailable'}</span></div>)}</div><p className="weather-attribution">Source: <a href={data.source_url} target="_blank" rel="noreferrer">NASA POWER Daily API documentation</a>. Daily parameters: T2M, T2M_MIN, T2M_MAX, PRECTOTCORR and RH2M. Missing/fill values are shown as unavailable. These location-scale estimates can differ from on-farm measurements.</p></section>}</div>
}
const profileThresholdKeys=['temperature_min_c','temperature_max_c','humidity_min_pct','humidity_max_pct','substrate_moisture_min_pct','substrate_moisture_max_pct','ec_min_ms_cm','ec_max_ms_cm'] as const;
const profileThresholdLabels:Record<typeof profileThresholdKeys[number],string>={temperature_min_c:'Temperature minimum (°C)',temperature_max_c:'Temperature maximum (°C)',humidity_min_pct:'Humidity minimum (%)',humidity_max_pct:'Humidity maximum (%)',substrate_moisture_min_pct:'Substrate moisture minimum (%)',substrate_moisture_max_pct:'Substrate moisture maximum (%)',ec_min_ms_cm:'EC minimum (mS/cm)',ec_max_ms_cm:'EC maximum (mS/cm)'};
function TeamManagement({connected,role,members,error,onAdd,onRole}:{connected:boolean;role:OrganisationRole;members:OrganisationMember[];error:string;onAdd:(email:string,role:Exclude<OrganisationRole,'owner'>)=>void;onRole:(accountId:string,role:OrganisationRole)=>void}){
 const [email,setEmail]=useState('');
 const [newRole,setNewRole]=useState<Exclude<OrganisationRole,'owner'>>('member');
 const canManage=role==='owner';
 if(!connected)return <section className="panel team-empty"><h2>Connect an organisation</h2><p>Sign in to manage organisation members and roles.</p></section>;
 return <div className="team-workspace"><section className="panel team-notice"><span className="tag amber">ROLE CONTROLS · DEVELOPMENT</span><p>Roles are enforced by the API. Owners can add an existing CultivaIQ account by email. The app does not send invitations yet; new users need an account before the owner can add them.</p></section>
  {error&&<div className="note-box" role="alert">{error}</div>}
  {canManage&&<section className="panel team-add"><div className="panel-header"><div><h2>Add an existing account</h2><p>Account must already be registered with CultivaIQ.</p></div></div><form className="team-form" onSubmit={event=>{event.preventDefault();onAdd(email,newRole);setEmail('');}}><label>Email address<input required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} placeholder="teammate@example.com"/></label><label>Organisation role<select value={newRole} onChange={e=>setNewRole(e.target.value as typeof newRole)}><option value="member">Member</option><option value="manager">Manager</option><option value="agronomist">Agronomist</option></select></label><button className="button primary" type="submit">Add member</button></form></section>}
  <section className="panel team-list"><div className="panel-header"><div><h2>Organisation members <span className="count">{members.length}</span></h2><p>Role access applies on every API request.</p></div></div>{members.length?members.map(member=><article className="team-member" key={member.account_id}><div className="team-avatar"><Users size={16}/></div><div className="team-member-copy"><b>{member.email}</b><small>Account {member.account_id.slice(0,8)}</small></div>{canManage?<select aria-label={`Role for ${member.email}`} value={member.role} onChange={e=>onRole(member.account_id,e.target.value as OrganisationRole)}><option value="owner">Owner</option><option value="manager">Manager</option><option value="agronomist">Agronomist</option><option value="member">Member</option></select>:<span className="tag neutral">{member.role.toUpperCase()}</span>}</article>):<Empty text="No members found for this organisation."/>}</section>
  <section className="panel role-guide"><h2>Role permissions</h2><dl><dt>Owner</dt><dd>Manage the organisation team, devices, crop profiles and approvals.</dd><dt>Manager</dt><dd>Manage devices and crop profile drafts; record source review events and approve DecisionPassports.</dd><dt>Agronomist</dt><dd>Manage crop profiles and source reviews; submit qualification claims and verify another agronomist’s claim.</dd><dt>Member</dt><dd>View organisation records and submit manual readings, investigations and proposed DecisionPassports. Cannot manage devices, crop profiles, team roles or approvals.</dd></dl><p>Role assignment is an organisation permission, not proof of accreditation. Credential checks are second-account attestations, not external accreditation. Crop rules remain inactive.</p></section>
 </div>
}
const cropReviewOptions: Array<{value:CropProfileReviewRecord['outcome'];label:string}> = [
 {value:'linked_reference',label:'Link as a reference only'},
 {value:'permission_claim_recorded',label:'Record permission claim · unverified'},
 {value:'not_cleared',label:'Not cleared for reuse'},
 {value:'unsuitable',label:'Not suitable for this crop context'},
];
function CropProfiles({profiles,connected,onCreate,onReview,onVerify,onUpload,onDownload,onDelete}:{profiles:CropProfileRecord[];connected:boolean;onCreate:(profile:Omit<CropProfileRecord,'id'|'created_at'|'actor_id'|'reviews'|'evidence_files'>)=>void;onReview:(profileId:string,review:{outcome:CropProfileReviewRecord['outcome'];notes:string;permission_evidence_reference:string;qualification_claim:string;qualification_evidence_reference:string;permission_evidence_file_id?:string|null;qualification_evidence_file_id?:string|null})=>void;onVerify:(profileId:string,reviewId:string,verification:{outcome:CropQualificationVerificationRecord['outcome'];evidence_reference:string;evidence_file_id?:string|null;notes:string})=>void;onUpload:(profileId:string,category:CropEvidenceRecord['category'],file:File)=>void;onDownload:(profileId:string,file:CropEvidenceRecord)=>void;onDelete:(profileId:string,file:CropEvidenceRecord)=>void}){
 const [form,setForm]=useState({variety:'',growth_stage:'',growing_environment:'',reviewer:'',status:'draft' as 'draft'|'review_requested',title:'',publisher:'',url:'',publication_date:'',licence:''});
 const [ranges,setRanges]=useState<Record<string,string>>({});
 const [reviewDrafts,setReviewDrafts]=useState<Record<string,{outcome:CropProfileReviewRecord['outcome'];notes:string;permission_evidence_reference:string;qualification_claim:string;qualification_evidence_reference:string;permission_evidence_file_id:string;qualification_evidence_file_id:string}>>({});
 const [verificationDrafts,setVerificationDrafts]=useState<Record<string,{outcome:CropQualificationVerificationRecord['outcome'];evidence_reference:string;evidence_file_id:string;notes:string}>>({});
 const submit=(event:FormEvent)=>{event.preventDefault();const thresholds=Object.fromEntries(profileThresholdKeys.map(key=>[key,ranges[key]?.trim()?Number(ranges[key]):null]));onCreate({crop:'tomato',variety:form.variety,growth_stage:form.growth_stage,growing_environment:form.growing_environment,thresholds,sources:[{title:form.title,publisher:form.publisher,url:form.url,publication_date:form.publication_date,licence:form.licence,retrieved_at:new Date().toISOString()}],reviewer:form.reviewer||'Not assigned',status:form.status});};
 return <div className="crop-profiles">
  <section className="panel crop-profile-notice"><span className="tag amber">UNREVIEWED · RULES DISABLED</span><p>Profiles and sources are farmer supplied. Account identity does not prove agronomy qualifications or permission rights. Permission evidence and qualifications are self-reported references. Another signed-in organisation account can record an internal credential check; this is not external accreditation. No review activates crop rules.</p></section>
  <section className="panel crop-profile-form"><div className="panel-header"><div><h2>Tomato crop profile</h2><p>Save source-cited context and optional threshold drafts for internal review.</p></div></div><form className="profile-form" onSubmit={submit}>
   <label>Variety<input required minLength={2} maxLength={120} value={form.variety} onChange={e=>setForm({...form,variety:e.target.value})} placeholder="Enter cultivar or unknown"/></label>
   <label>Growth stage<input required maxLength={120} value={form.growth_stage} onChange={e=>setForm({...form,growth_stage:e.target.value})} placeholder="e.g. vegetative, flowering"/></label>
   <label>Growing environment<input required maxLength={200} value={form.growing_environment} onChange={e=>setForm({...form,growing_environment:e.target.value})} placeholder="e.g. hydroponic greenhouse, substrate type"/></label>
   <label>Review owner (optional)<input maxLength={120} value={form.reviewer} onChange={e=>setForm({...form,reviewer:e.target.value})} placeholder="Person to follow up with; not verified"/></label>
   <fieldset className="profile-thresholds"><legend>Threshold draft · optional · inactive</legend>{profileThresholdKeys.map(key=><label key={key}>{profileThresholdLabels[key]}<input type="number" step="any" value={ranges[key]||''} onChange={e=>setRanges({...ranges,[key]:e.target.value})}/></label>)}</fieldset>
   <fieldset className="profile-source"><legend>Source provenance · required</legend><label>Reference title<input required maxLength={200} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label><label>Publisher / author<input required maxLength={150} value={form.publisher} onChange={e=>setForm({...form,publisher:e.target.value})}/></label><label>Source URL<input required type="url" placeholder="https://…" value={form.url} onChange={e=>setForm({...form,url:e.target.value})}/></label><label>Publication or update date<input required maxLength={40} value={form.publication_date} onChange={e=>setForm({...form,publication_date:e.target.value})}/></label><label>Licence / claimed use basis<input required maxLength={120} value={form.licence} onChange={e=>setForm({...form,licence:e.target.value})}/></label></fieldset>
   <label className="profile-review-state">Initial status<select value={form.status} onChange={e=>setForm({...form,status:e.target.value as 'draft'|'review_requested'})}><option value="draft">Draft · not reviewed</option><option value="review_requested">Follow-up requested · no notification sent</option></select></label><button className="button primary" type="submit">Save profile draft</button>
  </form></section>
  <section className="panel crop-profile-list"><div className="panel-header"><div><h2>Saved profile drafts <span className="count">{profiles.length}</span></h2><p>Organisation-scoped · threshold drafts remain inactive</p></div></div>
   {profiles.length?profiles.map(profile=>{const files=profile.evidence_files||[];const draft=reviewDrafts[profile.id]||{outcome:'linked_reference' as const,notes:'',permission_evidence_reference:'',qualification_claim:'',qualification_evidence_reference:'',permission_evidence_file_id:'',qualification_evidence_file_id:''};return <article className="profile-record" key={profile.id}>
    <div className="profile-record-head"><div><b>{profile.variety} · {profile.growth_stage}</b><small>Tomato · {profile.growing_environment}</small></div><span className="tag amber">{profile.reviews?.length?'SOURCE CHECK RECORDED':profile.status.replace('_',' ').toUpperCase()}</span></div>
    <p>Threshold values: {Object.values(profile.thresholds).filter(value=>value!==null).length ? Object.entries(profile.thresholds).filter(([,value])=>value!==null).map(([key,value])=>`${key.replaceAll('_',' ')} ${value}`).join(' · ') : 'None supplied'} · No rules use these values.</p>
    {profile.sources.map(source=><small className="profile-citation" key={source.url}><a href={source.url} target="_blank" rel="noreferrer">{source.title}</a> · {source.publisher} · {source.publication_date} · Claimed basis: {source.licence} · retrieved {new Date(source.retrieved_at).toLocaleDateString()}</small>)}
    <small>Follow-up contact: {profile.reviewer||'Not assigned'} · no notification sent.</small>
    <div className="profile-review-form"><h3>Private evidence documents</h3><p>PDF only, maximum 5 MiB. Access is limited to authorised organisation roles. Upload validation checks file markers and size; it does not scan for malware or verify the document’s claims.</p>{connected&&(['permission','qualification','verification'] as const).map(category=><label key={category}>Upload {category} evidence PDF<input aria-label={`Upload ${category} evidence for ${profile.variety}`} type="file" accept="application/pdf,.pdf" onChange={event=>{const file=event.target.files?.[0];if(file)onUpload(profile.id,category,file);event.currentTarget.value='';}}/></label>)}<div className="evidence-files">{files.length?files.map(file=><div className="evidence-file" key={file.id}><span><b>{file.original_filename}</b><small>{file.category} · {(file.size_bytes/1024).toFixed(0)} KiB · SHA-256 {file.sha256.slice(0,12)}…</small></span><button type="button" className="button secondary small" onClick={()=>onDownload(profile.id,file)}>Download</button>{connected&&<button type="button" className="button secondary small" onClick={()=>onDelete(profile.id,file)}>Delete if unlinked</button>}</div>):<small>No private evidence documents uploaded.</small>}</div></div>
    {profile.reviews?.map(review=>{const verification=verificationDrafts[review.id]||{outcome:'verified_by_org_member' as const,evidence_reference:'',notes:''};return <div key={review.id}>
     <div className="profile-review"><b>{cropReviewOptions.find(option=>option.value===review.outcome)?.label}</b><small>Recorded by {review.reviewer_email} · {new Date(review.created_at).toLocaleString()}</small><p>{review.notes}</p>{review.permission_evidence_reference&&<small>Private permission record reference: {review.permission_evidence_reference}</small>}{review.qualification_claim&&<small>Qualification claim: {review.qualification_claim}</small>}{review.qualification_evidence_reference&&<small>Private credential record reference: {review.qualification_evidence_reference}</small>}<small>Self-reported claims; evidence and qualifications are not verified by CultivaIQ.</small></div>
     {review.verifications?.map(check=><div className="profile-review verification-review" key={check.id}><b>{check.outcome==='verified_by_org_member'?'Credential evidence checked by another organisation account':'Credential claim not verified'}</b><small>Verifier: {check.verifier_email} · {new Date(check.created_at).toLocaleString()}</small>{check.evidence_reference&&<small>Private check reference: {check.evidence_reference}</small>}<p>{check.notes}</p><small>This records an internal second-person check, not external accreditation.</small></div>)}
     {connected&&review.qualification_claim&&!review.verifications?.some(check=>check.outcome==='verified_by_org_member')&&<div className="profile-review-form"><h3>Second-person qualification check</h3><label>Result<select value={verification.outcome} onChange={e=>setVerificationDrafts({...verificationDrafts,[review.id]:{...verification,outcome:e.target.value as CropQualificationVerificationRecord['outcome']}})}><option value="verified_by_org_member">Evidence checked · internal verification</option><option value="not_verified">Could not verify the claim</option></select></label>{verification.outcome==='verified_by_org_member'&&<><label>Private credential-check reference<input maxLength={240} value={verification.evidence_reference} onChange={e=>setVerificationDrafts({...verificationDrafts,[review.id]:{...verification,evidence_reference:e.target.value}})} placeholder="Private registrar check or stored credential record ID"/></label><label>Attached verification PDF<select value={verification.evidence_file_id} onChange={e=>setVerificationDrafts({...verificationDrafts,[review.id]:{...verification,evidence_file_id:e.target.value}})}><option value="">Choose an uploaded verification PDF</option>{files.filter(file=>file.category==='verification').map(file=><option key={file.id} value={file.id}>{file.original_filename}</option>)}</select></label></> }<label>Verification notes<textarea required minLength={10} maxLength={2000} value={verification.notes} onChange={e=>setVerificationDrafts({...verificationDrafts,[review.id]:{...verification,notes:e.target.value}})} placeholder="Describe how the credential evidence was checked."/></label><button className="button secondary" disabled={verification.notes.trim().length<10||(verification.outcome==='verified_by_org_member'&&verification.evidence_reference.trim().length<2&&!verification.evidence_file_id)} onClick={()=>onVerify(profile.id,review.id,verification)}>Record second-person check</button><small>Must be submitted by an organisation account different from the profile reviewer. The app records the attestation but does not contact an accrediting body.</small></div>}
    </div>})}
    {connected&&<div className="profile-review-form"><h3>Record an internal source check</h3><label>Outcome<select value={draft.outcome} onChange={e=>setReviewDrafts({...reviewDrafts,[profile.id]:{...draft,outcome:e.target.value as CropProfileReviewRecord['outcome']}})}>{cropReviewOptions.map(option=><option value={option.value} key={option.value}>{option.label}</option>)}</select></label>{draft.outcome==='permission_claim_recorded'&&<><label>Private evidence record ID / reference<input maxLength={240} value={draft.permission_evidence_reference} onChange={e=>setReviewDrafts({...reviewDrafts,[profile.id]:{...draft,permission_evidence_reference:e.target.value}})} placeholder="Optional internal record reference"/></label><label>Attached permission PDF<select value={draft.permission_evidence_file_id} onChange={e=>setReviewDrafts({...reviewDrafts,[profile.id]:{...draft,permission_evidence_file_id:e.target.value}})}><option value="">Choose an uploaded permission PDF</option>{files.filter(file=>file.category==='permission').map(file=><option key={file.id} value={file.id}>{file.original_filename}</option>)}</select></label></>}<label>Reviewer qualification claim · self-reported<input maxLength={300} value={draft.qualification_claim} onChange={e=>setReviewDrafts({...reviewDrafts,[profile.id]:{...draft,qualification_claim:e.target.value}})} placeholder="Credential or relevant experience; not verified"/></label>{draft.qualification_claim.trim()&&<><label>Private credential record ID / reference<input maxLength={240} value={draft.qualification_evidence_reference} onChange={e=>setReviewDrafts({...reviewDrafts,[profile.id]:{...draft,qualification_evidence_reference:e.target.value}})} placeholder="Optional internal credential reference"/></label><label>Attached qualification PDF<select value={draft.qualification_evidence_file_id} onChange={e=>setReviewDrafts({...reviewDrafts,[profile.id]:{...draft,qualification_evidence_file_id:e.target.value}})}><option value="">Choose an uploaded qualification PDF</option>{files.filter(file=>file.category==='qualification').map(file=><option key={file.id} value={file.id}>{file.original_filename}</option>)}</select></label></>}<label>Review notes<textarea required minLength={10} maxLength={2000} value={draft.notes} onChange={e=>setReviewDrafts({...reviewDrafts,[profile.id]:{...draft,notes:e.target.value}})} placeholder="Record what was checked and relevant limitations."/></label><button className="button secondary" disabled={draft.notes.trim().length<10||(draft.outcome==='permission_claim_recorded'&&!draft.permission_evidence_reference.trim()&&!draft.permission_evidence_file_id)||(Boolean(draft.qualification_claim.trim())&&!draft.qualification_evidence_reference.trim()&&!draft.qualification_evidence_file_id)} onClick={()=>onReview(profile.id,draft)}>Record source review</button><small>Append-only audit event. Internal evidence storage does not confirm licence terms, permission, or professional qualifications.</small></div>}
   </article>}):<Empty text="No crop profiles yet. Add a cited draft; thresholds remain inactive until separately validated."/>}
  </section>
 </div>
}
function DeviceManagement({devices,connected,onRegister}:{devices:DeviceRecord[];connected:boolean;onRegister:(device:Omit<DeviceRecord,'id'|'status'|'created_at'|'actor_id'>)=>void}){const [form,setForm]=useState<{external_id:string;name:string;device_type:DeviceRecord['device_type'];protocol:DeviceRecord['protocol'];zone:string}>({external_id:'',name:'',device_type:'sensor',protocol:'simulated',zone:'GH-01 · North'});const submit=(event:FormEvent)=>{event.preventDefault();onRegister(form);setForm({...form,external_id:'',name:''});};return <div className="device-manager"><section className="panel device-setup"><div className="panel-header"><div><h2>Register a device</h2><p>Prepare a farm device record or add a virtual demo device.</p></div><span className="tag demo">READ ONLY · NO ACTUATOR CONTROL</span></div><form className="device-form" onSubmit={submit}><label>Device ID<input required minLength={2} maxLength={100} value={form.external_id} placeholder="e.g. GH1-MOIST-01" onChange={e=>setForm({...form,external_id:e.target.value})}/></label><label>Display name<input required minLength={2} maxLength={100} value={form.name} placeholder="North substrate probe" onChange={e=>setForm({...form,name:e.target.value})}/></label><label>Device type<select value={form.device_type} onChange={e=>setForm({...form,device_type:e.target.value as typeof form.device_type})}><option value="sensor">Sensor</option><option value="gateway">Gateway</option><option value="camera">Camera</option><option value="equipment">Equipment monitor</option></select></label><label>Connection protocol<select value={form.protocol} onChange={e=>setForm({...form,protocol:e.target.value as typeof form.protocol})}><option value="simulated">Simulated device</option><option value="mqtt">MQTT gateway</option><option value="https">HTTPS gateway</option><option value="rest">REST API</option><option value="modbus">Modbus gateway</option></select></label><label>Greenhouse / zone<input required maxLength={120} value={form.zone} onChange={e=>setForm({...form,zone:e.target.value})}/></label><div className="device-form-foot"><span>{form.protocol==='simulated'?'Virtual device data is illustrative.':connected?'Hardware is registered as setup required. No connection will be attempted.':'Sign in to save a physical device registration.'}</span><button className="button primary" disabled={!connected&&form.protocol!=='simulated'} type="submit">Register device</button></div></form><div className="note-box"><Shield size={16}/><span>For security, this form does not collect broker passwords, API keys or device secrets. MQTT, HTTPS, REST and Modbus require a separately configured secure gateway; no physical device is connected by this registration.</span></div></section><section className="panel device-list"><div className="panel-header"><div><h2>Registered devices <span className="count">{devices.length}</span></h2><p>Organisation-scoped device inventory</p></div></div>{devices.length?devices.map(device=><article className="registered-device" key={device.id}><div className="registered-icon"><Cpu size={18}/></div><div className="registered-copy"><b>{device.name}</b><small>{device.external_id} · {device.device_type} · {device.zone}</small><small>{device.protocol.toUpperCase()} · Added {new Date(device.created_at).toLocaleDateString()}</small></div><span className={`tag ${device.status==='simulated'?'demo':'amber'}`}>{device.status==='simulated'?'SIMULATED':'SETUP REQUIRED'}</span></article>):<Empty text="No devices registered for this organisation yet."/>}</section></div>}
function Coming({page}:{page:Page}){const info: [string, string[]] = ({'FarmDNA':['Personalized baselines will grow from verified farm observations and outcomes.',['4 virtual zones ready for baseline tracking','No verified historical outcome data yet','Cross-farm sharing disabled']], 'FarmShield':['Risk planning workspace for farm continuity and resilience.',['Heat and water risk checklists are planned','Offline response steps are planned','No real weather alerts are connected']], 'FarmFinance':['Financial decision support using verified costs and business records.',['ZAR configured as the initial currency','No real farm costs or orders imported','Revenue exposure is not calculated from demo readings']], 'Farm Memory':['Farm observations and verified outcomes form a searchable learning history.',['Demo decisions remain in browser storage','Outcome follow-up is pending','No cross-farm data sharing']]} as Record<string,[string,string[]]>)[page] || ['This module is planned for a later development phase.', ['Demo data only', 'No external services connected']];return <div className="coming-grid"><section className="panel coming-main"><div className="coming-icon"><Leaf size={22}/></div><span className="tag neutral">MVP FOUNDATION</span><h2>{info[0]}</h2><p>This workspace is intentionally presented as in development until real farm records and validated methods are available.</p><div className="coming-points">{info[1].map(x=><div key={x}><Check size={15}/>{x}</div>)}</div></section><section className="panel coming-side"><h3>Planned connection</h3><p>When enabled, this module will connect to FarmBrain, RootTrace and DecisionPassport using the same farm-specific records and approval history.</p><div className="mini-flow"><span>Farm data</span><ArrowRight size={14}/><span>{page}</span><ArrowRight size={14}/><span>Decision record</span></div></section></div>}
function Modal({type,activeCase,onClose,onDecision,onRunScenario}:{type:'scenario'|'decision';activeCase?:CaseItem;onClose:()=>void;onDecision:(c:CaseItem,a:string)=>void;onRunScenario:(scenario:string)=>void}){const [action,setAction]=useState<string>(inspectionActions[0]);const [scenario,setScenario]=useState<string>(demoIncidents[0]);const c=activeCase||{id:'RT-DEMO',title:'General farm review',zone:'CultivaIQ Research Farm',severity:'Medium' as const,status:'Review',evidence:[],hypothesis:'',confidence:0};return <div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&onClose()}><div className="modal"><div className="modal-heading"><div><span className="eyebrow">{type==='scenario'?'FUTURESIGHT · SIMULATION':'DECISIONPASSPORT · NEW RECORD'}</span><h2>{type==='scenario'?'Run a farm scenario':'Prepare a recommendation'}</h2></div><button onClick={onClose}><X size={18}/></button></div>{type==='scenario'?<><p className="modal-desc">Simulate a disruption in the demo farm. Results are hypothetical assumptions, not observations or predictions, and will not control equipment.</p><label className="field-label">SELECT A SCENARIO</label><div className="scenario-select">{demoIncidents.map(s=><button className={scenario===s?'selected':''} key={s} onClick={()=>setScenario(s)}>{s}</button>)}</div><div className="modal-callout"><AlertTriangle size={16}/><span>Simulation only. Business exposure and crop outcomes stay unknown without verified farm data.</span></div><div className="modal-actions"><button className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" onClick={()=>onRunScenario(scenario)}>Start simulation <ArrowRight size={15}/></button></div></>:<><p className="modal-desc">Record an evidence-led next step for <b>{c.title}</b>. Approval does not control physical equipment in this MVP.</p><label className="field-label" htmlFor="action">PROPOSED ACTION</label><select id="action" value={action} onChange={e=>setAction(e.target.value)}>{inspectionActions.map(item => <option key={item}>{item}</option>)}</select><div className="modal-callout"><ShieldCheck size={16}/><span>FarmGuardian check: manual verification required. This is a low-risk inspection task; no crop treatment or actuator command is permitted.</span></div><div className="modal-actions"><button className="button secondary" onClick={onClose}>Cancel</button><button className="button primary" onClick={()=>onDecision(c,action)}>Create Decision Passport <ArrowRight size={15}/></button></div></>}</div></div>}
function Empty({text}:{text:string}){return <div className="empty-state"><div><Search size={18}/></div><span>{text}</span></div>}
export default App;
