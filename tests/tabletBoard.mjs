import assert from 'node:assert/strict';
import { formatAgo, formatBoardDate, findLatest, getDailyTotals } from '../src/utils/tabletBoard.ts';
import { isWideDashboard, getDashboardLayout, WIDE_DASHBOARD_MIN_WIDTH } from '../src/utils/layout.ts';

// 로컬 시간대 기준으로 고정한 현재 시각입니다. 2026-11-27 15:00
const NOW = new Date(2026, 10, 27, 15, 0).getTime();
const at = (month, day, hour = 10, minute = 0) => new Date(2026, month - 1, day, hour, minute).getTime();
const MINUTE = 60_000;

let seq = 0;
const id = () => `log-${seq += 1}`;
const formula = (ts, amount = 100) => ({ id: id(), type: 'formula', timestamp: ts, amount });
const urine = ts => ({ id: id(), type: 'urine', timestamp: ts, wetness: 'medium', color: 'normal' });
const stool = ts => ({ id: id(), type: 'stool', timestamp: ts, color: 'yellow', consistency: 'soft', amount: 'medium' });
const diary = (ts, text = '오늘의 한 줄') => ({ id: id(), type: 'diary', timestamp: ts, diaryDate: '2026-11-27', authorRole: 'mom', notes: text });

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('1. formatAgo: 1분 미만은 방금입니다', () => {
  assert.equal(formatAgo(NOW, NOW), '방금');
  assert.equal(formatAgo(NOW - 59_999, NOW), '방금');
});

test('2. formatAgo: 60분 미만은 N분 전입니다', () => {
  assert.equal(formatAgo(NOW - MINUTE, NOW), '1분 전');
  assert.equal(formatAgo(NOW - 59 * MINUTE, NOW), '59분 전');
});

test('3. formatAgo: 한 시간 이상은 H시간 전이고 남는 분이 있으면 H시간 M분 전입니다', () => {
  assert.equal(formatAgo(NOW - 60 * MINUTE, NOW), '1시간 전');
  assert.equal(formatAgo(NOW - 125 * MINUTE, NOW), '2시간 5분 전');
  assert.equal(formatAgo(NOW - 26 * 60 * MINUTE, NOW), '26시간 전');
});

test('4. formatAgo: 음수(기록이 미래)나 깨진 값은 방금입니다', () => {
  assert.equal(formatAgo(NOW + 10 * MINUTE, NOW), '방금');
  assert.equal(formatAgo(Number.NaN, NOW), '방금');
});

test('5. findLatest: 순서가 섞여도 timestamp가 가장 큰 기록을 찾습니다', () => {
  const older = stool(at(11, 27, 8));
  const newest = urine(at(11, 27, 13));
  const middle = stool(at(11, 27, 10));
  const found = findLatest([older, newest, middle], ['stool', 'urine']);
  assert.equal(found, newest);
  assert.equal(findLatest([middle, older, newest], ['stool', 'urine']), newest);
});

test('6. findLatest: 종류를 거르고 없으면 undefined입니다', () => {
  const logs = [formula(at(11, 27, 14)), stool(at(11, 27, 9))];
  assert.equal(findLatest(logs, ['stool', 'urine']), logs[1]);
  assert.equal(findLatest(logs, ['urine']), undefined);
  assert.equal(findLatest([], ['stool', 'urine']), undefined);
});

test('7. getDailyTotals: 오늘을 포함한 7일을 오래된 날부터 돌려줍니다', () => {
  const days = getDailyTotals([], NOW);
  assert.equal(days.length, 7);
  assert.deepEqual(days.map(day => day.label), ['11/21', '11/22', '11/23', '11/24', '11/25', '11/26', '11/27']);
  assert.deepEqual(days.map(day => day.dayName), ['토', '일', '월', '화', '수', '목', '금']);
  assert.equal(days[0].start, new Date(2026, 10, 21).getTime());
  assert.equal(days[6].start, new Date(2026, 10, 27).getTime());
});

test('8. getDailyTotals: 수유량 합과 대변 소변 횟수를 날마다 셉니다', () => {
  const logs = [
    formula(at(11, 27, 9), 120), formula(at(11, 27, 13), 80), stool(at(11, 27, 10)), urine(at(11, 27, 11)), urine(at(11, 27, 12)),
    formula(at(11, 26, 9), 150), stool(at(11, 26, 9)),
  ];
  const days = getDailyTotals(logs, NOW);
  assert.deepEqual([days[6].formulaMl, days[6].stools, days[6].urines], [200, 1, 2]);
  assert.deepEqual([days[5].formulaMl, days[5].stools, days[5].urines], [150, 1, 0]);
  assert.deepEqual([days[0].formulaMl, days[0].stools, days[0].urines], [0, 0, 0]);
});

