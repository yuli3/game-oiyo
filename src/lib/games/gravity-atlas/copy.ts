// Gravity Atlas text in six languages. {body}, {d}, {t}, {n}, {m} are filled in by the component.
export interface MissionCopy { name: string; brief: string }

export interface AtlasCopy {
  title: string;
  tagline: string;
  start: string;
  resume: string;
  missions: string;
  sandbox: string;
  sandboxNote: string;
  chapters: [string, string, string, string];
  chapterNotes: [string, string, string, string];
  locked: string;
  fuel: string;
  burn: string;
  coast: string;
  planBurn: string;
  warp: string;
  viewRoute: string;
  viewShip: string;
  retry: string;
  next: string;
  menu: string;
  cleared: string;
  crashed: string;
  lost: string;
  timeout: string;
  used: string;
  par: string;
  time: string;
  burns: string;
  share: string;
  shared: string;
  shareText: string;
  planHint: string;
  flyHint: string;
  meets: string;
  misses: string;
  orbitNow: string;
  orbitTop: string;
  apex: string;
  crashAhead: string;
  flyby: string;
  orbit: string;
  gate: string;
  escape: string;
  hold: string;
  slowed: string;
  mute: string;
  unmute: string;
  full: string;
  exitFull: string;
  error: string;
  loading: string;
  prograde: string;
  retrograde: string;
  radialIn: string;
  radialOut: string;
  clearAim: string;
  presets: { collision: string; feast: string; nursery: string };
  tools: { look: string; planet: string; star: string; hole: string };
  sandboxHint: string;
  bodiesCount: string;
  dustCount: string;
  credit: string;
  help: string;
  allStars: string;
  bodies: Record<string, string>;
  mission: Record<string, MissionCopy>;
}

const ids = ['m01', 'm02', 'm03', 'm04', 'm05', 'm06', 'm07', 'm08', 'm09', 'm10', 'm11', 'm12', 'm13', 'm14', 'm15', 'm16', 'm17', 'm18', 'm19', 'm20', 'm21', 'm22', 'm23', 'm24'] as const;
const missions = (rows: [string, string][]): Record<string, MissionCopy> =>
  Object.fromEntries(rows.map(([name, brief], i) => [ids[i], { name, brief }]));

