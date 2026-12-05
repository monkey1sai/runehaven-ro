export const CONTINENT_CONTRACTS = [
  {
    region: 'harbor', label: '符文港', contact: '補網人米拉', title: '沿潮線找路',
    start: 'net-drying-rack', end: 'harbor-boat-yard', requiresWin: true,
    briefing: '沿岸的修船場缺人手。先擊退磨坊旁的野怪並領獎，再找出木樁通往哪裡。',
    choices: [
      { label: '標出修船航線', note: '米拉把路線交給修船工，手札開放灣岸修船場的引路。', waypoint: 'harbor-boat-yard' },
      { label: '把路訊送往翠野', note: '米拉請送貨人先通知翠野村，手札開放翠野分水閘的引路。', waypoint: 'field-sluice' },
    ],
  },
  {
    region: 'grassland', label: '翠野平原', contact: '守閘人艾妲', title: '高田的水從哪來',
    start: 'field-sluice', end: 'terrace-reservoir', requiresWin: false,
    briefing: '分水閘的水量忽大忽小。循田埂走到西坡蓄水台，回來報告石縫上的水線。',
    choices: [
      { label: '保留梯田巡查路線', note: '艾妲把蓄水台列入每次巡閘的路線。', waypoint: 'terrace-reservoir' },
      { label: '請林場查看上游', note: '艾妲寄出信件，手札可以循林場路石去找上游的人。', waypoint: 'root-waystone' },
    ],
  },
  {
    region: 'forest', label: '幽影森林', contact: '巡林人芬恩', title: '誰刻了白記號',
    start: 'root-waystone', end: 'timber-staging', requiresWin: false,
    briefing: '路石被樹根抬離舊路。比對林中集運場的白記號，告訴芬恩那是誰留下的。',
    choices: [
      { label: '標記林場舊路', note: '芬恩重描兩處白記號，讓巡林人認得集運場。', waypoint: 'timber-staging' },
      { label: '通知側井收木料', note: '芬恩把木料位置轉告礦工，手札可引路至側井轉台。', waypoint: 'mine-turntable' },
    ],
  },
  {
    region: 'mine', label: '迴音礦場', contact: '轉台工諾拉', title: '斷層後的舊軌',
    start: 'mine-turntable', end: 'ore-sorting', requiresWin: false,
    briefing: '貨車停在岔道口。沿廢軌繞過斷層，在分選站查清哪些石頭值得運回來。',
    choices: [
      { label: '保留運礦岔道', note: '諾拉按你的記錄恢復分選站的路標。', waypoint: 'ore-sorting' },
      { label: '給雪線送礦燈', note: '諾拉找出一條送燈路，手札可引路至霜脊的避難棚。', waypoint: 'wind-shelter' },
    ],
  },
  {
    region: 'mountain', label: '霜脊山脈', contact: '守望人柯林', title: '雪夜的火台',
    start: 'wind-shelter', end: 'ridge-beacon', requiresWin: false,
    briefing: '避難棚還存著乾柴。沿風旗登上烽火台，調查石牆是否還能替火擋風。',
    choices: [
      { label: '留下烽火補給路線', note: '柯林記下安全的補柴路線，手札可回到烽火台。', waypoint: 'ridge-beacon' },
      { label: '連絡雙塔守望站', note: '柯林抄下南側信號方向，手札可引路到雙塔碑文平台。', waypoint: 'inscription-terrace' },
    ],
  },
  {
    region: 'sanctuary', label: '廢墟聖所', contact: '碑文學徒汐雅', title: '雙塔共鳴',
    start: 'inscription-terrace', end: 'rune-outfall', requiresWin: false,
    briefing: '碑文指向不同的塔。走到兩條符文導槽會合的地方，找出震動最先出現在哪裡。',
    choices: [
      { label: '保存殘壇測繪', note: '汐雅完成導槽對照圖，手札可回到殘壇。', waypoint: 'rune-outfall' },
      { label: '把抄本送回港口', note: '汐雅請米拉代收碑文抄本，手札可引路回曬網架。', waypoint: 'net-drying-rack' },
    ],
  },
] as const;
