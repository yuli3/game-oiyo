// 너울 구조대 / Swell Rescue: every word on screen, in the six site languages.
export type GameLocale = 'ko' | 'en' | 'ja' | 'zh' | 'fr' | 'es';

export interface SwellCopy {
  title: string; tagline: string; badge: string; start: string; resume: string; stages: string; lab: string; labNote: string; loading: string; error: string; lost: string; reload: string;
  menu: string; back: string; retry: string; next: string; share: string; shared: string; shareText: string; mute: string; unmute: string; full: string; exitFull: string; locked: string; allStars: string;
  seas: string[]; seaNotes: string[]; stage: Record<string, string>;
  gate: string; pickup: string; slow: string; home: string; hook: string; tow: string; dock: string;
  briefRun: string; briefRescue: string; briefTow: string; keys: string; touch: string; throttle: string;
  hull: string; warmth: string; rope: string; time: string; par: string; best: string; newBest: string; sec: string; meters: string;
  cleared: string; wrecked: string; capsized: string; cold: string; late: string; lostTow: string; wreckedTip: string; capsizedTip: string; coldTip: string; lateTip: string; lostTowTip: string;
  snappedNote: string; coldNote: string; slowTo: string; surge: string; hitNote: string; ranNote: string; tightNote: string; slamNote: string; farNote: string; quitNote: string;
  three: string; condTime: string; condHull: string; condRan: string;
  wind: string; fetch: string; swell: string; period: string; windDir: string; swellDir: string; hour: string; waves: string; spectrum: string; spectrumNote: string; ducks: string; clearDucks: string; ducksFull: string;
  panel: string; presets: string; beaufort: string[]; help: string; credit: string;
}

const ids = ['first-light', 'fallen-hat', 'rock-garden', 'three-kayaks', 'drifting-raft', 'first-line', 'long-hills', 'behind-the-crest', 'lee-side', 'capsized-yacht', 'scattered', 'dead-engine', 'grey-water', 'short-minutes', 'teeth', 'crab-boat', 'ice-spray', 'hold-the-line', 'eye-wall', 'red-flare', 'blind-channel', 'coastguard-down', 'all-hands', 'last-tow'];
const names = (list: string[]) => Object.fromEntries(ids.map((id, i) => [id, list[i]]));
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

