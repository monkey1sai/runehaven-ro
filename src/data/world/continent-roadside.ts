import type { GroundPoint } from '../../scenes/harbor/movement';

type RoadsideChoice = {
  label: string;
  destination: GroundPoint & { label: string };
  result: string;
};
type RoadsideEvent = {
  id: string;
  title: string;
  clue: string;
  start: GroundPoint;
  choices: readonly [RoadsideChoice, RoadsideChoice];
};

export const MINE_RESCUE = {
  id: 'mine-rescue',
  quarryId: 'north-ridge-mineral-beetle',
  start: { x: -33, z: 754, label: '翻倒的礦車' },
  worker: { x: 29, z: 719, label: '受傷礦工' },
  shelter: { x: 85, z: 688, label: '礦道避難棚' },
  quarry: { x: 106, z: 803, label: '石脊礦甲' },
} as const;

export const CONTINENT_ROADSIDE: readonly RoadsideEvent[] = [
  {
    id: 'ferry-reeds', title: '渡口水痕', start: { x: 12, z: 58 },
    clue: '漲潮濺濕了運貨人的記號。木箱沿堤移動，靠水的一側還留著大鳥腳印。',
    choices: [
      { label: '沿水痕查貨', destination: { x: 25, z: 119, label: '河岸卸貨口' }, result: '沉箱擱在卸貨口，搬運工知道該到岸上找貨。' },
      { label: '查看長喙鳥足跡', destination: { x: 14, z: 54, label: '潮灣鷺覓食處' }, result: '這裡是潮灣鷺的覓食區。你在手札上標了避開鳥群的位置。' },
    ],
  },
  {
    id: 'meadow-spill', title: '翻倒的運貨籃', start: { x: -307, z: 331 },
    clue: '路中央留著一圈穀物。布帶纏在前方樁柱上，另有一道拖痕通往回村的路。',
    choices: [
      { label: '找出散落的貨', destination: { x: -326, z: 378, label: '低坡布帶' }, result: '貨籃卡在坡腳。你留下記號，讓運貨人能找回穀物。' },
      { label: '沿回程查看車輪', destination: { x: -277, z: 314, label: '斷裂的輪軸' }, result: '你找到裂開的輪軸，並在手札記下慢行回村的路段。' },
    ],
  },
  {
    id: 'valley-tracks', title: '田埂上的深腳印', start: { x: -355, z: 449 },
    clue: '腳印朝河谷深入，靠田的一側有新斷的枝。這趟可以追到腳印主人，或替下一批旅人標出警戒位置。',
    choices: [
      { label: '跟腳印去看荊背獸', destination: { x: -363, z: 544, label: '河谷荊背獸活動區' }, result: '腳印通到河谷荊背獸的活動區。你記下牠出沒的位置。' },
      { label: '從外側標記警戒', destination: { x: -363, z: 510, label: '田路警戒點' }, result: '你在曲道入口加上警戒記號。巡查手札可以帶人回到安全一側。' },
    ],
  },
  {
    id: 'forest-cargo', title: '林緣待交的木料', start: { x: -365, z: 568 },
    clue: '一捆木材靠在入林路旁，有兩套記號。有人催著補斷橋，巡林人則想追查刮痕的來源。',
    choices: [
      { label: '標出往入林口的送貨線', destination: { x: -383, z: 622, label: '入林交貨點' }, result: '入林側的平地能安全卸貨。你在手札選定這條交貨線。' },
      { label: '沿刮痕查看樹皮', destination: { x: -376, z: 598, label: '帶尖刺的斷樹' }, result: '尖刺卡在樹皮內。你把河谷荊背獸的活動方向寫進巡查紀錄。' },
    ],
  },
  {
    id: 'lumber-watch', title: '巡林人的白記號', start: { x: -409, z: 699 },
    clue: '白線停在岔口。林場在北面，西側深色抓痕通向幽林荊背獸出沒的路邊。',
    choices: [
      { label: '靠近確認幽林荊背獸', destination: { x: -401, z: 770, label: '幽林荊背獸活動區' }, result: '你查清幽林荊背獸會巡過林場外緣，手札已記下目擊地點。' },
      { label: '把記號引回林場', destination: { x: -390, z: 855, label: '河灣林場' }, result: '你沿舊記號回到林場，在交接簿留下一條可用的巡林路線。' },
    ],
  },
  {
    id: 'dock-hull', title: '船塢失落的浮標', start: { x: -382, z: 1004 },
    clue: '沿岸的低柱纏著新麻繩。舊船塢旁飛鳥聚集，北側則留了一排水位刻痕。',
    choices: [
      { label: '查看舊船塢覓食點', destination: { x: -498, z: 985, label: '舊船塢岸邊' }, result: '汛流把種子帶到岸邊，潮灣鷺會在此覓食。' },
      { label: '核對北側水位', destination: { x: -512, z: 1086, label: '北岸水位樁' }, result: '北岸的刻度還清楚，下一班巡查可從這根樁比對潮高。' },
    ],
  },
  {
    id: MINE_RESCUE.id, title: '礦道救援', start: MINE_RESCUE.start,
    clue: '翻倒的礦車旁有人留下求救記號。北坡的石脊礦甲堵住運礦路。你可以接近礦甲解除威脅，或循布帶先找礦工，帶他到避難棚。',
    choices: [
      { label: '擊退石脊礦甲', destination: MINE_RESCUE.quarry, result: '你擊退石脊礦甲，為礦工解除北坡的威脅。' },
      { label: '沿布帶救援礦工', destination: MINE_RESCUE.worker, result: '你避開石脊礦甲，把礦工帶到亮燈的避難棚。' },
    ],
  },
  {
    id: 'mine-cart', title: '停在岔道的礦車', start: { x: 392, z: 886 },
    clue: '礦車的木煞卡住，兩方向都能通行。前方哨口有甲殼脫落的碎片。',
    choices: [
      { label: '走一遍運礦線', destination: { x: 506, z: 760, label: '迴音礦道卸料口' }, result: '卸料口仍開著，你留下可供運礦人通行的路線。' },
      { label: '查哨口的深礦甲蟲', destination: { x: 412, z: 801, label: '深礦甲蟲活動區' }, result: '你找到甲蟲活動的岔口，給運礦者留下一處需放慢的路段。' },
    ],
  },
  {
    id: 'snow-lantern', title: '雪線外的冷燈', start: { x: -201, z: 1339 },
    clue: '風停過片刻，雪上還有兩條新路跡。西側有長喙鳥往返，東側有放乾燈芯的哨台。',
    choices: [
      { label: '循羽跡查看長喙鷺', destination: { x: -275, z: 1293, label: '霜脊長喙鷺活動區' }, result: '鷺群停在坡下避風。你記下這片雪地仍有活動的生物。' },
      { label: '確認哨台補給位置', destination: { x: 15, z: 1290, label: '風口瞭望台' }, result: '乾燈芯還包在油布裡，手札留下雪夜補給路線。' },
    ],
  },
  {
    id: 'sanctuary-rattle', title: '塔前的石屑', start: { x: 623, z: 251 },
    clue: '塔下的吱聲在兩條路間回盪。靠礦道的一側有新石屑，往高處則有一道折返的獸印。',
    choices: [
      { label: '追到符文甲蟲活動區', destination: { x: 604, z: 291, label: '符文石臼甲蟲活動區' }, result: '你在低處查到石臼甲蟲鑽過的痕跡。' },
      { label: '比對聖所荊背獸獸印', destination: { x: 624, z: 168, label: '聖所荊背獸活動區' }, result: '高處獸印與聖所荊背獸相符，手札已記下前往比對的位置。' },
    ],
  },
];
