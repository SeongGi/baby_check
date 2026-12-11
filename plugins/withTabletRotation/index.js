const { withMainActivity } = require('@expo/config-plugins');

// 이미 적용됐는지 알아보는 표시 문자열입니다. 함수 바로 위 주석에 들어 있습니다.
const MARKER = 'withTabletRotation:';
const ROTATION_CALL = 'applyTabletRotation';

const ROTATION_FUNCTION = `  // ${MARKER} 태블릿(최소 폭 600dp 이상)에서만 가로 회전을 허용합니다.
  private fun ${ROTATION_CALL}(smallestWidthDp: Int) {
    requestedOrientation = if (smallestWidthDp >= 600) {
      android.content.pm.ActivityInfo.SCREEN_ORIENTATION_FULL_USER
    } else {
      android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
    }
  }`;

const CONFIGURATION_OVERRIDE = `  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    ${ROTATION_CALL}(newConfig.smallestScreenWidthDp)
  }`;

// MainActivity.kt 문자열에 태블릿 회전 허용 코드를 넣습니다. 이미 들어 있으면 그대로 돌려줍니다.
// 못 찾아서 조용히 넘어가면 회전이 안 되는 앱이 나가므로 Kotlin이 아니거나 super.onCreate(가 없으면 에러를 던집니다.
const applyTabletRotation = (contents, language = 'kt') => {
  if (language !== 'kt') throw new Error('withTabletRotation: MainActivity must be Kotlin');
  if (contents.includes(MARKER)) return contents;

  const onCreateIndex = contents.indexOf('super.onCreate(');
  if (onCreateIndex === -1) throw new Error('withTabletRotation: super.onCreate( not found in MainActivity');

  // onCreate 안, super.onCreate( 바로 앞에 판정 함수 호출을 넣습니다.
  const lineStart = contents.lastIndexOf('\n', onCreateIndex) + 1;
  const prefix = contents.slice(lineStart, onCreateIndex);
  const indent = prefix.trim() === '' ? prefix : '';
  let result = `${contents.slice(0, onCreateIndex)}${ROTATION_CALL}(resources.configuration.smallestScreenWidthDp)\n${indent}${contents.slice(onCreateIndex)}`;

  // onConfigurationChanged가 이미 있으면 super 호출 뒤에 호출만 더하고 없으면 메서드를 새로 더합니다.
  const superConfigPattern = /^([ \t]*)super\.onConfigurationChanged\(\s*(\w+)\s*\)[ \t]*$/m;
  const hasOverride = /override\s+fun\s+onConfigurationChanged\s*\(/.test(result);
  let methods = ROTATION_FUNCTION;
  if (hasOverride) {
    if (!superConfigPattern.test(result)) throw new Error('withTabletRotation: super.onConfigurationChanged( not found in MainActivity');
    result = result.replace(superConfigPattern, (line, space, name) => `${line}\n${space}${ROTATION_CALL}(${name}.smallestScreenWidthDp)`);
  } else {
    methods = `${ROTATION_FUNCTION}\n\n${CONFIGURATION_OVERRIDE}`;
  }

  // 메서드는 클래스의 마지막 } 바로 앞에 넣습니다.
  const classEnd = result.lastIndexOf('}');
  if (classEnd === -1) throw new Error('withTabletRotation: class closing brace not found in MainActivity');
  const head = result.slice(0, classEnd).replace(/\s+$/, '');
  return `${head}\n\n${methods}\n${result.slice(classEnd)}`;
};

const withTabletRotation = config => withMainActivity(config, modConfig => {
  modConfig.modResults.contents = applyTabletRotation(modConfig.modResults.contents, modConfig.modResults.language);
  return modConfig;
});

module.exports = withTabletRotation;
module.exports.applyTabletRotation = applyTabletRotation;
