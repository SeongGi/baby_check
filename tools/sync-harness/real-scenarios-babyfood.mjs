// 실제 서버 모드 시나리오: 이유식 기록(babyFood)의 두 기기 동기화(설계 docs/baby-food/02-설계.md 8장 2번).
// 실제 Worker 코드(server/src/index.ts)를 서버 프로세스로 띄우고 기기마다 프로세스를 따로 띄웁니다.
// 기기 이름은 모두 sbf 접두어라서 저장 파일이 겹치지 않습니다.
//   BF1. A가 이유식 기록(메뉴, 양, 단위, 반응, 알레르기, 메모)을 더하고 동기화하면 B가 받은 기록의 모든 칸이 같다.
//   BF2. B가 그 기록의 메뉴를 고치고 반응 칸을 지워 동기화하면 A에서 메뉴가 바뀌고 반응 칸이 없다.
//   BF4. 1.8.6 앱의 수정 저장처럼 B가 받은 객체 전체를 복사해 메모와 시각만 바꿔 저장하고 동기화하면 A에서 나머지 칸이 그대로다.
//   BF3. A가 지우면 B에서도 사라지고 다시 동기화해도 돌아오지 않는다.
//
// 이 파일은 새 종류를 모르는 1.8.6 저장소 코드에서도 돌아야 하므로 src/utils/babyFood.ts를 가져오지 않고 기록 객체를 직접 만듭니다.
// 기기 명령은 device-real.mjs의 addLog, updateLog, deleteLog와 동기화, 기록 조회 명령만 씁니다.
//
// 실행: bash tools/sync-harness/verify.sh scenario real-scenarios-babyfood.mjs
//       HARNESS_ONLY=BF2 bash tools/sync-harness/verify.sh scenario real-scenarios-babyfood.mjs   (일부만)
import assert from 'node:assert/strict';
import { startRealHarness } from './real-harness.mjs';

const ONLY = process.env.HARNESS_ONLY ? process.env.HARNESS_ONLY.split(',').map((s) => s.trim()) : null;
const results = [];

