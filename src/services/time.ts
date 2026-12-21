import type { GameDate, GameTime, LifeStageId, WeatherState } from '../types/game';
import { stageFromAge } from '../constants/lifeStages';
import { hashString } from './rng';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function toUtcMs(date: GameDate): number {
  return Date.UTC(date.year, date.month - 1, date.day);
}

export function fromUtcDate(d: Date): GameDate {
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function dateToGameTime(date: GameDate, hour = 0, minute = 0): GameTime {
  return { year: date.year, month: date.month, day: date.day, hour, minute };
}

export function addDays(date: GameDate, days: number): GameDate {
  const d = new Date(toUtcMs(date) + days * 86_400_000);
  return fromUtcDate(d);
}

export function addMinutes(time: GameTime, minutes: number): GameTime {
  const ms = toUtcMs(time) + time.hour * 3_600_000 + time.minute * 60_000 + minutes * 60_000;
  const d = new Date(ms);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

export function dayIndex(date: GameDate): number {
  return Math.floor(toUtcMs(date) / 86_400_000);
}

export function timeToMinutesOfDay(time: GameTime): number {
  return time.hour * 60 + time.minute;
}

export function weekdayIndex(date: GameDate): number {
  return new Date(toUtcMs(date)).getUTCDay();
}

export function weekdayLabel(date: GameDate): string {
  return WEEKDAYS[weekdayIndex(date)];
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatDateLabel(date: GameDate, withYear = true): string {
  const base = `${date.month}월 ${date.day}일 (${weekdayLabel(date)})`;
  return withYear ? `${date.year}년 ${base}` : base;
}

export function formatTimeShort(time: GameTime): string {
  return `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
}

export function formatGameDateTime(time: GameTime): string {
  return `${time.year}년 ${time.month}월 ${time.day}일 (${weekdayLabel(time)}) ${formatTimeShort(time)}`;
}

export function formatGameClock(time: GameTime): string {
  return `${formatDateLabel(time, false)} ${formatTimeShort(time)}`;
}

/** 만 나이 */
export function getAge(birthDate: GameDate, current: GameDate): number {
  let age = current.year - birthDate.year;
  if (current.month < birthDate.month || (current.month === birthDate.month && current.day < birthDate.day)) {
    age -= 1;
  }
  return Math.max(0, age);
}

export function getStageForAge(age: number): LifeStageId {
  return stageFromAge(age);
}

export function isBirthday(birthDate: GameDate, current: GameDate): boolean {
  return current.month === birthDate.month && current.day === birthDate.day;
}

export function monthKey(time: GameDate): string {
  return `${time.year}-${String(time.month).padStart(2, '0')}`;
}

export function sameDate(a: GameDate, b: GameDate): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function compareDate(a: GameDate, b: GameDate): number {
  return toUtcMs(a) - toUtcMs(b);
}

export function getSeason(month: number): '봄' | '여름' | '가을' | '겨울' {
  if (month >= 3 && month <= 5) return '봄';
  if (month >= 6 && month <= 8) return '여름';
  if (month >= 9 && month <= 11) return '가을';
  return '겨울';
}

/** 날짜 + 시드로 결정되는 게임 날씨 (매일 바뀜) */
export function computeWeather(date: GameDate, seed: number): WeatherState {
  const h = hashString(`${date.year}-${date.month}-${date.day}-${seed}`);
  const r = (h % 1000) / 1000;
  const season = getSeason(date.month);
  const baseTemp: Record<string, [number, number]> = {
    봄: [9, 20],
    여름: [23, 32],
    가을: [10, 21],
    겨울: [-6, 6],
  };
  const [lo, hi] = baseTemp[season];
  const temperatureC = Math.round(lo + (hi - lo) * (((h >> 10) % 100) / 100));
  let condition = '맑음';
  let icon: WeatherState['icon'] = 'sun';
  if (season === '겨울' && r < 0.28) {
    condition = '눈';
    icon = 'snow';
  } else if (season === '여름' && r < 0.32) {
    condition = '비';
    icon = 'rain';
  } else if (r < 0.5) {
    condition = '흐림';
    icon = 'cloud';
  } else if (r < 0.58) {
    condition = season === '겨울' ? '눈' : '비';
    icon = season === '겨울' ? 'snow' : 'rain';
  }
  return { condition, temperatureC, icon, season, isSample: false };
}

/** 한국 공휴일 (고정 공휴일 위주) */
export function getHolidayName(date: GameDate): string | null {
  const key = `${date.month}-${date.day}`;
  const holidays: Record<string, string> = {
    '1-1': '새해',
    '3-1': '삼일절',
    '5-5': '어린이날',
    '6-6': '현충일',
    '8-15': '광복절',
    '10-3': '개천절',
    '10-9': '한글날',
    '12-25': '크리스마스',
  };
  return holidays[key] ?? null;
}

/** 현재 학기 구분 (연도-학기) */
export function currentSemester(date: GameDate): string {
  const first = date.month >= 3 && date.month <= 8;
  return `${date.year}-${first ? 1 : 2}`;
}
