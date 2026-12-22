/**
 * REAL LIFE — 게임 도메인 타입 (2~10단계 전체 구현)
 *
 * 플레이어 개인 재산과 부모(가구) 재산은 항상 분리된 필드로 관리한다.
 * 모든 상태는 JSON 직렬화 가능한 순수 데이터이며 LocalStorage / 추후 Supabase에 그대로 저장된다.
 */

/** 8개 핵심 능력치 키 */
export type AbilityKey =
  | 'health' // 건강
  | 'stamina' // 체력
  | 'intelligence' // 지능
  | 'social' // 사회성
  | 'appearance' // 외모
  | 'confidence' // 자신감
  | 'resilience' // 정신적 회복력
  | 'technical'; // 기술 능력

export interface AbilityDefinition {
  key: AbilityKey;
  label: string;
  description: string;
  min: number;
  max: number;
  tone: AbilityTone;
}

export type AbilityTone =
  | 'rose'
  | 'orange'
  | 'indigo'
  | 'sky'
  | 'pink'
  | 'amber'
  | 'mint'
  | 'violet';

export type AbilityScores = Record<AbilityKey, number>;

/** 7개 인생 단계 — 신생아 / 유아 / 아동 / 청소년 / 성인 / 중년 / 노년 */
export type LifeStageId =
  | 'newborn' // 신생아
  | 'infant' // 유아
  | 'child' // 아동
  | 'teen' // 청소년
  | 'adult' // 성인
  | 'middle' // 중년
  | 'senior'; // 노년

export interface LifeStageDefinition {
  id: LifeStageId;
  label: string;
  ageRange: string;
  ageMin: number;
  ageMax: number | null;
  description: string;
}

export type Gender = 'male' | 'female';

/** 한국 주요 지역(시·도) 식별자 */
export type RegionId =
  | 'seoul'
  | 'busan'
  | 'daegu'
  | 'incheon'
  | 'gwangju'
  | 'daejeon'
  | 'ulsan'
  | 'sejong'
  | 'gyeonggi'
  | 'gangwon'
  | 'chungbuk'
  | 'chungnam'
  | 'jeonbuk'
  | 'jeonnam'
  | 'gyeongbuk'
  | 'gyeongnam'
  | 'jeju';

export type RegionType = 'metropolis' | 'city' | 'province' | 'island';

export interface RegionDefinition {
  id: RegionId;
  name: string;
  shortName: string;
  type: RegionType;
  typeLabel: string;
  mark: string;
  environment: string;
  description: string;
  tags: string[];
  /** 좌표(대략) — 이동 거리·시간 계산용 */
  lat: number;
  lng: number;
  /** 월 생활비 지수 (1.0 = 전국 평균) */
  costIndex: number;
  /** 취업 기회 지수 (0~100) */
  jobOpportunity: number;
  /** 아파트/주택 평균 매매가 */
  housePrice: number;
  /** 월세 평균 (보증금은 별도 계산) */
  rentMonthly: number;
  /** 지역 대표 산업 */
  industries: string[];
}

export type ThemeMode = 'light' | 'dark';
export type FontSizeMode = 'normal' | 'large';

export interface Settings {
  theme: ThemeMode;
  fontSize: FontSizeMode;
}

export type NavTab = 'status' | 'relations' | 'map' | 'settings';

export interface GameDate {
  year: number;
  month: number; // 1~12
  day: number; // 1~31
}

export interface GameTime extends GameDate {
  hour: number; // 0~23
  minute: number; // 0~59
}

/** 날씨 — 게임 내 계절/날짜/시드로 생성되는 실제 게임 날씨 */
export interface WeatherState {
  condition: string;
  temperatureC: number;
  icon: 'sun' | 'cloud' | 'rain' | 'snow';
  season: '봄' | '여름' | '가을' | '겨울';
  isSample: false;
}

/* ------------------------------------------------------------------ */
/* 가족 · 유전 · 성격 · 재능                                            */
/* ------------------------------------------------------------------ */

export interface GeneticTrait {
  id: string;
  label: string;
  description: string;
  /** 능력치 초기 보정 */
  abilityBonus?: Partial<Record<AbilityKey, number>>;
  /** 성장 속도 보정(배수) */
  growth?: Partial<Record<AbilityKey, number>>;
  /** 건강/수명 보정 */
  healthMod?: number;
  lifespanMod?: number;
  /** 가구 재산 보정(배수) */
  wealthMod?: number;
}

