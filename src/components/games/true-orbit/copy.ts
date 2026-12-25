/** Words of True Orbit in six languages. Numbers and dates are formatted where they are shown. */
import type { BodyId, PatchId } from './core';

export type MissionText = { name: string; brief: string; real: string };
export interface Copy {
  title: string; tagline: string; start: string; resume: string; missions: string; explore: string; landNow: string; loading: string; error: string; reload: string;
  mute: string; unmute: string; full: string; exitFull: string; back: string; help: string; retry: string; next: string; share: string; shared: string;
  shareText: string; toMap: string; adjust: string; ofStars: string; locked: string;
  chapters: Record<'earth' | 'moon' | 'planets', string>;
  notes: Record<'earth' | 'moon' | 'planets', string>;
  /** Planning. */
  burn: string; when: string; fwd: string; up: string; out: string; less: string; more: string; total: string; par: string; tune: string; tuning: string; tuned: string; go: string;
  whole: string; craft: string; mate: string; near: string; arrival: string; tip: string;
  low: string; high: string; closest: string; gap: string; goal: string; orbitGoal: string; hit: string; away: string; good: string;
  /** Flight. */
  /** Cutting the engine by hand. */
  cut: string; ready: string; cutTip: string; cutGood: string; cutLong: string; cutShort: string; ranLong: string; ranShort: string; refly: string;
  skip: string; speed: string; height: string; igniting: string; coasting: string; passing: string; meeting: string;
  /** Results. */
  cleared: string; missed: string; crashed: string; landed: string; real: string; starDone: string; starFuel: string; starAlone: string; starAim: string; starSoft: string;
  missFar: string; missOrbit: string; missMeet: string; failSink: string; failSide: string; failLean: string; failSlope: string; failFuel: string; begin: string;
  fuelLeft: string; touchdown: string;
  /** Landing. */
  alt: string; sink: string; side: string; fuel: string; site: string; auto: string; autoOn: string; lean: string; rate: string; slower: string; faster: string;
  landTip: string; coast: string; brake: string; creep: string; lower: string; slow: string; keys: string; contact: string;
  /** Free roaming. */
  now: string; rates: [string, string, string, string, string]; inner: string; all: string; radius: string; gravity: string; fromSun: string; fromEarth: string;
  light: string; landHere: string; date: string; roamTip: string; freeDone: string;
  spots: Record<PatchId, string>;
  bodies: Record<BodyId, string>;
  facts: Record<BodyId, string>;
  mission: Record<string, MissionText>;
  credit: string; sources: string;
}
const T = (name: string, brief: string, real: string): MissionText => ({ name, brief, real });

