import type { GameDate, PlaceType } from '../types/game';
import { addDays, compareDate, weekdayIndex } from './time';

/**
 * 문자로 직접 약속을 잡을 때 쓰는 자연어 파서.
 * 날짜(오늘/내일/모레/요일/M월 D일) · 시간(오후 3시, 15시 30분, 저녁 7시…) · 장소(공원/카페/도서관/헬스장…) ·
 * 의도(놀자/만나자/데이트/갈래…)와 약속 당일 연락(출발/도착/늦음/취소)을 읽는다.
 */

export type PromiseContactIntent = 'departed' | 'arrived' | 'late' | 'canceled';

export interface ParsedPromiseMessage {
  date?: GameDate;
  /** 날짜를 직접 말했는지 (오늘/내일/요일/M월 D일…) */
  dateExplicit: boolean;
  hour?: number;
  minute: number;
  placeId?: PlaceType;
  invite: boolean;
  contactAction?: PromiseContactIntent;
  acceptPending: boolean;
  declinePending: boolean;
}

const STRONG_INVITE_WORDS = [
  '놀자', '놀래', '놀까', '놀아', '데이트', '만나', '약속', '시간 돼', '시간 되', '시간 어때',
  '나가자', '나갈래', '나갈까', '산책하자', '같이 하', '같이하', '보러 가', '보러가', '먹으러 가',
];
const WEAK_INVITE_WORDS = ['갈래', '갈까', '가자', '볼래', '볼까', '보자', '어때', '할래', '할까'];

const ACCEPT_PENDING_RE = /(응|좋아|좋아요|ㅇㅇ|ㅇㅋ|오케이|오키|콜|그래|수락|좋다|그\s*시간\s*좋아|그날\s*좋아|그때\s*보자)/;
const DECLINE_PENDING_RE = /(어려울\s*것\s*같|안\s*될\s*것\s*같|못\s*갈|못\s*만나|거절|다음에|안\s*돼|안돼|패스)/;

const KOREAN_HOURS: Record<string, number> = {
  한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9, 열: 10, 열한: 11, 열두: 12,
};

const WEEKDAY_CHARS = ['일', '월', '화', '수', '목', '금', '토'] as const;

function makeDate(year: number, month: number, day: number): GameDate | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function parseDateExpression(text: string, today: GameDate): { date: GameDate; explicit: boolean } | null {
  const t = text.replace(/\s+/g, ' ').trim();

  if (/글피/.test(t)) return { date: addDays(today, 3), explicit: true };
  if (/모레/.test(t)) return { date: addDays(today, 2), explicit: true };
  if (/내일|명일/.test(t)) return { date: addDays(today, 1), explicit: true };
  if (/오늘|금일|당일/.test(t)) return { date: today, explicit: true };
  if (/어제|어젯밤|그저께|그제/.test(t)) {
    return { date: addDays(today, /그저께|그제/.test(t) ? -2 : -1), explicit: true };
  }

  const daysLater = t.match(/(\d{1,3})\s*일\s*(?:후|뒤|있다가|후에)/);
  if (daysLater) return { date: addDays(today, Number(daysLater[1])), explicit: true };

  const weekdayMatch = t.match(/(?:(이번|다음|담)\s*주\s*)?([월화수목금토일])\s*요일|(?:(이번|다음|담)\s*주\s*)?([월화수목금토일])욜/);
  if (weekdayMatch) {
    const prefix = weekdayMatch[1] ?? weekdayMatch[3];
    const char = weekdayMatch[2] ?? weekdayMatch[4];
    const targetIdx = WEEKDAY_CHARS.indexOf(char as (typeof WEEKDAY_CHARS)[number]);
    if (targetIdx >= 0) {
      const todayIdx = weekdayIndex(today); // 0=일 … 6=토
      const mondayThisWeek = addDays(today, -((todayIdx + 6) % 7));
      const offsetFromMonday = (targetIdx + 6) % 7; // 월=0 … 일=6
      if (prefix === '다음' || prefix === '담') {
        return { date: addDays(mondayThisWeek, 7 + offsetFromMonday), explicit: true };
      }
      if (prefix === '이번') {
        let d = addDays(mondayThisWeek, offsetFromMonday);
        if (compareDate(d, today) < 0) d = addDays(d, 7);
        return { date: d, explicit: true };
      }
      let delta = (targetIdx - todayIdx + 7) % 7;
      if (delta === 0) delta = 7;
      return { date: addDays(today, delta), explicit: true };
    }
  }

  if (/주말/.test(t)) {
    const todayIdx = weekdayIndex(today);
    const delta = (6 - todayIdx + 7) % 7; // 토요일
    return { date: addDays(today, delta), explicit: true };
  }

  const monthDay = t.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (monthDay) {
    let d = makeDate(today.year, Number(monthDay[1]), Number(monthDay[2]));
    if (d && compareDate(d, today) < 0) d = makeDate(today.year + 1, Number(monthDay[1]), Number(monthDay[2]));
    if (d) return { date: d, explicit: true };
  }

  const dayOnly = t.match(/(?:^|\s)(\d{1,2})\s*일(?:\s|에|은|는|로|$)/);
  if (dayOnly) {
    let d = makeDate(today.year, today.month, Number(dayOnly[1]));
    if (d && compareDate(d, today) < 0) {
      const next = today.month === 12 ? { year: today.year + 1, month: 1 } : { year: today.year, month: today.month + 1 };
      d = makeDate(next.year, next.month, Number(dayOnly[1]));
    }
    if (d) return { date: d, explicit: true };
  }

  return null;
}