export interface PersonalityTraitDef {
  id: string;
  label: string;
  description: string;
  abilityHint?: Partial<Record<AbilityKey, number>>;
}

export interface TalentDefinition {
  id: string;
  label: string;
  description: string;
  ability: AbilityKey;
  growth: number;
}

export interface EmotionState {
  mood: number; // 0~100 기분
  stress: number; // 0~100 스트레스
  label: string; // 기분 요약 (기쁨/평온/지침/불안...)
}

export interface ExperienceEntry {
  id: string;
  label: string;
  count: number;
  lastDate: string;
}

export type SkillId =
  | 'study'
  | 'exercise'
  | 'cooking'
  | 'coding'
  | 'music'
  | 'art'
  | 'social'
  | 'work'
  | 'finance'
  | 'parenting';

export interface SkillDefinition {
  id: SkillId;
  label: string;
  description: string;
}

export interface ReputationState {
  score: number; // 0~100
  label: string;
}

/* ------------------------------------------------------------------ */
/* 교육 · 직업 · 경제                                                  */
/* ------------------------------------------------------------------ */

export type SchoolLevel = 'elementary' | 'middle' | 'high' | 'university';

export interface SchoolState {
  level: SchoolLevel;
  name: string;
  grade: number;
  attendance: number; // 0~100
  grades: number; // 0~100
  examScore: number; // 0~100
  major?: string;
  tuitionPerSemester?: number;
  semestersCompleted: number;
}

export interface EducationState {
  current: SchoolState | null;
  history: {
    level: SchoolLevel;
    name: string;
    graduatedDate: string;
    finalGrades: number;
  }[];
  highest: SchoolLevel | 'none';
  universityName: string | null;
  major: string | null;
  universityGraduated: boolean;
}

export interface CareerState {
  jobId: string | null;
  jobTitle: string | null;
  company: string | null;
  level: number;
  salaryMonthly: number;
  experienceMonths: number;
  performance: number; // 0~100
  status: 'none' | 'employed' | 'retired';
  history: {
    jobTitle: string;
    company: string;
    period: string;
    reason: string;
  }[];
  certifications: string[];
  lastPromotionDate: string | null;
  partTimeHistory: Record<string, number>;
}

export interface Loan {
  id: string;
  name: string;
  balance: number;
  annualRate: number; // 0.05 = 5%
  monthlyPayment: number;
  startedDate: string;
}

export interface CarState {
  name: string;
  value: number;
  purchasedDate: string;
  fuelPerMonth: number;
}

export interface HousingState {
  type: 'with_parents' | 'rent' | 'own';
  deposit: number;
  monthlyRent: number;
  regionId: RegionId;
  name: string;
  contractEndDate: string | null;
}

export interface PlayerAssets {
  car: CarState | null;
  homeValue: number;
}

export interface Goal {
  id: string;
  title: string;
  description: string;
  done: boolean;
  completedDate?: string;
}

export interface EndingSummary {
  dateLabel: string;
  age: number;
  stageLabel: string;
  cause: string;
  jobTitle: string;
  finalMoney: number;
  achievements: string[];
  familySummary: string;
  timelineHighlights: string[];
}

/* ------------------------------------------------------------------ */
/* 플레이어                                                            */
/* ------------------------------------------------------------------ */

export interface PlayerNeeds {
  hunger: number; // 100 = 배부름
  energy: number; // 100 = 활력
  cleanliness: number; // 100 = 청결
}

export interface PregnancyState {
  partnerId: string;
  dueDate: GameDate;
  startedDate: string;
}

export interface Player {
  id: 'player';
  name: string;
  surname: string;
  givenName: string;
  gender: Gender;
  birthDate: GameDate;
  birthRegionId: RegionId;
  regionId: RegionId;
  placeId: PlaceType;
  abilities: AbilityScores;
  stage: LifeStageId;
  personality: string[];
  talents: string[];
  geneticTraits: GeneticTrait[];
  emotion: EmotionState;
  experiences: ExperienceEntry[];
  skills: Record<SkillId, number>;
  reputation: ReputationState;
  /** 플레이어 개인 재산 — 출생 시 0원 */
  money: number;
  savings: number;
  loans: Loan[];
  assets: PlayerAssets;
  housing: HousingState;
  education: EducationState;
  career: CareerState;
  healthConditions: string[];
  alive: boolean;
  goals: Goal[];
  needs: PlayerNeeds;
  lastExamSeason: string | null;
  examTakenThisSeason: boolean;
  semesterStudyMinutes: number;
  studySessionsThisSemester: number;
  workDaysThisMonth: number;
  workDaysRequired: number;
  lastJobApplyDay: number | null;
  lastGiftDay: number | null;
  totalEarned: number;
  totalSpent: number;
  pregnancy: PregnancyState | null;
  marriedDate: string | null;
  /** 성장 단계별 마지막으로 나이를 먹은 해 */
  lastBirthdayYear: number;
}

