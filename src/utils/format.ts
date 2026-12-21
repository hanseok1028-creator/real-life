/** 숫자를 한국 돈 표기로 바꾼다. (예: 32000000 -> "3,200만 원") */
export function formatKoreanMoney(amount: number): string {
  if (amount === 0) return '0원';

  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(amount));

  const eok = Math.floor(abs / 100_000_000);
  const man = Math.floor((abs % 100_000_000) / 10_000);
  const won = abs % 10_000;

  const parts: string[] = [];
  if (eok > 0) parts.push(`${eok.toLocaleString('ko-KR')}억`);
  if (man > 0) parts.push(`${man.toLocaleString('ko-KR')}만`);
  if (won > 0) parts.push(`${won.toLocaleString('ko-KR')}`);

  if (won > 0) {
    return `${sign}${parts.join(' ')}원`;
  }
  return `${sign}${parts.join(' ')} 원`;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

/** 예: "12월 21일 (월)" */
export function formatKoreanDate(date: Date): string {
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const weekday = WEEKDAYS[date.getDay()];
  return `${month}월 ${day}일 (${weekday})`;
}

/** 예: "18:13" */
export function formatTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** 바이트 수를 읽기 쉬운 형태로 바꾼다 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
