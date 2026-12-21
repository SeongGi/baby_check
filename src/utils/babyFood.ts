// 이유식 기록의 순수 함수 모음입니다. 노드 시험이 이 파일을 바로 실행하므로 React와 react-native를 가져오지 않습니다.
// 타입은 import type으로만 가져오고 enum, namespace, 매개변수 속성처럼 타입 제거로 사라지지 않는 문법은 쓰지 않습니다.
import type { BabyFoodLog, BabyFoodReaction, BabyFoodUnit } from '../types';

export const BABY_FOOD_COLOR = '#8FAE5D';
export const BABY_FOOD_MENU_MAX = 40;
export const BABY_FOOD_AMOUNT_MAX = 2000;
export const BABY_FOOD_REACTION_LABEL: Record<BabyFoodReaction, string> = {
  good: '잘 먹었어요',
  normal: '보통',
  refused: '잘 안 먹었어요',
};

export type BabyFoodInput = {
  menu: string;
  amountText: string;
  unit: BabyFoodUnit;
  reaction?: BabyFoodReaction;
  allergy: boolean;
};

export type BabyFoodFields = Pick<BabyFoodLog, 'menu' | 'amount' | 'unit' | 'reaction' | 'allergy'>;

const isReaction = (value: unknown): value is BabyFoodReaction =>
  value === 'good' || value === 'normal' || value === 'refused';

/** 입력을 검사해 저장할 칸을 돌려줍니다. 입력이 틀리면 화면에 띄울 문구가 나옵니다. */
export const parseBabyFoodInput = (input: BabyFoodInput):
  { ok: true; fields: BabyFoodFields } | { ok: false; message: string } => {
  const menu = input.menu.trim();
  if (!menu) return { ok: false, message: '메뉴를 입력해 주세요.' };
  if (Array.from(menu).length > BABY_FOOD_MENU_MAX) {
    return { ok: false, message: `메뉴는 ${BABY_FOOD_MENU_MAX}자 이내로 입력해 주세요.` };
  }

  const fields: BabyFoodFields = { menu };

  const amountText = input.amountText.replace(/,/g, '.').trim();
  if (amountText) {
    const invalid = { ok: false as const, message: `먹은 양은 0보다 크고 ${BABY_FOOD_AMOUNT_MAX} 이하로 입력해 주세요.` };
    if (!/^\d+(\.\d+)?$/.test(amountText)) return invalid;
    const amount = Math.round(Number(amountText) * 10) / 10; // 소수 첫째 자리로 반올림
    if (!Number.isFinite(amount) || amount <= 0 || amount > BABY_FOOD_AMOUNT_MAX) return invalid;
    fields.amount = amount;
    fields.unit = input.unit === 'ml' ? 'ml' : 'g';
  }

  if (isReaction(input.reaction)) fields.reaction = input.reaction;
  if (input.allergy === true) fields.allergy = true;
  return { ok: true, fields };
};

/** 최근 기록 순으로 서로 다른 메뉴를 최대 limit개 돌려줍니다. 같은 메뉴는 앞뒤 공백을 지운 뒤 같은 글자면 하나로 봅니다. */
export const recentBabyFoodMenus = (
  logs: readonly { type: string; timestamp: number; menu?: unknown }[],
  limit = 6,
): string[] => {
  const babyFoodLogs = logs.filter(log => log.type === 'babyFood' && typeof log.menu === 'string' && log.menu.trim() !== '');
  const sorted = [...babyFoodLogs].sort((a, b) => b.timestamp - a.timestamp);
  const menus: string[] = [];
  for (const log of sorted) {
    if (menus.length >= limit) break;
    const menu = (log.menu as string).trim();
    if (!menus.includes(menu)) menus.push(menu);
  }
  return menus;
};