/* ------------------------------------------------------------------ */
/* NPC · 관계 · 메시지                                                  */
/* ------------------------------------------------------------------ */

export type NpcKind =
  | 'parent'
  | 'sibling'
  | 'friend'
  | 'lover'
  | 'spouse'
  | 'child'
  | 'colleague'
  | 'teacher'
  | 'neighbor'
  | 'other';

export interface NpcAppearance {
  face: string;
  hair: string;
  style: string;
  score: number;
}

export interface NpcScheduleSlot {
  startHour: number;
  endHour: number;
  activity: string;
}

export interface LifeLogEntry {
  dateLabel: string;
  text: string;
}

export interface Npc {
  id: string;
  kind: NpcKind;
  name: string;
  gender: Gender;
  birthDate: GameDate;
  age: number;
  appearance: NpcAppearance;
  personality: string[];
  traits: string[];
  abilities: AbilityScores;
  familyDescription: string;
  jobId: string | null;
  jobTitle: string;
  company: string | null;
  wealth: number;
  goals: string[];
  emotion: { mood: number; label: string };
  schedule: NpcScheduleSlot[];
  regionId: RegionId;
  alive: boolean;
  lifeLog: LifeLogEntry[];
  phone: string;
  met: boolean;
  /** 관계가 시작된 시점 */
  since: string;
  bio: string;
  spouseId: string | null;
  parentIds: string[];
  childIds: string[];
  siblingIds: string[];
  /** NPC의 현재 상태(학생/직장인/은퇴 등) */
  lifeStatus: string;
}

export interface RelationMemory {
  id: string;
  dateLabel: string;
  text: string;
  weight: number; // -3 ~ +3
}

export interface RelationState {
  npcId: string;
  trust: number; // 신뢰 0~100
  intimacy: number; // 친밀감 0~100
  conflict: number; // 갈등 0~100
  memories: RelationMemory[];
  lastInteractionDay: number;
  interactionCount: number;
}

export interface ChatMessage {
  id: string;
  senderId: string; // 'player' 또는 npc id
  text: string;
  timeLabel: string;
  kind: 'text' | 'call' | 'system' | 'promise';
  promiseId?: string;
  mood?: 'happy' | 'sad' | 'angry' | 'neutral';
  /** 플레이어가 실제로 치려 했던 원문 (아직 말이 서툰 나이에 응애·옹알이로 바뀌었을 때 보조 표시) */
  originalText?: string;
}

/** 문자로 직접 약속을 잡는 도중 아직 못 채운 날짜·시간·장소 조각 (대화방에 기억해 둔다) */
export interface PromiseDraft {
  date?: GameDate;
  hour?: number;
  minute?: number;
  placeId?: PlaceType;
}

export interface ConversationThread {
  id: string;
  type: 'dm' | 'group';
  title: string;
  participantIds: string[];
  messages: ChatMessage[];
  unread: number;
  lastActivityDay: number;
  /** 자연어 문자 약속 잡기 진행 중 임시 정보 */
  promiseDraft?: PromiseDraft;
}

/** 약속 장소에서 나눈 만남 대화·활동 한 줄 */
export interface HangoutLine {
  id: string;
  speaker: 'player' | 'npc' | 'system';
  text: string;
  kind?: 'talk' | 'activity' | 'farewell' | 'system';
}

export type PromisePurpose = 'hangout' | 'date';

export type PromiseContactAction = 'departed' | 'arrived' | 'late' | 'canceled';

