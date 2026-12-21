import assert from 'node:assert/strict';
import {
  BABY_FOOD_COLOR,
  parseBabyFoodInput,
  recentBabyFoodMenus,
  babyFoodSubtitle,
  formatBabyFoodAmount,
  applyBabyFoodEdit,
  babyFoodEditState,
  buildBabyFoodEdit,
} from '../src/utils/babyFood.ts';

const base = { menu: '소고기 애호박 죽', amountText: '', unit: 'g', allergy: false };
const parse = (patch = {}) => parseBabyFoodInput({ ...base, ...patch });

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('색 상수', () => {
  assert.equal(BABY_FOOD_COLOR, '#8FAE5D');
});

test('정상 입력은 모든 칸을 돌려줍니다', () => {
  const result = parse({ menu: '  소고기 죽  ', amountText: '50', unit: 'ml', reaction: 'good', allergy: true });
  assert.deepEqual(result, { ok: true, fields: { menu: '소고기 죽', amount: 50, unit: 'ml', reaction: 'good', allergy: true } });
});

test('메뉴만 있으면 다른 칸의 키가 없습니다', () => {
  const result = parse();
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.fields), ['menu']);
});

test('빈 메뉴와 공백뿐인 메뉴는 틀립니다', () => {
  assert.deepEqual(parse({ menu: '' }), { ok: false, message: '메뉴를 입력해 주세요.' });
  assert.deepEqual(parse({ menu: '   \n ' }), { ok: false, message: '메뉴를 입력해 주세요.' });
});

test('메뉴 길이는 코드 포인트로 40자까지입니다', () => {
  const mixed40 = '🥣'.repeat(20) + '가'.repeat(20);
  assert.equal(mixed40.length > 40, true); // UTF-16 길이로는 60이라 코드 포인트로 세는지 가려냅니다
  assert.equal(parse({ menu: mixed40 }).ok, true);
  const mixed41 = mixed40 + '🍚';
  assert.deepEqual(parse({ menu: mixed41 }), { ok: false, message: '메뉴는 40자 이내로 입력해 주세요.' });
  assert.equal(parse({ menu: ` ${mixed40} ` }).ok, true); // 앞뒤 공백은 세지 않습니다
});

test('빈 양과 공백뿐인 양은 amount와 unit이 모두 없습니다', () => {
  for (const amountText of ['', '   ']) {
    const result = parse({ amountText, unit: 'ml' });
    assert.equal(result.ok, true);
    assert.equal('amount' in result.fields, false);
    assert.equal('unit' in result.fields, false);
  }
});

test("쉼표 소수 '12,5'는 12.5입니다", () => {
  const result = parse({ amountText: '12,5' });
  assert.equal(result.fields.amount, 12.5);
  assert.equal(result.fields.unit, 'g');
});

test('소수 둘째 자리 이하는 첫째 자리로 반올림합니다', () => {
  assert.equal(parse({ amountText: '12.34' }).fields.amount, 12.3);
  assert.equal(parse({ amountText: '0.06' }).fields.amount, 0.1);
});

const amountMessage = '먹은 양은 0보다 크고 2000 이하로 입력해 주세요.';
test('0, 0.04, 음수, 지수 표기, 글자는 양이 틀립니다', () => {
  for (const amountText of ['0', '0.04', '-1', '1e3', '0x10', 'abc', '1.', '.5', '1.2.3']) {
    assert.deepEqual(parse({ amountText }), { ok: false, message: amountMessage }, amountText);
  }
});

test('2000은 맞고 2000.1은 틀립니다', () => {
  assert.equal(parse({ amountText: '2000' }).fields.amount, 2000);
  assert.deepEqual(parse({ amountText: '2000.1' }), { ok: false, message: amountMessage });
});

test('잘못된 reaction은 칸을 만들지 않습니다', () => {
  const result = parse({ reaction: 'great' });
  assert.equal(result.ok, true);
  assert.equal('reaction' in result.fields, false);
  for (const reaction of ['good', 'normal', 'refused']) assert.equal(parse({ reaction }).fields.reaction, reaction);
});

test('allergy가 false이면 키가 없습니다', () => {
  const result = parse({ allergy: false });
  assert.equal('allergy' in result.fields, false);
  assert.equal(parse({ allergy: true }).fields.allergy, true);
});