const ko: AtlasCopy = {
  title: '그래비티 아틀라스',
  tagline: '진짜 중력으로 길을 내는 우주 항해. 점화 한 번으로 달을 스치고, 블랙홀을 돌아 나오세요.',
  start: '항해 시작', resume: '이어서 비행', missions: '임무 지도', sandbox: '창조 모드',
  sandboxNote: '수만 개의 먼지와 별을 진짜 중력으로 굴려 보는 놀이터',
  chapters: ['푸른 요람', '쌍둥이 태양', '고리의 거인', '사건의 지평선'],
  chapterNotes: ['고향 행성 아리아와 두 달', '두 태양이 서로를 도는 곳', '고리와 네 개의 달', '블랙홀 모와 그 곁의 등불'],
  locked: '앞 임무를 끝내면 열려요', fuel: '연료', burn: '점화', coast: '그대로 출발', planBurn: '기동 계획', warp: '시간 배속',
  viewRoute: '항로 전체 보기', viewShip: '우주선 가까이 보기', retry: '다시 비행', next: '다음 임무', menu: '임무 지도',
  cleared: '임무 완수', crashed: '{body}에 충돌했어요', lost: '깊은 우주로 흘러갔어요', timeout: '임무 시간이 끝났어요',
  used: '쓴 연료', par: '기준', time: '비행 시간', burns: '점화 횟수', share: '결과 공유', shared: '복사했어요',
  shareText: '그래비티 아틀라스 「{name}」 {stars} · 연료 {used} (기준 {par})',
  planHint: '우주선을 끌어 점화 방향과 세기를 정하세요', flyHint: '빈 곳을 끌면 시점이 돌아가요',
  orbitNow: '계획한 궤도 {lo}~{hi} → 목표 {min}~{max}', orbitTop: '꼭대기(◎)에서 가는 방향으로 한 번 더', apex: '꼭대기에 왔어요. 가는 방향(↑)으로 점화해 궤도를 둥글게 만드세요',
  meets: '이 항로면 목표에 닿아요', misses: '목표를 비껴가요 · 가장 가까울 때 {d}', crashAhead: '이 항로는 충돌해요',
  flyby: '{body}을(를) {d} 안쪽으로 스쳐 지나기', orbit: '{body} 궤도에 들어가 {t}초 버티기', gate: '관문 {n}/{m} 통과', escape: '이 항성계 벗어나기',
  hold: '궤도 유지 {n}/{m}초', slowed: '목표가 가까워 시간을 늦췄어요',
  mute: '소리 끄기', unmute: '소리 켜기', full: '전체 화면', exitFull: '전체 화면 끝내기',
  error: '이 기기에서는 3D 화면을 열 수 없어요. 다른 브라우저로 열어 보세요.', loading: '별을 띄우는 중',
  prograde: '가는 방향으로 조금 더', retrograde: '가는 방향 반대로 조금', radialIn: '왼쪽으로 조금', radialOut: '오른쪽으로 조금', clearAim: '점화 지우기',
  presets: { collision: '은하 충돌', feast: '블랙홀의 식사', nursery: '행성 요람' },
  tools: { look: '둘러보기', planet: '행성 놓기', star: '별 놓기', hole: '블랙홀 놓기' },
  sandboxHint: '끌었다 놓으면 그 방향과 빠르기로 천체가 생겨요',
  bodiesCount: '천체 {n}', dustCount: '먼지 {n}',
  credit: '화면의 모든 것은 실시간 계산이에요. 게임 화면에 쓰는 그림·영상 파일은 0개. 중력 계산은 Rust로 짜서 WebAssembly로 돌려요.',
  help: '우주 항해 게임 화면', allStars: '별 {n}/{m}',
  bodies: { aria: '아리아', pip: '핍', lune: '루네', amber: '앰버', azure: '애저', haven: '헤이븐', vesper: '베스퍼', halcyon: '할시온', ember: '엠버', glass: '글라스', tide: '타이드', far: '파', maw: '모', lantern: '랜턴', vigil: '비질' },
  mission: missions([
    ['첫 점화', '가는 방향으로 점화해 더 높은 궤도로 올라가요. 꼭대기에서 한 번 더 점화하면 궤도가 둥글어져요.'],
    ['달 스치기', '루네가 올 자리를 겨냥하세요. 흰 점선 원이 만나는 순간의 달 위치예요.'],
    ['달의 품', '루네 곁에서 속도를 줄여 붙잡히세요. 가장 가까울 때 가는 방향 반대로 점화해요.'],
    ['자유 귀환', '달 뒤를 돌아 연료 없이 아리아로 돌아오는 8자 항로를 찾아요.'],
    ['작은 달 핍', '중력이 약한 핍은 살짝만 빨라도 놓쳐요. 느리게 다가가세요.'],
    ['달에서 달로', '핍을 스친 다음 루네까지. 두 번의 만남을 한 번의 비행으로.'],
    ['태양 스치기', '헤이븐의 속도를 덜어내면 두 태양 쪽으로 떨어져요. 반대 방향 점화가 열쇠예요.'],
    ['불의 바늘귀', '애저 곁을 지나는 관문 세 개. 태양이 움직이니 떠나는 때가 중요해요.'],
    ['푸른 태양의 궤도', '작은 태양 애저에 붙잡히세요. 큰 태양이 끊임없이 잡아당겨요.'],
    ['먼 행성 베스퍼', '바깥 궤도의 가스 행성까지. 긴 여행이니 시간 배속을 쓰세요.'],
    ['베스퍼의 품', '베스퍼에 닿아 궤도에 머무르세요. 도착 속도가 느릴수록 연료가 덜 들어요.'],
    ['쌍성 탈출', '헤이븐 가까이에서 세게 점화할수록 멀리 가요. 이 항성계를 떠나세요.'],
    ['얼음 달 글라스', '거인의 안쪽 달로 내려가요. 안쪽 달은 빨리 도니 앞질러 겨냥하세요.'],
    ['글라스의 품', '글라스 궤도에 들어가세요. 거인의 중력 속에서는 모든 것이 빨라요.'],
    ['고리 다이빙', '고리와 거인 사이 좁은 틈을 지나는 관문 네 개.'],
    ['불의 달 엠버', '가장 안쪽 달까지. 깊이 내려갈수록 멈추는 데 연료가 많이 들어요.'],
    ['달 순례', '글라스를 스친 다음 엠버까지. 첫 만남이 다음 길을 바꿔요.'],
    ['바깥 달 파', '이번에는 바깥으로. 느리게 도는 먼 달에 붙잡히세요.'],
    ['등불 곁으로', '블랙홀을 도는 별 랜턴을 스쳐 지나가요.'],
    ['지평선 스치기', '블랙홀 모의 그림자 바로 바깥을 스치고 살아 돌아오세요.'],
    ['빛의 원반 속으로', '가장 가까울 때 속도를 줄여 블랙홀 궤도에 머무르세요.'],
    ['중력 새총', '블랙홀을 돌아 나오며 관문 네 개를 꿰세요. 가장 빠른 구간이에요.'],
    ['랜턴의 궤도', '블랙홀 곁의 별에 붙잡히세요. 별도 시속 수만으로 달리고 있어요.'],
    ['탈출 속도', '모의 손아귀를 벗어나 항성계 밖으로. 마지막 임무예요.'],
  ]),
};