export interface PromiseItem {
  id: string;
  npcId: string;
  threadId: string;
  date: GameDate;
  hour: number;
  /** 분 단위(선택) — 늦음/시간 변경 시 사용 */
  minute?: number;
  /** 약속 장소 표시 이름 (예: '공원', '카페') */
  place: string;
  /** 실제 이동·배경에 쓰는 장소 id */
  placeId?: PlaceType;
  text: string;
  status: 'pending' | 'accepted' | 'declined' | 'kept' | 'missed' | 'canceled';
  /** 누가 먼저 제안했는지 */
  initiator?: 'player' | 'npc';
  /** 놀자(친구) / 데이트(연인·배우자) 구분 */
  purpose?: PromisePurpose;
  /** 약속 30분~정각에 상대가 먼저 보낸 연락을 보냈는지 */
  preContactSent?: boolean;
  /** 플레이어가 먼저 보낸 연락 상태 */
  playerContact?: PromiseContactAction | null;
  /** 늦어질 경우 미룬 분 */
  lateMinutes?: number;
  /** 약속 장소에서 만남이 진행 중인지 */
  inProgress?: boolean;
  /** 함께한 활동 id 목록 */
  activities?: string[];
  /** 나눈 대화 주제 id 목록 */
  talkedTopics?: string[];
  /** 장소에서 주고받은 대화·활동 기록 */
  hangoutLines?: HangoutLine[];
  /** 만남 중 쌓은 호감 점수 */
  hangoutAffection?: number;
}

/* ------------------------------------------------------------------ */
/* 기록 · 뉴스 · 일정 · 사건 · 엔딩                                     */
/* ------------------------------------------------------------------ */

export type TimelineCategory =
  | 'birth'
  | 'family'
  | 'ability'
  | 'school'
  | 'career'
  | 'money'
  | 'relation'
  | 'event'
  | 'travel'
  | 'health'
  | 'milestone'
  | 'ending';

export interface TimelineEvent {
  id: string;
  dateLabel: string;
  category: TimelineCategory;
  text: string;
  detail?: string;
}

export interface DiaryEntry {
  id: string;
  dateLabel: string;
  title: string;
  text: string;
  mood: string;
}

export interface NewsItem {
  id: string;
  dateLabel: string;
  category: string;
  title: string;
  body: string;
}

export interface PendingLifeEvent {
  eventId: string;
  title: string;
  text: string;
  options: {
    id: string;
    label: string;
    description: string;
    effectHint?: string;
  }[];
}

export interface World {
  version: number;
  seed: number;
  rngState: number;
  createdAt: string;
  updatedAt: string;
  time: GameTime;
  weather: WeatherState;
  player: Player;
  npcs: Record<string, Npc>;
  relations: Record<string, RelationState>;
  threads: ConversationThread[];
  timeline: TimelineEvent[];
  diary: DiaryEntry[];
  news: NewsItem[];
  promises: PromiseItem[];
  unlockedRegionIds: RegionId[];
  flags: Record<string, boolean | number | string>;
  pendingEvent: PendingLifeEvent | null;
  eventHistory: string[];
  groupCounter: number;
  npcCounter: number;
  ending: EndingSummary | null;
  /** 마지막으로 월간 정산을 한 연월 (YYYY-MM) */
  lastMonthlySettlement: string;
  lastWeeklyAllowanceDay: number;
  lastNewsDay: number;
  nextEventCheckDay: number;
}

/* ------------------------------------------------------------------ */
/* 장소 · 행동                                                         */
/* ------------------------------------------------------------------ */

export type PlaceType =
  | 'home'
  | 'school'
  | 'work'
  | 'hospital'
  | 'market'
  | 'park'
  | 'gym'
  | 'library'
  | 'cafe'
  | 'bank'
  | 'office'
  | 'studio'
  | 'community';

export interface PlaceDefinition {
  id: PlaceType;
  name: string;
  icon: string;
  description: string;
}

export type ActionCategory =
  | 'basic'
  | 'care'
  | 'study'
  | 'health'
  | 'social'
  | 'work'
  | 'hobby'
  | 'money'
  | 'life';

export interface ActionDefinition {
  id: string;
  label: string;
  icon: string;
  category: ActionCategory;
  minutes: number;
  place?: PlaceType;
  /** 짧은 설명 */
  description: string;
}

export interface ActionResult {
  world: World;
  message: string;
  ok: boolean;
}

/* ------------------------------------------------------------------ */
/* 저장 슬롯                                                            */
/* ------------------------------------------------------------------ */

export interface SaveSlotMeta {
  slot: string; // 'auto' | '1' | '2' | '3'
  savedAt: string;
  playerName: string;
  age: number;
  stageLabel: string;
  regionName: string;
  money: number;
  ended: boolean;
}

export interface SaveData {
  version: number;
  savedAt: string;
  world: World;
}