export function parseTimeExpression(text: string): { hour: number; minute: number } | null {
  const t = text.replace(/\s+/g, ' ').trim();

  const colon = t.match(/(?:^|[^\d])(\d{1,2})\s*:\s*(\d{1,2})(?!\d)/);
  if (colon) {
    const hour = Number(colon[1]);
    const minute = Number(colon[2]);
    if (hour <= 23 && minute <= 59) return { hour, minute };
  }

  const match = t.match(
    /(오전|오후|아침|점심|낮|저녁|밤|새벽|한밤중)?\s*(열한|열두|열|아홉|여덟|일곱|여섯|다섯|네|세|두|한|\d{1,2})\s*시(?!간)(?:\s*(\d{1,2})\s*분|\s*(반))?/,
  );
  if (!match) return null;
  const meridiem = match[1] ?? '';
  const hourToken = match[2];
  let hour = KOREAN_HOURS[hourToken] ?? Number(hourToken);
  if (!Number.isFinite(hour) || hour > 23) return null;
  let minute = 0;
  if (match[3] !== undefined) minute = Number(match[3]);
  else if (match[4] === '반') minute = 30;
  if (minute > 59) return null;

  if (/오전|아침|새벽/.test(meridiem)) {
    if (hour === 12) hour = 0;
  } else if (/오후|점심|낮/.test(meridiem)) {
    if (hour < 12) hour += 12;
  } else if (/저녁|밤|한밤중/.test(meridiem)) {
    if (hour < 12) hour += 12;
  } else if (hour >= 1 && hour <= 8) {
    // "3시"처럼 오전/오후를 안 말하면 낮 시간으로 자연스럽게 해석
    hour += 12;
  }
  if (hour === 24) hour = 0;
  return { hour, minute };
}

const PLACE_PATTERNS: Array<{ re: RegExp; placeId: PlaceType }> = [
  { re: /(공원|산책|피크닉|벤치)/, placeId: 'park' },
  { re: /(카페|커피|라떼|디저트|음료)/, placeId: 'cafe' },
  { re: /(도서관|독서|책\s*읽|책\s*보|책\s*빌)/, placeId: 'library' },
  { re: /(헬스장|헬스|gym)/i, placeId: 'gym' },
  { re: /(스튜디오|그림|미술|화실|작업실)/, placeId: 'studio' },
  { re: /(마트|상가|쇼핑|시장|영화|극장|맛집|인생네컷)/, placeId: 'market' },
  { re: /(문화센터|주민센터|커뮤니티|복지관|센터)/, placeId: 'community' },
  { re: /(학교|교실|등굣길|하굣길)/, placeId: 'school' },
  { re: /(우리\s*집|우리집|집에서|집으로|집에|집\s*앞|집앞|^집$|\s집(?:\s|$))/, placeId: 'home' },
];

export function parsePlaceExpression(text: string): PlaceType | undefined {
  const t = text.trim();
  for (const { re, placeId } of PLACE_PATTERNS) {
    if (re.test(t)) return placeId;
  }
  return undefined;
}

export function detectContactAction(text: string): PromiseContactIntent | undefined {
  const t = text;
  if (/(취소|못\s*갈|못\s*가|못\s*만나|다음\s*에\s*보자|다음\s*에\s*봐|안\s*될\s*것\s*같|안될\s*것\s*같|오늘\s*못|패스)/.test(t)) return 'canceled';
  if (/(늦어|늦을|늦겠|늦는|지각|30\s*분\s*늦|\+\s*30)/.test(t)) return 'late';
  if (/(도착|다\s*와\s*써|거의\s*다\s*왔)/.test(t)) return 'arrived';
  if (/(출발|가는\s*중|가고\s*있|나가고\s*있|지금\s*가)/.test(t)) return 'departed';
  return undefined;
}

export function parsePromiseMessage(text: string, today: GameDate): ParsedPromiseMessage {
  const t = text.trim();
  const dateInfo = parseDateExpression(t, today);
  const timeInfo = parseTimeExpression(t);
  const placeId = parsePlaceExpression(t);
  const hasSlot = Boolean(dateInfo || timeInfo || placeId);

  const lower = t.toLowerCase();
  const strongInvite = STRONG_INVITE_WORDS.some((word) => t.includes(word));
  const weakInvite = WEAK_INVITE_WORDS.some((word) => t.includes(word) || lower.includes(word));
  const invite = strongInvite || (weakInvite && hasSlot);

  const contactAction = detectContactAction(t);

  return {
    date: dateInfo?.date,
    dateExplicit: Boolean(dateInfo?.explicit),
    hour: timeInfo?.hour,
    minute: timeInfo?.minute ?? 0,
    placeId,
    invite,
    contactAction,
    acceptPending: ACCEPT_PENDING_RE.test(t) && !hasSlot && !strongInvite,
    declinePending: DECLINE_PENDING_RE.test(t) && !hasSlot && !strongInvite,
  };
}
