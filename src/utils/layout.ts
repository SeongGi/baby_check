// 가로 폭이 이 값(dp) 이상이면서 가로가 세로보다 긴 화면에서 홈을 세 칸 대시보드로 바꿉니다.
// 갤럭시 탭 가로 화면은 1280dp 안팎입니다. 펼친 폴드(가로 약 880dp)는 세 칸이 좁아서 휴대폰 배치를 씁니다.
export const WIDE_DASHBOARD_MIN_WIDTH = 900;

export const isWideDashboard = (width: number, height: number): boolean =>
  width >= WIDE_DASHBOARD_MIN_WIDTH && width > height;

// 짧은 변이 이 값(dp) 이상이면 태블릿으로 봅니다. 회전 허용 기준(최소 폭 600dp)과 같습니다.
export const TABLET_MIN_SHORT_SIDE = 600;

export type DashboardLayout = 'phone' | 'wide' | 'tall';

/**
 * 화면 크기로 홈 배치를 고릅니다.
 * - phone: 짧은 변이 600dp 미만인 휴대폰. 기존 한 줄 배치를 그대로 씁니다.
 * - wide: 태블릿을 가로로 두고 폭이 900dp 이상일 때 세 칸 대시보드입니다.
 * - tall: 그 밖의 태블릿(세로로 들었거나 폭이 좁은 가로). 큰 상태판 아래로 내용을 한 줄로 쌓습니다.
 */
export const getDashboardLayout = (width: number, height: number): DashboardLayout => {
  if (Math.min(width, height) < TABLET_MIN_SHORT_SIDE) return 'phone';
  return isWideDashboard(width, height) ? 'wide' : 'tall';
};
