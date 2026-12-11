// 화면 모드(라이트·다크·시스템). 이 브라우저의 localStorage 에 저장하고 <html data-theme> 로 적용한다.
// 실제 색 바꾸기는 theme.css 가 한다. index.html 의 짧은 스크립트가 첫 화면이 깜빡이지 않게 먼저 적용한다.
import './theme.css';

const KEY = 'playlist.theme';
// 상태바(<meta name="theme-color">)는 상단 헤더(--surface) 색과 맞춘다.
const THEME_COLOR_LIGHT = '#ffffff';
const THEME_COLOR_DARK = '#182027';

export const THEMES = [
  ['system', '시스템 설정 따르기', '기기의 라이트·다크 설정을 그대로 따라가요'],
  ['light', '라이트', '밝은 화면'],
  ['dark', '다크', '어두운 화면이라 밤에 눈이 편해요'],
];
const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function readTheme() {
  try { const v = localStorage.getItem(KEY); return THEMES.some(([id]) => id === v) ? v : 'light'; } catch { return 'light'; }
}
export function applyTheme(mode = readTheme()) {
  const dark = mode === 'dark' || (mode === 'system' && !!mq?.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
}
export function writeTheme(mode) {
  try { localStorage.setItem(KEY, mode); } catch { /* 저장 못 하면 이번 화면에만 적용 */ }
  applyTheme(mode);
}

mq?.addEventListener?.('change', () => { if (readTheme() === 'system') applyTheme('system'); });
applyTheme();