test('9. getDailyTotals: 자정 경계 기록은 시작 시각 포함, 끝 시각 제외로 나뉩니다', () => {
  const logs = [
    formula(new Date(2026, 10, 27, 0, 0, 0, 0).getTime(), 100), // 오늘 00:00
    formula(new Date(2026, 10, 26, 23, 59, 59, 999).getTime(), 50), // 어제 마지막 순간
    formula(new Date(2026, 10, 21, 0, 0, 0, 0).getTime(), 70), // 7일 구간의 첫 순간
    formula(new Date(2026, 10, 20, 23, 59, 59, 999).getTime(), 999), // 구간 밖
  ];
  const days = getDailyTotals(logs, NOW);
  assert.equal(days[6].formulaMl, 100);
  assert.equal(days[5].formulaMl, 50);
  assert.equal(days[0].formulaMl, 70);
  assert.equal(days.reduce((sum, day) => sum + day.formulaMl, 0), 220);
});

test('10. getDailyTotals: 일기와 댓글 기록은 무시합니다', () => {
  const logs = [diary(at(11, 27, 9)), { ...diary(at(11, 27, 10)), type: 'diaryComment', parentId: 'x' }, formula(at(11, 27, 9), 60)];
  const days = getDailyTotals(logs, NOW);
  assert.deepEqual([days[6].formulaMl, days[6].stools, days[6].urines], [60, 0, 0]);
});

test('11. getDailyTotals: 빈 목록은 0이 채워진 7개이고 days로 길이를 바꿀 수 있습니다', () => {
  const days = getDailyTotals([], NOW);
  assert.equal(days.length, 7);
  assert.ok(days.every(day => day.formulaMl === 0 && day.stools === 0 && day.urines === 0));
  assert.equal(getDailyTotals([], NOW, 3).length, 3);
});

test('12. formatBoardDate: 월 일 (요일) 모양입니다', () => {
  assert.equal(formatBoardDate(NOW), '11월 27일 (금)');
  assert.equal(formatBoardDate(new Date(2026, 11, 10, 8, 0).getTime()), '12월 10일 (목)');
  assert.equal(formatBoardDate(new Date(2026, 0, 4, 23, 59).getTime()), '1월 4일 (일)');
});

test('13. isWideDashboard: 폭 900 이상이고 가로가 더 길 때만 참입니다', () => {
  assert.equal(WIDE_DASHBOARD_MIN_WIDTH, 900);
  assert.equal(isWideDashboard(1280, 800), true);
  assert.equal(isWideDashboard(900, 600), true);
  assert.equal(isWideDashboard(899, 600), false); // 폭 부족
  assert.equal(isWideDashboard(880, 1100), false); // 펼친 폴드 세로
  assert.equal(isWideDashboard(1000, 1000), false); // 정사각형
  assert.equal(isWideDashboard(800, 1280), false); // 태블릿 세로
  assert.equal(isWideDashboard(390, 844), false);
});

test('14. 수유량이 숫자가 아닌 기록은 0으로 세어 합계가 NaN이 되지 않습니다', () => {
  const broken = { id: id(), type: 'formula', timestamp: at(11, 27, 9) };
  const days = getDailyTotals([broken, formula(at(11, 27, 10), 120)], NOW);
  assert.equal(days[6].formulaMl, 120);
  assert.ok(days.every(day => Number.isFinite(day.formulaMl)));
});

test('15. 자정에 서머타임이 바뀌는 시간대에서도 날짜 칸이 겹치지 않습니다', () => {
  const days = getDailyTotals([], NOW);
  for (let index = 1; index < days.length; index += 1) {
    const prev = new Date(days[index - 1].start);
    const expected = new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1).getTime();
    assert.equal(days[index].start, expected);
  }
});

test('16. 화면 크기로 휴대폰, 가로 태블릿, 세로 태블릿 배치를 고릅니다', () => {
  assert.equal(getDashboardLayout(390, 844), 'phone');
  assert.equal(getDashboardLayout(844, 390), 'phone'); // 휴대폰 가로
  assert.equal(getDashboardLayout(599, 1000), 'phone'); // 짧은 변이 600 미만
  assert.equal(getDashboardLayout(1280, 800), 'wide');
  assert.equal(getDashboardLayout(900, 600), 'wide');
  assert.equal(getDashboardLayout(800, 1280), 'tall'); // 태블릿 세로
  assert.equal(getDashboardLayout(600, 1024), 'tall');
  assert.equal(getDashboardLayout(880, 1100), 'tall'); // 펼친 폴드 세로
  assert.equal(getDashboardLayout(800, 700), 'tall'); // 폭이 900 미만인 가로
  assert.equal(getDashboardLayout(1000, 1000), 'tall'); // 정사각형
});

let failed = 0;
for (const [name, run] of tests) {
  try {
    run();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}`);
    console.log(error);
  }
}
console.log(failed === 0 ? `\n${tests.length}개 통과` : `\n${failed}개 실패`);
if (failed > 0) process.exitCode = 1;
