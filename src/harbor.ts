import { startHarbor } from './scenes/harbor/scene';
import { wireHarborCharacters } from './ui/harbor-characters';

const canvas = document.querySelector<HTMLCanvasElement>('#world')!;
const place = document.querySelector<HTMLElement>('#place')!;
const languageButton = document.querySelector<HTMLButtonElement>('#language')!;
const controls = document.querySelector<HTMLElement>('#controls')!;
const status = document.querySelector<HTMLOutputElement>('#status')!;
const legacy = document.querySelector<HTMLAnchorElement>('#legacy');
const scaleMap = document.querySelector<HTMLAnchorElement>('#scale-map');
const errorBox = document.querySelector<HTMLElement>('#load-error')!;
const errorDetail = document.querySelector<HTMLElement>('#error-detail')!;
const retry = document.querySelector<HTMLButtonElement>('#retry')!;
const characters = wireHarborCharacters(canvas);

const copy = {
  zh: {
    places: { yard: '符文港 ／ 城門練習庭', gate: '符文港 ／ 北城門', causeway: '河谷 ／ 河岸堤道', mill: '河谷 ／ 水車磨坊', ferry: '河谷 ／ 舊渡口' },
    canvas: '符文港至渡口 3D 遊戲畫面', language: 'English', languageLabel: 'Switch to English',
    controls: '<kbd>WASD</kbd> 移動 <span>·</span> 點地前往 <span>·</span> <kbd>Q</kbd> <kbd>E</kbd> 或右拖轉視角 <span>·</span> 滾輪縮放', legacy: '舊版研究場', scaleMap: '全境路線白盒',
    millControls: '點荊背獸追擊 <span>·</span> <kbd>WASD</kbd> 或點地接手走位 <span>·</span> 右拖轉視角',
    loading: '正在進入練習庭…', ready: '自由探索', selected: '已選取訓練木人', moving: '移動中', error: '練習庭載入失敗',
    recovery: '請確認瀏覽器已啟用 WebGL 2 和圖形加速，然後再試一次。', retry: '重新載入',
  },
  en: {
    places: { yard: 'Rune Harbor / Training yard', gate: 'Rune Harbor / North Gate', causeway: 'River Vale / Causeway', mill: 'River Vale / Watermill', ferry: 'River Vale / Old Ferry' },
    canvas: '3D game world from Rune Harbor to the ferry', language: '繁體中文', languageLabel: '切換至繁體中文',
    controls: '<kbd>WASD</kbd> Move <span>·</span> Click ground to walk <span>·</span> <kbd>Q</kbd> <kbd>E</kbd> or right-drag to turn <span>·</span> Wheel to zoom', legacy: 'Classic sandbox', scaleMap: 'World route study',
    millControls: 'Click Briarback to approach <span>·</span> <kbd>WASD</kbd> or click ground to take over <span>·</span> Right-drag to turn',
    loading: 'Entering the yard…', ready: 'Free exploration', selected: 'Training dummy selected', moving: 'Moving', error: 'Unable to load the yard',
    recovery: 'Check WebGL 2 and graphics acceleration in your browser, then try again.', retry: 'Try again',
  },
};
type Language = keyof typeof copy;
type Mode = 'loading' | 'ready' | 'selected' | 'moving' | 'error';
let language: Language = 'zh';
try { if (localStorage.getItem('runehaven.harbor.language') === 'en') language = 'en'; } catch { /* Restricted browsing still supports live switching. */ }
let mode: Mode = 'loading';
let location: keyof typeof copy.zh.places = 'yard';

function updateHud() {
  const labels = copy[language];
  document.documentElement.lang = language === 'zh' ? 'zh-Hant' : 'en';
  document.title = 'Runehaven · ' + labels.places[location];
  place.textContent = labels.places[location];
  languageButton.textContent = labels.language;
  languageButton.lang = language === 'zh' ? 'en' : 'zh-Hant';
  languageButton.ariaLabel = labels.languageLabel;
  canvas.ariaLabel = labels.canvas;
  controls.innerHTML = location === 'mill' ? labels.millControls : labels.controls;
  if (legacy) legacy.textContent = labels.legacy;
  if (scaleMap) scaleMap.textContent = labels.scaleMap;
  status.dataset.mode = mode;
  status.value = labels[mode];
  errorBox.hidden = mode !== 'error';
  errorDetail.textContent = labels.recovery;
  retry.textContent = labels.retry;
}

languageButton.addEventListener('click', () => {
  language = language === 'zh' ? 'en' : 'zh';
  try { localStorage.setItem('runehaven.harbor.language', language); } catch { /* Optional preference. */ }
  characters.setLanguage(language);
  updateHud();
});
retry.addEventListener('click', () => window.location.reload());
characters.setLanguage(language);
updateHud();

let disposed = false;
let disposeScene: (() => void) | undefined;
startHarbor(canvas, state => {
  if (disposed) return;
  if (state.mode === 'error' && state.message) console.error(state.message);
  if (state.mode === mode && (!state.location || state.location === location)) return;
  mode = state.mode;
  if (state.location) location = state.location;
  updateHud();
}, characters.connect).then(dispose => {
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