const ko: Copy = {
  title: '실측 우주', tagline: '진짜 크기, 진짜 날짜, 탐사선이 잰 지도 위를 직접 날아요.', start: '첫 임무 시작', resume: '이어서 하기', missions: '임무 15개', explore: '자유 탐험', landNow: '아폴로 11호 자리에 바로 내리기',
  loading: '지도를 펴는 중', error: '이 브라우저에서는 3D 화면을 열 수 없어요.', reload: '다시 열기',
  mute: '소리 끄기', unmute: '소리 켜기', full: '전체 화면', exitFull: '전체 화면 끝내기', back: '뒤로', help: '끌면 돌아보고, 벌리거나 굴리면 가까이 볼 수 있는 태양계 화면',
  retry: '처음부터', next: '다음 임무', share: '자랑하기', shared: '복사했어요', shareText: '실측 우주 「{name}」 {stars} {detail}', toMap: '임무 고르기', adjust: '계획 고치기', ofStars: '별 {n}/{m}', locked: '앞 임무를 끝내면 열려요',
  chapters: { earth: '지구 둘레', moon: '달까지', planets: '행성 사이' },
  notes: { earth: '속도를 조금 바꾸면 궤도 반대편이 움직여요.', moon: '아폴로가 갔던 날짜와 자리 그대로예요.', planets: '몇 달, 몇 년을 날아 다른 세계로 가요.' },
  burn: '{n}번 점화', when: '언제', fwd: '앞뒤', up: '위아래', out: '안팎', less: '줄이기', more: '늘리기', total: '쓴 속도', par: '별 기준', tune: '도움받기', tuning: '맞추는 중', tuned: '맞췄어요. 숫자를 눈여겨보세요.', go: '출발',
  whole: '전체', craft: '우주선', mate: '만날 배', near: '{body} 곁', arrival: '그때의 {body}', tip: '‘앞뒤’를 밀어 보세요. 길이 바로 바뀌어요.',
  low: '가장 낮은 곳', high: '가장 높은 곳', closest: '{body}에서', gap: '두 배 사이', goal: '목표', orbitGoal: '낮은 곳 {lo}, 높은 곳 {hi}', hit: '이대로면 {body}에 부딪혀요', away: '돌아오지 않아요', good: '계획은 맞아요. 이제 엔진을 제때 끄면 돼요',
  cut: '엔진 끄기', ready: '곧 엔진이 켜져요', cutTip: '금색 칸에서 엔진을 끄세요', cutGood: '딱 맞게 껐어요', cutLong: '{v} 더 밀었어요', cutShort: '{v} 덜 밀었어요', ranLong: '계획은 맞았는데 {n}번 점화 때 엔진을 늦게 꺼서 {v} 더 밀었어요.', ranShort: '계획은 맞았는데 {n}번 점화 때 엔진을 일찍 꺼서 {v} 모자랐어요.', refly: '같은 계획으로 다시 날기',
  skip: '건너뛰기', speed: '속도', height: '높이', igniting: '엔진 점화', coasting: '엔진 끄고 날아가는 중', passing: '{body} 스쳐 가는 중', meeting: '만나는 중',
  cleared: '해냈어요', missed: '조금 빗나갔어요', crashed: '착륙선을 잃었어요', landed: '내렸어요', real: '실제로는', starDone: '임무 완수', starFuel: '아껴 쓰고 제때 끄기', starAlone: '도움 없이', starAim: '과녁 안에', starSoft: '손으로 사뿐히',
  missFar: '{body}에서 {d} 떨어져 지나갔어요. 목표는 {g}예요.', missOrbit: '낮은 곳 {lo}, 높은 곳 {hi}가 됐어요. 목표는 {g}예요.', missMeet: '가장 가까울 때 {d}였어요. {g} 안으로 들어와야 해요.',
  failSink: '초속 {v} m로 내려앉았어요. 3 m보다 느려야 버텨요.', failSide: '옆으로 초속 {v} m로 미끄러졌어요. 1.5 m보다 느려야 해요.', failLean: '{v}도 기운 채로 닿았어요. 닿기 전에 바로 세워 주세요.', failSlope: '비탈이 {v}도였어요. 더 평평한 곳을 고르세요.', failFuel: '연료가 다 떨어져서 초속 {v} m로 떨어졌어요. 높은 곳에서 오래 멈춰 있지 마세요.', begin: '내려가기 시작',
  fuelLeft: '남은 연료', touchdown: '닿은 속도',
  alt: '높이', sink: '내려가는 속도', side: '수평 속도', fuel: '연료', site: '과녁까지', auto: '자동 조종', autoOn: '자동 조종 중', lean: '기울이기', rate: '내려가는 속도 정하기', slower: '천천히', faster: '빨리',
  landTip: '왼쪽 손잡이로 기울여 방향을 잡고, 오른쪽 손잡이로 내려가는 속도를 정해요. 과녁 위에서 멈춘 다음 천천히 내려오세요.', coast: '노란 선이 고리를 향하면 그대로 날아가세요.', brake: '이제 멈춰요. 왼쪽 손잡이를 노란 선 반대쪽으로 당기세요.', creep: '고리 쪽으로 살짝 기울여 다가간 다음 다시 멈춰요.', lower: '과녁 위예요. 오른쪽 손잡이를 3보다 위로 올려 천천히 내려오세요.', slow: '더 천천히! 오른쪽 손잡이를 위로 올리세요.', keys: '화살표: 기울이기 · W/S: 천천히/빨리', contact: '곧 닿아요',
  now: '지금으로', rates: ['멈춤', '실제', '1초에 1시간', '1초에 하루', '1초에 한 달'], inner: '안쪽 행성', all: '태양계 전체', radius: '반지름', gravity: '표면 중력', fromSun: '태양까지', fromEarth: '지구까지', light: '빛으로 {t}', landHere: '내려 보기', date: '날짜', roamTip: '이름이나 별을 누르면 그곳으로 가요.', freeDone: '자유 착륙',
  spots: { apollo11: '고요의 바다', apollo15: '해들리 계곡', tycho: '티코 충돌구', jezero: '예제로 충돌구', gale: '게일 충돌구' },
  bodies: { sun: '태양', mercury: '수성', venus: '금성', earth: '지구', mars: '화성', jupiter: '목성', saturn: '토성', uranus: '천왕성', neptune: '해왕성', pluto: '명왕성', moon: '달', io: '이오', europa: '유로파', ganymede: '가니메데', callisto: '칼리스토', titan: '타이탄', enceladus: '엔셀라두스', triton: '트리톤', charon: '카론' },
  facts: {
    sun: '태양계 무게의 99.8%가 여기 있어요.', mercury: '해가 떠서 다시 뜰 때까지 지구 날로 176일이 걸려요.', venus: '땅이 465℃쯤이라 납도 녹아요.', earth: '겉의 71%가 물이에요.', mars: '올림푸스산은 에베레스트보다 두 배 넘게 높아요.',
    jupiter: '다른 행성을 모두 더한 것보다 두 배 넘게 무거워요.', saturn: '평균으로 치면 물보다 가벼워요.', uranus: '98도 누운 채로 태양을 돌아요.', neptune: '1846년, 먼저 계산으로 자리를 짚은 뒤 망원경으로 찾았어요.', pluto: '밝은 하트에는 질소 얼음 벌판이 펼쳐져 있어요.',
    moon: '해마다 3.8cm씩 지구에서 멀어져요.', io: '화산이 수백 개 있고, 용암을 수십 km 높이로 뿜기도 해요.', europa: '얼음 밑에 지구 바다의 두 배쯤 되는 물이 있을 것으로 봐요.', ganymede: '태양계에서 가장 큰 달이고 수성보다도 커요.', callisto: '충돌 자국이 가장 빽빽한 곳으로 꼽혀요.',
    titan: '메탄 비가 내려 강과 호수를 만들어요.', enceladus: '남극 얼음 틈에서 물을 우주로 뿜어요.', triton: '해왕성이 도는 방향과 반대로 돌아요.', charon: '명왕성의 절반만 하고, 둘은 늘 같은 얼굴로 마주 봐요.',
  },
  mission: {
    raise: T('반대편 들어 올리기', '궤도의 가장 높은 곳을 1,000 km까지 올려 보세요. 앞으로 한 번 밀면 반대편이 올라가요.', '지금 민 자리가 아니라 궤도 반대편이 높아져요. 모든 우주 비행이 여기서 시작해요.'),
    round: T('두 번 밀어 둥글게', '높이 400 km의 둥근 궤도로 옮기세요. 한 번 밀어 올리고, 꼭대기에서 한 번 더 밀어요.', '1998년 11월 20일, 우주정거장의 첫 조각 자랴가 올라간 날이에요. 이렇게 두 번 나눠 미는 길을 호만 전이라고 해요.'),
    home: T('집으로 가는 브레이크', '우주정거장에서 돌아갈 시간이에요. 뒤로 밀어 가장 낮은 곳을 40~70 km로 내리세요.', '소유스 우주선은 엔진을 5분 가까이 켜서 속도를 조금만 늦추고, 나머지는 공기에 맡겨요.'),
    meet: T('앞선 배 따라잡기', '앞서가는 배에 10 km 안으로 다가가세요. 낮은 궤도가 더 빨라요. 언제 밀지가 전부예요.', '앞을 보고 그냥 밀면 궤도가 높아져 오히려 뒤처져요. 1965년 제미니 4호는 앞선 로켓에 다가가려다 연료를 42%나 쓰고 그만뒀어요.'),
    still: T('하늘에 멈춘 위성', '높이 35,786 km의 둥근 궤도로 가세요. 하루에 한 바퀴를 돌아 늘 같은 자리에 떠 있게 돼요.', '1964년 8월 19일 신콤 3호가 처음 이 자리로 갔고, 그해 도쿄 올림픽을 태평양 건너로 중계했어요.'),
    tli: T('달을 향해 쏘다', '달이 지금 있는 곳이 아니라 사흘 뒤에 있을 곳을 겨누세요.', '아폴로 11호는 1969년 7월 16일 초속 10.8 km까지 빨라져 달로 떠났어요.'),
    apollo13: T('아폴로 13호를 집으로', '산소 탱크가 터졌어요. 달을 돌아 지구 공기층을 스치는 길로 살짝만 고치세요.', '실제로는 1970년 4월 14일, 착륙선 엔진을 34초 켜서 지구로 돌아오는 길에 올랐어요.'),
    loi: T('달에 붙잡히기', '달 뒤편에서 브레이크를 밟아 달을 도는 궤도에 들어가세요. 덜 밟으면 지나치고, 더 밟으면 떨어져요.', '아폴로 11호는 달 뒤에서 6분 동안 초속 889 m를 줄였어요. 그동안 지구와는 말할 수 없었어요.'),
    eagle: T('고요의 바다', '1969년 7월 20일, 이글호의 마지막 320 m예요. 앞으로 가던 속도를 죽이고 과녁에 내리세요.', '암스트롱은 바위밭을 피해 손으로 더 날았고, 연료가 1분치도 안 남았을 때 닿았어요.'),
    hadley: T('해들리 계곡 옆에', '산을 넘어 들어와 깊은 골짜기 옆에 내리세요. 1971년 아폴로 15호의 자리예요.', '아폴로 15호는 뒷다리가 얕은 구덩이에 빠져, 뒤로 7도쯤 왼쪽으로 9도쯤 기운 채로 섰어요.'),
    mars: T('화성 가는 창', '화성은 26개월마다 갈 때가 와요. 2026년 11월, 지구를 떠나고 가는 길에 한 번 고치세요.', '이때를 놓치면 다시 2년 넘게 기다려야 해요. 그래서 화성 탐사선은 늘 비슷한 때 함께 떠나요.'),
    jezero: T('마른 호수에 내리기', '2021년 퍼서비어런스가 내린 예제로예요. 공기는 얇고 연료는 빠듯해요.', '신호가 지구까지 11분쯤 걸려서, 퍼서비어런스는 카메라로 땅을 보며 혼자 내렸어요.'),
    voyager: T('목성에게 빌린 속도', '목성을 스치는 각도를 조금만 바꿔 2년 뒤 토성에 닿으세요.', '보이저 2호는 1981년 8월 26일 토성 구름 위 101,000 km를 지났어요. 같은 요령으로 천왕성과 해왕성까지 갔고요.'),
    cassini: T('토성의 브레이크', '토성을 스쳐 지나가기 전에 속도를 줄여, 멀리 갔다가 다시 돌아오는 궤도에 드세요.', '카시니호는 2004년 7월 1일 엔진을 96분 켜 초속 626 m를 줄였고, 13년 동안 토성을 돌았어요.'),
    pluto: T('명왕성 옆 12,500 km', '9년을 날아왔어요. 명왕성에서 10,000~15,000 km 사이를 지나도록 마지막으로 고치세요.', '뉴허라이즌스호가 마지막으로 고친 속도는 초속 27 cm였어요. 2015년 7월 14일에 12,500 km 곁을 지났어요.'),
  },
  credit: '지도: NASA·USGS·JPL 탐사선 자료, 별: Hipparcos(d3-celestial). 행성 자리는 JPL 공식으로 계산하고 큰 위성은 3도 안에서 맞아요. 점화는 한순간에 끝나는 것으로 보고, 지도보다 작은 돌과 구덩이는 만들어 넣었어요.',
  sources: '숫자와 이야기의 출처',
};