const en: AtlasCopy = {
  title: 'Gravity Atlas',
  tagline: 'Space flight on real gravity. Skim a moon on one burn, swing around a black hole and come back out.',
  start: 'Launch', resume: 'Resume flight', missions: 'Mission map', sandbox: 'Sandbox',
  sandboxNote: 'Tens of thousands of dust grains and stars under real gravity',
  chapters: ['The Blue Cradle', 'The Twin Suns', 'The Ringed Giant', 'The Event Horizon'],
  chapterNotes: ['Home world Aria and its two moons', 'Two suns circling each other', 'Rings and four moons', 'The black hole Maw and its lantern'],
  locked: 'Clear the mission before it', fuel: 'Fuel', burn: 'Burn', coast: 'Go as is', planBurn: 'Plan a burn', warp: 'Time warp',
  viewRoute: 'Show whole route', viewShip: 'Show the ship', retry: 'Fly again', next: 'Next mission', menu: 'Mission map',
  cleared: 'Mission complete', crashed: 'You hit {body}', lost: 'Drifted into deep space', timeout: 'Mission time ran out',
  used: 'Fuel used', par: 'Par', time: 'Flight time', burns: 'Burns', share: 'Share result', shared: 'Copied',
  shareText: 'Gravity Atlas "{name}" {stars} · fuel {used} (par {par})',
  planHint: 'Drag the ship to set the burn direction and strength', flyHint: 'Drag empty space to turn the view',
  orbitNow: 'Planned orbit {lo}–{hi} → goal {min}–{max}', orbitTop: 'burn forward again at the top (◎)', apex: 'You are at the top. Burn forward (↑) to round out the orbit',
  meets: 'This path reaches the goal', misses: 'Off target · closest pass {d}', crashAhead: 'This path ends in a crash',
  flyby: 'Pass within {d} of {body}', orbit: 'Enter orbit around {body} and hold {t} s', gate: 'Gate {n}/{m}', escape: 'Leave this star system',
  hold: 'Holding orbit {n}/{m} s', slowed: 'Target is close: time slowed',
  mute: 'Mute', unmute: 'Unmute', full: 'Full screen', exitFull: 'Exit full screen',
  error: 'This device could not open the 3D view. Try another browser.', loading: 'Lighting the stars',
  prograde: 'A little more along the flight path', retrograde: 'A little against the flight path', radialIn: 'A little to the left', radialOut: 'A little to the right', clearAim: 'Clear the burn',
  presets: { collision: 'Galaxy collision', feast: 'Black hole feast', nursery: 'Planet nursery' },
  tools: { look: 'Look around', planet: 'Place planet', star: 'Place star', hole: 'Place black hole' },
  sandboxHint: 'Drag and release: a body appears with that direction and speed',
  bodiesCount: 'Bodies {n}', dustCount: 'Dust {n}',
  credit: 'Everything on screen is computed live. The game screen uses zero image or video files. Gravity runs in Rust compiled to WebAssembly.',
  help: 'Space flight game view', allStars: 'Stars {n}/{m}',
  bodies: { aria: 'Aria', pip: 'Pip', lune: 'Lune', amber: 'Amber', azure: 'Azure', haven: 'Haven', vesper: 'Vesper', halcyon: 'Halcyon', ember: 'Ember', glass: 'Glass', tide: 'Tide', far: 'Far', maw: 'Maw', lantern: 'Lantern', vigil: 'Vigil' },
  mission: missions([
    ['First Burn', 'Burn along your flight path to climb to a higher orbit. A second burn at the top makes it round.'],
    ['Moon Pass', 'Aim for where Lune will be. The white dotted circle is the moon at the moment you meet.'],
    ['In Lune\'s Arms', 'Slow down beside Lune to be captured. Burn against your path at the closest point.'],
    ['Free Return', 'Find the figure-eight that loops behind the moon and falls back to Aria with no more fuel.'],
    ['Little Pip', 'Pip\'s pull is weak: a little too fast and you slip away. Arrive slowly.'],
    ['Moon to Moon', 'Skim Pip, then go on to Lune. Two meetings in one flight.'],
    ['Sun Skimmer', 'Shed Haven\'s speed and you fall toward the suns. A burn against your path is the key.'],
    ['Needle of Fire', 'Three gates past Azure. The suns move, so when you leave matters.'],
    ['Blue Sun Orbit', 'Get captured by the small sun Azure while the big one keeps pulling.'],
    ['Distant Vesper', 'Out to the gas world on the far orbit. A long trip: use time warp.'],
    ['In Vesper\'s Arms', 'Reach Vesper and stay. The slower you arrive, the less fuel it costs.'],
    ['Twin-Sun Escape', 'A hard burn close to Haven carries you furthest. Leave this system.'],
    ['Ice Moon Glass', 'Drop to an inner moon of the giant. Inner moons run fast: lead your aim.'],
    ['In Glass\'s Arms', 'Enter orbit around Glass. Everything is fast this deep in the giant\'s pull.'],
    ['Ring Dive', 'Four gates through the narrow gap between the rings and the giant.'],
    ['Fire Moon Ember', 'All the way to the innermost moon. The deeper you fall, the more fuel it takes to stop.'],
    ['Moon Pilgrimage', 'Skim Glass, then on to Ember. The first meeting bends the road to the next.'],
    ['Outer Moon Far', 'Outward this time. Get captured by the slow, distant moon.'],
    ['Toward the Lantern', 'Pass close to Lantern, the star that circles the black hole.'],
    ['Skimming the Horizon', 'Graze just outside the shadow of the black hole Maw, and come back alive.'],
    ['Into the Disc of Light', 'Brake at the closest point and stay in orbit around the black hole.'],
    ['Gravity Slingshot', 'Thread four gates as you whip around the black hole. Your fastest stretch yet.'],
    ['Lantern Orbit', 'Get captured by the star beside the black hole. It is running hard too.'],
    ['Escape Velocity', 'Break out of Maw\'s grip and leave the system. The last mission.'],
  ]),
};

