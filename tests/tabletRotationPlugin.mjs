import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const withTabletRotation = require('../plugins/withTabletRotation/index.js');
const { applyTabletRotation } = withTabletRotation;

// 프리빌드 결과에서 발췌한 MainActivity 템플릿입니다.
const TEMPLATE = `package com.seonggi.babycheck

import android.os.Bundle
import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme);
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;

const EXPECTED = `package com.seonggi.babycheck

import android.os.Bundle
import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Set the theme to AppTheme BEFORE onCreate to support
    // coloring the background, status bar, and navigation bar.
    // This is required for expo-splash-screen.
    setTheme(R.style.AppTheme);
    applyTabletRotation(resources.configuration.smallestScreenWidthDp)
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"

  // withTabletRotation: 태블릿(최소 폭 600dp 이상)에서만 가로 회전을 허용합니다.
  private fun applyTabletRotation(smallestWidthDp: Int) {
    requestedOrientation = if (smallestWidthDp >= 600) {
      android.content.pm.ActivityInfo.SCREEN_ORIENTATION_FULL_USER
    } else {
      android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
    }
  }

  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    applyTabletRotation(newConfig.smallestScreenWidthDp)
  }
}
`;

const count = (text, part) => text.split(part).length - 1;

const tests = [];
const test = (name, run) => tests.push([name, run]);

test('1. 한 번 적용하면 기대한 Kotlin 코드가 됩니다', () => {
  assert.equal(applyTabletRotation(TEMPLATE), EXPECTED);
});

test('2. onCreate와 onConfigurationChanged 모두에서 판정 함수를 부릅니다', () => {
  const result = applyTabletRotation(TEMPLATE);
  const callInOnCreate = result.indexOf('applyTabletRotation(resources.configuration.smallestScreenWidthDp)');
  assert.ok(callInOnCreate !== -1);
  assert.ok(callInOnCreate < result.indexOf('super.onCreate('), '호출이 super.onCreate( 앞에 있어야 합니다');
  assert.equal(count(result, 'applyTabletRotation(newConfig.smallestScreenWidthDp)'), 1);
  assert.equal(count(result, 'override fun onConfigurationChanged'), 1);
  assert.equal(count(result, 'private fun applyTabletRotation'), 1);
});

test('3. 두 번 적용해도 한 번 적용한 결과와 같습니다', () => {
  const once = applyTabletRotation(TEMPLATE);
  const twice = applyTabletRotation(once);
  assert.equal(twice, once);
  assert.equal(count(twice, 'withTabletRotation:'), 1);
});

test('4. 새 메서드는 클래스의 마지막 } 바로 앞에 들어갑니다', () => {
  const result = applyTabletRotation(TEMPLATE);
  assert.ok(result.endsWith('  }\n}\n'));
  assert.ok(result.indexOf('getMainComponentName') < result.indexOf('private fun applyTabletRotation'));
});

test('5. onConfigurationChanged가 이미 있으면 super 호출 뒤에 호출만 더하고 메서드를 또 만들지 않습니다', () => {
  const withOverride = TEMPLATE.replace(
    '  override fun getMainComponentName(): String = "main"\n',
    '  override fun getMainComponentName(): String = "main"\n\n  override fun onConfigurationChanged(config: Configuration) {\n    super.onConfigurationChanged(config)\n    track(config)\n  }\n',
  );
  const result = applyTabletRotation(withOverride);
  assert.equal(count(result, 'override fun onConfigurationChanged'), 1);
  assert.ok(result.includes('    super.onConfigurationChanged(config)\n    applyTabletRotation(config.smallestScreenWidthDp)\n    track(config)'));
  assert.equal(count(result, 'private fun applyTabletRotation'), 1);
  assert.equal(applyTabletRotation(result), result);
});

test('6. super.onCreate(가 없으면 에러를 던집니다', () => {
  const broken = TEMPLATE.replace('super.onCreate(null)', 'initialize()');
  assert.throws(() => applyTabletRotation(broken), /super\.onCreate\(/);
});

test('7. Kotlin이 아니면 에러를 던집니다', () => {
  assert.throws(() => applyTabletRotation(TEMPLATE, 'java'), /Kotlin/);
});

test('9. onConfigurationChanged가 있는데 super 호출이 없으면 에러를 던집니다', () => {
  const broken = TEMPLATE.replace(
    /\n}\s*$/,
    '\n  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {\n  }\n}\n',
  );
  assert.ok(broken.includes('override fun onConfigurationChanged'));
  assert.throws(() => applyTabletRotation(broken), /super\.onConfigurationChanged\(/);
});

test('8. 기본 export는 config plugin 함수입니다', () => {
  assert.equal(typeof withTabletRotation, 'function');
  assert.equal(typeof applyTabletRotation, 'function');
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
