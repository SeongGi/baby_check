// 이유식 통계의 순수 계산 모음입니다. 노드 시험이 이 파일을 바로 실행하므로 React와 react-native를 가져오지 않습니다.
// 타입은 import type으로만 가져오고 enum, namespace, 매개변수 속성처럼 타입 제거로 사라지지 않는 문법은 쓰지 않습니다.
import type { BabyFoodLog, BabyLogEntry } from '../types';

export interface BabyFoodSummary {
  count: number; // 기간 안의 이유식 기록 수
  activeDays: number; // 이유식을 한 번이라도 먹은 현지 날짜 수
  grams: { total: number; meals: number }; // g으로 양을 적은 기록의 합(소수 1자리)과 횟수
  ml: { total: number; meals: number };
  reactions: { good: number; normal: number; refused: number }; // 낯선 값과 빈 값은 세지 않습니다
  topMenus: { menu: string; count: number }[]; // 많은 순, 같으면 최근에 먹은 순, 최대 5개
  newMenus: string[]; // 모든 기록을 통틀어 처음 먹은 때가 기간 안인 메뉴, 최근 순. range가 없으면 []
  allergies: { id: string; menu: string; timestamp: number }[]; // allergy === true, 최근 순, 전부
}

const TOP_MENU_LIMIT = 5;
const NO_MENU = '메뉴 없음';

const menuOf = (log: BabyFoodLog): string => (typeof log.menu === 'string' ? log.menu.trim() : '');
const roundOne = (value: number) => Math.round(value * 10) / 10;

/** 기간은 start 이상 end 미만이고 range가 없으면 전체입니다. 입력 배열은 바꾸지 않습니다. */
export const summarizeBabyFood = (
  logs: readonly BabyLogEntry[],
  range?: { start: number; end: number },
): BabyFoodSummary => {
  const all = logs.filter((log): log is BabyFoodLog => log.type === 'babyFood' && Number.isFinite(log.timestamp));
  const inRange = (timestamp: number) => !range || (timestamp >= range.start && timestamp < range.end);
  // 최근 순으로 세워 두면 메뉴 동점 순서와 알레르기 목록 순서가 그대로 따라옵니다.
  const selected = all.filter(log => inRange(log.timestamp)).sort((a, b) => b.timestamp - a.timestamp);

  const days = new Set<string>();
  const grams = { total: 0, meals: 0 };
  const ml = { total: 0, meals: 0 };
  const reactions = { good: 0, normal: 0, refused: 0 };
  const menuCounts = new Map<string, number>();
  const allergies: BabyFoodSummary['allergies'] = [];

  for (const log of selected) {
    const date = new Date(log.timestamp);
    days.add(`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`);

    const menu = menuOf(log);
    if (menu) menuCounts.set(menu, (menuCounts.get(menu) ?? 0) + 1);

    if (typeof log.amount === 'number' && Number.isFinite(log.amount) && log.amount > 0) {
      const unit = log.unit ?? 'g';
      const bucket = unit === 'g' ? grams : unit === 'ml' ? ml : null;
      if (bucket) {
        bucket.total += log.amount;
        bucket.meals += 1;
      }
    }

    if (log.reaction === 'good' || log.reaction === 'normal' || log.reaction === 'refused') reactions[log.reaction] += 1;
    if (log.allergy === true) allergies.push({ id: log.id, menu: menu || NO_MENU, timestamp: log.timestamp });
  }

  grams.total = roundOne(grams.total);
  ml.total = roundOne(ml.total);

  // sort는 순서를 보존하므로 횟수가 같으면 최근에 먹은 메뉴가 앞에 남습니다.
  const topMenus = Array.from(menuCounts, ([menu, count]) => ({ menu, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, TOP_MENU_LIMIT);

  let newMenus: string[] = [];
  if (range) {
    const firstEaten = new Map<string, number>();
    for (const log of all) {
      const menu = menuOf(log);
      if (!menu) continue;
      const first = firstEaten.get(menu);
      if (first === undefined || log.timestamp < first) firstEaten.set(menu, log.timestamp);
    }
    newMenus = Array.from(firstEaten)
      .filter(([, first]) => inRange(first))
      .sort((a, b) => b[1] - a[1])
      .map(([menu]) => menu);
  }

  return { count: selected.length, activeDays: days.size, grams, ml, reactions, topMenus, newMenus, allergies };
};

/** 천 단위 쉼표를 넣습니다. toLocaleString은 엔진마다 결과가 달라 정규식을 씁니다. */
export const formatNumber = (value: number): string => {
  const [integer, decimal] = String(value).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimal === undefined ? grouped : `${grouped}.${decimal}`;
};

/** `840g · 360ml` 모양입니다. 없는 단위는 빼고 둘 다 없으면 빈 문자열입니다. */
export const formatBabyFoodTotals = (summary: Pick<BabyFoodSummary, 'grams' | 'ml'>): string => {
  const parts: string[] = [];
  if (summary.grams.total > 0) parts.push(`${formatNumber(summary.grams.total)}g`);
  if (summary.ml.total > 0) parts.push(`${formatNumber(summary.ml.total)}ml`);
  return parts.join(' · ');
};