const ja: AtlasCopy = {
  title: 'グラビティ・アトラス',
  tagline: '本物の重力で航路を描く宇宙航行。一度の噴射で月をかすめ、ブラックホールを回って戻りましょう。',
  start: '出航', resume: '飛行を続ける', missions: 'ミッション地図', sandbox: '創造モード',
  sandboxNote: '数万の塵と星を本物の重力で動かす遊び場',
  chapters: ['青いゆりかご', '双子の太陽', '環の巨星', '事象の地平線'],
  chapterNotes: ['故郷の惑星アリアと二つの月', '互いを回る二つの太陽', '環と四つの月', 'ブラックホール「モー」とその灯'],
  locked: '前のミッションを終えると開きます', fuel: '燃料', burn: '噴射', coast: 'このまま出発', planBurn: '噴射を計画', warp: '時間倍速',
  viewRoute: '航路全体を見る', viewShip: '宇宙船を近くで見る', retry: 'もう一度飛ぶ', next: '次のミッション', menu: 'ミッション地図',
  cleared: 'ミッション達成', crashed: '{body}に衝突しました', lost: '深宇宙へ流されました', timeout: 'ミッション時間が終わりました',
  used: '使った燃料', par: '基準', time: '飛行時間', burns: '噴射回数', share: '結果を共有', shared: 'コピーしました',
  shareText: 'グラビティ・アトラス「{name}」{stars}・燃料 {used}（基準 {par}）',
  planHint: '宇宙船を引いて噴射の向きと強さを決めます', flyHint: '何もない所を引くと視点が回ります',
  orbitNow: '計画軌道 {lo}〜{hi} → 目標 {min}〜{max}', orbitTop: '頂点(◎)で進行方向にもう一度', apex: '頂点に着きました。進行方向(↑)に点火して軌道を丸くしましょう',
  meets: 'この航路なら目標に届きます', misses: '目標を外れます・最接近 {d}', crashAhead: 'この航路は衝突します',
  flyby: '{body}の{d}以内を通過する', orbit: '{body}の軌道に入り{t}秒保つ', gate: 'ゲート {n}/{m} を通過', escape: 'この星系を離れる',
  hold: '軌道維持 {n}/{m}秒', slowed: '目標が近いので時間を遅くしました',
  mute: '消音', unmute: '音を出す', full: '全画面', exitFull: '全画面を終了',
  error: 'この端末では3D画面を開けません。別のブラウザでお試しください。', loading: '星を灯しています',
  prograde: '進行方向へ少し', retrograde: '進行方向と逆へ少し', radialIn: '左へ少し', radialOut: '右へ少し', clearAim: '噴射を消す',
  presets: { collision: '銀河衝突', feast: 'ブラックホールの食事', nursery: '惑星のゆりかご' },
  tools: { look: '見て回る', planet: '惑星を置く', star: '星を置く', hole: 'ブラックホールを置く' },
  sandboxHint: '引いて離すと、その向きと速さで天体が生まれます',
  bodiesCount: '天体 {n}', dustCount: '塵 {n}',
  credit: '画面のすべてはリアルタイム計算です。ゲーム画面に使う画像・動画ファイルは0個。重力計算はRustで書きWebAssemblyで動かしています。',
  help: '宇宙航行ゲームの画面', allStars: '星 {n}/{m}',
  bodies: { aria: 'アリア', pip: 'ピップ', lune: 'ルーネ', amber: 'アンバー', azure: 'アジュール', haven: 'ヘイヴン', vesper: 'ヴェスパー', halcyon: 'ハルシオン', ember: 'エンバー', glass: 'グラス', tide: 'タイド', far: 'ファー', maw: 'モー', lantern: 'ランタン', vigil: 'ヴィジル' },
  mission: missions([
    ['最初の噴射', '進行方向に噴射して高い軌道へ上がります。頂点でもう一度噴射すると軌道が丸くなります。'],
    ['月をかすめる', 'ルーネが来る場所を狙いましょう。白い点線の円が出会う瞬間の月の位置です。'],
    ['月の腕の中', 'ルーネのそばで減速して捕まりましょう。最接近で進行方向と逆に噴射します。'],
    ['自由帰還', '月の裏を回り、燃料なしでアリアへ戻る8の字の航路を探します。'],
    ['小さな月ピップ', '重力の弱いピップは少し速いだけで逃します。ゆっくり近づきましょう。'],
    ['月から月へ', 'ピップをかすめてからルーネへ。二度の出会いを一度の飛行で。'],
    ['太陽をかすめる', 'ヘイヴンの速度を落とすと二つの太陽へ落ちていきます。逆向きの噴射が鍵です。'],
    ['炎の針穴', 'アジュールのそばを通るゲート三つ。太陽が動くので出発の時が大切です。'],
    ['青い太陽の軌道', '小さな太陽アジュールに捕まりましょう。大きな太陽が引っ張り続けます。'],
    ['遠い惑星ヴェスパー', '外側の軌道のガス惑星まで。長旅なので時間倍速を使いましょう。'],
    ['ヴェスパーの腕の中', 'ヴェスパーに着いて軌道に留まります。到着が遅いほど燃料は少なく済みます。'],
    ['連星からの脱出', 'ヘイヴンの近くで強く噴射するほど遠くへ行けます。この星系を離れましょう。'],
    ['氷の月グラス', '巨星の内側の月へ降ります。内側の月は速いので先回りして狙います。'],
    ['グラスの腕の中', 'グラスの軌道に入ります。巨星の重力の中ではすべてが速くなります。'],
    ['環へのダイブ', '環と巨星の狭い隙間を通るゲート四つ。'],
    ['火の月エンバー', 'いちばん内側の月まで。深く降りるほど止まるのに燃料が要ります。'],
    ['月の巡礼', 'グラスをかすめてからエンバーへ。最初の出会いが次の道を変えます。'],
    ['外の月ファー', '今度は外へ。ゆっくり回る遠い月に捕まりましょう。'],
    ['灯のそばへ', 'ブラックホールを回る星ランタンをかすめます。'],
    ['地平線をかすめる', 'ブラックホール「モー」の影のすぐ外をかすめ、生きて戻りましょう。'],
    ['光の円盤の中へ', '最接近で減速し、ブラックホールの軌道に留まります。'],
    ['重力スリング', 'ブラックホールを回りながらゲート四つを抜けます。いちばん速い区間です。'],
    ['ランタンの軌道', 'ブラックホールのそばの星に捕まりましょう。星も猛スピードで走っています。'],
    ['脱出速度', 'モーの手を逃れて星系の外へ。最後のミッションです。'],
  ]),
};

