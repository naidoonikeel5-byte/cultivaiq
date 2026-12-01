import type { CaseItem, Decision, Reading } from './engine';
import type { DecisionEvent } from './decision';

type ApiPassport = {
  id: string;
  case_id: string;
  case_title: string;
  zone: string;
  action: string;
  status: Decision['status'];
  cost_zar: number;
  context: NonNullable<Decision['context']>;
  created_at: string;
  events: Array<Record<string, string>>;
};

const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '');

export type MemoryEntry = {
  passport_id: string;
  case_id: string;
  case_title: string;
  zone: string;
  action: string;
  assessment: NonNullable<Decision['outcome']>['assessment'];
  evidence: string;
  inspected_at: string;
  evaluated_at: string;
  actor_id: string;
};

export type OrganisationMember = {account_id:string;email:string;role:'owner'|'manager'|'agronomist'|'member'};
export type OrganisationRole = OrganisationMember['role'];
export type CropEvidenceRecord = {id:string;profile_id:string;category:'permission'|'qualification'|'verification';original_filename:string;size_bytes:number;sha256:string;content_type:'application/pdf';uploader_account_id:string;created_at:string};
export type FarmBrainReply = {answer:string;mode:'rules'|'rules+language-model';model:string|null;evidence:string[];actions:string[];uncertainty:string;provider_disclosure:string|null};

async function request<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  if (!baseUrl) throw new Error('Set VITE_API_BASE_URL to connect to the CultivaIQ API.');
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    throw new Error(body?.detail || `API request failed (${response.status})`);
  }
  return response.status === 204 ? undefined as T : response.json();
}

function mapPassport(item: ApiPassport): Decision {
  const decision: Decision = {
    id: item.id,
    caseTitle: item.case_title,
    action: item.action,
    status: item.status,
    costZar: item.cost_zar,
    createdAt: item.created_at,
    context: item.context,
  };
  for (const event of item.events) {
    if (event.kind === 'approval') {
      decision.approval = { status: event.status as 'Approved' | 'Rejected', at: event.at };
    }
    if (event.kind === 'inspection') {
      decision.inspection = { actor: event.actor, notes: event.notes, at: event.at };
    }
    if (event.kind === 'outcome') {
      decision.outcome = {
        assessment: event.assessment as NonNullable<Decision['outcome']>['assessment'],
        evidence: event.evidence,
        at: event.at,
      };
    }
  }
  return decision;
}

function eventKey(id: string, event: DecisionEvent): string {
  const identity = event.kind === 'approval' ? event.status
    : event.kind === 'inspection' ? `${event.actor.trim()}: ${event.notes.trim()}`
    : `${event.assessment}: ${event.evidence.trim()}`;
  return `evt-${id}-${event.kind}-${encodeURIComponent(identity)}`.slice(0, 100);
}

export type ReadingRecord = {
  id: string;
  zone: string;
  temperature: number;
  humidity: number;
  moisture: number;
  ec: number;
  quality: 'valid' | 'suspect';
  source: 'simulated';
  observed_at: string;
  actor_id: string;
};

export type InvestigationRecord = CaseItem & {
  ruleset: string;
  created_at: string;
  updated_at: string;
  actor_id: string;
};

export type DeviceRecord = {
  id: string;
  external_id: string;
  name: string;
  device_type: 'sensor' | 'gateway' | 'camera' | 'equipment';
  protocol: 'simulated' | 'mqtt' | 'https' | 'rest' | 'modbus';
  zone: string;
  status: 'simulated' | 'setup_required';
  created_at: string;
  actor_id: string;
};

export type CropProfileRecord = {
  id: string;
  crop: 'tomato';
  variety: string;
  growth_stage: string;
  growing_environment: string;
  thresholds: Record<string, number | null>;
  sources: Array<{title:string;publisher:string;url:string;publication_date:string;licence:string;retrieved_at:string}>;
  status: 'draft' | 'review_requested';
  reviewer: string;
  created_at: string;
  actor_id: string;
  reviews: CropProfileReviewRecord[];
  evidence_files: CropEvidenceRecord[];
};

export type CropProfileReviewRecord = {
  id: string;
  profile_id: string;
  outcome: 'linked_reference'|'permission_claim_recorded'|'not_cleared'|'unsuitable';
  notes: string;
  permission_evidence_reference: string;
  qualification_claim: string;
  qualification_evidence_reference: string;
  permission_evidence_file_id?: string|null;
  qualification_evidence_file_id?: string|null;
  reviewer_account_id: string;
  reviewer_email: string;
  created_at: string;
  verifications: CropQualificationVerificationRecord[];
};

export type CropQualificationVerificationRecord = {
  id:string;source_review_id:string;reviewer_account_id:string;verifier_account_id:string;
  verifier_email:string;outcome:'verified_by_org_member'|'not_verified';evidence_reference:string;evidence_file_id?:string|null;notes:string;created_at:string;
};