test('fields에 undefined 값 키가 없습니다', () => {
  const result = parse({ amountText: '', reaction: undefined, allergy: false });
  for (const [key, value] of Object.entries(result.fields)) assert.notEqual(value, undefined, key);
});

const food = (menu, timestamp, extra = {}) => ({ id: `f${timestamp}`, type: 'babyFood', timestamp, menu, ...extra });

test('recentBabyFoodMenus는 입력 순서와 무관하게 최근 순입니다', () => {
  const logs = [food('b', 20), food('c', 30), food('a', 10)];
  assert.deepEqual(recentBabyFoodMenus(logs), ['c', 'b', 'a']);
  assert.deepEqual(recentBabyFoodMenus([...logs].reverse()), ['c', 'b', 'a']);
});

test('recentBabyFoodMenus는 공백을 지운 같은 글자를 하나로 봅니다', () => {
  const logs = [food('죽', 10), food(' 죽 ', 30), food('감자', 20)];
  assert.deepEqual(recentBabyFoodMenus(logs), ['죽', '감자']);
});

test('recentBabyFoodMenus는 다른 종류와 메뉴가 빈 기록을 무시합니다', () => {
  const logs = [
    { id: 'x', type: 'formula', timestamp: 99, amount: 100, menu: '분유' },
    food('', 80), food('   ', 70), { id: 'y', type: 'babyFood', timestamp: 60 }, food(5, 50),
    food('고구마', 40),
  ];
  assert.deepEqual(recentBabyFoodMenus(logs), ['고구마']);
});

test('recentBabyFoodMenus의 limit', () => {
  const logs = Array.from({ length: 10 }, (_, i) => food(`m${i}`, i));
  assert.equal(recentBabyFoodMenus(logs).length, 6);
  assert.deepEqual(recentBabyFoodMenus(logs, 2), ['m9', 'm8']);
  assert.deepEqual(recentBabyFoodMenus(logs, 0), []);
  assert.deepEqual(recentBabyFoodMenus([]), []);
});

test('formatBabyFoodAmount', () => {
  assert.equal(formatBabyFoodAmount({}), '');
  assert.equal(formatBabyFoodAmount({ amount: 50 }), '50g');
  assert.equal(formatBabyFoodAmount({ amount: 120, unit: 'ml' }), '120ml');
  assert.equal(formatBabyFoodAmount({ amount: 12.5, unit: 'g' }), '12.5g');
  for (const amount of [0, -3, NaN, Infinity, '50']) assert.equal(formatBabyFoodAmount({ amount }), '', String(amount));
});

test('babyFoodSubtitle', () => {
  assert.equal(babyFoodSubtitle({}), '이유식 기록');
  assert.equal(babyFoodSubtitle({ allergy: false }), '이유식 기록');
  assert.equal(babyFoodSubtitle({ reaction: 'good' }), '잘 먹었어요');
  assert.equal(babyFoodSubtitle({ reaction: 'normal' }), '보통');
  assert.equal(babyFoodSubtitle({ reaction: 'refused' }), '잘 안 먹었어요');
  assert.equal(babyFoodSubtitle({ allergy: true }), '⚠️ 알레르기 의심');
  assert.equal(babyFoodSubtitle({ reaction: 'refused', allergy: true }), '잘 안 먹었어요 · ⚠️ 알레르기 의심');
});

const fullLog = () => ({
  id: 'abc', type: 'babyFood', timestamp: 1000, updatedAt: 2000, notes: '메모',
  menu: '옛 메뉴', amount: 50, unit: 'ml', reaction: 'good', allergy: true, futureField: { a: 1 },
});

test('applyBabyFoodEdit는 반응, 양, 알레르기를 지우고 나머지를 남깁니다', () => {
  const log = fullLog();
  const result = applyBabyFoodEdit(log, { menu: '새 메뉴' });
  assert.deepEqual(result, {
    id: 'abc', type: 'babyFood', timestamp: 1000, updatedAt: 2000, notes: '메모', menu: '새 메뉴', futureField: { a: 1 },
  });
  for (const key of ['amount', 'unit', 'reaction', 'allergy']) assert.equal(key in result, false, key);
});

test('applyBabyFoodEdit는 새 칸을 덮어씁니다', () => {
  const result = applyBabyFoodEdit(fullLog(), { menu: '감자', amount: 30, unit: 'g', reaction: 'refused' });
  assert.equal(result.menu, '감자');
  assert.equal(result.amount, 30);
  assert.equal(result.unit, 'g');
  assert.equal(result.reaction, 'refused');
  assert.equal('allergy' in result, false);
  assert.equal(result.id, 'abc');
  assert.equal(result.updatedAt, 2000);
  assert.deepEqual(result.futureField, { a: 1 });
});

