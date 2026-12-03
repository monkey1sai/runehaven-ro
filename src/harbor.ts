import { startHarbor } from './scenes/harbor/scene';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const place = document.querySelector<HTMLElement>('#place')!;
const languageButton = document.querySelector<HTMLButtonElement>('#language')!;
const controls = document.querySelector<HTMLElement>('#controls')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const legacy = document.querySelector<HTMLAnchorElement>('#legacy')!;
const errorBox = document.querySelector<HTMLElement>('#load-error')!;
const errorDetail = document.querySelector<HTMLElement>('#error-detail')!;
const retry = document.querySelector<HTMLButtonElement>('#retry')!;

const copy = {
  zh: {
    place: '符文港 ／ 城門練習庭', canvas: '城門練習庭 3D 遊戲畫面', language: 'English', languageLabel: 'Switch to English',
    controls: '<kbd>WASD</kbd> 移動 <span>·</span> 點地面前往 <span>·</span> 點木人選取', legacy: '舊版研究場',
    loading: '正在進入練習庭…', ready: '自由探索', selected: '已選取訓練木人', moving: '移動中', error: '練習庭載入失敗',
    recovery: '請確認瀏覽器已啟用 WebGL 2 和圖形加速，然後再試一次。', retry: '重新載入',
  },
  en: {
    place: 'Rune Harbor / Gate training yard', canvas: '3D training yard', language: '繁體中文', languageLabel: '切換至繁體中文',
    controls: '<kbd>WASD</kbd> Move <span>·</span> Click ground to walk <span>·</span> Click dummy to select', legacy: 'Classic sandbox',
    loading: 'Entering the yard…', ready: 'Free exploration', selected: 'Training dummy selected', moving: 'Moving', error: 'Unable to load the yard',
    recovery: 'Check WebGL 2 and graphics acceleration in your browser, then try again.', retry: 'Try again',
  },
};
type Language = keyof typeof copy;
type Mode = 'loading' | 'ready' | 'selected' | 'moving' | 'error';
let language: Language = 'zh';
try { if (localStorage.getItem('runehaven.harbor.language') === 'en') language = 'en'; } catch { /* Restricted browsing still supports live switching. */ }
let mode: Mode = 'loading';

function updateHud() {
  const labels = copy[language];
  document.documentElement.lang = language === 'zh' ? 'zh-Hant' : 'en';
  document.title = 'Runehaven · ' + labels.place;
  place.textContent = labels.place;
  languageButton.textContent = labels.language;
  languageButton.lang = language === 'zh' ? 'en' : 'zh-Hant';
  languageButton.ariaLabel = labels.languageLabel;
  canvas.ariaLabel = labels.canvas;
  controls.innerHTML = labels.controls;
  legacy.textContent = labels.legacy;
  status.dataset.mode = mode;
  status.value = labels[mode];
  errorBox.hidden = mode !== 'error';
  errorDetail.textContent = labels.recovery;
  retry.textContent = labels.retry;
}

languageButton.addEventListener('click', () => {
  language = language === 'zh' ? 'en' : 'zh';
  try { localStorage.setItem('runehaven.harbor.language', language); } catch { /* Optional preference. */ }
  updateHud();
  canvas.focus({ preventScroll: true });
});
retry.addEventListener('click', () => window.location.reload());
updateHud();

let disposed = false;
let disposeScene: (() => void) | undefined;
startHarbor(canvas, state => {
  if (disposed) return;
  if (state.mode === 'error' && state.message) console.error(state.message);
  if (state.mode === mode) return;
  mode = state.mode;
  updateHud();
}).then(dispose => {
  if (disposed) dispose();
  else disposeScene = dispose;
}).catch(error => {
  console.error(error);
  mode = 'error';
  updateHud();
});
function stop() {
  disposed = true;
  disposeScene?.();
}
window.addEventListener('pagehide', event => { if (!event.persisted) stop(); });
