// 가로 폭이 이 값(dp) 이상이면서 가로가 세로보다 긴 화면에서 홈을 세 칸 대시보드로 바꿉니다.
// 갤럭시 탭 가로 화면은 1280dp 안팎입니다. 펼친 폴드(가로 약 880dp)는 세 칸이 좁아서 휴대폰 배치를 씁니다.
export const WIDE_DASHBOARD_MIN_WIDTH = 900;

export const isWideDashboard = (width: number, height: number): boolean =>
  width >= WIDE_DASHBOARD_MIN_WIDTH && width > height;