const zh: AtlasCopy = {
  title: '引力图志',
  tagline: '用真实引力画出航线的太空航行。一次点火掠过月球，绕过黑洞再飞出来。',
  start: '启航', resume: '继续飞行', missions: '任务地图', sandbox: '创造模式',
  sandboxNote: '让数万颗尘埃和恒星在真实引力下运转的游乐场',
  chapters: ['蓝色摇篮', '双子太阳', '光环巨星', '事件视界'],
  chapterNotes: ['故乡行星阿丽亚和两颗卫星', '互相环绕的两颗太阳', '光环与四颗卫星', '黑洞“渊口”和它身旁的灯'],
  locked: '完成前一个任务后开放', fuel: '燃料', burn: '点火', coast: '直接出发', planBurn: '规划点火', warp: '时间倍速',
  viewRoute: '查看整条航线', viewShip: '靠近飞船', retry: '再飞一次', next: '下一个任务', menu: '任务地图',
  cleared: '任务完成', crashed: '撞上了{body}', lost: '漂进了深空', timeout: '任务时间用完了',
  used: '消耗燃料', par: '基准', time: '飞行时间', burns: '点火次数', share: '分享结果', shared: '已复制',
  shareText: '引力图志《{name}》{stars} · 燃料 {used}（基准 {par}）',
  planHint: '拖动飞船，设定点火方向和力度', flyHint: '拖动空白处可以转动视角',
  orbitNow: '计划轨道 {lo}~{hi} → 目标 {min}~{max}', orbitTop: '在最高点(◎)顺着前进方向再点一次', apex: '到达最高点。顺着前进方向(↑)点火，把轨道变圆',
  meets: '这条航线能到达目标', misses: '偏离目标 · 最近距离 {d}', crashAhead: '这条航线会撞毁',
  flyby: '从{body}的{d}以内掠过', orbit: '进入{body}轨道并保持{t}秒', gate: '通过关口 {n}/{m}', escape: '离开这个恒星系',
  hold: '保持轨道 {n}/{m}秒', slowed: '目标很近，已放慢时间',
  mute: '静音', unmute: '开启声音', full: '全屏', exitFull: '退出全屏',
  error: '此设备无法打开3D画面，请换一个浏览器试试。', loading: '正在点亮星空',
  prograde: '顺着航向再多一点', retrograde: '逆着航向一点', radialIn: '向左一点', radialOut: '向右一点', clearAim: '清除点火',
  presets: { collision: '星系碰撞', feast: '黑洞的盛宴', nursery: '行星摇篮' },
  tools: { look: '四处看看', planet: '放置行星', star: '放置恒星', hole: '放置黑洞' },
  sandboxHint: '拖动后松手，天体会以那个方向和速度出现',
  bodiesCount: '天体 {n}', dustCount: '尘埃 {n}',
  credit: '画面上的一切都是实时计算，游戏画面使用的图片和视频文件为0。引力计算用Rust编写，编译成WebAssembly运行。',
  help: '太空航行游戏画面', allStars: '星星 {n}/{m}',
  bodies: { aria: '阿丽亚', pip: '皮普', lune: '露娜', amber: '琥珀', azure: '蔚蓝', haven: '避风港', vesper: '暮星', halcyon: '哈尔西昂', ember: '余烬', glass: '琉璃', tide: '潮汐', far: '远月', maw: '渊口', lantern: '灯笼', vigil: '守望' },
  mission: missions([
    ['第一次点火', '顺着航向点火，爬到更高的轨道。在最高点再点一次，轨道就变圆了。'],
    ['掠过月球', '瞄准露娜将要到达的位置。白色虚线圆就是相遇那一刻月球的位置。'],
    ['月之怀抱', '在露娜身边减速被它捕获。在最近点逆着航向点火。'],
    ['自由返回', '找到那条绕到月球背后、不再耗燃料就落回阿丽亚的8字航线。'],
    ['小月亮皮普', '皮普引力很弱，稍快一点就会错过。慢慢靠近。'],
    ['从月到月', '先掠过皮普，再飞向露娜。一次飞行，两次相遇。'],
    ['掠过太阳', '减掉避风港的速度，就会朝两颗太阳落去。逆向点火是关键。'],
    ['火焰针眼', '经过蔚蓝身旁的三道关口。太阳在动，所以出发的时机很重要。'],
    ['蓝色太阳的轨道', '让小太阳蔚蓝捕获你。大太阳会一直拉扯。'],
    ['遥远的暮星', '飞到外侧轨道的气态行星。旅途很长，用时间倍速吧。'],
    ['暮星的怀抱', '到达暮星并留在轨道上。到达时越慢，耗的燃料越少。'],
    ['逃离双星', '在避风港近处用力点火才能飞得最远。离开这个恒星系。'],
    ['冰月琉璃', '下降到巨星的内侧卫星。内侧卫星转得快，要提前瞄准。'],
    ['琉璃的怀抱', '进入琉璃的轨道。在巨星的引力深处，一切都很快。'],
    ['光环俯冲', '穿过光环与巨星之间窄缝的四道关口。'],
    ['火月余烬', '一直飞到最内侧的卫星。落得越深，停下来需要的燃料越多。'],
    ['卫星巡礼', '掠过琉璃，再去余烬。第一次相遇会改变通往下一站的路。'],
    ['外侧的远月', '这次向外飞。让那颗缓慢运行的遥远卫星捕获你。'],
    ['靠近灯笼', '从环绕黑洞的恒星“灯笼”旁掠过。'],
    ['掠过视界', '贴着黑洞“渊口”的阴影外缘掠过，然后活着回来。'],
    ['进入光之盘', '在最近点减速，留在黑洞的轨道上。'],
    ['引力弹弓', '绕黑洞甩出去的同时穿过四道关口。这是你最快的一段。'],
    ['灯笼的轨道', '让黑洞旁的恒星捕获你。那颗恒星自己也在飞奔。'],
    ['逃逸速度', '挣脱渊口的掌握，飞出恒星系。最后一个任务。'],
  ]),
};

