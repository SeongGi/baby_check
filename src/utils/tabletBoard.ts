// 태블릿 상태판과 7일 그래프가 쓰는 순수 계산 함수입니다. 노드에서 바로 실행해 테스트하므로 React를 가져오지 않습니다.
import type { BabyLogEntry } from '../types';

const MINUTE = 60_000;
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

export interface DailyTotals {
  start: number; // 그날 현지 자정의 시각
  label: string; // M/D
  dayName: string; // 일부터 토까지 한 글자
  formulaMl: number;
  stools: number;
  urines: number;
}

/** 지난 시간을 `방금`, `N분 전`, `H시간 전`, `H시간 M분 전`으로 적습니다. 1분 미만이거나 미래이면 `방금`입니다. */
export const formatAgo = (from: number, now: number): string => {
  const minutes = Math.floor((now - from) / MINUTE);
  if (!(minutes >= 1)) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}시간 전` : `${hours}시간 ${rest}분 전`;
};

/** `12월 11일 (목)` 모양의 날짜 줄입니다. */
export const formatBoardDate = (now: number): string => {
  const date = new Date(now);
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${DAY_NAMES[date.getDay()]})`;
};

/** `types`에 든 종류 가운데 timestamp가 가장 큰 기록을 돌려줍니다. 목록 순서에 기대지 않으며 없으면 undefined입니다. */
export const findLatest = (
  logs: BabyLogEntry[],
  types: BabyLogEntry['type'][],
): BabyLogEntry | undefined => {
  let latest: BabyLogEntry | undefined;
  for (const log of logs) {
    if (!types.includes(log.type)) continue;
    if (!latest || log.timestamp > latest.timestamp) latest = log;
  }
  return latest;
};

/** 오늘을 포함한 최근 `days`일의 수유량과 기저귀 횟수를 오래된 날부터 돌려줍니다. 하루의 경계는 기기 현지 자정입니다. */
export const getDailyTotals = (logs: BabyLogEntry[], now: number, days = 7): DailyTotals[] => {
  const result: DailyTotals[] = [];
  for (let index = 0; index < days; index += 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - (days - 1 - index));
    date.setHours(0, 0, 0, 0);
    // 자정에 서머타임이 바뀌는 시간대에서 날짜 칸이 겹치지 않도록 다음 날 자정을 날짜로 새로 만듭니다.
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    const start = date.getTime();
    const end = next.getTime();
    let formulaMl = 0;
    let stools = 0;
    let urines = 0;
    for (const log of logs) {
      if (log.timestamp < start || log.timestamp >= end) continue;
      if (log.type === 'formula') formulaMl += Number(log.amount) || 0;
      else if (log.type === 'stool') stools += 1;
      else if (log.type === 'urine') urines += 1;
    }
    result.push({
      start,
      label: `${date.getMonth() + 1}/${date.getDate()}`,
      dayName: DAY_NAMES[date.getDay()],
      formulaMl,
      stools,
      urines,
    });
  }
  return result;
};