export type NasaPowerClimate = {
  source: string;
  source_url: string;
  retrieved_at: string;
  time_standard: string;
  location: {latitude:number;longitude:number};
  units: Record<string,string>;
  records: Array<{date:string;temperature_mean_c:number|null;temperature_max_c:number|null;temperature_min_c:number|null;precipitation_mm_day:number|null;relative_humidity_pct:number|null}>;
};

export const cultivaApi = {
  async askFarmBrain(token:string,organisationId:string,question:string):Promise<FarmBrainReply>{
    return request<FarmBrainReply>(`/api/organisations/${encodeURIComponent(organisationId)}/farmbrain/chat`,token,{method:'POST',body:JSON.stringify({question})});
  },
  async listOrganisationMembers(token:string,organisationId:string):Promise<OrganisationMember[]>{
    return request<OrganisationMember[]>(`/api/organisations/${encodeURIComponent(organisationId)}/members`,token);
  },

  async addOrganisationMember(token:string,organisationId:string,email:string,role:Exclude<OrganisationRole,'owner'>):Promise<OrganisationMember>{
    return request<OrganisationMember>(`/api/organisations/${encodeURIComponent(organisationId)}/members`,token,{method:'POST',body:JSON.stringify({email,role})});
  },

  async updateOrganisationMemberRole(token:string,organisationId:string,accountId:string,role:OrganisationRole):Promise<OrganisationMember>{
    return request<OrganisationMember>(`/api/organisations/${encodeURIComponent(organisationId)}/members/${encodeURIComponent(accountId)}/role`,token,{method:'PUT',body:JSON.stringify({role})});
  },

  async getNasaPowerDaily(token:string,organisationId:string,latitude:number,longitude:number,start:string,end:string):Promise<NasaPowerClimate>{
    return request<NasaPowerClimate>(`/api/organisations/${encodeURIComponent(organisationId)}/climate/nasa-power/daily`,token,{
      method:'POST',body:JSON.stringify({latitude,longitude,start:start.replaceAll('-',''),end:end.replaceAll('-','')}),
    });
  },

  async listCropProfiles(token: string, organisationId: string): Promise<CropProfileRecord[]> {
    return request<CropProfileRecord[]>(`/api/organisations/${encodeURIComponent(organisationId)}/crop-profiles`, token);
  },

  async createCropProfile(token: string, organisationId: string, profile: Omit<CropProfileRecord, 'id'|'created_at'|'actor_id'|'reviews'|'evidence_files'>): Promise<CropProfileRecord> {
    return request<CropProfileRecord>(`/api/organisations/${encodeURIComponent(organisationId)}/crop-profiles`, token, {
      method: 'POST', body: JSON.stringify(profile),
    });
  },

  async reviewCropProfile(token:string,organisationId:string,profileId:string,review:{outcome:CropProfileReviewRecord['outcome'];notes:string;permission_evidence_reference:string;qualification_claim:string;qualification_evidence_reference:string;permission_evidence_file_id?:string|null;qualification_evidence_file_id?:string|null}):Promise<CropProfileReviewRecord>{
    return request<CropProfileReviewRecord>(`/api/organisations/${encodeURIComponent(organisationId)}/crop-profiles/${encodeURIComponent(profileId)}/reviews`,token,{
      method:'POST',body:JSON.stringify(review),
    });
  },

  async verifyCropReviewerQualification(token:string,organisationId:string,profileId:string,reviewId:string,verification:{outcome:CropQualificationVerificationRecord['outcome'];evidence_reference:string;evidence_file_id?:string|null;notes:string}):Promise<CropQualificationVerificationRecord>{
    return request<CropQualificationVerificationRecord>(`/api/organisations/${encodeURIComponent(organisationId)}/crop-profiles/${encodeURIComponent(profileId)}/reviews/${encodeURIComponent(reviewId)}/qualification-verifications`,token,{
      method:'POST',body:JSON.stringify(verification),
    });
  },

  async uploadCropEvidence(token:string,organisationId:string,profileId:string,category:CropEvidenceRecord['category'],file:File):Promise<CropEvidenceRecord>{
    if(!baseUrl)throw new Error('Set VITE_API_BASE_URL to connect to the CultivaIQ API.');
    const response=await fetch(`${baseUrl}/api/organisations/${encodeURIComponent(organisationId)}/crop-profiles/${encodeURIComponent(profileId)}/evidence/${category}`,{method:'PUT',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/pdf','X-File-Name':encodeURIComponent(file.name)},body:file});
    if(!response.ok){const error=await response.json().catch(()=>({}));throw new Error(error.detail||'Evidence upload failed.');}
    return response.json();
  },

  async downloadCropEvidence(token:string,organisationId:string,profileId:string,fileId:string):Promise<Blob>{
    if(!baseUrl)throw new Error('Set VITE_API_BASE_URL to connect to the CultivaIQ API.');
    const response=await fetch(`${baseUrl}/api/organisations/${encodeURIComponent(organisationId)}/crop-profiles/${encodeURIComponent(profileId)}/evidence/${encodeURIComponent(fileId)}`,{headers:{Authorization:`Bearer ${token}`}});
    if(!response.ok)throw new Error('Could not download private evidence.');
    return response.blob();
  },

  async deleteCropEvidence(token:string,organisationId:string,profileId:string,fileId:string):Promise<void>{
    if(!baseUrl)throw new Error('Set VITE_API_BASE_URL to connect to the CultivaIQ API.');
    const response=await fetch(`${baseUrl}/api/organisations/${encodeURIComponent(organisationId)}/crop-profiles/${encodeURIComponent(profileId)}/evidence/${encodeURIComponent(fileId)}`,{method:'DELETE',headers:{Authorization:`Bearer ${token}`}});
    if(!response.ok){const error=await response.json().catch(()=>({}));throw new Error(error.detail||'Could not delete private evidence.');}
  },

  async listDevices(token: string, organisationId: string): Promise<DeviceRecord[]> {
    return request<DeviceRecord[]>(`/api/organisations/${encodeURIComponent(organisationId)}/devices`, token);
  },

  async registerDevice(token: string, organisationId: string, device: Omit<DeviceRecord, 'id' | 'status' | 'created_at' | 'actor_id'>): Promise<DeviceRecord> {
    return request<DeviceRecord>(`/api/organisations/${encodeURIComponent(organisationId)}/devices`, token, {
      method: 'POST', body: JSON.stringify(device),
    });
  },

  async listReadings(token: string, organisationId: string): Promise<ReadingRecord[]> {
    return request<ReadingRecord[]>(
      `/api/organisations/${encodeURIComponent(organisationId)}/readings?limit=100`, token,
    );
  },

  async saveReading(token: string, organisationId: string, reading: Reading, observedAt: string): Promise<ReadingRecord> {
    return request<ReadingRecord>(
      `/api/organisations/${encodeURIComponent(organisationId)}/readings`, token,
      {
        method: 'POST',
        body: JSON.stringify({
          zone: reading.zone, temperature: reading.temp, humidity: reading.humidity,
          moisture: reading.moisture, ec: reading.ec, quality: reading.quality || 'valid',
          source: 'simulated', observed_at: observedAt,
        }),
      },
    );
  },

  async listInvestigations(token: string, organisationId: string): Promise<InvestigationRecord[]> {
    return request<InvestigationRecord[]>(
      `/api/organisations/${encodeURIComponent(organisationId)}/investigations`, token,
    );
  },

  async saveInvestigation(token: string, organisationId: string, investigation: CaseItem, createdAt: string): Promise<InvestigationRecord> {
    return request<InvestigationRecord>(
      `/api/organisations/${encodeURIComponent(organisationId)}/investigations/${encodeURIComponent(investigation.id)}`,
      token,
      {
        method: 'PUT',
        body: JSON.stringify({
          ...investigation,
          ruleset: 'demo-tomato-rules-v1',
          created_at: createdAt,
          updated_at: new Date().toISOString(),
        }),
      },
    );
  },

  async listPassports(token: string, organisationId: string): Promise<Decision[]> {
    const items = await request<ApiPassport[]>(
      `/api/organisations/${encodeURIComponent(organisationId)}/passports`, token,
    );
    return items.map(mapPassport);
  },

  async createPassport(token: string, organisationId: string, decision: Decision): Promise<Decision> {
    const item = await request<ApiPassport>(
      `/api/organisations/${encodeURIComponent(organisationId)}/passports`, token,
      {
        method: 'POST',
        body: JSON.stringify({
          id: decision.id,
          case_id: decision.context!.caseId,
          case_title: decision.caseTitle,
          zone: decision.context!.zone,
          action: decision.action,
          status: decision.status,
          cost_zar: decision.costZar,
          context: decision.context,
          created_at: decision.createdAt,
        }),
      },
    );
    return mapPassport(item);
  },

  async listMemory(token: string, organisationId: string, options: {query?: string; assessment?: string; limit?: number; offset?: number} = {}) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(options)) {
      if (value !== undefined && value !== '') params.set(key, String(value));
    }
    const query = params.size ? `?${params.toString()}` : '';
    return request<MemoryEntry[]>(
      `/api/organisations/${encodeURIComponent(organisationId)}/memory${query}`, token,
    );
  },

  async appendDecisionEvent(token: string, organisationId: string, id: string, event: DecisionEvent, at: string) {
    return request<ApiPassport>(
      `/api/organisations/${encodeURIComponent(organisationId)}/passports/${encodeURIComponent(id)}/events`,
      token,
      {
        method: 'POST',
        body: JSON.stringify({ ...event, kind: event.kind, at, idempotency_key: eventKey(id, event) }),
      },
    ).then(mapPassport);
  },
};