test('applyBabyFoodEdit는 입력 객체를 바꾸지 않습니다', () => {
  const log = fullLog();
  const result = applyBabyFoodEdit(log, { menu: '새 메뉴' });
  assert.notEqual(result, log);
  assert.deepEqual(log, fullLog());
});


// 화면의 수정 창은 babyFoodEditState로 상태를 채우고 buildBabyFoodEdit로 저장할 기록을 만듭니다.
const editOf = (log, patch = {}) => buildBabyFoodEdit(log, { ...babyFoodEditState(log), ...patch });

test('수정 창: 아무것도 바꾸지 않으면 원래 기록과 같습니다', () => {
  const log = fullLog();
  const result = editOf(log);
  assert.equal(result.ok, true);
  assert.deepEqual(result.log, log);
});

test('수정 창: 반응을 풀고 양을 지우고 알레르기를 끄면 그 칸이 없어지고 나머지는 남습니다', () => {
  const result = editOf(fullLog(), { reaction: undefined, amountText: '', allergy: false });
  assert.equal(result.ok, true);
  assert.deepEqual(result.log, {
    id: 'abc', type: 'babyFood', timestamp: 1000, updatedAt: 2000, notes: '메모', menu: '옛 메뉴', futureField: { a: 1 },
  });
});

test('수정 창: 메뉴와 양과 단위를 바꾸면 새 값이 들어갑니다', () => {
  const result = editOf(fullLog(), { menu: ' 감자 퓨레 ', amountText: '40', unit: 'g' });
  assert.equal(result.ok, true);
  assert.equal(result.log.menu, '감자 퓨레');
  assert.equal(result.log.amount, 40);
  assert.equal(result.log.unit, 'g');
  assert.equal(result.log.reaction, 'good');
});

test('수정 창: 나중 버전의 낯선 반응과 단위는 건드리지 않으면 그대로 남습니다', () => {
  const log = { ...fullLog(), reaction: 'allergic', unit: 'spoon', amount: 2 };
  const result = editOf(log, { allergy: false });
  assert.equal(result.ok, true);
  assert.equal(result.log.reaction, 'allergic');
  assert.equal(result.log.unit, 'spoon');
  assert.equal(result.log.amount, 2);
  assert.equal('allergy' in result.log, false);
});

test('수정 창: 범위 밖의 옛 양이나 소수 둘째 자리 양은 건드리지 않으면 저장을 막지 않고 바뀌지도 않습니다', () => {
  for (const amount of [2500, 0, 12.25]) {
    const result = editOf({ ...fullLog(), amount });
    assert.equal(result.ok, true);
    assert.equal(result.log.amount, amount);
  }
});

test('수정 창: 건드리지 않은 41자 옛 메뉴는 그대로 두고 빈 메뉴로 바꾸면 막습니다', () => {
  const longMenu = '가'.repeat(41);
  const kept = editOf({ ...fullLog(), menu: longMenu });
  assert.equal(kept.ok, true);
  assert.equal(kept.log.menu, longMenu);
  const empty = editOf(fullLog(), { menu: '   ' });
  assert.equal(empty.ok, false);
});

test('수정 창: 양을 고쳐 범위를 벗어나면 막습니다', () => {
  assert.equal(editOf(fullLog(), { amountText: '2000.1' }).ok, false);
});

test('수정 창: 단위만 바꾸면 양은 그대로이고 단위가 바뀝니다', () => {
  const result = editOf(fullLog(), { unit: 'g' });
  assert.equal(result.ok, true);
  assert.equal(result.log.amount, 50);
  assert.equal(result.log.unit, 'g');
});

test('수정 창: 메뉴가 없는 기록은 메뉴를 넣어야 저장됩니다', () => {
  const { menu, ...noMenu } = fullLog();
  assert.equal(editOf(noMenu).ok, false);
  assert.equal(editOf(noMenu, { menu: '쌀미음' }).log.menu, '쌀미음');
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    run();
    console.log(`PASS ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n${error?.stack || error}`);
  }
}
console.log(`\n이유식 시험: ${tests.length - failed}/${tests.length} 통과`);
if (failed) process.exit(1);