const fr: AtlasCopy = {
  title: 'Atlas de Gravité',
  tagline: 'Un vol spatial sur une vraie gravité. Frôlez une lune en une poussée, contournez un trou noir et ressortez-en.',
  start: 'Décoller', resume: 'Reprendre le vol', missions: 'Carte des missions', sandbox: 'Bac à sable',
  sandboxNote: 'Des dizaines de milliers de grains et d\'étoiles sous une vraie gravité',
  chapters: ['Le Berceau bleu', 'Les Soleils jumeaux', 'La Géante aux anneaux', 'L\'Horizon des événements'],
  chapterNotes: ['Aria, le monde natal, et ses deux lunes', 'Deux soleils qui tournent l\'un autour de l\'autre', 'Des anneaux et quatre lunes', 'Le trou noir Gueule et sa lanterne'],
  locked: 'Terminez la mission précédente', fuel: 'Carburant', burn: 'Poussée', coast: 'Partir tel quel', planBurn: 'Préparer une poussée', warp: 'Vitesse du temps',
  viewRoute: 'Voir toute la route', viewShip: 'Voir le vaisseau', retry: 'Revoler', next: 'Mission suivante', menu: 'Carte des missions',
  cleared: 'Mission accomplie', crashed: 'Collision avec {body}', lost: 'Perdu dans l\'espace lointain', timeout: 'Temps de mission écoulé',
  used: 'Carburant utilisé', par: 'Référence', time: 'Temps de vol', burns: 'Poussées', share: 'Partager le résultat', shared: 'Copié',
  shareText: 'Atlas de Gravité « {name} » {stars} · carburant {used} (référence {par})',
  planHint: 'Tirez le vaisseau pour régler la direction et la force de la poussée', flyHint: 'Tirez dans le vide pour tourner la vue',
  orbitNow: 'Orbite prévue {lo}–{hi} → objectif {min}–{max}', orbitTop: 'nouvelle poussée vers l\'avant au sommet (◎)', apex: 'Vous êtes au sommet. Poussez vers l\'avant (↑) pour arrondir l\'orbite',
  meets: 'Cette trajectoire atteint l\'objectif', misses: 'Hors cible · passage au plus près {d}', crashAhead: 'Cette trajectoire finit en collision',
  flyby: 'Passer à moins de {d} de {body}', orbit: 'Se mettre en orbite autour de {body} et tenir {t} s', gate: 'Porte {n}/{m}', escape: 'Quitter ce système',
  hold: 'Orbite tenue {n}/{m} s', slowed: 'Cible proche : temps ralenti',
  mute: 'Couper le son', unmute: 'Activer le son', full: 'Plein écran', exitFull: 'Quitter le plein écran',
  error: 'Cet appareil n\'a pas pu ouvrir la vue 3D. Essayez un autre navigateur.', loading: 'Allumage des étoiles',
  prograde: 'Un peu plus dans le sens du vol', retrograde: 'Un peu contre le sens du vol', radialIn: 'Un peu à gauche', radialOut: 'Un peu à droite', clearAim: 'Effacer la poussée',
  presets: { collision: 'Collision de galaxies', feast: 'Festin du trou noir', nursery: 'Pouponnière de planètes' },
  tools: { look: 'Regarder', planet: 'Poser une planète', star: 'Poser une étoile', hole: 'Poser un trou noir' },
  sandboxHint: 'Tirez puis relâchez : un astre apparaît avec cette direction et cette vitesse',
  bodiesCount: 'Astres {n}', dustCount: 'Poussière {n}',
  credit: 'Tout ce qui est à l\'écran est calculé en direct. L\'écran de jeu n\'utilise aucun fichier image ou vidéo. La gravité tourne en Rust compilé en WebAssembly.',
  help: 'Vue du jeu de vol spatial', allStars: 'Étoiles {n}/{m}',
  bodies: { aria: 'Aria', pip: 'Pip', lune: 'Lune', amber: 'Ambre', azure: 'Azur', haven: 'Havre', vesper: 'Vesper', halcyon: 'Halcyon', ember: 'Braise', glass: 'Verre', tide: 'Marée', far: 'Lointaine', maw: 'Gueule', lantern: 'Lanterne', vigil: 'Vigie' },
  mission: missions([
    ['Première poussée', 'Poussez dans le sens du vol pour monter sur une orbite plus haute. Une seconde poussée au sommet l\'arrondit.'],
    ['Frôler la lune', 'Visez l\'endroit où Lune sera. Le cercle blanc en pointillé montre la lune à l\'instant de la rencontre.'],
    ['Dans les bras de Lune', 'Ralentissez près de Lune pour être capturé. Poussez contre votre route au point le plus proche.'],
    ['Retour libre', 'Trouvez le huit qui passe derrière la lune et retombe vers Aria sans carburant de plus.'],
    ['Petite Pip', 'Pip attire peu : un rien trop vite et vous lui échappez. Arrivez lentement.'],
    ['De lune en lune', 'Frôlez Pip, puis continuez vers Lune. Deux rencontres en un seul vol.'],
    ['Rase-soleil', 'Perdez la vitesse de Havre et vous tombez vers les soleils. Une poussée à contresens est la clé.'],
    ['Le chas de feu', 'Trois portes près d\'Azur. Les soleils bougent : le moment du départ compte.'],
    ['Orbite du soleil bleu', 'Faites-vous capturer par le petit soleil Azur pendant que le grand tire sans cesse.'],
    ['Lointaine Vesper', 'Jusqu\'à la géante gazeuse de l\'orbite extérieure. Long voyage : accélérez le temps.'],
    ['Dans les bras de Vesper', 'Atteignez Vesper et restez-y. Plus vous arrivez lentement, moins cela coûte.'],
    ['Évasion des jumeaux', 'Une forte poussée près de Havre vous porte le plus loin. Quittez ce système.'],
    ['Verre, lune de glace', 'Descendez vers une lune intérieure de la géante. Elles vont vite : visez devant.'],
    ['Dans les bras de Verre', 'Mettez-vous en orbite autour de Verre. Tout va vite si profond dans l\'attraction de la géante.'],
    ['Plongeon dans les anneaux', 'Quatre portes dans l\'étroit passage entre les anneaux et la géante.'],
    ['Braise, lune de feu', 'Jusqu\'à la lune la plus intérieure. Plus on tombe, plus il faut de carburant pour s\'arrêter.'],
    ['Pèlerinage des lunes', 'Frôlez Verre, puis allez à Braise. La première rencontre courbe la route suivante.'],
    ['Lointaine, lune extérieure', 'Vers l\'extérieur cette fois. Faites-vous capturer par la lune lente et lointaine.'],
    ['Vers la Lanterne', 'Passez près de Lanterne, l\'étoile qui tourne autour du trou noir.'],
    ['Raser l\'horizon', 'Frôlez le bord de l\'ombre du trou noir Gueule, et revenez vivant.'],
    ['Dans le disque de lumière', 'Freinez au point le plus proche et restez en orbite autour du trou noir.'],
    ['Fronde gravitationnelle', 'Enfilez quatre portes en contournant le trou noir. Votre passage le plus rapide.'],
    ['Orbite de Lanterne', 'Faites-vous capturer par l\'étoile près du trou noir. Elle file elle aussi.'],
    ['Vitesse de libération', 'Échappez à l\'emprise de Gueule et quittez le système. La dernière mission.'],
  ]),
};