const en: Copy = {
  title: 'True Orbit', tagline: 'Real sizes, real dates, and ground measured by probes. You do the flying.', start: 'Start the first mission', resume: 'Carry on', missions: '15 missions', explore: 'Free roam', landNow: 'Land where Apollo 11 did',
  loading: 'Unrolling the maps', error: 'This browser cannot open the 3D view.', reload: 'Open again',
  mute: 'Sound off', unmute: 'Sound on', full: 'Full screen', exitFull: 'Leave full screen', back: 'Back', help: 'View of the solar system: drag to look round, pinch or scroll to go closer',
  retry: 'Start over', next: 'Next mission', share: 'Share', shared: 'Copied', shareText: 'True Orbit “{name}” {stars} {detail}', toMap: 'Missions', adjust: 'Fix the plan', ofStars: '{n}/{m} stars', locked: 'Finish the mission before this one',
  chapters: { earth: 'Around Earth', moon: 'To the Moon', planets: 'Between worlds' },
  notes: { earth: 'Change your speed a little and the far side of the orbit moves.', moon: 'The dates and places Apollo really flew.', planets: 'Months and years of falling towards another world.' },
  burn: 'Burn {n}', when: 'When', fwd: 'Ahead / back', up: 'Up / down', out: 'Out / in', less: 'Less', more: 'More', total: 'Speed used', par: 'star at', tune: 'Help me', tuning: 'Working it out', tuned: 'Done. Have a look at the numbers.', go: 'Fly it',
  whole: 'Whole path', craft: 'Craft', mate: 'Other craft', near: 'Near {body}', arrival: '{body} by then', tip: 'Push “Ahead / back”. The path answers at once.',
  low: 'Lowest', high: 'Highest', closest: 'From {body}', gap: 'Between craft', goal: 'Goal', orbitGoal: 'lowest {lo}, highest {hi}', hit: 'This one hits {body}', away: 'never comes back', good: 'The plan is right. Now cut the engine on time',
  cut: 'Cut engine', ready: 'Engine about to light', cutTip: 'Cut the engine inside the gold band', cutGood: 'Cut right on time', cutLong: '{v} too much', cutShort: '{v} too little', ranLong: 'The plan was right, but burn {n} was cut late: {v} too much.', ranShort: 'The plan was right, but burn {n} was cut early: {v} too little.', refly: 'Fly the same plan again',
  skip: 'Skip', speed: 'Speed', height: 'Height', igniting: 'Engine on', coasting: 'Coasting, engine off', passing: 'Passing {body}', meeting: 'Closing in',
  cleared: 'You did it', missed: 'Just off', crashed: 'Lander lost', landed: 'You are down', real: 'For real', starDone: 'Mission done', starFuel: 'Within fuel, cut on time', starAlone: 'No help', starAim: 'On target', starSoft: 'Soft, by hand',
  missFar: 'You passed {d} from {body}. The goal is {g}.', missOrbit: 'You ended with lowest {lo}, highest {hi}. The goal is {g}.', missMeet: 'You came within {d}. It has to be under {g}.',
  failSink: 'You came down at {v} m/s. The legs hold up to 3.', failSide: 'You were sliding at {v} m/s. Keep it under 1.5.', failLean: 'You touched while leaning {v}°. Straighten up first.', failSlope: 'The ground sloped {v}°. Pick a flatter spot.', failFuel: 'The fuel ran out and you fell at {v} m/s. Do not hover high up for long.', begin: 'Start the descent',
  fuelLeft: 'Fuel left', touchdown: 'Touchdown speed',
  alt: 'Height', sink: 'Going down', side: 'Level speed', fuel: 'Fuel', site: 'To target', auto: 'Autopilot', autoOn: 'Autopilot on', lean: 'Lean', rate: 'Choose how fast you go down', slower: 'Slower', faster: 'Faster',
  landTip: 'The left stick leans you to steer, the right lever sets how fast you go down. Stop above the target, then come down gently.', coast: 'While the yellow line points at the ring, just keep flying.', brake: 'Now stop. Pull the left stick away from the yellow line.', creep: 'Lean gently towards the ring, then stop again.', lower: 'You are above the target. Raise the right lever above 3 and come down slowly.', slow: 'Slower! Raise the right lever.', keys: 'Arrows: lean · W/S: slower/faster', contact: 'Almost there',
  now: 'Now', rates: ['Stop', 'Real', '1 hour a second', '1 day a second', '1 month a second'], inner: 'Inner planets', all: 'Whole system', radius: 'Radius', gravity: 'Surface gravity', fromSun: 'To the Sun', fromEarth: 'To Earth', light: '{t} by light', landHere: 'Land here', date: 'Date', roamTip: 'Tap a name or a world to go there.', freeDone: 'Free landing',
  spots: { apollo11: 'Sea of Tranquility', apollo15: 'Hadley Rille', tycho: 'Tycho crater', jezero: 'Jezero crater', gale: 'Gale crater' },
  bodies: { sun: 'Sun', mercury: 'Mercury', venus: 'Venus', earth: 'Earth', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto', moon: 'Moon', io: 'Io', europa: 'Europa', ganymede: 'Ganymede', callisto: 'Callisto', titan: 'Titan', enceladus: 'Enceladus', triton: 'Triton', charon: 'Charon' },
  facts: {
    sun: '99.8% of the mass of the solar system is here.', mercury: 'From one sunrise to the next takes 176 Earth days.', venus: 'The ground is about 465 °C, hot enough to melt lead.', earth: '71% of the surface is water.', mars: 'Olympus Mons is more than twice as high as Everest.',
    jupiter: 'More than twice as heavy as all the other planets put together.', saturn: 'On average it is lighter than water.', uranus: 'It goes round the Sun lying on its side, tilted 98°.', neptune: 'Found in 1846 where the sums said it would be.', pluto: 'A plain of nitrogen ice fills its bright heart.',
    moon: 'It moves 3.8 cm further from Earth every year.', io: 'It has hundreds of volcanoes, some throwing lava dozens of kilometres high.', europa: 'Under the ice there is thought to be twice the water of Earth’s oceans.', ganymede: 'The largest moon there is, bigger than Mercury.', callisto: 'Among the most heavily cratered places known.',
    titan: 'Methane rain feeds rivers and lakes.', enceladus: 'Cracks at its south pole spray water into space.', triton: 'It circles against the way Neptune turns.', charon: 'Half the width of Pluto; the two always show each other the same face.',
  },
  mission: {
    raise: T('Lift the far side', 'Raise the highest point of the orbit to 1,000 km. One push ahead lifts the opposite side.', 'In orbit, it is not where you push that rises but the other side. All spaceflight starts from this.'),
    round: T('Two pushes to a circle', 'Move to a round orbit 400 km up. Push once to climb, and once more at the top.', 'On 20 November 1998 Zarya, the first piece of the Space Station, went up. This two-push route is called a Hohmann transfer.'),
    home: T('The brake for home', 'Time to leave the Space Station. Push back until the lowest point is 40 to 70 km.', 'Soyuz fires its engine for almost five minutes, slows down just a little and leaves the rest to the air.'),
    meet: T('Catch the craft ahead', 'Come within 10 km of the craft in front. Lower orbits are faster, so it is all about when to push.', 'Push straight at it and your orbit rises, so you fall behind. In 1965 Gemini 4 spent 42% of its fuel chasing the rocket ahead of it, then gave up.'),
    still: T('Standing still in the sky', 'Reach a round orbit at 35,786 km. One turn a day keeps you over the same spot.', 'Syncom 3 left for this orbit on 19 August 1964 and carried the Tokyo Olympics across the Pacific.'),
    tli: T('Aim for the Moon', 'Aim not at where the Moon is, but at where it will be in three days.', 'On 16 July 1969 Apollo 11 sped up to 10.8 km/s and left for the Moon.'),
    apollo13: T('Bring Apollo 13 home', 'An oxygen tank has burst. Bend the path just enough to round the Moon and skim Earth’s air.', 'On 14 April 1970 the lander’s engine fired for 34 seconds and put the crew on the way home.'),
    loi: T('Caught by the Moon', 'Brake behind the Moon to stay in orbit. Too little and you fly past; too much and you fall.', 'Apollo 11 braked by 889 m/s for six minutes behind the Moon, out of touch with Earth.'),
    eagle: T('Sea of Tranquility', '20 July 1969: the last 320 m of the Eagle. Kill the forward speed and set down on the target.', 'Armstrong flew on by hand past a field of boulders and touched down with under a minute of fuel.'),
    hadley: T('Beside Hadley Rille', 'Come in over the mountains and land next to the deep valley, where Apollo 15 did in 1971.', 'Apollo 15 stood with a rear leg in a shallow crater, tilted about 7° back and 9° to the left.'),
    mars: T('The window to Mars', 'The way to Mars opens every 26 months. Leave Earth in November 2026 and correct once on the way.', 'Miss it and you wait more than two years. That is why Mars probes tend to leave together.'),
    jezero: T('Down to a dry lake', 'Jezero, where Perseverance landed in 2021. The air is thin and the fuel is tight.', 'A signal took about 11 minutes to reach Earth, so Perseverance watched the ground and landed by itself.'),
    voyager: T('Speed borrowed from Jupiter', 'Change how you pass Jupiter by a hair and arrive at Saturn two years later.', 'Voyager 2 passed 101,000 km above Saturn’s clouds on 26 August 1981, then used the same trick for Uranus and Neptune.'),
    cassini: T('Brakes at Saturn', 'Slow down before Saturn lets you go, into an orbit that swings far out and comes back.', 'On 1 July 2004 Cassini ran its engine for 96 minutes to lose 626 m/s, and circled Saturn for 13 years.'),
    pluto: T('12,500 km from Pluto', 'Nine years on the road. One last correction to pass between 10,000 and 15,000 km from Pluto.', 'New Horizons’ last correction was 27 cm/s. It passed 12,500 km from Pluto on 14 July 2015.'),
  },
  credit: 'Maps: NASA, USGS and JPL probe data. Stars: Hipparcos (d3-celestial). Planets follow JPL’s formulas; large moons are right to within 3°. Burns are treated as instant, and stones and pits smaller than the maps are made up.',
  sources: 'Where the numbers and stories come from',
};

const ja: Copy = {
  title: '実測宇宙', tagline: '本当の大きさ、本当の日付、探査機が測った地図の上を自分で飛びます。', start: '最初の任務へ', resume: '続きから', missions: '任務 15', explore: '自由探検', landNow: 'アポロ11号の場所にすぐ降りる',
  loading: '地図を広げています', error: 'このブラウザでは3D画面を開けません。', reload: '開き直す',
  mute: '音を消す', unmute: '音を出す', full: '全画面', exitFull: '全画面を終える', back: '戻る', help: 'ドラッグで見回し、ピンチやホイールで近づける太陽系の画面',
  retry: '最初から', next: '次の任務', share: '自慢する', shared: 'コピーしました', shareText: '実測宇宙「{name}」{stars} {detail}', toMap: '任務を選ぶ', adjust: '計画を直す', ofStars: '星 {n}/{m}', locked: '前の任務を終えると開きます',
  chapters: { earth: '地球のまわり', moon: '月まで', planets: '惑星の間' },
  notes: { earth: '速さを少し変えると、軌道の反対側が動きます。', moon: 'アポロが飛んだ日付と場所のままです。', planets: '何か月も何年も飛んで別の世界へ。' },
  burn: '噴射 {n}', when: 'いつ', fwd: '前後', up: '上下', out: '内外', less: '減らす', more: '増やす', total: '使った速度', par: '星の基準', tune: '手伝って', tuning: '合わせています', tuned: '合いました。数字を見てみましょう。', go: '出発',
  whole: '全体', craft: '宇宙船', mate: '会う船', near: '{body}のそば', arrival: 'その時の{body}', tip: '「前後」を動かすと、道がすぐ変わります。',
  low: '最も低い所', high: '最も高い所', closest: '{body}から', gap: '船の間', goal: '目標', orbitGoal: '低い所 {lo}、高い所 {hi}', hit: 'このままだと{body}にぶつかります', away: '戻ってきません', good: '計画は合っています。あとはエンジンを切る時だけ',
  cut: 'エンジンを切る', ready: 'まもなく点火します', cutTip: '金色の枠でエンジンを切りましょう', cutGood: 'ぴったり切れました', cutLong: '{v} 押しすぎました', cutShort: '{v} 足りません', ranLong: '計画は合っていましたが、噴射 {n} を切るのが遅く、{v} 押しすぎました。', ranShort: '計画は合っていましたが、噴射 {n} を切るのが早く、{v} 足りませんでした。', refly: '同じ計画でもう一度',
  skip: '飛ばす', speed: '速さ', height: '高さ', igniting: 'エンジン点火', coasting: 'エンジンを切って飛行中', passing: '{body}をかすめています', meeting: '近づいています',
  cleared: 'やりました', missed: '少しそれました', crashed: '着陸船を失いました', landed: '着きました', real: '実際には', starDone: '任務達成', starFuel: '燃料内で時間どおり', starAlone: '手助けなし', starAim: '的の中', starSoft: '手動でそっと',
  missFar: '{body}から{d}離れて通りました。目標は{g}です。', missOrbit: '低い所 {lo}、高い所 {hi} になりました。目標は{g}です。', missMeet: '最も近いときで{d}でした。{g}以内に入りましょう。',
  failSink: '秒速{v} mで着きました。脚が耐えるのは3 mまでです。', failSide: '横に秒速{v} mで滑っていました。1.5 m未満にしましょう。', failLean: '{v}度傾いたまま着きました。着く前にまっすぐに。', failSlope: '斜面が{v}度ありました。もっと平らな所へ。', failFuel: '燃料が切れて秒速{v} mで落ちました。高い所で長く止まらないようにしましょう。', begin: '降下を始める',
  fuelLeft: '残りの燃料', touchdown: '着いた速さ',
  alt: '高さ', sink: '降りる速さ', side: '水平の速さ', fuel: '燃料', site: '的まで', auto: '自動操縦', autoOn: '自動操縦中', lean: '傾ける', rate: '降りる速さを決める', slower: 'ゆっくり', faster: '速く',
  landTip: '左で傾けて向きを変え、右で降りる速さを決めます。的の上で止まってから、ゆっくり降りましょう。', coast: '黄色い線が輪を向いていれば、そのまま飛びましょう。', brake: 'ここで止まります。左を黄色い線の反対へ引きましょう。', creep: '輪の方へ少し傾けて近づき、また止まります。', lower: '的の上です。右を3より上に上げて、ゆっくり降りましょう。', slow: 'もっとゆっくり！右を上げましょう。', keys: '矢印: 傾ける · W/S: ゆっくり/速く', contact: 'もうすぐ着きます',
  now: '今へ', rates: ['停止', '実際', '1秒で1時間', '1秒で1日', '1秒で1か月'], inner: '内側の惑星', all: '太陽系全体', radius: '半径', gravity: '表面の重力', fromSun: '太陽まで', fromEarth: '地球まで', light: '光で{t}', landHere: '降りてみる', date: '日付', roamTip: '名前か星を押すとそこへ行きます。', freeDone: '自由着陸',
  spots: { apollo11: '静かの海', apollo15: 'ハドリー谷', tycho: 'ティコ', jezero: 'ジェゼロ', gale: 'ゲール' },
  bodies: { sun: '太陽', mercury: '水星', venus: '金星', earth: '地球', mars: '火星', jupiter: '木星', saturn: '土星', uranus: '天王星', neptune: '海王星', pluto: '冥王星', moon: '月', io: 'イオ', europa: 'エウロパ', ganymede: 'ガニメデ', callisto: 'カリスト', titan: 'タイタン', enceladus: 'エンケラドス', triton: 'トリトン', charon: 'カロン' },
  facts: {
    sun: '太陽系の重さの99.8%がここにあります。', mercury: '日の出から次の日の出まで地球の176日かかります。', venus: '地面は約465℃で、鉛も溶けます。', earth: '表面の71%が水です。', mars: 'オリンポス山はエベレストの2倍を超える高さです。',
    jupiter: 'ほかの惑星を全部足した重さの2倍を超えます。', saturn: '平均すると水より軽い星です。', uranus: '98度も横倒しで太陽を回ります。', neptune: '1846年、計算が示した場所で見つかりました。', pluto: '明るいハートには窒素の氷の平原が広がります。',
    moon: '毎年3.8 cmずつ地球から離れています。', io: '火山が数百あり、溶岩を数十 kmの高さまで噴くこともあります。', europa: '氷の下に地球の海の約2倍の水があると考えられています。', ganymede: '太陽系最大の月で、水星より大きいです。', callisto: 'クレーターが最も密な場所の一つです。',
    titan: 'メタンの雨が川や湖を作ります。', enceladus: '南極の氷の割れ目から水を宇宙へ噴き出します。', triton: '海王星の自転と逆向きに回ります。', charon: '冥王星の半分の大きさで、いつも同じ面を向け合います。',
  },
  mission: {
    raise: T('反対側を持ち上げる', '軌道の最も高い所を1,000 kmまで上げましょう。前へ一度押すと反対側が上がります。', '軌道では押した場所ではなく反対側が高くなります。すべての宇宙飛行はここから始まります。'),
    round: T('二度押して円に', '高さ400 kmの丸い軌道へ移りましょう。一度押して上がり、頂上でもう一度押します。', '1998年11月20日は宇宙ステーション最初の部品ザーリャが上がった日です。この二段の道をホーマン遷移と呼びます。'),
    home: T('帰りのブレーキ', '宇宙ステーションから帰る時間です。後ろへ押して最も低い所を40〜70 kmに下げましょう。', 'ソユーズはエンジンを5分近く噴かして少しだけ遅くし、残りは空気に任せます。'),
    meet: T('前の船に追いつく', '前を行く船に10 km以内まで近づきましょう。低い軌道のほうが速いので、いつ押すかがすべてです。', '前を見てただ押すと軌道が高くなり、かえって遅れます。1965年のジェミニ4号は、前のロケットに近づこうとして燃料の42%を使い、あきらめました。'),
    still: T('空に止まる衛星', '高さ35,786 kmの丸い軌道へ。一日で一周し、いつも同じ所の上に浮かびます。', '1964年8月19日に打ち上げられたシンコム3号が最初にここへ行き、東京五輪を太平洋の向こうへ中継しました。'),
    tli: T('月へ向けて', '月が今いる所ではなく、三日後にいる所を狙いましょう。', 'アポロ11号は1969年7月16日、秒速10.8 kmまで速くなって月へ旅立ちました。'),
    apollo13: T('アポロ13号を地球へ', '酸素タンクが破裂しました。月を回って地球の空気をかすめる道へ、ほんの少し直しましょう。', '実際には1970年4月14日、着陸船のエンジンを34秒噴かし、地球へ帰る道に乗りました。'),
    loi: T('月につかまる', '月の裏でブレーキをかけて月の軌道へ。弱いと通り過ぎ、強いと落ちます。', 'アポロ11号は月の裏で6分間に秒速889 mを落としました。その間、地球とは話せませんでした。'),
    eagle: T('静かの海', '1969年7月20日、イーグル最後の320 mです。前への速さを消して的に降りましょう。', 'アームストロングは岩場を避けて手動で飛び続け、燃料が1分も残らないうちに着きました。'),
    hadley: T('ハドリー谷のそば', '山を越えて入り、深い谷の横へ降りましょう。1971年アポロ15号の場所です。', 'アポロ15号は後ろの脚が浅いくぼみに入り、後ろへ約7度、左へ約9度傾いて止まりました。'),
    mars: T('火星への窓', '火星へ行ける時は26か月ごとに来ます。2026年11月に地球を出て、途中で一度直しましょう。', '逃すと2年以上待ちます。だから火星探査機はいつも同じころに旅立ちます。'),
    jezero: T('乾いた湖へ', '2021年にパーサヴィアランスが降りたジェゼロです。空気は薄く燃料はぎりぎりです。', '信号が地球まで約11分かかるため、カメラで地面を見ながら自分だけで降りました。'),
    voyager: T('木星から借りた速さ', '木星をかすめる角度をほんの少し変えて、2年後の土星へ届かせましょう。', 'ボイジャー2号は1981年8月26日に土星の雲の上101,000 kmを通り、同じ方法で天王星と海王星へ向かいました。'),
    cassini: T('土星のブレーキ', '土星を通り過ぎる前に速さを落とし、遠くへ出てまた戻る軌道に入りましょう。', 'カッシーニは2004年7月1日にエンジンを96分使って秒速626 mを落とし、13年間土星を回りました。'),
    pluto: T('冥王星まで12,500 km', '9年飛んできました。冥王星から10,000〜15,000 kmを通るよう最後に直しましょう。', 'ニューホライズンズ最後の修正は秒速27 cmでした。2015年7月14日に12,500 kmのそばを通りました。'),
  },
  credit: '地図: NASA・USGS・JPLの探査機資料、星: Hipparcos(d3-celestial)。惑星の位置はJPLの式で計算し、大きな衛星は3度以内で合います。噴射は一瞬で終わるものとし、地図より小さな石や穴は作り足しました。',
  sources: '数字と話の出典',
};

const zh: Copy = {
  title: '实测宇宙', tagline: '真实的大小、真实的日期、探测器测出的地图，由你亲自驾驶。', start: '开始第一个任务', resume: '继续', missions: '15个任务', explore: '自由探索', landNow: '直接降落在阿波罗11号的地点',
  loading: '正在展开地图', error: '这个浏览器打不开3D画面。', reload: '重新打开',
  mute: '关闭声音', unmute: '打开声音', full: '全屏', exitFull: '退出全屏', back: '返回', help: '太阳系画面：拖动环视，双指或滚轮靠近',
  retry: '重新开始', next: '下一个任务', share: '分享', shared: '已复制', shareText: '实测宇宙「{name}」{stars} {detail}', toMap: '选择任务', adjust: '修改计划', ofStars: '星星 {n}/{m}', locked: '完成前一个任务后开放',
  chapters: { earth: '环绕地球', moon: '前往月球', planets: '行星之间' },
  notes: { earth: '稍微改变速度，轨道的另一侧就会移动。', moon: '与阿波罗当年的日期和地点一致。', planets: '飞行数月、数年，去另一个世界。' },
  burn: '第{n}次点火', when: '时间', fwd: '前后', up: '上下', out: '内外', less: '减少', more: '增加', total: '用掉的速度', par: '得星标准', tune: '帮帮我', tuning: '正在调整', tuned: '调好了，看看这些数字吧。', go: '出发',
  whole: '全程', craft: '飞船', mate: '要会合的船', near: '{body}旁', arrival: '到时的{body}', tip: '推一推“前后”，航线会马上改变。',
  low: '最低处', high: '最高处', closest: '距{body}', gap: '两船相距', goal: '目标', orbitGoal: '最低 {lo}，最高 {hi}', hit: '这样会撞上{body}', away: '不再回来', good: '计划没错，接下来要按时关闭发动机',
  cut: '关闭发动机', ready: '发动机即将点火', cutTip: '到金色区间时关闭发动机', cutGood: '关得正好', cutLong: '多推了 {v}', cutShort: '少推了 {v}', ranLong: '计划没错，但第{n}次点火关晚了，多推了 {v}。', ranShort: '计划没错，但第{n}次点火关早了，少推了 {v}。', refly: '按同一计划再飞一次',
  skip: '跳过', speed: '速度', height: '高度', igniting: '发动机点火', coasting: '关机滑行中', passing: '正掠过{body}', meeting: '正在靠近',
  cleared: '成功了', missed: '差了一点', crashed: '失去了着陆器', landed: '着陆了', real: '真实历史', starDone: '完成任务', starFuel: '省油且准时关机', starAlone: '没有求助', starAim: '落在靶内', starSoft: '手动轻落',
  missFar: '你在距{body}{d}处飞过，目标是{g}。', missOrbit: '结果是最低 {lo}，最高 {hi}，目标是{g}。', missMeet: '最近时相距{d}，需要进入{g}以内。',
  failSink: '以每秒{v}米落地，支架最多承受3米。', failSide: '以每秒{v}米侧滑，要低于1.5米。', failLean: '倾斜{v}度时触地，落地前请先扶正。', failSlope: '坡度有{v}度，请找更平的地方。', failFuel: '燃料用完了，以每秒{v}米坠落。不要在高处停留太久。', begin: '开始下降',
  fuelLeft: '剩余燃料', touchdown: '触地速度',
  alt: '高度', sink: '下降速度', side: '水平速度', fuel: '燃料', site: '距靶心', auto: '自动驾驶', autoOn: '自动驾驶中', lean: '倾斜', rate: '设定下降速度', slower: '慢一点', faster: '快一点',
  landTip: '左边倾斜来控制方向，右边设定下降速度。先停在靶心上方，再慢慢下降。', coast: '黄线指向圆环时，继续飞就好。', brake: '现在停下来。把左边往黄线的反方向拉。', creep: '朝圆环轻轻倾斜靠近，然后再停住。', lower: '已在靶心上方。把右边推到3以上，慢慢下降。', slow: '再慢点！把右边往上推。', keys: '方向键：倾斜 · W/S：慢/快', contact: '马上触地',
  now: '回到现在', rates: ['停止', '实时', '每秒1小时', '每秒1天', '每秒1个月'], inner: '内侧行星', all: '整个太阳系', radius: '半径', gravity: '表面重力', fromSun: '距太阳', fromEarth: '距地球', light: '光行{t}', landHere: '试着降落', date: '日期', roamTip: '点名字或星球就能过去。', freeDone: '自由着陆',
  spots: { apollo11: '静海', apollo15: '哈德利月溪', tycho: '第谷环形山', jezero: '杰泽罗撞击坑', gale: '盖尔撞击坑' },
  bodies: { sun: '太阳', mercury: '水星', venus: '金星', earth: '地球', mars: '火星', jupiter: '木星', saturn: '土星', uranus: '天王星', neptune: '海王星', pluto: '冥王星', moon: '月球', io: '木卫一', europa: '木卫二', ganymede: '木卫三', callisto: '木卫四', titan: '土卫六', enceladus: '土卫二', triton: '海卫一', charon: '冥卫一' },
  facts: {
    sun: '太阳系99.8%的质量都在这里。', mercury: '从一次日出到下一次日出要176个地球日。', venus: '地面约465℃，铅都会熔化。', earth: '表面71%是水。', mars: '奥林匹斯山比珠峰高出一倍多。',
    jupiter: '比其他行星加起来还重一倍多。', saturn: '平均密度比水还小。', uranus: '倾斜98度，躺着绕太阳转。', neptune: '1846年先算出位置，再用望远镜找到。', pluto: '明亮的心形里是一片氮冰平原。',
    moon: '每年远离地球3.8厘米。', io: '有数百座火山，有的把熔岩喷到几十公里高。', europa: '冰层下的水估计约为地球海洋的两倍。', ganymede: '太阳系最大的卫星，比水星还大。', callisto: '已知撞击坑最密集的地方之一。',
    titan: '甲烷雨汇成河流与湖泊。', enceladus: '南极冰缝向太空喷出水。', triton: '绕行方向与海王星自转相反。', charon: '宽度是冥王星的一半，两者永远以同一面相对。',
  },
  mission: {
    raise: T('抬高另一侧', '把轨道最高处抬到1,000公里。向前推一次，对面就会升高。', '在轨道上，升高的不是推的地方，而是对面。所有太空飞行都从这里开始。'),
    round: T('推两次变成圆', '转移到400公里高的圆轨道。先推一次上升，到顶再推一次。', '1998年11月20日，空间站的第一个舱段“曙光号”升空。这种两次推进的路线叫霍曼转移。'),
    home: T('回家的刹车', '该离开空间站了。向后推，把最低处降到40至70公里。', '联盟号点火近五分钟，只减慢一点点，其余交给空气。'),
    meet: T('追上前面的船', '靠近前方飞船到10公里以内。低轨道更快，关键在于什么时候推。', '对着它直接加速，轨道会升高，反而落后。1965年双子座4号追赶前面的火箭，用掉42%的燃料后只好放弃。'),
    still: T('停在天上的卫星', '到达35,786公里的圆轨道。一天转一圈，总停在同一处上空。', '1964年8月19日发射的辛康3号首先到达这里，把东京奥运会转播到太平洋对岸。'),
    tli: T('瞄准月球', '不要瞄准月球现在的位置，而是三天后的位置。', '1969年7月16日，阿波罗11号加速到每秒10.8公里，飞向月球。'),
    apollo13: T('带阿波罗13号回家', '氧气罐爆炸了。稍微修正航线，绕过月球再擦过地球大气。', '1970年4月14日，登月舱发动机点火34秒，把他们送上归途。'),
    loi: T('被月球抓住', '在月球背面刹车，进入环月轨道。太少会飞过，太多会坠落。', '阿波罗11号在月球背后用6分钟减速每秒889米，期间与地球失去联系。'),
    eagle: T('静海', '1969年7月20日，鹰号最后的320米。消掉前进速度，落在靶心。', '阿姆斯特朗手动飞过乱石区，触地时燃料已不足一分钟。'),
    hadley: T('哈德利月溪旁', '翻过群山，降落在深谷旁边，这是1971年阿波罗15号的地点。', '阿波罗15号的后腿陷在浅坑里，向后倾斜约7度，向左约9度。'),
    mars: T('去火星的窗口', '去火星的机会每26个月一次。2026年11月离开地球，途中修正一次。', '错过就要再等两年多，所以火星探测器总在差不多的时候一起出发。'),
    jezero: T('降落干涸的湖', '这是2021年毅力号着陆的杰泽罗。空气稀薄，燃料紧张。', '信号到地球约需11分钟，所以毅力号看着地面自己完成了着陆。'),
    voyager: T('向木星借速度', '把掠过木星的角度改一点点，两年后抵达土星。', '旅行者2号于1981年8月26日在土星云层上方101,000公里飞过，又用同样的方法去了天王星和海王星。'),
    cassini: T('在土星刹车', '在飞离土星之前减速，进入飞得很远又会回来的轨道。', '2004年7月1日，卡西尼号点火96分钟减速每秒626米，此后绕土星飞行了13年。'),
    pluto: T('距冥王星12,500公里', '已经飞了九年。做最后一次修正，从距冥王星10,000至15,000公里处飞过。', '新视野号最后一次修正只有每秒27厘米。2015年7月14日，它从12,500公里外掠过。'),
  },
  credit: '地图：NASA、USGS、JPL探测器资料；恒星：Hipparcos（d3-celestial）。行星位置按JPL公式计算，大卫星误差在3度以内。点火按瞬间完成处理，比地图更小的石块和小坑是补上的。',
  sources: '数字和故事的出处',
};

const fr: Copy = {
  title: 'Orbite réelle', tagline: 'Vraies tailles, vraies dates, sols mesurés par des sondes. À vous de piloter.', start: 'Première mission', resume: 'Reprendre', missions: '15 missions', explore: 'Exploration libre', landNow: 'Se poser là où Apollo 11 s’est posé',
  loading: 'Ouverture des cartes', error: 'Ce navigateur ne peut pas ouvrir la vue 3D.', reload: 'Rouvrir',
  mute: 'Couper le son', unmute: 'Activer le son', full: 'Plein écran', exitFull: 'Quitter le plein écran', back: 'Retour', help: 'Vue du système solaire : glissez pour regarder, pincez ou défilez pour approcher',
  retry: 'Recommencer', next: 'Mission suivante', share: 'Partager', shared: 'Copié', shareText: 'Orbite réelle « {name} » {stars} {detail}', toMap: 'Missions', adjust: 'Revoir le plan', ofStars: '{n}/{m} étoiles', locked: 'Terminez d’abord la mission précédente',
  chapters: { earth: 'Autour de la Terre', moon: 'Vers la Lune', planets: 'Entre les mondes' },
  notes: { earth: 'Changez un peu de vitesse : c’est l’autre côté de l’orbite qui bouge.', moon: 'Les dates et les lieux réels d’Apollo.', planets: 'Des mois, des années de chute vers un autre monde.' },
  burn: 'Poussée {n}', when: 'Quand', fwd: 'Avant / arrière', up: 'Haut / bas', out: 'Dehors / dedans', less: 'Moins', more: 'Plus', total: 'Vitesse dépensée', par: 'étoile à', tune: 'Aidez-moi', tuning: 'Réglage en cours', tuned: 'C’est réglé. Regardez les chiffres.', go: 'Partir',
  whole: 'Tout le trajet', craft: 'Vaisseau', mate: 'Autre vaisseau', near: 'Près de {body}', arrival: '{body} à l’arrivée', tip: 'Poussez « Avant / arrière » : la route répond aussitôt.',
  low: 'Plus bas', high: 'Plus haut', closest: 'De {body}', gap: 'Entre vaisseaux', goal: 'But', orbitGoal: 'plus bas {lo}, plus haut {hi}', hit: 'Cette route percute : {body}', away: 'ne revient pas', good: 'Le plan est bon. Reste à couper le moteur à temps',
  cut: 'Couper le moteur', ready: 'Allumage imminent', cutTip: 'Coupez le moteur dans la bande dorée', cutGood: 'Coupé juste à temps', cutLong: '{v} de trop', cutShort: '{v} de moins', ranLong: 'Le plan était bon, mais la poussée {n} a été coupée trop tard : {v} de trop.', ranShort: 'Le plan était bon, mais la poussée {n} a été coupée trop tôt : il manquait {v}.', refly: 'Refaire le même vol',
  skip: 'Passer', speed: 'Vitesse', height: 'Hauteur', igniting: 'Moteur allumé', coasting: 'En chute libre, moteur coupé', passing: 'Survol : {body}', meeting: 'Rapprochement',
  cleared: 'Réussi', missed: 'Un peu à côté', crashed: 'Atterrisseur perdu', landed: 'Posé', real: 'En vrai', starDone: 'Mission réussie', starFuel: 'Économe et coupé à temps', starAlone: 'Sans aide', starAim: 'Dans la cible', starSoft: 'En douceur, à la main',
  missFar: 'Vous êtes passé à {d} ({body}). Le but est {g}.', missOrbit: 'Résultat : plus bas {lo}, plus haut {hi}. Le but est {g}.', missMeet: 'Au plus près : {d}. Il faut moins de {g}.',
  failSink: 'Contact à {v} m/s. Les pieds tiennent jusqu’à 3.', failSide: 'Vous glissiez à {v} m/s. Restez sous 1,5.', failLean: 'Contact avec {v}° d’inclinaison. Redressez avant de toucher.', failSlope: 'La pente faisait {v}°. Cherchez plus plat.', failFuel: 'Plus de carburant : chute à {v} m/s. Ne restez pas longtemps immobile en hauteur.', begin: 'Commencer la descente',
  fuelLeft: 'Carburant restant', touchdown: 'Vitesse au contact',
  alt: 'Hauteur', sink: 'Descente', side: 'Horizontal', fuel: 'Carburant', site: 'Jusqu’à la cible', auto: 'Pilote auto', autoOn: 'Pilote auto actif', lean: 'Incliner', rate: 'Choisir la vitesse de descente', slower: 'Plus lent', faster: 'Plus vite',
  landTip: 'Le manche gauche incline pour vous diriger, le levier droit règle la descente. Arrêtez-vous au-dessus de la cible, puis descendez doucement.', coast: 'Tant que la ligne jaune vise l’anneau, laissez filer.', brake: 'Freinez. Tirez le manche gauche à l’opposé de la ligne jaune.', creep: 'Inclinez un peu vers l’anneau, puis arrêtez-vous.', lower: 'Vous êtes au-dessus. Montez le levier droit au-dessus de 3 et descendez doucement.', slow: 'Plus lent ! Montez le levier droit.', keys: 'Flèches : incliner · W/S : plus lent/plus vite', contact: 'Contact imminent',
  now: 'Maintenant', rates: ['Arrêt', 'Réel', '1 heure par seconde', '1 jour par seconde', '1 mois par seconde'], inner: 'Planètes proches', all: 'Tout le système', radius: 'Rayon', gravity: 'Gravité au sol', fromSun: 'Jusqu’au Soleil', fromEarth: 'Jusqu’à la Terre', light: '{t} de lumière', landHere: 'Se poser ici', date: 'Date', roamTip: 'Touchez un nom ou un astre pour y aller.', freeDone: 'Atterrissage libre',
  spots: { apollo11: 'Mer de la Tranquillité', apollo15: 'Rainure de Hadley', tycho: 'Cratère Tycho', jezero: 'Cratère Jezero', gale: 'Cratère Gale' },
  bodies: { sun: 'Soleil', mercury: 'Mercure', venus: 'Vénus', earth: 'Terre', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturne', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluton', moon: 'Lune', io: 'Io', europa: 'Europe', ganymede: 'Ganymède', callisto: 'Callisto', titan: 'Titan', enceladus: 'Encelade', triton: 'Triton', charon: 'Charon' },
  facts: {
    sun: '99,8 % de la masse du système solaire est ici.', mercury: 'D’un lever de Soleil au suivant : 176 jours terrestres.', venus: 'Au sol, environ 465 °C : le plomb fond.', earth: '71 % de la surface est de l’eau.', mars: 'Olympus Mons est plus de deux fois plus haut que l’Everest.',
    jupiter: 'Plus de deux fois plus lourde que toutes les autres planètes réunies.', saturn: 'En moyenne, elle est plus légère que l’eau.', uranus: 'Elle tourne autour du Soleil couchée, inclinée à 98°.', neptune: 'Trouvée en 1846 là où le calcul la plaçait.', pluto: 'Une plaine de glace d’azote remplit son cœur clair.',
    moon: 'Elle s’éloigne de la Terre de 3,8 cm par an.', io: 'Elle compte des centaines de volcans ; certains crachent de la lave à des dizaines de kilomètres.', europa: 'Sous la glace, il y aurait deux fois l’eau des océans terrestres.', ganymede: 'La plus grande lune du système solaire, plus grande que Mercure.', callisto: 'L’un des sols les plus criblés de cratères connus.',
    titan: 'Une pluie de méthane y nourrit rivières et lacs.', enceladus: 'Des fissures au pôle Sud crachent de l’eau dans l’espace.', triton: 'Il tourne à l’inverse de la rotation de Neptune.', charon: 'Moitié moins large que Pluton ; ils se montrent toujours la même face.',
  },
  mission: {
    raise: T('Soulever l’autre côté', 'Montez le point le plus haut de l’orbite à 1 000 km. Une poussée vers l’avant soulève le côté opposé.', 'En orbite, ce n’est pas l’endroit où l’on pousse qui monte, mais l’autre côté. Tout vol spatial part de là.'),
    round: T('Deux poussées, un cercle', 'Rejoignez une orbite ronde à 400 km. Une poussée pour monter, une autre au sommet.', 'Le 20 novembre 1998 partait Zarya, premier module de la Station. Cette route en deux poussées s’appelle un transfert de Hohmann.'),
    home: T('Le frein du retour', 'Il est temps de quitter la Station. Poussez vers l’arrière pour descendre le point bas entre 40 et 70 km.', 'Soyouz allume son moteur près de cinq minutes, ralentit à peine et laisse l’air faire le reste.'),
    meet: T('Rattraper l’autre', 'Approchez à moins de 10 km du vaisseau devant vous. Plus bas, on va plus vite : tout est dans le moment.', 'Pousser droit vers lui élève l’orbite et fait prendre du retard. En 1965, Gemini 4 a dépensé 42 % de son carburant à poursuivre la fusée devant elle, puis a renoncé.'),
    still: T('Immobile dans le ciel', 'Gagnez une orbite ronde à 35 786 km. Un tour par jour vous garde au-dessus du même point.', 'Syncom 3 est parti pour cette orbite le 19 août 1964 et a relayé les Jeux de Tokyo par-dessus le Pacifique.'),
    tli: T('Viser la Lune', 'Ne visez pas la Lune où elle est, mais où elle sera dans trois jours.', 'Le 16 juillet 1969, Apollo 11 a atteint 10,8 km/s et est parti vers la Lune.'),
    apollo13: T('Ramener Apollo 13', 'Un réservoir d’oxygène a éclaté. Courbez à peine la route pour contourner la Lune et frôler l’air terrestre.', 'Le 14 avril 1970, le moteur du module lunaire a brûlé 34 secondes : la route du retour était prise.'),
    loi: T('Pris par la Lune', 'Freinez derrière la Lune pour rester en orbite. Trop peu, vous passez ; trop, vous tombez.', 'Apollo 11 a freiné de 889 m/s pendant six minutes derrière la Lune, sans contact avec la Terre.'),
    eagle: T('Mer de la Tranquillité', '20 juillet 1969 : les 320 derniers mètres d’Eagle. Annulez l’avancée et posez-vous sur la cible.', 'Armstrong a survolé à la main un champ de rochers et s’est posé avec moins d’une minute de carburant.'),
    hadley: T('Près de Hadley', 'Arrivez par-dessus les montagnes et posez-vous près de la vallée, comme Apollo 15 en 1971.', 'Apollo 15 avait un pied arrière dans un petit cratère : il penchait d’environ 7° vers l’arrière et 9° à gauche.'),
    mars: T('La fenêtre vers Mars', 'La route de Mars s’ouvre tous les 26 mois. Partez en novembre 2026 et corrigez une fois en chemin.', 'La manquer, c’est attendre plus de deux ans. Voilà pourquoi les sondes partent souvent ensemble.'),
    jezero: T('Vers un lac asséché', 'Jezero, où Perseverance s’est posé en 2021. L’air est mince et le carburant compté.', 'Un signal mettait environ 11 minutes jusqu’à la Terre : Perseverance a regardé le sol et s’est posé seul.'),
    voyager: T('Vitesse prêtée par Jupiter', 'Changez d’un rien votre passage près de Jupiter pour atteindre Saturne deux ans plus tard.', 'Voyager 2 est passé à 101 000 km des nuages de Saturne le 26 août 1981, puis a refait le coup vers Uranus et Neptune.'),
    cassini: T('Freiner à Saturne', 'Ralentissez avant que Saturne ne vous lâche, pour une orbite qui part loin et revient.', 'Le 1er juillet 2004, Cassini a freiné 96 minutes, perdu 626 m/s, et tourné 13 ans autour de Saturne.'),
    pluto: T('À 12 500 km de Pluton', 'Neuf ans de route. Une dernière correction pour passer entre 10 000 et 15 000 km de Pluton.', 'La dernière correction de New Horizons fut de 27 cm/s. Elle est passée à 12 500 km le 14 juillet 2015.'),
  },
  credit: 'Cartes : sondes NASA, USGS et JPL. Étoiles : Hipparcos (d3-celestial). Les planètes suivent les formules du JPL ; les grandes lunes sont justes à 3° près. Les poussées sont instantanées, et les pierres et trous plus petits que les cartes sont inventés.',
  sources: 'D’où viennent les chiffres et les récits',
};

const es: Copy = {
  title: 'Órbita real', tagline: 'Tamaños reales, fechas reales y suelos medidos por sondas. Tú pilotas.', start: 'Primera misión', resume: 'Continuar', missions: '15 misiones', explore: 'Exploración libre', landNow: 'Aterriza donde el Apolo 11',
  loading: 'Desplegando los mapas', error: 'Este navegador no puede abrir la vista 3D.', reload: 'Abrir de nuevo',
  mute: 'Quitar sonido', unmute: 'Poner sonido', full: 'Pantalla completa', exitFull: 'Salir de pantalla completa', back: 'Volver', help: 'Vista del sistema solar: arrastra para mirar, pellizca o usa la rueda para acercarte',
  retry: 'Empezar de nuevo', next: 'Siguiente misión', share: 'Compartir', shared: 'Copiado', shareText: 'Órbita real «{name}» {stars} {detail}', toMap: 'Misiones', adjust: 'Corregir el plan', ofStars: '{n}/{m} estrellas', locked: 'Termina antes la misión anterior',
  chapters: { earth: 'Alrededor de la Tierra', moon: 'Hacia la Luna', planets: 'Entre mundos' },
  notes: { earth: 'Cambia un poco la velocidad y se mueve el otro lado de la órbita.', moon: 'Las fechas y lugares reales del Apolo.', planets: 'Meses y años de caída hacia otro mundo.' },
  burn: 'Impulso {n}', when: 'Cuándo', fwd: 'Adelante / atrás', up: 'Arriba / abajo', out: 'Fuera / dentro', less: 'Menos', more: 'Más', total: 'Velocidad gastada', par: 'estrella con', tune: 'Ayúdame', tuning: 'Ajustando', tuned: 'Listo. Fíjate en los números.', go: 'Despegar',
  whole: 'Todo el viaje', craft: 'Nave', mate: 'La otra nave', near: 'Junto a {body}', arrival: '{body} al llegar', tip: 'Mueve «Adelante / atrás»: la ruta responde al instante.',
  low: 'Más bajo', high: 'Más alto', closest: 'De {body}', gap: 'Entre naves', goal: 'Meta', orbitGoal: 'más bajo {lo}, más alto {hi}', hit: 'Esta ruta choca con {body}', away: 'no vuelve', good: 'El plan es bueno. Ahora apaga el motor a tiempo',
  cut: 'Apagar el motor', ready: 'El motor está a punto de encender', cutTip: 'Apaga el motor en la franja dorada', cutGood: 'Apagado justo a tiempo', cutLong: '{v} de más', cutShort: '{v} de menos', ranLong: 'El plan era bueno, pero apagaste tarde el impulso {n}: {v} de más.', ranShort: 'El plan era bueno, pero apagaste pronto el impulso {n}: faltaron {v}.', refly: 'Volar otra vez el mismo plan',
  skip: 'Saltar', speed: 'Velocidad', height: 'Altura', igniting: 'Motor encendido', coasting: 'En caída libre, motor apagado', passing: 'Pasando junto a {body}', meeting: 'Acercándose',
  cleared: 'Lo lograste', missed: 'Por poco', crashed: 'Módulo perdido', landed: 'En el suelo', real: 'En la realidad', starDone: 'Misión cumplida', starFuel: 'Ahorro y corte a tiempo', starAlone: 'Sin ayuda', starAim: 'En el blanco', starSoft: 'Suave y a mano',
  missFar: 'Pasaste a {d} de {body}. La meta es {g}.', missOrbit: 'Quedó en más bajo {lo}, más alto {hi}. La meta es {g}.', missMeet: 'Lo más cerca fue {d}. Tiene que ser menos de {g}.',
  failSink: 'Bajaste a {v} m/s. Las patas aguantan hasta 3.', failSide: 'Te deslizabas a {v} m/s. Baja de 1,5.', failLean: 'Tocaste con {v}° de inclinación. Endereza antes.', failSlope: 'La pendiente era de {v}°. Busca algo más llano.', failFuel: 'Te quedaste sin combustible y caíste a {v} m/s. No te quedes mucho tiempo quieto en lo alto.', begin: 'Empezar a bajar',
  fuelLeft: 'Combustible restante', touchdown: 'Velocidad al tocar',
  alt: 'Altura', sink: 'Descenso', side: 'Horizontal', fuel: 'Combustible', site: 'Hasta el blanco', auto: 'Piloto automático', autoOn: 'Piloto automático activo', lean: 'Inclinar', rate: 'Elegir la velocidad de descenso', slower: 'Más lento', faster: 'Más rápido',
  landTip: 'La palanca izquierda inclina para dirigir y la derecha fija la bajada. Párate sobre el blanco y baja despacio.', coast: 'Si la línea amarilla apunta al anillo, sigue volando.', brake: 'Frena ya. Tira de la palanca izquierda al lado contrario de la línea amarilla.', creep: 'Inclina un poco hacia el anillo y vuelve a parar.', lower: 'Estás encima. Sube la palanca derecha por encima de 3 y baja despacio.', slow: '¡Más lento! Sube la palanca derecha.', keys: 'Flechas: inclinar · W/S: más lento/más rápido', contact: 'Casi tocas',
  now: 'Ahora', rates: ['Parar', 'Real', '1 hora por segundo', '1 día por segundo', '1 mes por segundo'], inner: 'Planetas cercanos', all: 'Todo el sistema', radius: 'Radio', gravity: 'Gravedad en el suelo', fromSun: 'Hasta el Sol', fromEarth: 'Hasta la Tierra', light: '{t} de luz', landHere: 'Aterrizar aquí', date: 'Fecha', roamTip: 'Toca un nombre o un mundo para ir allí.', freeDone: 'Aterrizaje libre',
  spots: { apollo11: 'Mar de la Tranquilidad', apollo15: 'Grieta de Hadley', tycho: 'Cráter Tycho', jezero: 'Cráter Jezero', gale: 'Cráter Gale' },
  bodies: { sun: 'Sol', mercury: 'Mercurio', venus: 'Venus', earth: 'Tierra', mars: 'Marte', jupiter: 'Júpiter', saturn: 'Saturno', uranus: 'Urano', neptune: 'Neptuno', pluto: 'Plutón', moon: 'Luna', io: 'Ío', europa: 'Europa', ganymede: 'Ganimedes', callisto: 'Calisto', titan: 'Titán', enceladus: 'Encélado', triton: 'Tritón', charon: 'Caronte' },
  facts: {
    sun: 'Aquí está el 99,8 % de la masa del sistema solar.', mercury: 'De un amanecer al siguiente pasan 176 días terrestres.', venus: 'El suelo está a unos 465 °C: el plomo se funde.', earth: 'El 71 % de la superficie es agua.', mars: 'El monte Olimpo es más del doble de alto que el Everest.',
    jupiter: 'Pesa más del doble que todos los demás planetas juntos.', saturn: 'De media es más ligero que el agua.', uranus: 'Gira alrededor del Sol tumbado, inclinado 98°.', neptune: 'Se halló en 1846 donde los cálculos decían.', pluto: 'Una llanura de hielo de nitrógeno llena su corazón claro.',
    moon: 'Cada año se aleja 3,8 cm de la Tierra.', io: 'Tiene cientos de volcanes; algunos lanzan lava a decenas de kilómetros.', europa: 'Bajo el hielo habría el doble de agua que en los océanos terrestres.', ganymede: 'La mayor luna del sistema solar, más grande que Mercurio.', callisto: 'Uno de los suelos con más cráteres que se conocen.',
    titan: 'La lluvia de metano forma ríos y lagos.', enceladus: 'Las grietas de su polo sur lanzan agua al espacio.', triton: 'Gira al revés que Neptuno.', charon: 'Mide la mitad que Plutón y ambos se muestran siempre la misma cara.',
  },
  mission: {
    raise: T('Levanta el otro lado', 'Sube el punto más alto de la órbita a 1000 km. Un impulso adelante levanta el lado opuesto.', 'En órbita no sube el sitio donde empujas, sino el de enfrente. Todo vuelo espacial empieza aquí.'),
    round: T('Dos impulsos, un círculo', 'Pasa a una órbita redonda a 400 km. Un impulso para subir y otro en lo alto.', 'El 20 de noviembre de 1998 subió Zaryá, la primera pieza de la Estación. Esta ruta de dos impulsos se llama transferencia de Hohmann.'),
    home: T('El freno de vuelta', 'Es hora de dejar la Estación. Empuja hacia atrás hasta que el punto más bajo quede entre 40 y 70 km.', 'La Soyuz enciende el motor casi cinco minutos, frena solo un poco y deja el resto al aire.'),
    meet: T('Alcanza la nave de delante', 'Acércate a menos de 10 km de la nave que va delante. Más abajo se va más rápido: todo es cuestión de cuándo.', 'Si empujas directo hacia ella, tu órbita sube y te quedas atrás. En 1965 la Gemini 4 gastó el 42 % de su combustible persiguiendo al cohete que iba delante, y lo dejó.'),
    still: T('Quieto en el cielo', 'Llega a una órbita redonda a 35 786 km. Una vuelta al día te mantiene sobre el mismo punto.', 'El Syncom 3 salió hacia esta órbita el 19 de agosto de 1964 y llevó los Juegos de Tokio al otro lado del Pacífico.'),
    tli: T('Apunta a la Luna', 'No apuntes a donde está la Luna, sino a donde estará dentro de tres días.', 'El 16 de julio de 1969 el Apolo 11 alcanzó 10,8 km/s y partió hacia la Luna.'),
    apollo13: T('Trae a casa al Apolo 13', 'Ha reventado un tanque de oxígeno. Curva apenas la ruta para rodear la Luna y rozar el aire de la Tierra.', 'El 14 de abril de 1970 el motor del módulo lunar ardió 34 segundos y los puso camino a casa.'),
    loi: T('Atrapado por la Luna', 'Frena detrás de la Luna para quedarte en órbita. Si es poco, pasas de largo; si es mucho, caes.', 'El Apolo 11 frenó 889 m/s durante seis minutos tras la Luna, sin contacto con la Tierra.'),
    eagle: T('Mar de la Tranquilidad', '20 de julio de 1969: los últimos 320 m del Eagle. Anula el avance y pósate en el blanco.', 'Armstrong siguió a mano sobre un campo de rocas y tocó suelo con menos de un minuto de combustible.'),
    hadley: T('Junto a Hadley', 'Entra sobre las montañas y aterriza junto al valle profundo, como el Apolo 15 en 1971.', 'El Apolo 15 quedó con una pata trasera en un cráter poco hondo, inclinado unos 7° hacia atrás y 9° a la izquierda.'),
    mars: T('La ventana a Marte', 'El camino a Marte se abre cada 26 meses. Sal de la Tierra en noviembre de 2026 y corrige una vez por el camino.', 'Si la pierdes, esperas más de dos años. Por eso las sondas a Marte suelen salir juntas.'),
    jezero: T('Un lago seco', 'Jezero, donde aterrizó Perseverance en 2021. El aire es fino y el combustible justo.', 'La señal tardaba unos 11 minutos en llegar a la Tierra, así que Perseverance miró el suelo y aterrizó sola.'),
    voyager: T('Velocidad prestada por Júpiter', 'Cambia apenas tu paso junto a Júpiter y llega a Saturno dos años después.', 'La Voyager 2 pasó a 101 000 km sobre las nubes de Saturno el 26 de agosto de 1981 y repitió el truco hacia Urano y Neptuno.'),
    cassini: T('Frenar en Saturno', 'Frena antes de que Saturno te suelte y entra en una órbita que se aleja mucho y vuelve.', 'El 1 de julio de 2004 Cassini encendió su motor 96 minutos, perdió 626 m/s y dio vueltas a Saturno durante 13 años.'),
    pluto: T('A 12 500 km de Plutón', 'Nueve años de viaje. Una última corrección para pasar entre 10 000 y 15 000 km de Plutón.', 'La última corrección de New Horizons fue de 27 cm/s. Pasó a 12 500 km el 14 de julio de 2015.'),
  },
  credit: 'Mapas: sondas de NASA, USGS y JPL. Estrellas: Hipparcos (d3-celestial). Los planetas siguen las fórmulas del JPL; las lunas grandes aciertan dentro de 3°. Los impulsos se toman como instantáneos, y las piedras y hoyos menores que los mapas son inventados.',
  sources: 'De dónde salen los números y las historias',
};

export const COPY: Record<string, Copy> = { ko, en, ja, zh, fr, es };
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