// ────────────── 시나리오 뼈대 ──────────────
const scenario = async (id, title, deviceNames, fn) => {
  if (ONLY && !ONLY.includes(id)) return;
  const started = Date.now();
  let harness = null;
  try {
    harness = await startRealHarness({ devices: deviceNames });
    const { server, devices } = harness;
    await fn({ harness, server, adapter: server.adapter, devices: deviceNames.map((name) => devices[name]) });
    results.push(true);
    console.log(`PASS [${id}] ${title} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (error) {
    results.push(false);
    console.log(`FAIL [${id}] ${title} (${((Date.now() - started) / 1000).toFixed(1)}s)\n     ${error?.stack || error}`);
  } finally {
    await harness?.stop().catch(() => undefined);
  }
};

// ────────────── 서버와 기기 도우미 ──────────────
const newKey = async (device) => (await device.send('newFamilyKey')).key;
const joinKey = (device, key) => device.send('setProfile', { patch: { syncKey: key } });
const createRound = (device, key) => device.send('syncWithCloud', { syncKey: key, allowFamilyCreation: true });

/** 가족이 이미 연결된 기기의 동기화를 한 번 돌립니다. */
async function sync(device) {
  const result = await device.send('syncWithCloud', { allowFamilyCreation: false });
  assert.equal(result.success, true, `${device.name} 동기화 실패: ${result.error}`);
  return result;
}

const logsOf = async (device) => (await device.send('getLogs')).logs;
const findLog = async (device, id) => (await logsOf(device)).find((log) => log.id === id);

const FOOD_KEYS = ['menu', 'amount', 'unit', 'reaction', 'allergy', 'notes'];
/** 이유식 칸만 뽑습니다. 값이 없는 칸은 키째 뺍니다(undefined와 없음을 구분하려고 키 유무까지 비교합니다). */
const foodFields = (log) => {
  assert.ok(log, '기록을 찾지 못했다');
  return Object.fromEntries(FOOD_KEYS.filter((key) => key in log).map((key) => [key, log[key]]));
};

const FULL_FOOD = {
  type: 'babyFood', menu: '소고기 애호박 죽', amount: 85.5, unit: 'ml', reaction: 'good', allergy: true, notes: '새 재료 첫 시도',
};
const EXPECTED_FULL = { menu: '소고기 애호박 죽', amount: 85.5, unit: 'ml', reaction: 'good', allergy: true, notes: '새 재료 첫 시도' };

/** A가 가족을 만들고 B가 붙은 상태에서 A가 이유식 기록 하나를 더한 뒤 두 기기가 같은 기록을 갖게 합니다. */
async function startWithFood(A, B) {
  const key = await newKey(A);
  assert.equal((await createRound(A, key)).success, true);
  await joinKey(B, key);
  await sync(B);
  const saved = (await A.send('addLog', { log: { ...FULL_FOOD, timestamp: Date.now() } })).saved;
  assert.ok(saved?.id, 'A의 이유식 기록 저장 실패');
  await sync(A);
  await sync(B);
  return { key, id: saved.id };
}

// ════════════════════════════════ BF1. 더하고 동기화 ════════════════════════════════
await scenario('BF1', 'A가 더한 이유식 기록의 모든 칸이 동기화 뒤 B에 같게 보인다', ['sbfA', 'sbfB'], async ({ adapter, devices: [A, B] }) => {
  const { key, id } = await startWithFood(A, B);
  assert.deepEqual(foodFields(await findLog(A, id)), EXPECTED_FULL, 'A의 기록 칸이 입력과 다르다');
  const onB = await findLog(B, id);
  assert.deepEqual(foodFields(onB), EXPECTED_FULL, 'B가 받은 기록의 칸이 A와 다르다');
  assert.equal(onB.type, 'babyFood');
  assert.equal(onB.timestamp, (await findLog(A, id)).timestamp, '시각이 다르다');
  const live = (await adapter.logs(key)).live.map(([liveId]) => liveId);
  assert.ok(live.includes(id), '서버에 기록이 없다');
});

// ════════════════════════════════ BF2. B가 메뉴를 고치고 반응 칸을 지움 ════════════════════════════════
await scenario('BF2', 'B가 메뉴를 고치고 반응 칸을 지우면 A에서 메뉴가 바뀌고 반응 칸이 없다', ['sbfA', 'sbfB'], async ({ devices: [A, B] }) => {
  const { id } = await startWithFood(A, B);
  const received = await findLog(B, id);
  const { reaction: _removed, ...withoutReaction } = received;
  assert.equal('reaction' in withoutReaction, false, '전제: 수정본에 반응 칸이 없다');
  const edited = { ...withoutReaction, menu: '감자 당근 죽' };
  assert.equal((await B.send('updateLog', { log: edited })).ok, true, 'B의 수정 저장 실패');
  await sync(B);
  await sync(A);
  const onA = await findLog(A, id);
  assert.equal(onA.menu, '감자 당근 죽', 'A에 고친 메뉴가 오지 않았다');
  assert.equal('reaction' in onA, false, 'A에 지운 반응 칸이 남아 있다');
  assert.deepEqual(foodFields(onA), { menu: '감자 당근 죽', amount: 85.5, unit: 'ml', allergy: true, notes: '새 재료 첫 시도' });
  assert.equal((await logsOf(A)).filter((log) => log.type === 'babyFood').length, 1, 'A의 이유식 기록이 늘었다');
});

// ════════════════════════════════ BF4. 1.8.6 방식 수정 저장 ════════════════════════════════
await scenario('BF4', '받은 객체 전체를 복사해 메모와 시각만 바꿔 저장해도 나머지 칸이 A에 그대로다', ['sbfA', 'sbfB'], async ({ devices: [A, B] }) => {
  const { id } = await startWithFood(A, B);
  const received = await findLog(B, id);
  // 1.8.6 화면의 handleSaveEdit처럼 { ...editingLog }에서 시작해 시각과 메모만 바꿉니다.
  const edited = { ...received, timestamp: received.timestamp - 10 * 60_000, notes: '메모를 고쳤다' };
  assert.equal((await B.send('updateLog', { log: edited })).ok, true, 'B의 수정 저장 실패');
  await sync(B);
  await sync(A);
  const onA = await findLog(A, id);
  assert.deepEqual(foodFields(onA), { ...EXPECTED_FULL, notes: '메모를 고쳤다' }, '메모 말고 다른 칸이 달라졌다');
  assert.equal(onA.timestamp, received.timestamp - 10 * 60_000, '고친 시각이 A에 오지 않았다');
  assert.equal(onA.type, 'babyFood');
});

// ════════════════════════════════ BF3. 지우기 ════════════════════════════════
await scenario('BF3', 'A가 지우면 B에서도 사라지고 다시 동기화해도 돌아오지 않는다', ['sbfA', 'sbfB'], async ({ adapter, devices: [A, B] }) => {
  const { key, id } = await startWithFood(A, B);
  assert.ok(await findLog(B, id), '전제: B에 기록이 있다');
  assert.equal((await A.send('deleteLog', { id })).ok, true, 'A의 삭제 실패');
  await sync(A);
  await sync(B);
  assert.equal(await findLog(B, id), undefined, '지운 기록이 B에 남아 있다');
  assert.equal(await findLog(A, id), undefined, '지운 기록이 A에 남아 있다');
  // 한 번 더 돌려도 되살아나지 않아야 한다.
  await sync(A);
  await sync(B);
  await sync(A);
  assert.equal(await findLog(A, id), undefined, '다시 동기화한 뒤 A에 기록이 돌아왔다');
  assert.equal(await findLog(B, id), undefined, '다시 동기화한 뒤 B에 기록이 돌아왔다');
  const server = await adapter.logs(key);
  assert.ok(server.deleted.includes(id), '서버에 삭제 표식이 없다');
  assert.ok(!server.live.some(([liveId]) => liveId === id), '서버에 기록이 살아 있다');
});

// ════════════════════════════════ 집계 ════════════════════════════════
const failed = results.filter((ok) => !ok).length;
console.log(`\n실제 서버 시나리오 이유식: ${results.length - failed}/${results.length} PASS${failed ? `, ${failed} FAIL` : ''}`);
process.exit(failed ? 1 : 0);