export const SWELL_COPY: Record<GameLocale, SwellCopy> = {
  ko: {
    title: '너울 구조대', tagline: '진짜 파도 방정식으로 일렁이는 바다. 구조정을 몰고 나가 물에 빠진 사람을 데려오세요.', badge: '구조정 해양 시뮬레이터',
    start: '출동하기', resume: '이어서 출동', stages: '바다와 단계', lab: '바다 실험실', labNote: '바람과 너울을 바꾸면 바다가 따라 바뀌어요.', loading: '파도를 계산하는 중…',
    error: '이 브라우저에서는 바다를 그릴 수 없어요. 최신 브라우저나 다른 기기에서 열어 보세요.', lost: '그래픽이 잠시 끊겼어요. 다시 불러오면 이어서 할 수 있어요.', reload: '다시 불러오기',
    menu: '단계 고르기', back: '뒤로', retry: '다시', next: '다음 단계', share: '기록 공유', shared: '복사했어요', shareText: '너울 구조대 「{name}」 {time}초 {stars}',
    mute: '소리 끄기', unmute: '소리 켜기', full: '전체 화면', exitFull: '전체 화면 끝내기', locked: '잠김', allStars: '별 {n} / {m}',
    seas: ['여명 만', '푸른 너울', '겨울 먼바다', '태풍의 밤'],
    seaNotes: ['바람 약한 아침 만. 키와 엔진을 익혀요.', '먼 폭풍이 보낸 긴 너울. 마루 뒤에 사람이 숨어요.', '찬 바람에 짧고 가파른 파도. 물속에서 버틸 시간이 짧아요.', '파고 9m. 파도를 옆으로 받으면 뒤집혀요.'],
    stage: names(['첫 항해', '떠내려간 낚시꾼', '바위 정원', '카약 세 척', '표류하는 뗏목', '첫 예인', '긴 언덕', '마루 너머', '바람 그늘', '뒤집힌 요트', '흩어진 사람들', '멈춘 엔진', '잿빛 바다', '짧은 몇 분', '바다의 이빨', '대게잡이 배', '얼음 물보라', '줄을 놓지 마', '눈의 벽', '붉은 신호', '보이지 않는 물길', '추락한 헬기', '모두 데려와', '마지막 예인']),
    gate: '부표 사이로 {n}/{m}', pickup: '구조할 곳 {n}군데 남음', slow: '속도를 줄이고 옆에 대세요', home: '초록 등대부표로 돌아가세요', hook: '어선 뱃머리에 뒤쪽을 대세요', tow: '어선을 초록 등대부표까지 끌고 가세요', dock: '멈춰서 내려 주세요',
    briefRun: '빨간 부표와 초록 부표 사이를 차례로 지나세요.', briefRescue: '사람 옆에서 속도를 줄여 건져 올린 뒤, 초록 등대부표로 데려오세요.', briefTow: '줄을 걸고 천천히 끌어요. 줄이 확 당겨지면 끊어져요.',
    keys: 'W·S 엔진, A·D 키, 마우스로 끌면 둘러보기', touch: '왼쪽을 좌우로 끌어 키를 잡고, 오른쪽 레버로 속도를 정해요', throttle: '엔진 레버',
    hull: '선체', warmth: '체온', rope: '줄 장력', time: '시간', par: '목표', best: '최고', newBest: '새 기록!', sec: '{n}초', meters: '{d}m',
    cleared: '모두 무사해요', wrecked: '배가 부서졌어요', capsized: '배가 뒤집혔어요', cold: '너무 늦었어요', late: '시간이 다 됐어요', lostTow: '어선을 잃었어요',
    wreckedTip: '바위 근처 파도는 배를 밀어요. 넉넉히 돌아가세요.', capsizedTip: '큰 파도는 뱃머리로 비스듬히 받으세요.', coldTip: '화살표는 가장 가까운 사람을 가리켜요. 먼 사람부터 갈 때도 있어요.', lateTip: '파도 뒤쪽을 타면 더 빨라요.', lostTowTip: '줄이 팽팽해지면 엔진을 줄이세요.',
    snappedNote: '줄이 끊어졌어요. 다시 걸어 주세요.', coldNote: '체온이 위험해요. 서둘러 주세요.',
    slowTo: '{n}노트 아래로 줄이고 옆에 대세요', surge: '옆 파도!', hitNote: '파도를 옆으로 맞았어요. 뱃머리를 파도 쪽으로 돌리세요.', ranNote: '사람과 부딪쳤어요. 다가갈 때는 천천히!', tightNote: '줄이 곧 끊어져요. 엔진을 줄이세요.', slamNote: '마루를 넘을 때 엔진을 줄이면 배가 덜 다쳐요.', farNote: '현장에서 멀어졌어요. 화살표 쪽으로 돌아가세요.', quitNote: '한 번 더 누르면 이 출동을 그만둬요.', three: '별 3개 조건', condTime: '{n}초 안에 끝내기', condHull: '선체 {n} 이상 남기기', condRan: '아무도 부딪치지 않기',
    wind: '바람', fetch: '바람 부는 거리', swell: '너울 높이', period: '너울 주기', windDir: '바람 가는 쪽', swellDir: '너울 가는 쪽', hour: '시각', waves: '파고', spectrum: '파도 스펙트럼', spectrumNote: '왼쪽이 긴 파도, 오른쪽이 짧은 파도', ducks: '오리 띄우기', clearDucks: '오리 치우기', ducksFull: '오리가 바다에 가득해요', panel: '바다 조절', presets: '바로 고르기',
    beaufort: ['고요', '실바람', '남실바람', '산들바람', '건들바람', '흔들바람', '된바람', '센바람', '큰바람', '큰센바람', '노대바람', '왕바람', '싹쓸바람'],
    help: '파도치는 바다 위의 구조정', credit: '파도는 JONSWAP 스펙트럼과 고속 푸리에 변환(C++), 배의 부력과 규칙은 Rust로 계산해 웹어셈블리로 돌려요. 배·바다·하늘·소리에 쓴 그림이나 소리 파일은 없어요.',
  },
  en: {
    title: 'Swell Rescue', tagline: 'A sea that rises from real wave equations. Take the lifeboat out and bring people home.', badge: 'Lifeboat ocean simulator',
    start: 'Launch', resume: 'Next call', stages: 'Seas and calls', lab: 'Sea lab', labNote: 'Change the wind and swell, and the sea follows.', loading: 'Working out the waves…',
    error: 'This browser cannot draw the sea. Try an up-to-date browser or another device.', lost: 'The graphics dropped out for a moment. Reload to carry on.', reload: 'Reload',
    menu: 'Choose a call', back: 'Back', retry: 'Again', next: 'Next call', share: 'Share', shared: 'Copied', shareText: 'Swell Rescue “{name}” {time}s {stars}',
    mute: 'Mute', unmute: 'Sound on', full: 'Full screen', exitFull: 'Leave full screen', locked: 'Locked', allStars: 'Stars {n} / {m}',
    seas: ['Daybreak Bay', 'Blue Swell', 'Winter Offshore', 'Typhoon Night'],
    seaNotes: ['A light-air morning in the bay. Get to know wheel and engine.', 'Long swell from a far storm. People vanish behind the crests.', 'Cold wind, short steep seas. Nobody lasts long in this water.', 'Nine-metre seas. Take one on the side and you go over.'],
    stage: names(['First Light', 'The Fallen Angler', 'Rock Garden', 'Three Kayaks', 'Drifting Raft', 'First Line', 'Long Hills', 'Behind the Crest', 'Lee Side', 'Capsized Yacht', 'Scattered', 'Dead Engine', 'Grey Water', 'Short Minutes', 'Teeth', 'The Crab Boat', 'Ice Spray', 'Hold the Line', 'Eye Wall', 'Red Flare', 'Blind Channel', 'Helicopter Down', 'All Hands', 'Last Tow']),
    gate: 'Between the buoys {n}/{m}', pickup: 'Pick-ups left: {n}', slow: 'Slow down and come alongside', home: 'Head back to the green light buoy', hook: 'Put your stern to the trawler’s bow', tow: 'Tow the trawler to the green light buoy', dock: 'Stop here to land them',
    briefRun: 'Pass between each red and green buoy in turn.', briefRescue: 'Slow down beside people to lift them out, then bring them to the green light buoy.', briefTow: 'Get a line aboard and pull gently. A sudden jerk will part it.',
    keys: 'W/S engine, A/D wheel, drag to look around', touch: 'Drag sideways on the left to steer; set speed with the lever on the right', throttle: 'Engine lever',
    hull: 'Hull', warmth: 'Warmth', rope: 'Line strain', time: 'Time', par: 'Target', best: 'Best', newBest: 'New best!', sec: '{n}s', meters: '{d} m',
    cleared: 'Everyone is safe', wrecked: 'The boat broke up', capsized: 'Capsized', cold: 'Too late', late: 'Out of time', lostTow: 'The trawler was lost',
    wreckedTip: 'Waves shove you toward rocks. Give them plenty of room.', capsizedTip: 'Take big seas on the bow, at a slant.', coldTip: 'The arrow shows the nearest person. Sometimes the far one should come first.', lateTip: 'Ride the back of a wave to go faster.', lostTowTip: 'Ease the engine when the line goes tight.',
    snappedNote: 'The line parted. Hook up again.', coldNote: 'Someone is dangerously cold. Hurry.',
    slowTo: 'Get below {n} knots and come alongside', surge: 'Breaker abeam!', hitNote: 'That one hit you side-on. Turn the bow into the waves.', ranNote: 'You ran into someone. Go in slowly!', tightNote: 'The line is about to part. Ease the engine.', slamNote: 'Ease the engine over the crest and the hull takes less of a beating.', farNote: 'You are far from the call. Follow the arrow back.', quitNote: 'Press again to give up this call.', three: 'For three stars', condTime: 'Finish within {n}s', condHull: 'Keep the hull at {n} or more', condRan: 'Run into nobody',
    wind: 'Wind', fetch: 'Open water upwind', swell: 'Swell height', period: 'Swell period', windDir: 'Wind heading', swellDir: 'Swell heading', hour: 'Time of day', waves: 'Waves', spectrum: 'Wave spectrum', spectrumNote: 'Long waves on the left, short on the right', ducks: 'Drop ducks', clearDucks: 'Clear ducks', ducksFull: 'The sea is full of ducks', panel: 'Sea controls', presets: 'Quick picks',
    beaufort: ['Calm', 'Light air', 'Light breeze', 'Gentle breeze', 'Moderate breeze', 'Fresh breeze', 'Strong breeze', 'Near gale', 'Gale', 'Strong gale', 'Storm', 'Violent storm', 'Hurricane force'],
    help: 'A lifeboat on a rolling sea', credit: 'Waves come from a JONSWAP spectrum and a fast Fourier transform in C++; the boat’s buoyancy and the rules are Rust, both running as WebAssembly. No image or sound files are used for the boat, sea, sky or audio.',
  },
  ja: {
    title: 'うねり救助隊', tagline: '本物の波の方程式で動く海。救助艇で沖へ出て、人を連れて帰ろう。', badge: '救助艇の海洋シミュレーター',
    start: '出動する', resume: '続きから出動', stages: '海とステージ', lab: '海の実験室', labNote: '風とうねりを変えると、海も変わります。', loading: '波を計算しています…',
    error: 'このブラウザでは海を描けません。最新のブラウザか別の端末でお試しください。', lost: '描画が一時的に止まりました。読み込み直すと続けられます。', reload: '読み込み直す',
    menu: 'ステージを選ぶ', back: '戻る', retry: 'もう一度', next: '次のステージ', share: '記録を共有', shared: 'コピーしました', shareText: 'うねり救助隊「{name}」{time}秒 {stars}',
    mute: '音を消す', unmute: '音を出す', full: '全画面', exitFull: '全画面を終了', locked: 'ロック中', allStars: '星 {n} / {m}',
    seas: ['夜明けの湾', '青いうねり', '冬の沖', '台風の夜'],
    seaNotes: ['風の弱い朝の湾。舵とエンジンに慣れましょう。', '遠い嵐から届く長いうねり。人が波の裏に隠れます。', '冷たい風と短く急な波。水の中では長くもちません。', '波高9m。横から受けると転覆します。'],
    stage: names(['初めての海', '流された釣り人', '岩の庭', '三艇のカヤック', '漂ういかだ', '初めての曳航', '長い丘', '波の向こう', '風の陰', '転覆したヨット', '散らばった人たち', '止まったエンジン', '灰色の海', '短い数分', '海の牙', 'カニ漁船', '氷のしぶき', '綱を離すな', '目の壁', '赤い信号', '見えない水路', '墜ちたヘリ', '全員を連れて', '最後の曳航']),
    gate: 'ブイの間を通る {n}/{m}', pickup: '救助する場所 残り{n}か所', slow: '速度を落として横につけて', home: '緑の灯浮標へ戻ろう', hook: '漁船の船首に船尾を寄せて', tow: '漁船を緑の灯浮標まで曳こう', dock: '止まって降ろそう',
    briefRun: '赤と緑のブイの間を順に通ります。', briefRescue: '人の横で速度を落として引き上げ、緑の灯浮標まで連れて帰ります。', briefTow: '綱をかけてゆっくり曳きます。急に引くと切れます。',
    keys: 'W・S エンジン、A・D 舵、ドラッグで見回す', touch: '左側を左右にドラッグして舵、右のレバーで速度', throttle: 'エンジンレバー',
    hull: '船体', warmth: '体温', rope: '綱の張り', time: 'タイム', par: '目標', best: 'ベスト', newBest: '新記録！', sec: '{n}秒', meters: '{d}m',
    cleared: '全員無事です', wrecked: '船が壊れました', capsized: '転覆しました', cold: '間に合いませんでした', late: '時間切れです', lostTow: '漁船を失いました',
    wreckedTip: '波は船を岩へ押します。大きく離れて回りましょう。', capsizedTip: '大波は船首で斜めに受けましょう。', coldTip: '矢印は一番近い人を指します。遠い人を先にする手もあります。', lateTip: '波の背に乗ると速くなります。', lostTowTip: '綱が張ったらエンジンをゆるめましょう。',
    snappedNote: '綱が切れました。もう一度かけてください。', coldNote: '体温が危険です。急いで。',
    slowTo: '{n}ノット以下に落として横につけて', surge: '横波！', hitNote: '波を横から受けました。船首を波に向けましょう。', ranNote: '人にぶつかりました。近づくときはゆっくり！', tightNote: '綱が切れそうです。エンジンをゆるめて。', slamNote: '波の頂を越えるときエンジンをゆるめると、船が傷みにくくなります。', farNote: '現場から離れました。矢印の方へ戻りましょう。', quitNote: 'もう一度押すと、この出動をやめます。', three: '星3つの条件', condTime: '{n}秒以内に終える', condHull: '船体を{n}以上残す', condRan: 'だれにもぶつからない',
    wind: '風', fetch: '風が渡る距離', swell: 'うねりの高さ', period: 'うねりの周期', windDir: '風の進む向き', swellDir: 'うねりの向き', hour: '時刻', waves: '波高', spectrum: '波のスペクトル', spectrumNote: '左が長い波、右が短い波', ducks: 'アヒルを浮かべる', clearDucks: 'アヒルを片づける', ducksFull: '海はアヒルでいっぱいです', panel: '海の調整', presets: 'すぐ選ぶ',
    beaufort: ['平穏', '至軽風', '軽風', '軟風', '和風', '疾風', '雄風', '強風', '疾強風', '大強風', '全強風', '暴風', '颶風'],
    help: 'うねる海に浮かぶ救助艇', credit: '波はJONSWAPスペクトルと高速フーリエ変換（C++）、船の浮力とルールはRustで計算し、WebAssemblyで動かしています。船・海・空・音に画像や音声のファイルは使っていません。',
  },
  zh: {
    title: '涌浪救援队', tagline: '用真实海浪方程掀起的大海。驾救援艇出海，把人带回来。', badge: '救援艇海洋模拟器',
    start: '出动', resume: '继续出动', stages: '海域与关卡', lab: '海洋实验室', labNote: '改变风和涌浪，大海也随之改变。', loading: '正在计算海浪…',
    error: '此浏览器无法绘制海面。请用新版浏览器或换一台设备。', lost: '图形暂时中断了。重新加载即可继续。', reload: '重新加载',
    menu: '选择关卡', back: '返回', retry: '再来一次', next: '下一关', share: '分享成绩', shared: '已复制', shareText: '涌浪救援队「{name}」{time}秒 {stars}',
    mute: '静音', unmute: '打开声音', full: '全屏', exitFull: '退出全屏', locked: '未解锁', allStars: '星星 {n} / {m}',
    seas: ['黎明海湾', '蓝色涌浪', '冬日远海', '台风之夜'],
    seaNotes: ['微风清晨的海湾，先熟悉舵和引擎。', '远方风暴送来的长涌，人会藏在浪峰后面。', '寒风带来又短又陡的浪，落水的人撑不了多久。', '浪高9米。侧面迎浪就会翻船。'],
    stage: names(['初次出航', '漂走的钓客', '礁石花园', '三艘皮划艇', '漂流的救生筏', '第一次拖航', '绵长的浪丘', '浪峰之后', '背风一侧', '倾覆的帆艇', '四散的人', '熄火的引擎', '灰色海面', '短短几分钟', '大海的獠牙', '捕蟹船', '冰冷飞沫', '抓紧缆绳', '眼墙', '红色信号', '看不见的水道', '坠海直升机', '一个都不少', '最后的拖航']),
    gate: '穿过浮标 {n}/{m}', pickup: '还有{n}处待救', slow: '减速，靠到旁边', home: '回到绿色灯浮', hook: '把船尾靠近渔船船头', tow: '把渔船拖到绿色灯浮', dock: '停下来，让他们下船',
    briefRun: '依次从红、绿浮标之间穿过。', briefRescue: '在人旁边减速，把人拉上船，再送到绿色灯浮。', briefTow: '挂上缆绳慢慢拖。猛地一拽，缆绳就会断。',
    keys: 'W/S 引擎，A/D 舵，拖动鼠标环视', touch: '左侧左右拖动掌舵，右侧推杆控制速度', throttle: '引擎推杆',
    hull: '船体', warmth: '体温', rope: '缆绳张力', time: '用时', par: '目标', best: '最佳', newBest: '新纪录！', sec: '{n}秒', meters: '{d}米',
    cleared: '所有人都平安', wrecked: '船撞坏了', capsized: '翻船了', cold: '来晚了', late: '时间到了', lostTow: '渔船沉没了',
    wreckedTip: '海浪会把船推向礁石，绕远一些。', capsizedTip: '遇到大浪，用船头斜着迎上去。', coldTip: '箭头指向最近的人，有时应该先救远处的。', lateTip: '顺着浪背走会更快。', lostTowTip: '缆绳绷紧时，收一点引擎。',
    snappedNote: '缆绳断了，请重新挂上。', coldNote: '有人体温危险，快！',
    slowTo: '减到{n}节以下，靠到旁边', surge: '侧面来浪！', hitNote: '侧面挨了一浪。把船头转向海浪。', ranNote: '撞到人了。靠近时要慢！', tightNote: '缆绳快断了，收一点引擎。', slamNote: '越过浪峰时收一点引擎，船体受伤更少。', farNote: '离现场太远了，跟着箭头回去。', quitNote: '再按一次就放弃这次出动。', three: '三星条件', condTime: '{n}秒内完成', condHull: '船体保持{n}以上', condRan: '不撞到任何人',
    wind: '风速', fetch: '风吹过的海面', swell: '涌浪高度', period: '涌浪周期', windDir: '风吹向', swellDir: '涌浪去向', hour: '时刻', waves: '浪高', spectrum: '海浪谱', spectrumNote: '左边是长浪，右边是短浪', ducks: '放小黄鸭', clearDucks: '收走小黄鸭', ducksFull: '海上已经满是小黄鸭', panel: '海况调节', presets: '快速选择',
    beaufort: ['无风', '软风', '轻风', '微风', '和风', '清劲风', '强风', '疾风', '大风', '烈风', '狂风', '暴风', '飓风'],
    help: '起伏海面上的救援艇', credit: '海浪由 JONSWAP 谱和快速傅里叶变换（C++）算出，船的浮力和规则用 Rust 计算，都以 WebAssembly 运行。船、海、天空和声音都没有使用图片或音频文件。',
  },
  fr: {
    title: 'Houle & Secours', tagline: 'Une mer levée par de vraies équations de vagues. Sortez le canot et ramenez tout le monde.', badge: 'Simulateur d’océan en canot de sauvetage',
    start: 'Appareiller', resume: 'Appel suivant', stages: 'Mers et appels', lab: 'Labo de la mer', labNote: 'Changez le vent et la houle : la mer suit.', loading: 'Calcul des vagues…',
    error: 'Ce navigateur ne peut pas dessiner la mer. Essayez un navigateur à jour ou un autre appareil.', lost: 'L’affichage s’est interrompu. Rechargez pour continuer.', reload: 'Recharger',
    menu: 'Choisir un appel', back: 'Retour', retry: 'Rejouer', next: 'Appel suivant', share: 'Partager', shared: 'Copié', shareText: 'Houle & Secours « {name} » {time} s {stars}',
    mute: 'Couper le son', unmute: 'Activer le son', full: 'Plein écran', exitFull: 'Quitter le plein écran', locked: 'Verrouillé', allStars: 'Étoiles {n} / {m}',
    seas: ['Baie de l’aube', 'Houle bleue', 'Large d’hiver', 'Nuit de typhon'],
    seaNotes: ['Un matin calme dans la baie, pour apprivoiser barre et moteur.', 'Longue houle d’une tempête lointaine. On disparaît derrière les crêtes.', 'Vent froid, mer courte et raide. Personne ne tient longtemps dans l’eau.', 'Neuf mètres de creux. Prise par le travers, elle vous retourne.'],
    stage: names(['Premier jour', 'Le pêcheur emporté', 'Jardin de roches', 'Trois kayaks', 'Radeau à la dérive', 'Première remorque', 'Longues collines', 'Derrière la crête', 'Sous le vent', 'Voilier retourné', 'Dispersés', 'Moteur mort', 'Eau grise', 'Courtes minutes', 'Les dents', 'Le crabier', 'Embruns glacés', 'Tenir la remorque', 'Mur de l’œil', 'Fusée rouge', 'Chenal aveugle', 'Hélicoptère à la mer', 'Tout le monde', 'Dernière remorque']),
    gate: 'Entre les bouées {n}/{m}', pickup: 'Sauvetages restants : {n}', slow: 'Ralentissez et accostez', home: 'Retour à la bouée à feu vert', hook: 'Présentez la poupe à l’étrave du chalutier', tow: 'Remorquez le chalutier à la bouée à feu vert', dock: 'Arrêtez-vous pour les débarquer',
    briefRun: 'Passez entre chaque bouée rouge et verte, dans l’ordre.', briefRescue: 'Ralentissez près des naufragés pour les hisser, puis ramenez-les à la bouée à feu vert.', briefTow: 'Passez la remorque et tirez doucement. Un à-coup la rompt.',
    keys: 'W/S (ou Z/S) moteur, A/D (ou Q/D) barre, glisser pour regarder', touch: 'Glissez à gauche pour barrer, réglez la vitesse avec le levier à droite', throttle: 'Levier moteur',
    hull: 'Coque', warmth: 'Chaleur', rope: 'Tension', time: 'Temps', par: 'Objectif', best: 'Record', newBest: 'Nouveau record !', sec: '{n} s', meters: '{d} m',
    cleared: 'Tout le monde est sauf', wrecked: 'Le canot est brisé', capsized: 'Chaviré', cold: 'Trop tard', late: 'Temps écoulé', lostTow: 'Le chalutier est perdu',
    wreckedTip: 'Les vagues vous poussent vers les roches. Passez au large.', capsizedTip: 'Prenez les grosses vagues par l’étrave, en biais.', coldTip: 'La flèche montre la personne la plus proche. Parfois, il faut commencer par la plus loin.', lateTip: 'Restez sur le dos d’une vague pour aller plus vite.', lostTowTip: 'Réduisez le moteur quand la remorque se tend.',
    snappedNote: 'La remorque a cassé. Recommencez l’accroche.', coldNote: 'Quelqu’un est en danger de froid. Vite !',
    slowTo: 'Passez sous {n} nœuds et accostez', surge: 'Déferlante par le travers !', hitNote: 'Vague prise de côté. Tournez l’étrave vers la mer.', ranNote: 'Vous avez heurté quelqu’un. Approchez doucement !', tightNote: 'La remorque va casser. Réduisez le moteur.', slamNote: 'Réduisez le moteur en passant la crête : la coque souffrira moins.', farNote: 'Vous êtes loin de l’appel. Suivez la flèche.', quitNote: 'Appuyez encore pour abandonner cet appel.', three: 'Pour trois étoiles', condTime: 'Finir en {n} s', condHull: 'Garder la coque à {n} ou plus', condRan: 'Ne heurter personne',
    wind: 'Vent', fetch: 'Eau libre au vent', swell: 'Hauteur de houle', period: 'Période de houle', windDir: 'Cap du vent', swellDir: 'Cap de la houle', hour: 'Heure', waves: 'Vagues', spectrum: 'Spectre des vagues', spectrumNote: 'Vagues longues à gauche, courtes à droite', ducks: 'Lâcher des canards', clearDucks: 'Ôter les canards', ducksFull: 'La mer est pleine de canards', panel: 'Réglages de la mer', presets: 'Choix rapides',
    beaufort: ['Calme', 'Très légère brise', 'Légère brise', 'Petite brise', 'Jolie brise', 'Bonne brise', 'Vent frais', 'Grand frais', 'Coup de vent', 'Fort coup de vent', 'Tempête', 'Violente tempête', 'Ouragan'],
    help: 'Un canot de sauvetage sur une mer formée', credit: 'Les vagues viennent d’un spectre JONSWAP et d’une transformée de Fourier rapide en C++ ; la flottabilité et les règles sont en Rust, le tout en WebAssembly. Aucun fichier d’image ni de son pour le canot, la mer, le ciel ou l’audio.',
  },
  es: {
    title: 'Rescate en el Oleaje', tagline: 'Un mar que se levanta con ecuaciones reales de olas. Saca la lancha y trae a todos a casa.', badge: 'Simulador oceánico de salvamento',
    start: 'Zarpar', resume: 'Siguiente aviso', stages: 'Mares y avisos', lab: 'Laboratorio del mar', labNote: 'Cambia el viento y el mar de fondo, y el mar te sigue.', loading: 'Calculando las olas…',
    error: 'Este navegador no puede dibujar el mar. Prueba con uno actualizado o con otro dispositivo.', lost: 'Los gráficos se cortaron un momento. Recarga para seguir.', reload: 'Recargar',
    menu: 'Elegir aviso', back: 'Atrás', retry: 'Otra vez', next: 'Siguiente aviso', share: 'Compartir', shared: 'Copiado', shareText: 'Rescate en el Oleaje «{name}» {time} s {stars}',
    mute: 'Silenciar', unmute: 'Activar sonido', full: 'Pantalla completa', exitFull: 'Salir de pantalla completa', locked: 'Bloqueado', allStars: 'Estrellas {n} / {m}',
    seas: ['Bahía del alba', 'Mar de fondo azul', 'Invierno mar adentro', 'Noche de tifón'],
    seaNotes: ['Una mañana de poco viento en la bahía, para conocer timón y motor.', 'Olas largas de una tormenta lejana. La gente desaparece tras las crestas.', 'Viento frío y olas cortas y empinadas. Nadie aguanta mucho en esta agua.', 'Olas de nueve metros. Si te toman de costado, vuelcas.'],
    stage: names(['Primera luz', 'El pescador a la deriva', 'Jardín de rocas', 'Tres kayaks', 'Balsa perdida', 'Primer remolque', 'Colinas largas', 'Tras la cresta', 'A sotavento', 'Velero volcado', 'Dispersos', 'Motor parado', 'Agua gris', 'Minutos cortos', 'Los colmillos', 'El cangrejero', 'Rocío helado', 'Aguanta el cabo', 'Pared del ojo', 'Bengala roja', 'Canal a ciegas', 'Helicóptero al agua', 'Todos a bordo', 'Último remolque']),
    gate: 'Entre las boyas {n}/{m}', pickup: 'Rescates pendientes: {n}', slow: 'Reduce y ponte al costado', home: 'Vuelve a la boya de luz verde', hook: 'Acerca tu popa a la proa del pesquero', tow: 'Remolca el pesquero hasta la boya de luz verde', dock: 'Detente para desembarcarlos',
    briefRun: 'Pasa entre cada boya roja y verde, en orden.', briefRescue: 'Reduce junto a la gente para subirla y llévala a la boya de luz verde.', briefTow: 'Pasa el cabo y tira con suavidad. Un tirón brusco lo rompe.',
    keys: 'W/S motor, A/D timón, arrastra para mirar', touch: 'Arrastra a la izquierda para el timón; fija la velocidad con la palanca de la derecha', throttle: 'Palanca del motor',
    hull: 'Casco', warmth: 'Calor', rope: 'Tensión', time: 'Tiempo', par: 'Meta', best: 'Récord', newBest: '¡Nuevo récord!', sec: '{n} s', meters: '{d} m',
    cleared: 'Todos a salvo', wrecked: 'La lancha se rompió', capsized: 'Volcaste', cold: 'Demasiado tarde', late: 'Se acabó el tiempo', lostTow: 'Se perdió el pesquero',
    wreckedTip: 'Las olas te empujan hacia las rocas. Déjales mucho espacio.', capsizedTip: 'Toma las olas grandes con la proa, en diagonal.', coldTip: 'La flecha señala a la persona más cercana. A veces conviene ir antes a la lejana.', lateTip: 'Ve sobre la espalda de una ola para correr más.', lostTowTip: 'Afloja el motor cuando el cabo se tense.',
    snappedNote: 'El cabo se rompió. Vuelve a engancharlo.', coldNote: 'Alguien corre peligro por el frío. ¡Rápido!',
    slowTo: 'Baja de {n} nudos y ponte al costado', surge: '¡Rompiente de costado!', hitNote: 'Esa te dio de costado. Gira la proa hacia las olas.', ranNote: 'Chocaste con alguien. ¡Acércate despacio!', tightNote: 'El cabo está a punto de romperse. Afloja el motor.', slamNote: 'Afloja el motor al pasar la cresta y el casco sufrirá menos.', farNote: 'Estás lejos del aviso. Sigue la flecha.', quitNote: 'Pulsa otra vez para abandonar este aviso.', three: 'Para tres estrellas', condTime: 'Termina en {n} s', condHull: 'Conserva el casco en {n} o más', condRan: 'No choques con nadie',
    wind: 'Viento', fetch: 'Mar abierto a barlovento', swell: 'Altura del mar de fondo', period: 'Periodo del mar de fondo', windDir: 'Rumbo del viento', swellDir: 'Rumbo del mar de fondo', hour: 'Hora', waves: 'Olas', spectrum: 'Espectro de olas', spectrumNote: 'Olas largas a la izquierda, cortas a la derecha', ducks: 'Soltar patitos', clearDucks: 'Quitar patitos', ducksFull: 'El mar está lleno de patitos', panel: 'Controles del mar', presets: 'Elección rápida',
    beaufort: ['Calma', 'Ventolina', 'Flojito', 'Flojo', 'Bonancible', 'Fresquito', 'Fresco', 'Frescachón', 'Temporal', 'Temporal fuerte', 'Temporal duro', 'Temporal muy duro', 'Temporal huracanado'],
    help: 'Una lancha de salvamento sobre un mar movido', credit: 'Las olas salen de un espectro JONSWAP y una transformada rápida de Fourier en C++; la flotación y las reglas son Rust, todo en WebAssembly. No hay archivos de imagen ni de sonido para la lancha, el mar, el cielo o el audio.',
  },
};
