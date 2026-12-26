export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
export type Verification = "PENDING" | "VERIFIED" | "REJECTED";
export type IncidentStatus =
  | "REPORTED"
  | "VERIFIED"
  | "ASSIGNED"
  | "EN_ROUTE"
  | "ON_SCENE"
  | "RESOLVED"
  | "REJECTED"
  | "MERGED";
export type IncidentSource = "citizen-app" | "call" | "chatbot" | "voice" | "admin" | "offline-sync";
export type IncidentCategory =
  | "PEOPLE_TRAPPED"
  | "MEDICAL_EMERGENCY"
  | "EVACUATION_NEEDED"
  | "RESIDENTIAL_FLOODING"
  | "SUPPLY_SHORTAGE"
  | "INFRASTRUCTURE_DAMAGE"
  | "WATERLOGGING";
export type MissionStatus = "ASSIGNED" | "EN_ROUTE" | "ON_SCENE" | "COMPLETED" | "CANCELLED";
export type TeamStatus = "AVAILABLE" | "ASSIGNED" | "EN_ROUTE" | "ON_SCENE" | "STANDBY";
export type Role = "ADMIN" | "CITIZEN" | "RESCUE_TEAM";
export type AIReview = "PENDING" | "APPROVED" | "REJECTED" | "OVERRIDDEN";

export interface Region {
  id: string;
  city: string;
  state: string;
  center: [number, number];
  zoom: number;
  hasDemoData: boolean;
}

export interface Evidence {
  id: string;
  type: "text" | "image" | "voice";
  label: string;
  detail?: string;
  verified: boolean;
}

export interface PriorityFactor {
  key: "urgency" | "injury" | "vulnerability" | "trapped" | "scale" | "category";
  label: string;
  points: number;
}

export interface TimelineEntry {
  at: string;
  label: string;
  by: string;
}

export interface Incident {
  id: string;
  regionId: string;
  title: string;
  description: string;
  language: string;
  area: string;
  lat: number;
  lng: number;
  severity: Severity;
  category: IncidentCategory;
  peopleAffected: number | null;
  peopleTrapped: number | null;
  injuries: boolean | null;
  vulnerable: string[];
  reportedAt: string;
  verification: Verification;
  status: IncidentStatus;
  assignedTeamId?: string;
  missionId?: string;
  source: IncidentSource;
  evidence: Evidence[];
  priority: { score: number; factors: PriorityFactor[]; uncertainty: number; recommendation: string };
  aiReview: AIReview;
  overrideReason?: string;
  timeline: TimelineEntry[];
  reporterId?: string;
  backendId?: string;
  mergedInto?: string;
  simulated: boolean;
}

export interface Team {
  id: string;
  name: string;
  agency: string;
  regionId: string;
  area: string;
  lat: number;
  lng: number;
  personnel: number;
  equipment: string[];
  status: TeamStatus;
  lead: string;
  contact: string;
  missionId?: string;
}

export interface ResourceRequest {
  id: string;
  item: string;
  quantity: number;
  note?: string;
  status: "REQUESTED" | "FULFILLED" | "DECLINED";
  at: string;
}

export interface Mission {
  id: string;
  incidentId: string;
  teamId: string;
  status: MissionStatus;
  assignedAt: string;
  updatedAt: string;
  instructions?: string;
  outcome?: { rescued: number; notes: string; at: string };
  resourceRequests: ResourceRequest[];
}

export interface Resource {
  id: string;
  regionId: string;
  name: string;
  category: "BOATS" | "MEDICAL" | "FOOD" | "WATER" | "SAFETY" | "EQUIPMENT";
  unit: string;
  total: number;
  allocated: number;
  depot: string;
  lowThreshold: number;
}

export interface Allocation {
  id: string;
  resourceId: string;
  quantity: number;
  incidentId?: string;
  missionId?: string;
  teamId?: string;
  status: "ACTIVE" | "RELEASED";
  at: string;
  by: string;
  note?: string;
}

export interface Shelter {
  id: string;
  regionId: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
  capacity: number;
  occupancy: number;
  facilities: string[];
  status: "OPEN" | "FULL" | "CLOSED";
  verified: boolean;
}

export interface CallRecord {
  id: string;
  regionId: string;
  direction: "INBOUND" | "OUTBOUND";
  caller: string;
  language: string;
  durationSec: number;
  status: "COMPLETED" | "MISSED" | "NEEDS_REVIEW";
  at: string;
  transcript: { speaker: "caller" | "agent"; text: string }[];
  extracted: { location?: string; people?: number; injuries?: boolean; need?: string };
  linkedIncidentId?: string;
  reviewed: boolean;
  simulated: true;
}

export interface FusionGroup {
  id: string;
  regionId: string;
  incidentIds: string[];
  textSimilarity: number;
  distanceM: number;
  timeDiffMin: number;
  score: number;
  explanation: string;
  status: "PENDING" | "MERGED" | "REJECTED";
  decidedBy?: string;
  decidedAt?: string;
  primaryId?: string;
}

export interface AppNotification {
  id: string;
  category: "incident" | "assignment" | "mission" | "resource" | "fusion" | "system";
  title: string;
  body: string;
  at: string;
  read: boolean;
  link?: string;
  audience: Role | "ALL";
}

export interface AuditEvent {
  id: string;
  at: string;
  actor: string;
  action: string;
  entity: string;
  detail?: string;
}

export interface ImageAnalysis {
  id: string;
  fileName: string;
  incidentId?: string;
  at: string;
  detections: { label: string; confidence: number; box: [number, number, number, number] }[];
  verified: boolean | null;
  sample: true;
}

export interface Settings {
  profile: { name: string; email: string; phone: string; designation: string };
  notifications: { incidents: boolean; assignments: boolean; resources: boolean; fusion: boolean; sound: boolean };
  accessibility: { reduceMotion: boolean; largeText: boolean; highContrast: boolean };
  chatbot: { suggestions: boolean; autoOpenOnReport: boolean };
  voice: { rate: number; autoSpeak: boolean };
  privacy: { shareLocation: boolean; storeDrafts: boolean };
}

export interface AppData {
  version: number;
  incidents: Incident[];
  teams: Team[];
  missions: Mission[];
  resources: Resource[];
  allocations: Allocation[];
  shelters: Shelter[];
  calls: CallRecord[];
  fusion: FusionGroup[];
  notifications: AppNotification[];
  audit: AuditEvent[];
  analyses: ImageAnalysis[];
  settings: Settings;
  seq: number;
}