const es: AtlasCopy = {
  title: 'Atlas de Gravedad',
  tagline: 'Vuelo espacial con gravedad real. Roza una luna con un solo encendido, rodea un agujero negro y vuelve a salir.',
  start: 'Despegar', resume: 'Seguir el vuelo', missions: 'Mapa de misiones', sandbox: 'Modo creación',
  sandboxNote: 'Decenas de miles de granos de polvo y estrellas bajo gravedad real',
  chapters: ['La Cuna Azul', 'Los Soles Gemelos', 'El Gigante de Anillos', 'El Horizonte de Sucesos'],
  chapterNotes: ['Aria, el mundo natal, y sus dos lunas', 'Dos soles que giran uno alrededor del otro', 'Anillos y cuatro lunas', 'El agujero negro Fauces y su farol'],
  locked: 'Completa la misión anterior', fuel: 'Combustible', burn: 'Encender', coast: 'Salir tal cual', planBurn: 'Planear encendido', warp: 'Velocidad del tiempo',
  viewRoute: 'Ver toda la ruta', viewShip: 'Ver la nave', retry: 'Volar otra vez', next: 'Siguiente misión', menu: 'Mapa de misiones',
  cleared: 'Misión cumplida', crashed: 'Chocaste con {body}', lost: 'A la deriva en el espacio profundo', timeout: 'Se acabó el tiempo de misión',
  used: 'Combustible usado', par: 'Referencia', time: 'Tiempo de vuelo', burns: 'Encendidos', share: 'Compartir resultado', shared: 'Copiado',
  shareText: 'Atlas de Gravedad «{name}» {stars} · combustible {used} (referencia {par})',
  planHint: 'Arrastra la nave para fijar la dirección y la fuerza del encendido', flyHint: 'Arrastra el vacío para girar la vista',
  orbitNow: 'Órbita prevista {lo}–{hi} → objetivo {min}–{max}', orbitTop: 'otro impulso hacia delante en la cima (◎)', apex: 'Estás en la cima. Impulsa hacia delante (↑) para redondear la órbita',
  meets: 'Esta ruta alcanza el objetivo', misses: 'Fuera del objetivo · paso más cercano {d}', crashAhead: 'Esta ruta acaba en choque',
  flyby: 'Pasar a menos de {d} de {body}', orbit: 'Entrar en órbita de {body} y aguantar {t} s', gate: 'Puerta {n}/{m}', escape: 'Salir de este sistema',
  hold: 'Órbita mantenida {n}/{m} s', slowed: 'Objetivo cerca: tiempo ralentizado',
  mute: 'Silenciar', unmute: 'Activar sonido', full: 'Pantalla completa', exitFull: 'Salir de pantalla completa',
  error: 'Este dispositivo no pudo abrir la vista 3D. Prueba con otro navegador.', loading: 'Encendiendo las estrellas',
  prograde: 'Un poco más a favor del vuelo', retrograde: 'Un poco en contra del vuelo', radialIn: 'Un poco a la izquierda', radialOut: 'Un poco a la derecha', clearAim: 'Borrar el encendido',
  presets: { collision: 'Choque de galaxias', feast: 'Festín del agujero negro', nursery: 'Cuna de planetas' },
  tools: { look: 'Mirar', planet: 'Poner planeta', star: 'Poner estrella', hole: 'Poner agujero negro' },
  sandboxHint: 'Arrastra y suelta: aparece un astro con esa dirección y velocidad',
  bodiesCount: 'Astros {n}', dustCount: 'Polvo {n}',
  credit: 'Todo lo que ves se calcula en vivo. La pantalla de juego usa cero archivos de imagen o vídeo. La gravedad corre en Rust compilado a WebAssembly.',
  help: 'Vista del juego de vuelo espacial', allStars: 'Estrellas {n}/{m}',
  bodies: { aria: 'Aria', pip: 'Pip', lune: 'Lune', amber: 'Ámbar', azure: 'Azur', haven: 'Refugio', vesper: 'Véspero', halcyon: 'Halcyon', ember: 'Brasa', glass: 'Cristal', tide: 'Marea', far: 'Lejana', maw: 'Fauces', lantern: 'Farol', vigil: 'Vigía' },
  mission: missions([
    ['Primer encendido', 'Enciende a favor del vuelo para subir a una órbita más alta. Un segundo encendido arriba la redondea.'],
    ['Rozar la luna', 'Apunta a donde estará Lune. El círculo blanco punteado es la luna en el momento del encuentro.'],
    ['En brazos de Lune', 'Frena junto a Lune para quedar capturado. Enciende en contra en el punto más cercano.'],
    ['Retorno libre', 'Encuentra el ocho que pasa por detrás de la luna y cae de vuelta a Aria sin más combustible.'],
    ['La pequeña Pip', 'Pip atrae poco: un poco de más y te escapas. Llega despacio.'],
    ['De luna a luna', 'Roza a Pip y sigue hasta Lune. Dos encuentros en un solo vuelo.'],
    ['Rozar el sol', 'Quita la velocidad de Refugio y caerás hacia los soles. Encender en contra es la clave.'],
    ['El ojo de fuego', 'Tres puertas junto a Azur. Los soles se mueven: importa cuándo sales.'],
    ['Órbita del sol azul', 'Déjate capturar por el sol pequeño, Azur, mientras el grande no deja de tirar.'],
    ['El lejano Véspero', 'Hasta el gigante gaseoso de la órbita exterior. Viaje largo: acelera el tiempo.'],
    ['En brazos de Véspero', 'Llega a Véspero y quédate. Cuanto más despacio llegues, menos combustible cuesta.'],
    ['Fuga de los gemelos', 'Un encendido fuerte cerca de Refugio te lleva más lejos. Sal de este sistema.'],
    ['Cristal, luna de hielo', 'Baja a una luna interior del gigante. Corren rápido: apunta por delante.'],
    ['En brazos de Cristal', 'Entra en órbita de Cristal. Todo va rápido tan dentro de la atracción del gigante.'],
    ['Zambullida en los anillos', 'Cuatro puertas por el hueco estrecho entre los anillos y el gigante.'],
    ['Brasa, luna de fuego', 'Hasta la luna más interior. Cuanto más caes, más combustible cuesta frenar.'],
    ['Peregrinaje de lunas', 'Roza a Cristal y sigue hasta Brasa. El primer encuentro curva el camino al siguiente.'],
    ['Lejana, luna exterior', 'Esta vez hacia fuera. Déjate capturar por la luna lenta y distante.'],
    ['Hacia el Farol', 'Pasa cerca de Farol, la estrella que gira alrededor del agujero negro.'],
    ['Rozar el horizonte', 'Roza el borde de la sombra del agujero negro Fauces y vuelve con vida.'],
    ['Al disco de luz', 'Frena en el punto más cercano y quédate en órbita del agujero negro.'],
    ['Honda gravitatoria', 'Enhebra cuatro puertas mientras rodeas el agujero negro. Tu tramo más rápido.'],
    ['Órbita de Farol', 'Déjate capturar por la estrella junto al agujero negro. Ella también corre.'],
    ['Velocidad de escape', 'Escapa del agarre de Fauces y sal del sistema. La última misión.'],
  ]),
};

export const ATLAS_COPY: Record<string, AtlasCopy> = { ko, en, ja, zh, fr, es };

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}