/** 타임라인 둘째 줄 문구입니다. 반응과 알레르기 표시를 ' · '로 잇고 둘 다 없으면 '이유식 기록'입니다. */
export const babyFoodSubtitle = (log: Pick<BabyFoodLog, 'reaction' | 'allergy'>): string => {
  const parts: string[] = [];
  if (isReaction(log.reaction)) parts.push(BABY_FOOD_REACTION_LABEL[log.reaction]);
  if (log.allergy === true) parts.push('⚠️ 알레르기 의심');
  return parts.length > 0 ? parts.join(' · ') : '이유식 기록';
};

/** 양 표시입니다. amount가 없거나 유한한 양수가 아니면 빈 문자열이고 있으면 `50g`이나 `120ml`입니다. */
export const formatBabyFoodAmount = (log: Pick<BabyFoodLog, 'amount' | 'unit'>): string => {
  if (typeof log.amount !== 'number' || !Number.isFinite(log.amount) || log.amount <= 0) return '';
  return `${log.amount}${log.unit ?? 'g'}`;
};

/**
 * 수정 저장용입니다. log에서 menu와 선택 칸(amount, unit, reaction, allergy)을 뺀 뒤 fields를 덮어 새 객체를 돌려줍니다.
 * id, type, timestamp, notes, updatedAt과 모르는 칸은 그대로 남기고 입력 객체는 바꾸지 않습니다.
 */
export const applyBabyFoodEdit = <T extends BabyFoodLog>(log: T, fields: BabyFoodFields): T => {
  const next = { ...log } as Record<string, unknown>;
  for (const key of ['menu', 'amount', 'unit', 'reaction', 'allergy']) delete next[key];
  return { ...next, ...fields } as unknown as T;
};

/** 수정 창이 다루는 입력 상태입니다. */
export type BabyFoodEditState = {
  menu: string;
  amountText: string;
  unit: BabyFoodUnit;
  reaction?: BabyFoodReaction;
  allergy: boolean;
};

/** 수정 창을 열 때 채울 상태입니다. 저장된 값이 형식에 맞지 않아도 그대로 옮겨 두고 판단은 buildBabyFoodEdit가 합니다. */
export const babyFoodEditState = (log: BabyFoodLog): BabyFoodEditState => ({
  menu: typeof log.menu === 'string' ? log.menu : '',
  amountText: typeof log.amount === 'number' ? String(log.amount) : '',
  unit: log.unit === 'ml' ? 'ml' : 'g',
  reaction: log.reaction,
  allergy: log.allergy === true,
});

/**
 * 수정 창의 상태로 저장할 기록을 만듭니다. 사용자가 건드리지 않은 메뉴, 양과 단위, 반응은 원래 값을 그대로 둡니다.
 * 그래서 나중 버전이 쓴 낯선 값(예: 다른 단위)이나 범위를 벗어난 옛 값이 메모만 고쳐도 지워지거나 저장을 막지 않습니다.
 */
export const buildBabyFoodEdit = <T extends BabyFoodLog>(log: T, edit: BabyFoodEditState):
  { ok: true; log: T } | { ok: false; message: string } => {
  const initial = babyFoodEditState(log);
  const menuUntouched = edit.menu === initial.menu && typeof log.menu === 'string' && log.menu.trim() !== '';
  const amountUntouched = edit.amountText === initial.amountText && edit.unit === initial.unit;
  const reactionUntouched = edit.reaction === initial.reaction;
  const parsed = parseBabyFoodInput({
    menu: menuUntouched ? '-' : edit.menu,
    amountText: amountUntouched ? '' : edit.amountText,
    unit: edit.unit,
    reaction: edit.reaction,
    allergy: edit.allergy,
  });
  if (!parsed.ok) return parsed;
  const fields: BabyFoodFields = { ...parsed.fields };
  if (menuUntouched) fields.menu = log.menu;
  if (amountUntouched) {
    delete fields.amount;
    delete fields.unit;
    if (log.amount !== undefined) fields.amount = log.amount;
    if (log.unit !== undefined) fields.unit = log.unit;
  }
  if (reactionUntouched) {
    delete fields.reaction;
    if (log.reaction !== undefined) fields.reaction = log.reaction;
  }
  return { ok: true, log: applyBabyFoodEdit(log, fields) };
};
