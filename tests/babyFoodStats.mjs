import assert from 'node:assert/strict';
import { summarizeBabyFood, formatBabyFoodTotals, formatNumber } from '../src/utils/babyFoodStats.ts';

// 로컬 시간대 기준의 2026년 12월 시각입니다.
const at = (day, hour = 10, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();
const WEEK = { start: at(16, 0), end: at(23, 0) };

let seq = 0;
const food = (timestamp, patch = {}) => ({ id: `food-${seq += 1}`, type: 'babyFood', timestamp, menu: '쌀미음', ...patch });

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('빈 입력은 모두 0이고 목록이 비어 있습니다', () => {
  assert.deepEqual(summarizeBabyFood([], WEEK), {
    count: 0,
    activeDays: 0,
    grams: { total: 0, meals: 0 },
    ml: { total: 0, meals: 0 },
    reactions: { good: 0, normal: 0, refused: 0 },
    topMenus: [],
    newMenus: [],
    allergies: [],
  });
});

test('기간은 start를 포함하고 end를 제외합니다', () => {
  const logs = [food(WEEK.start - 1), food(WEEK.start), food(WEEK.end - 1), food(WEEK.end)];
  assert.equal(summarizeBabyFood(logs, WEEK).count, 2);
});

test('range가 없으면 전체를 세고 newMenus는 빈 목록입니다', () => {
  const logs = [food(at(1)), food(at(20), { menu: '단호박죽' }), food(at(30))];
  const summary = summarizeBabyFood(logs);
  assert.equal(summary.count, 3);
  assert.deepEqual(summary.newMenus, []);
});

test('깨진 timestamp와 다른 종류의 기록은 뺍니다', () => {
  const logs = [
    food(Number.NaN),
    food(Number.POSITIVE_INFINITY),
    food(undefined),
    food('1234'),
    { id: 'f', type: 'formula', timestamp: at(20), amount: 100 },
    food(at(20)),
  ];
  assert.equal(summarizeBabyFood(logs).count, 1);
  assert.equal(summarizeBabyFood(logs, WEEK).count, 1);
});

test('g과 ml는 따로 더하고 단위 없음과 null은 g이며 낯선 단위는 뺍니다', () => {
  const summary = summarizeBabyFood([
    food(at(20), { amount: 100, unit: 'g' }),
    food(at(20), { amount: 40 }),
    food(at(20), { amount: 5, unit: null }),
    food(at(20), { amount: 90, unit: 'ml' }),
    food(at(20), { amount: 3, unit: 'oz' }),
  ]);
  assert.deepEqual(summary.grams, { total: 145, meals: 3 });
  assert.deepEqual(summary.ml, { total: 90, meals: 1 });
  assert.equal(summary.count, 5);
});

test('0, 음수, NaN, 무한대, 문자열 양은 합계에서 빼고 횟수에는 넣습니다', () => {
  const amounts = [0, -5, Number.NaN, Number.POSITIVE_INFINITY, '50', null, undefined];
  const summary = summarizeBabyFood(amounts.map(amount => food(at(20), { amount, unit: 'g' })));
  assert.deepEqual(summary.grams, { total: 0, meals: 0 });
  assert.deepEqual(summary.ml, { total: 0, meals: 0 });
  assert.equal(summary.count, amounts.length);
});

test('소수 합은 소수 1자리로 맞춥니다', () => {
  const summary = summarizeBabyFood([
    food(at(20), { amount: 0.1 }),
    food(at(20), { amount: 0.2 }),
    food(at(20), { amount: 0.1, unit: 'ml' }),
    food(at(20), { amount: 0.2, unit: 'ml' }),
  ]);
  assert.equal(summary.grams.total, 0.3);
  assert.equal(summary.ml.total, 0.3);
});

test('낯선 반응과 빈 반응은 세지 않습니다', () => {
  const reactions = ['good', 'good', 'normal', 'refused', 'love', '', null, undefined, 'toString'];
  const summary = summarizeBabyFood(reactions.map(reaction => food(at(20), { reaction })));
  assert.deepEqual(summary.reactions, { good: 2, normal: 1, refused: 1 });
});

test('메뉴는 앞뒤 공백을 지운 뒤 합칩니다', () => {
  const summary = summarizeBabyFood([food(at(20), { menu: ' 쌀미음 ' }), food(at(19), { menu: '쌀미음' }), food(at(18), { menu: '쌀 미음' })]);
  assert.deepEqual(summary.topMenus, [{ menu: '쌀미음', count: 2 }, { menu: '쌀 미음', count: 1 }]);
});

test("메뉴가 없으면 횟수에는 넣고 메뉴 집계에서 빼며 알레르기 목록에는 '메뉴 없음'입니다", () => {
  const logs = [
    food(at(20), { id: 'a', menu: '', allergy: true }),
    food(at(19), { id: 'b', menu: '   ', allergy: true }),
    food(at(18), { id: 'c', menu: undefined, allergy: true }),
    food(at(17), { id: 'd', menu: 7 }),
  ];
  const summary = summarizeBabyFood(logs, WEEK);
  assert.equal(summary.count, 4);
  assert.deepEqual(summary.topMenus, []);
  assert.deepEqual(summary.newMenus, []);
  assert.deepEqual(summary.allergies.map(item => item.menu), ['메뉴 없음', '메뉴 없음', '메뉴 없음']);
});

test('topMenus는 많은 순이고 같으면 최근에 먹은 순이며 5개까지입니다', () => {
  const logs = [
    food(at(10), { menu: '가' }),
    food(at(11), { menu: '나' }),
    food(at(12), { menu: '다' }),
    food(at(13), { menu: '라' }),
    food(at(14), { menu: '마' }),
    food(at(15), { menu: '바' }),
    food(at(1), { menu: '사' }),
    food(at(2), { menu: '사' }),
    food(at(16), { menu: '가' }),
  ];
  assert.deepEqual(summarizeBabyFood(logs).topMenus, [
    { menu: '가', count: 2 },
    { menu: '사', count: 2 },
    { menu: '바', count: 1 },
    { menu: '마', count: 1 },
    { menu: '라', count: 1 },
  ]);
});

test('newMenus는 기간 전에 먹은 메뉴를 빼고 처음 먹은 때가 늦은 순입니다', () => {
  const logs = [
    food(at(20), { menu: '쌀미음' }),
    food(at(1), { menu: '쌀미음 ' }), // 기간 전에 먹었으므로 새 메뉴가 아닙니다.
    food(at(17), { menu: '단호박죽' }),
    food(at(22), { menu: '단호박죽' }), // 처음 먹은 때는 17일입니다.
    food(at(19), { menu: '소고기죽' }),
    food(WEEK.end, { menu: '배퓌레' }), // 기간 뒤에 처음 먹었습니다.
  ];
  assert.deepEqual(summarizeBabyFood(logs, WEEK).newMenus, ['소고기죽', '단호박죽']);
});

test('activeDays는 현지 날짜 수입니다', () => {
  const logs = [food(at(16, 0)), food(at(16, 23, 59)), food(at(17, 0)), food(at(20, 12))];
  assert.equal(summarizeBabyFood(logs, WEEK).activeDays, 3);
  // 같은 날의 처음과 끝은 하루이고, 일자가 같아도 달이나 해가 다르면 다른 날입니다.
  assert.equal(summarizeBabyFood([food(at(16, 0)), food(at(16, 23, 59))]).activeDays, 1);
  const sameDate = [new Date(2026, 10, 16, 10), new Date(2026, 11, 16, 10), new Date(2025, 11, 16, 10)].map(date => food(date.getTime()));
  assert.equal(summarizeBabyFood(sameDate).activeDays, 3);
});

test('알레르기는 true만 최근 순으로 전부 담습니다', () => {
  const logs = [
    food(at(1), { id: 'old', allergy: true }),
    food(at(20), { id: 'yes', allergy: 'true' }),
    food(at(20), { id: 'one', allergy: 1 }),
    food(at(20), { id: 'no', allergy: false }),
    ...Array.from({ length: 6 }, (_, index) => food(at(10 + index), { id: `n${index}`, menu: ' 달걀 ', allergy: true })),
  ];
  const { allergies } = summarizeBabyFood(logs);
  assert.deepEqual(allergies.map(item => item.id), ['n5', 'n4', 'n3', 'n2', 'n1', 'n0', 'old']);
  assert.deepEqual(allergies[0], { id: 'n5', menu: '달걀', timestamp: at(15) });
});

test('입력 배열과 기록을 바꾸지 않습니다', () => {
  const logs = [food(at(17), { amount: 1, allergy: true }), food(at(20), { menu: ' 죽 ' }), food(at(18))];
  const before = structuredClone(logs);
  const order = [...logs];
  summarizeBabyFood(logs, WEEK);
  summarizeBabyFood(logs);
  assert.deepEqual(logs, before);
  logs.forEach((log, index) => assert.equal(log, order[index]));
});

test('formatNumber는 천 단위 쉼표를 넣습니다', () => {
  assert.equal(formatNumber(999), '999');
  assert.equal(formatNumber(1000), '1,000');
  assert.equal(formatNumber(1240.5), '1,240.5');
  assert.equal(formatNumber(1234567), '1,234,567');
  assert.equal(formatNumber(1.2345), '1.2345'); // 소수부에는 넣지 않습니다
});

test('formatBabyFoodTotals는 있는 단위만 적습니다', () => {
  const totals = (g, ml) => formatBabyFoodTotals({ grams: { total: g, meals: g ? 1 : 0 }, ml: { total: ml, meals: ml ? 1 : 0 } });
  assert.equal(totals(840, 360), '840g · 360ml');
  assert.equal(totals(1240.5, 0), '1,240.5g');
  assert.equal(totals(0, 1000), '1,000ml');
  assert.equal(totals(0, 0), '');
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
console.log(`\n이유식 통계 시험: ${tests.length - failed}/${tests.length} 통과`);
if (failed) process.exit(1);
