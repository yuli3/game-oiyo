/** Words of the voyage in six languages. Keys follow the families, twists, parts and places of voyage.ts. */
import type { Family, Twist } from './missions';
import type { Perk } from './run';

type Pair = [name: string, says: string];
export interface VoyageCopy {
  title: string; start: string; resume: string; lead: string; stage: string; pick: string; drawing: string; redraw: string; best: string; stars: string;
  craft: string; helps: string;
  camp: string; campSays: string; over: string; overSays: string; again: string; fresh: string; all: string; allSays: string;
  next: string; other: string; lostOne: string; left: string; real: string;
  near: string; tank: string; dry: string; outside: string; tilt: string; tiltMiss: string; blind: string; moved: string; dark: string;
  slipped: string; leaked: string; stuck: string; noHelp: string; relanding: string;
  /** Before setting out, when turning back on the way, and the two answers. */
  rule: string; ask: string; askAnew: string; data: string; seeking: string; anew: string; askGo: string; goAnyway: string; fix: string; sites: string; stay: string; quit: string; nearest: string;
  twists: string; plain: string;
  family: Record<Family, Pair>;
  twist: Record<Twist, Pair>;
  perk: Record<Perk, Pair>;
  place: Record<string, string>;
}

const ko: VoyageCopy = {
  title: '30단계 항해', start: '30단계 항해 시작', resume: '{n}단계 이어서', lead: '임무는 할 때마다 새로 만들어져요. 뒤로 갈수록 과녁은 좁아지고 고장이 늘어요.', stage: '{n}단계', pick: '둘 중 하나를 고르세요', drawing: '새 임무를 만드는 중', redraw: '다시 뽑기', best: '가장 멀리 간 기록: {n}단계', stars: '별 {n}개',
  craft: '남은 우주선', helps: '남은 도움',
  camp: '정거장에 닿았어요', campSays: '우주선과 도움을 가득 채웠어요. 가져갈 장비를 하나 고르세요.', over: '우주선을 모두 잃었어요', overSays: '{n}단계까지 왔어요. 장비는 그대로 두고 {m}단계 정거장에서 다시 떠날 수 있어요. 임무는 새로 바뀌어요.', again: '{n}단계 정거장에서 다시', fresh: '1단계부터 새 항해', all: '30단계를 모두 마쳤어요', allSays: '별 90개 가운데 {n}개를 모았어요. 다음 항해는 처음부터 끝까지 다른 임무예요.',
  next: '다음: {n}단계', other: '다른 임무 고르기', lostOne: '우주선 한 척을 잃었어요. {n}척 남았어요.', left: '도중에 떠나서 우주선 한 척을 잃었어요.', real: '알아 두기',
  near: '{who} 내린 자리에서 {d}', tank: '실린 연료', dry: '연료가 모자라요. {v}만큼 줄이세요.', outside: '무사히 내렸지만 과녁에서 {d} 벗어났어요. {r} 안에 내려야 해요.', tilt: '궤도 기울기', tiltMiss: '궤도 기울기가 {a}가 됐어요. 목표는 {g}예요.', blind: '{n}초 전', moved: '과녁 자리에 바위가 있어요. 새 과녁으로 가세요.', dark: '눈금이 꺼졌어요. 감으로 끄세요.',
  slipped: '점화가 어긋났어요({v}). 남은 점화를 고쳐 만회하세요.', leaked: '밸브가 새서 {v} 더 밀렸어요. 남은 점화를 고쳐 만회하세요.', stuck: '여기서는 맞는 답을 찾지 못했어요. 직접 조금씩 바꿔 보세요.', relanding: '이 착륙 다시 하기', rule: '출발한 뒤에 나가거나 창을 닫으면 우주선 한 척을 잃어요.', data: '천체의 크기·중력·자리', seeking: '만회할 길을 찾는 중이에요', askAnew: '다시 시작하면 우주선 한 척을 잃어요. 다시 시작할까요?', anew: '다시 시작하기', askGo: '이대로 가면 목표에 닿지 못해요. 그래도 출발할까요?', goAnyway: '그냥 출발', fix: '계획 고치기', sites: '착륙 자리 좌표', ask: '지금 그만두면 우주선 한 척을 잃어요. 그만둘까요?', stay: '계속하기', quit: '그만두기', nearest: '{body}에 가장 가까운 때', noHelp: '도움받기 고장',
  twists: '방해', plain: '방해 없음',
  family: {
    raise: ['반대편 높이기', '앞으로 한 번 밀어 궤도의 가장 높은 곳을 목표까지 올리세요.'],
    brake: ['공기층으로 내려가기', '뒤로 한 번 밀어 궤도의 가장 낮은 곳을 공기층까지 내리세요.'],
    apsis: ['긴 궤도 다듬기', '길쭉한 궤도예요. 한쪽 끝을 바꾸려면 반대쪽 끝에서 밀어야 해요.'],
    round: ['둥근 궤도 옮기기', '두 번 밀어 다른 높이의 둥근 궤도로 옮기세요.'],
    shape: ['양쪽 끝 맞추기', '길쭉한 궤도의 두 끝을 모두 새 높이로 옮기세요. 끝마다 한 번씩 밀어요.'],
    tilt: ['궤도 기울이기', '적도를 지날 때 ‘위아래’로 밀어 궤도의 기울기를 바꾸세요.'],
    meet: ['다른 우주선 만나기', '높이가 다른 우주선에 가까이 다가가세요. 언제 미는지가 중요해요.'],
    moonshot: ['위성으로 떠나기', '위성이 도착할 자리를 미리 겨눠 그 곁을 스쳐 지나가세요.'],
    capture: ['지나치기 전에 멈추기', '빠르게 스쳐 가는 중이에요. 가장 가까울 때 속도를 줄여 궤도에 남으세요.'],
    moonorbit: ['위성 궤도에 들기', '1번으로 떠나고, 2번은 가는 길에 고칠 때만 쓰고, 3번으로 속도를 줄여 위성 둘레를 도세요.'],
    aim: ['먼 길 바로잡기', '몇 달째 날아가는 중인데 길이 조금 어긋났어요. 한 번 밀어 목표 곁을 지나게 하세요.'],
    transfer: ['다른 행성으로', '때맞춰 떠나고, 가는 길에 한 번 고쳐 다른 행성 곁에 닿으세요.'],
    moon: ['달 착륙', '달의 실제 지형 위로 내려가 과녁에 닿으세요.'],
    mars: ['화성 착륙', '공기가 얇은 화성이에요. 연료가 넉넉하지 않으니 서둘러 내리세요.'],
  },
  twist: {
    tank: ['빠듯한 연료', '쓸 수 있는 연료가 정해져 있어요.'],
    fast: ['센 엔진', '눈금이 더 빨리 차올라요.'],
    rough: ['거친 엔진', '눈금이 빨라졌다 느려졌다 해요.'],
    dark: ['꺼지는 눈금', '점화 중간에 눈금이 꺼져요.'],
    leak: ['새는 밸브', '첫 점화가 끝난 뒤에도 조금 더 밀려요. 둘째 점화로 만회해야 해요.'],
    alone: ['도움 없음', '도움받기와 자동 조종을 쓸 수 없어요.'],
    push: ['열린 채 멈춘 분사기', '우주선이 한쪽으로 계속 밀려요.'],
    slow: ['굼뜬 자세', '우주선이 천천히 기울어요.'],
    blind: ['끊기는 고도계', '높이가 몇 초에 한 번씩만 나와요.'],
    move: ['바뀌는 과녁', '내려가는 도중에 과녁이 옮겨져요.'],
    pad: ['과녁 안에만', '과녁 밖에 내리면 실패예요.'],
  },
  perk: {
    hull: ['예비 우주선', '정거장마다 우주선이 한 척 더 생겨요.'],
    crew: ['지상 관제팀', '정거장마다 도움이 한 번 늘어요.'],
    tank: ['보조 연료통', '빠듯한 임무에서 남는 연료가 25% 늘어요.'],
    guide: ['정밀 점화 장치', '엔진을 끄는 금색 칸이 25% 넓어져요.'],
    maps: ['넓은 탐사 지도', '정거장마다 다시 뽑기가 한 번 늘어요.'],
  },
  place: {
    apollo11: '아폴로 11호가', apollo12: '아폴로 12호가', apollo14: '아폴로 14호가', apollo15: '아폴로 15호가', apollo16: '아폴로 16호가', apollo17: '아폴로 17호가',
    change3: '창어 3호가', change4: '창어 4호가', change5: '창어 5호가', change6: '창어 6호가', slim: '슬림(SLIM)이', chandrayaan3: '찬드라얀 3호가',
    viking1: '바이킹 1호가', viking2: '바이킹 2호가', spirit: '스피릿이', opportunity: '오퍼튜니티가', phoenix: '피닉스가', curiosity: '큐리오시티가', insight: '인사이트가', perseverance: '퍼서비어런스가', zhurong: '주룽이',
  },
};
const en: VoyageCopy = {
  title: '30-stage voyage', start: 'Start the 30-stage voyage', resume: 'Carry on at stage {n}', lead: 'Every mission is made new each time you play. Further on, targets shrink and more things break.', stage: 'Stage {n}', pick: 'Pick your next mission', drawing: 'Making new missions', redraw: 'Draw again', best: 'Furthest so far: stage {n}', stars: '{n} stars',
  craft: 'Craft left', helps: 'Assists left',
  camp: 'You reached a station', campSays: 'Craft and assists are topped up. Choose one part to take along.', over: 'All your craft are gone', overSays: 'You reached stage {n}. You can set out again from the station at stage {m} with your parts. The missions will be new.', again: 'Again from stage {n}', fresh: 'New voyage from stage 1', all: 'All 30 stages done', allSays: 'You collected {n} of 90 stars. The next voyage has different missions from start to finish.',
  next: 'Next: stage {n}', other: 'Choose another mission', lostOne: 'You lost a craft. Left: {n}.', left: 'You left on the way and lost a craft.', real: 'Good to know',
  near: '{d} from where {who} landed', tank: 'Fuel on board', dry: 'Not enough fuel. Save {v}.', outside: 'Safely down, but {d} from the target. It has to be within {r}.', tilt: 'Tilt of the orbit', tiltMiss: 'Your orbit ended tilted {a}. The goal is {g}.', blind: '{n} s ago', moved: 'Boulders on the target! Head for the new one.', dark: 'The gauge is out. Cut by feel.',
  slipped: 'That burn was off ({v}). Adjust the next one to make up for it.', leaked: 'A valve leaked: {v} extra push. Adjust the next burn to make up for it.', stuck: 'No answer found from here. Try small changes yourself.', relanding: 'Try this landing again', rule: 'Once you set out, leaving or closing the page costs a craft.', data: 'Sizes, gravity and positions of the worlds', seeking: 'Looking for a way to save the flight', askAnew: 'Starting over costs you a craft. Start over anyway?', anew: 'Start over', askGo: 'This plan misses the goal. Fly it anyway?', goAnyway: 'Fly anyway', fix: 'Fix the plan', sites: 'Landing site coordinates', ask: 'Leaving now costs you a craft. Leave anyway?', stay: 'Keep going', quit: 'Leave', nearest: 'Closest to {body} after', noHelp: 'Help is out',
  twists: 'Trouble', plain: 'No trouble',
  family: {
    raise: ['Lift the far side', 'Push ahead once to raise the highest point of the orbit to the goal.'],
    brake: ['Down to the air', 'Push back once to lower the lowest point of the orbit into the air.'],
    apsis: ['Trim a long orbit', 'A stretched orbit. To move one end, push at the other.'],
    round: ['Change circles', 'Push twice to move to a round orbit at another height.'],
    shape: ['Set both ends', 'Move both ends of a stretched orbit to new heights, one push at each end.'],
    tilt: ['Tilt the orbit', 'Push “Up / down” as you cross the equator to change the tilt of the orbit.'],
    meet: ['Meet another craft', 'Come close to a craft at another height. It is all about when you push.'],
    moonshot: ['Off to a moon', 'Aim for where the moon will be and pass close by.'],
    capture: ['Stop before you pass', 'You are rushing past. Slow down at the closest point to stay in orbit.'],
    moonorbit: ['Into orbit round a moon', 'Leave with burn 1, use burn 2 only to correct on the way, and slow down with burn 3 to stay around the moon.'],
    aim: ['Correct a long flight', 'Months into the flight you are a little off course. One push has to bring you past the goal.'],
    transfer: ['To another planet', 'Leave on time, correct once on the way, and arrive close to another planet.'],
    moon: ['Moon landing', 'Come down over the real ground of the Moon and touch down on the target.'],
    mars: ['Mars landing', 'The air is thin and there is little fuel. Do not take long.'],
  },
  twist: {
    tank: ['Little fuel', 'There is only so much fuel on board.'],
    fast: ['Strong engine', 'The gauge fills faster.'],
    rough: ['Rough engine', 'The gauge speeds up and slows down.'],
    dark: ['Gauge goes dark', 'The gauge goes out during the burn.'],
    leak: ['Leaking valve', 'The first burn pushes a little longer than planned. Make up for it with the second.'],
    alone: ['On your own', 'No help and no autopilot.'],
    push: ['Stuck thruster', 'The craft keeps being pushed to one side.'],
    slow: ['Slow to turn', 'The craft leans slowly.'],
    blind: ['Patchy altimeter', 'Your height only updates every few seconds.'],
    move: ['Moving target', 'The target changes place on the way down.'],
    pad: ['On target only', 'Landing outside the target counts as a loss.'],
  },
  perk: {
    hull: ['Spare craft', 'One more craft at every station.'],
    crew: ['Ground control', 'One more assist at every station.'],
    tank: ['Extra tank', '25% more fuel to spare when fuel is short.'],
    guide: ['Precise ignition', 'The gold band for cutting the engine is 25% wider.'],
    maps: ['Wide survey maps', 'One more new draw at every station.'],
  },
  place: {
    apollo11: 'Apollo 11', apollo12: 'Apollo 12', apollo14: 'Apollo 14', apollo15: 'Apollo 15', apollo16: 'Apollo 16', apollo17: 'Apollo 17', change3: 'Chang’e 3', change4: 'Chang’e 4', change5: 'Chang’e 5', change6: 'Chang’e 6', slim: 'SLIM', chandrayaan3: 'Chandrayaan-3',
    viking1: 'Viking 1', viking2: 'Viking 2', spirit: 'Spirit', opportunity: 'Opportunity', phoenix: 'Phoenix', curiosity: 'Curiosity', insight: 'InSight', perseverance: 'Perseverance', zhurong: 'Zhurong',
  },
};
const ja: VoyageCopy = {
  title: '30ステージの航海', start: '30ステージの航海へ', resume: 'ステージ{n}から続ける', lead: '任務は遊ぶたびに新しく作られます。先へ進むほど目標はせまくなり、故障が増えます。', stage: 'ステージ{n}', pick: 'どちらかを選んでください', drawing: '新しい任務を作っています', redraw: '引き直す', best: 'これまでの最高：ステージ{n}', stars: '星{n}個',
  craft: '残りの宇宙船', helps: '残りの手助け',
  camp: '補給基地に着きました', campSays: '宇宙船と手助けを補充しました。持っていく装備を1つ選んでください。', over: '宇宙船をすべて失いました', overSays: 'ステージ{n}まで来ました。装備はそのままで、ステージ{m}の基地から出直せます。任務は新しくなります。', again: 'ステージ{n}の基地から再出発', fresh: 'ステージ1から新しい航海', all: '30ステージをすべて終えました', allSays: '星90個のうち{n}個を集めました。次の航海は最初から最後まで別の任務です。',
  next: '次へ：ステージ{n}', other: '別の任務を選ぶ', lostOne: '宇宙船を1隻失いました。残り{n}隻です。', left: '途中で離れたため、宇宙船を1隻失いました。', real: '豆知識',
  near: '{who}の着陸地点から{d}', tank: '積んだ燃料', dry: '燃料が足りません。{v}減らしましょう。', outside: '無事に降りましたが、的から{d}離れています。{r}以内に降りましょう。', tilt: '軌道の傾き', tiltMiss: '軌道の傾きは{a}になりました。目標は{g}です。', blind: '{n}秒前', moved: '的に岩があります。新しい的へ向かいましょう。', dark: '目盛りが消えました。感覚で切りましょう。',
  slipped: '噴射がずれました（{v}）。残りの噴射を直して取り返しましょう。', leaked: '弁が漏れて{v}余分に押されました。残りの噴射を直して取り返しましょう。', stuck: 'ここからは答えが見つかりませんでした。自分で少しずつ変えてみましょう。', relanding: 'この着陸をもう一度', rule: '出発したあとに離れたりページを閉じたりすると、宇宙船を1隻失います。', data: '天体の大きさ・重力・位置', seeking: '取り返せる方法を探しています', askAnew: '最初からやり直すと宇宙船を1隻失います。やり直しますか？', anew: 'やり直す', askGo: 'この計画では目標に届きません。それでも出発しますか？', goAnyway: 'このまま出発', fix: '計画を直す', sites: '着陸地点の座標', ask: '今やめると宇宙船を1隻失います。やめますか？', stay: '続ける', quit: 'やめる', nearest: '{body}に最も近づく時', noHelp: '手助けは故障中',
  twists: 'トラブル', plain: 'トラブルなし',
  family: {
    raise: ['反対側を持ち上げる', '前へ1回押して、軌道のいちばん高い所を目標まで上げましょう。'],
    brake: ['大気まで下げる', '後ろへ1回押して、軌道のいちばん低い所を大気まで下げましょう。'],
    apsis: ['細長い軌道を整える', '細長い軌道です。片方の端を動かすには、反対の端で押します。'],
    round: ['丸い軌道を移る', '2回押して、高さの違う丸い軌道へ移りましょう。'],
    shape: ['両端を合わせる', '細長い軌道の両端を新しい高さへ。それぞれの端で1回ずつ押します。'],
    tilt: ['軌道を傾ける', '赤道を横切るときに「上下」へ押して、軌道の傾きを変えましょう。'],
    meet: ['別の船に会う', '高さの違う船に近づきましょう。いつ押すかが決め手です。'],
    moonshot: ['衛星へ出発', '衛星が着く場所を先回りして狙い、そばを通り過ぎましょう。'],
    capture: ['通り過ぎる前に止まる', '速いまま通り過ぎるところです。いちばん近い所で減速して、軌道に残りましょう。'],
    moonorbit: ['衛星の軌道に入る', '1回目で出発し、2回目は途中で直すときだけ使い、3回目で減速して衛星のまわりを回りましょう。'],
    aim: ['長旅の進路を直す', '何か月も飛んで、少し進路がずれました。1回押して目標のそばを通しましょう。'],
    transfer: ['別の惑星へ', '時を合わせて出発し、途中で1回直して、別の惑星のそばに着きましょう。'],
    moon: ['月面着陸', '月の本物の地形へ降りて、的に着きましょう。'],
    mars: ['火星着陸', '大気は薄く、燃料も多くありません。手早く降りましょう。'],
  },
  twist: {
    tank: ['わずかな燃料', '使える燃料が決まっています。'], fast: ['強いエンジン', '目盛りが速く進みます。'], rough: ['荒いエンジン', '目盛りが速くなったり遅くなったりします。'], dark: ['消える目盛り', '噴射の途中で目盛りが消えます。'],
    leak: ['漏れる弁', '最初の噴射が少し余分に続きます。2回目で取り返しましょう。'], alone: ['手助けなし', '手助けと自動操縦が使えません。'], push: ['開いたままの噴射口', '宇宙船が片側へ押され続けます。'], slow: ['にぶい姿勢', '宇宙船がゆっくりとしか傾きません。'],
    blind: ['途切れる高度計', '高さは数秒に一度しか表示されません。'], move: ['変わる的', '降りる途中で的が移ります。'], pad: ['的の中だけ', '的の外に降りると失敗です。'],
  },
  perk: {
    hull: ['予備の宇宙船', '基地ごとに宇宙船が1隻増えます。'], crew: ['地上の管制チーム', '基地ごとに手助けが1回増えます。'], tank: ['補助タンク', '燃料がわずかな任務で、余裕が25%増えます。'], guide: ['精密な点火装置', 'エンジンを切る金色の枠が25%広がります。'], maps: ['広い探査地図', '基地ごとに引き直しが1回増えます。'],
  },
  place: {
    apollo11: 'アポロ11号', apollo12: 'アポロ12号', apollo14: 'アポロ14号', apollo15: 'アポロ15号', apollo16: 'アポロ16号', apollo17: 'アポロ17号', change3: '嫦娥3号', change4: '嫦娥4号', change5: '嫦娥5号', change6: '嫦娥6号', slim: 'SLIM', chandrayaan3: 'チャンドラヤーン3号',
    viking1: 'バイキング1号', viking2: 'バイキング2号', spirit: 'スピリット', opportunity: 'オポチュニティ', phoenix: 'フェニックス', curiosity: 'キュリオシティ', insight: 'インサイト', perseverance: 'パーサヴィアランス', zhurong: '祝融号',
  },
};
const zh: VoyageCopy = {
  title: '30关远航', start: '开始30关远航', resume: '从第{n}关继续', lead: '每次游玩都会生成新任务。越往后目标越窄，故障越多。', stage: '第{n}关', pick: '从两个任务里选一个', drawing: '正在生成新任务', redraw: '重新抽取', best: '最远到过第{n}关', stars: '{n}颗星',
  craft: '剩余飞船', helps: '剩余帮助',
  camp: '抵达空间站', campSays: '飞船和帮助都已补满。选一件装备带上。', over: '飞船全部损失', overSays: '你到了第{n}关。装备会保留，可以从第{m}关的空间站重新出发，任务会换成新的。', again: '从第{n}关重新出发', fresh: '从第1关开始新的远航', all: '30关全部完成', allSays: '90颗星里你拿到了{n}颗。下一次远航从头到尾都是不同的任务。',
  next: '下一关：第{n}关', other: '换一个任务', lostOne: '损失了一艘飞船，还剩{n}艘。', left: '中途离开，损失了一艘飞船。', real: '小知识',
  near: '距{who}着陆点{d}', tank: '携带燃料', dry: '燃料不够，请减少{v}。', outside: '安全着陆，但离目标{d}。要落在{r}以内。', tilt: '轨道倾角', tiltMiss: '轨道倾角变成了{a}，目标是{g}。', blind: '{n}秒前', moved: '目标处有大石块！请飞往新的目标。', dark: '仪表熄灭了，凭感觉关机。',
  slipped: '这次点火有偏差（{v}）。调整后面的点火来弥补。', leaked: '阀门泄漏，多推了{v}。调整后面的点火来弥补。', stuck: '从这里没有找到答案。试着自己一点点调整。', relanding: '重试这次着陆', rule: '出发后离开或关闭页面，会损失一艘飞船。', data: '天体的大小、引力和位置', seeking: '正在寻找补救办法', askAnew: '重新开始会损失一艘飞船。要重新开始吗？', anew: '重新开始', askGo: '按这个计划到不了目标。仍要出发吗？', goAnyway: '仍然出发', fix: '修改计划', sites: '着陆点坐标', ask: '现在离开会损失一艘飞船。要离开吗？', stay: '继续', quit: '离开', nearest: '离{body}最近的时刻', noHelp: '帮助不可用',
  twists: '意外', plain: '没有意外',
  family: {
    raise: ['抬高另一侧', '向前推一次，把轨道最高处抬到目标高度。'], brake: ['降到大气层', '向后推一次，把轨道最低处降到大气层。'], apsis: ['修整长轨道', '这是一条狭长的轨道。要改变一端，就得在另一端推。'], round: ['更换圆轨道', '推两次，换到另一高度的圆轨道。'],
    shape: ['调整两端', '把狭长轨道的两端都移到新高度，每一端推一次。'], tilt: ['倾斜轨道', '穿过赤道时向“上下”推，改变轨道的倾角。'], meet: ['与另一艘船会合', '靠近另一高度上的飞船。关键在于什么时候推。'], moonshot: ['飞往卫星', '提前瞄准卫星将要到达的位置，从旁边掠过。'],
    capture: ['别飞过头', '你正高速掠过。在最近处减速，留在轨道上。'], moonorbit: ['进入卫星轨道', '第1次点火出发，第2次只在途中需要修正时用，第3次减速，绕着卫星转。'], aim: ['修正远途航线', '已经飞了好几个月，航线有点偏。推一次，从目标旁边经过。'], transfer: ['前往另一颗行星', '准时出发，途中修正一次，到达另一颗行星旁边。'],
    moon: ['月球着陆', '降落到月球的真实地形上，落在目标处。'], mars: ['火星着陆', '大气稀薄，燃料也不多，动作要快。'],
  },
  twist: {
    tank: ['燃料紧张', '能用的燃料有限。'], fast: ['强劲发动机', '仪表走得更快。'], rough: ['不稳的发动机', '仪表忽快忽慢。'], dark: ['仪表熄灭', '点火途中仪表会熄灭。'], leak: ['阀门泄漏', '第一次点火会多推一点，要用第二次来弥补。'], alone: ['没有帮助', '不能使用帮助和自动驾驶。'],
    push: ['卡住的喷口', '飞船一直被推向一侧。'], slow: ['转向迟缓', '飞船倾斜得很慢。'], blind: ['断续的高度表', '高度每隔几秒才更新一次。'], move: ['目标改变', '下降途中目标会换位置。'], pad: ['必须命中', '落在目标外就算失败。'],
  },
  perk: {
    hull: ['备用飞船', '每个空间站多补一艘飞船。'], crew: ['地面控制组', '每个空间站多补一次帮助。'], tank: ['副油箱', '燃料紧张时，余量增加25%。'], guide: ['精密点火装置', '关闭发动机的金色区间加宽25%。'], maps: ['大范围勘测图', '每个空间站多补一次重抽。'],
  },
  place: {
    apollo11: '阿波罗11号', apollo12: '阿波罗12号', apollo14: '阿波罗14号', apollo15: '阿波罗15号', apollo16: '阿波罗16号', apollo17: '阿波罗17号', change3: '嫦娥三号', change4: '嫦娥四号', change5: '嫦娥五号', change6: '嫦娥六号', slim: 'SLIM', chandrayaan3: '月船3号',
    viking1: '海盗1号', viking2: '海盗2号', spirit: '勇气号', opportunity: '机遇号', phoenix: '凤凰号', curiosity: '好奇号', insight: '洞察号', perseverance: '毅力号', zhurong: '祝融号',
  },
};
const fr: VoyageCopy = {
  title: 'Voyage en 30 étapes', start: 'Commencer le voyage en 30 étapes', resume: 'Reprendre à l’étape {n}', lead: 'Les missions sont recréées à chaque partie. Plus vous avancez, plus les cibles rétrécissent et plus les pannes s’accumulent.', stage: 'Étape {n}', pick: 'Choisissez l’une des deux', drawing: 'Création de nouvelles missions', redraw: 'Nouveau tirage', best: 'Record : étape {n}', stars: '{n} étoiles',
  craft: 'Vaisseaux restants', helps: 'Aides restantes',
  camp: 'Vous arrivez à une station', campSays: 'Vaisseaux et aides sont au complet. Choisissez un équipement à emporter.', over: 'Tous vos vaisseaux sont perdus', overSays: 'Vous avez atteint l’étape {n}. Vous pouvez repartir de la station de l’étape {m} avec votre équipement. Les missions seront nouvelles.', again: 'Repartir de l’étape {n}', fresh: 'Nouveau voyage depuis l’étape 1', all: 'Les 30 étapes sont terminées', allSays: 'Vous avez récolté {n} étoiles sur 90. Le prochain voyage aura d’autres missions du début à la fin.',
  next: 'Suite : étape {n}', other: 'Choisir une autre mission', lostOne: 'Un vaisseau perdu. Restants : {n}.', left: 'Vol abandonné : un vaisseau perdu.', real: 'Bon à savoir',
  near: 'À {d} du lieu d’atterrissage ({who})', tank: 'Carburant à bord', dry: 'Pas assez de carburant. Économisez {v}.', outside: 'Posé sans casse, mais à {d} de la cible. Il faut être à moins de {r}.', tilt: 'Inclinaison de l’orbite', tiltMiss: 'Votre orbite est inclinée de {a}. L’objectif est {g}.', blind: 'il y a {n} s', moved: 'Des rochers sur la cible ! Allez vers la nouvelle.', dark: 'La jauge est éteinte. Coupez au jugé.',
  slipped: 'Poussée imprécise ({v}). Ajustez la suivante pour compenser.', leaked: 'Une vanne a fui : {v} de trop. Ajustez la poussée suivante pour compenser.', stuck: 'Aucune solution trouvée d’ici. Essayez de petits changements.', relanding: 'Retenter cet atterrissage', rule: 'Une fois parti, quitter ou fermer la page coûte un vaisseau.', data: 'Tailles, gravité et positions des astres', seeking: 'Recherche d’un moyen de sauver le vol', askAnew: 'Recommencer vous coûte un vaisseau. Recommencer quand même ?', anew: 'Recommencer', askGo: 'Ce plan manque l’objectif. Partir quand même ?', goAnyway: 'Partir quand même', fix: 'Revoir le plan', sites: 'Coordonnées des sites d’atterrissage', ask: 'Quitter maintenant vous coûte un vaisseau. Quitter quand même ?', stay: 'Continuer', quit: 'Quitter', nearest: 'Au plus près de {body} après', noHelp: 'Aide en panne',
  twists: 'Pannes', plain: 'Aucune panne',
  family: {
    raise: ['Soulever l’autre côté', 'Poussez une fois vers l’avant pour monter le point le plus haut de l’orbite jusqu’à l’objectif.'], brake: ['Descendre vers l’atmosphère', 'Poussez une fois vers l’arrière pour amener le point le plus bas dans l’atmosphère.'],
    apsis: ['Retoucher une orbite allongée', 'L’orbite est allongée. Pour déplacer un bout, poussez à l’autre.'], round: ['Changer de cercle', 'Poussez deux fois pour rejoindre une orbite ronde à une autre hauteur.'],
    shape: ['Régler les deux bouts', 'Amenez les deux bouts d’une orbite allongée à de nouvelles hauteurs, une poussée à chaque bout.'], tilt: ['Incliner l’orbite', 'Poussez « Haut / bas » en croisant l’équateur pour changer l’inclinaison.'],
    meet: ['Rejoindre un autre vaisseau', 'Approchez un vaisseau situé à une autre hauteur. Tout dépend du moment de la poussée.'], moonshot: ['En route vers une lune', 'Visez l’endroit où la lune se trouvera et passez tout près.'],
    capture: ['S’arrêter à temps', 'Vous passez à toute vitesse. Freinez au plus près pour rester en orbite.'], moonorbit: ['En orbite autour d’une lune', 'La poussée 1 vous fait partir, la 2 ne sert qu’à corriger en route, et la 3 freine pour tourner autour de la lune.'],
    aim: ['Corriger un long trajet', 'Après des mois de vol, la route a un peu dévié. Une seule poussée doit vous ramener près de l’objectif.'], transfer: ['Vers une autre planète', 'Partez à temps, corrigez une fois en route et arrivez près d’une autre planète.'],
    moon: ['Atterrissage sur la Lune', 'Descendez sur le vrai relief de la Lune et posez-vous sur la cible.'], mars: ['Atterrissage sur Mars', 'L’air est rare et le carburant aussi. Ne traînez pas.'],
  },
  twist: {
    tank: ['Carburant compté', 'La quantité de carburant est limitée.'], fast: ['Moteur puissant', 'La jauge monte plus vite.'], rough: ['Moteur irrégulier', 'La jauge accélère et ralentit.'], dark: ['Jauge qui s’éteint', 'La jauge s’éteint pendant la poussée.'],
    leak: ['Vanne qui fuit', 'La première poussée dure un peu trop. Compensez avec la seconde.'], alone: ['Sans aide', 'Ni aide ni pilote automatique.'], push: ['Propulseur bloqué', 'Le vaisseau est sans cesse poussé d’un côté.'], slow: ['Lent à pivoter', 'Le vaisseau s’incline lentement.'],
    blind: ['Altimètre capricieux', 'La hauteur ne s’actualise que toutes les quelques secondes.'], move: ['Cible changeante', 'La cible se déplace pendant la descente.'], pad: ['Sur la cible, sinon rien', 'Se poser hors de la cible est un échec.'],
  },
  perk: {
    hull: ['Vaisseau de réserve', 'Un vaisseau de plus à chaque station.'], crew: ['Centre de contrôle', 'Une aide de plus à chaque station.'], tank: ['Réservoir d’appoint', '25 % de marge en plus quand le carburant est compté.'], guide: ['Allumage de précision', 'La bande dorée pour couper le moteur est 25 % plus large.'], maps: ['Cartes étendues', 'Un tirage de plus à chaque station.'],
  },
  place: {
    apollo11: 'Apollo 11', apollo12: 'Apollo 12', apollo14: 'Apollo 14', apollo15: 'Apollo 15', apollo16: 'Apollo 16', apollo17: 'Apollo 17', change3: 'Chang’e 3', change4: 'Chang’e 4', change5: 'Chang’e 5', change6: 'Chang’e 6', slim: 'SLIM', chandrayaan3: 'Chandrayaan-3',
    viking1: 'Viking 1', viking2: 'Viking 2', spirit: 'Spirit', opportunity: 'Opportunity', phoenix: 'Phoenix', curiosity: 'Curiosity', insight: 'InSight', perseverance: 'Perseverance', zhurong: 'Zhurong',
  },
};
const es: VoyageCopy = {
  title: 'Viaje de 30 etapas', start: 'Empezar el viaje de 30 etapas', resume: 'Seguir en la etapa {n}', lead: 'Las misiones se crean de nuevo en cada partida. Cuanto más avances, más pequeños serán los blancos y más cosas fallarán.', stage: 'Etapa {n}', pick: 'Elige una de las dos', drawing: 'Creando misiones nuevas', redraw: 'Sortear otra vez', best: 'Lo más lejos: etapa {n}', stars: '{n} estrellas',
  craft: 'Naves restantes', helps: 'Ayudas restantes',
  camp: 'Has llegado a una estación', campSays: 'Naves y ayudas repuestas. Elige una pieza para llevar.', over: 'Has perdido todas las naves', overSays: 'Llegaste a la etapa {n}. Puedes volver a salir de la estación de la etapa {m} con tus piezas. Las misiones serán nuevas.', again: 'Salir otra vez de la etapa {n}', fresh: 'Viaje nuevo desde la etapa 1', all: 'Has completado las 30 etapas', allSays: 'Has reunido {n} de 90 estrellas. El próximo viaje tendrá otras misiones de principio a fin.',
  next: 'Siguiente: etapa {n}', other: 'Elegir otra misión', lostOne: 'Has perdido una nave. Quedan: {n}.', left: 'Te fuiste a medio camino y perdiste una nave.', real: 'Para saber más',
  near: 'A {d} de donde aterrizó {who}', tank: 'Combustible a bordo', dry: 'Falta combustible. Ahorra {v}.', outside: 'Has bajado bien, pero a {d} del blanco. Tiene que ser a menos de {r}.', tilt: 'Inclinación de la órbita', tiltMiss: 'Tu órbita quedó inclinada {a}. El objetivo es {g}.', blind: 'hace {n} s', moved: '¡Hay rocas en el blanco! Ve hacia el nuevo.', dark: 'El indicador se ha apagado. Corta a ojo.',
  slipped: 'Ese impulso se desvió ({v}). Ajusta el siguiente para compensarlo.', leaked: 'Una válvula perdió: {v} de más. Ajusta el siguiente impulso para compensarlo.', stuck: 'No hay solución desde aquí. Prueba tú con cambios pequeños.', relanding: 'Repetir este aterrizaje', rule: 'Después de salir, irse o cerrar la página cuesta una nave.', data: 'Tamaños, gravedad y posiciones de los astros', seeking: 'Buscando cómo salvar el vuelo', askAnew: 'Si empiezas de nuevo, pierdes una nave. ¿Empezar de nuevo?', anew: 'Empezar de nuevo', askGo: 'Este plan no llega al objetivo. ¿Volar de todos modos?', goAnyway: 'Volar igual', fix: 'Corregir el plan', sites: 'Coordenadas de los lugares de aterrizaje', ask: 'Si te vas ahora, pierdes una nave. ¿Salir de todos modos?', stay: 'Seguir', quit: 'Salir', nearest: 'Más cerca de {body} tras', noHelp: 'Ayuda averiada',
  twists: 'Averías', plain: 'Sin averías',
  family: {
    raise: ['Subir el lado opuesto', 'Empuja una vez hacia delante para subir el punto más alto de la órbita hasta el objetivo.'], brake: ['Bajar a la atmósfera', 'Empuja una vez hacia atrás para bajar el punto más bajo de la órbita hasta la atmósfera.'],
    apsis: ['Retocar una órbita alargada', 'La órbita es alargada. Para mover un extremo, empuja en el otro.'], round: ['Cambiar de círculo', 'Empuja dos veces para pasar a una órbita redonda a otra altura.'],
    shape: ['Ajustar los dos extremos', 'Lleva los dos extremos de una órbita alargada a nuevas alturas, con un impulso en cada extremo.'], tilt: ['Inclinar la órbita', 'Empuja «Arriba / abajo» al cruzar el ecuador para cambiar la inclinación.'],
    meet: ['Encontrar otra nave', 'Acércate a una nave que va a otra altura. Todo depende de cuándo empujes.'], moonshot: ['Rumbo a una luna', 'Apunta a donde estará la luna y pasa cerca de ella.'],
    capture: ['Frenar antes de pasar', 'Vas a pasar de largo. Frena en el punto más cercano para quedarte en órbita.'], moonorbit: ['En órbita de una luna', 'El impulso 1 te saca de aquí, el 2 solo sirve para corregir por el camino y el 3 frena para quedarte girando alrededor de la luna.'],
    aim: ['Corregir un viaje largo', 'Tras meses de vuelo te has desviado un poco. Un solo impulso debe llevarte junto al objetivo.'], transfer: ['A otro planeta', 'Sal a tiempo, corrige una vez por el camino y llega cerca de otro planeta.'],
    moon: ['Alunizaje', 'Baja sobre el relieve real de la Luna y pósate en el blanco.'], mars: ['Aterrizaje en Marte', 'El aire es tenue y hay poco combustible. No te entretengas.'],
  },
  twist: {
    tank: ['Combustible justo', 'El combustible a bordo es limitado.'], fast: ['Motor potente', 'El indicador sube más rápido.'], rough: ['Motor irregular', 'El indicador acelera y frena.'], dark: ['Indicador apagado', 'El indicador se apaga a mitad del impulso.'],
    leak: ['Válvula con fuga', 'El primer impulso dura un poco más de lo previsto. Compénsalo con el segundo.'], alone: ['Sin ayuda', 'Ni ayuda ni piloto automático.'], push: ['Propulsor atascado', 'La nave recibe un empuje constante hacia un lado.'], slow: ['Giro lento', 'La nave se inclina despacio.'],
    blind: ['Altímetro intermitente', 'La altura solo se actualiza cada pocos segundos.'], move: ['Blanco cambiante', 'El blanco cambia de sitio durante la bajada.'], pad: ['Solo en el blanco', 'Posarse fuera del blanco cuenta como fallo.'],
  },
  perk: {
    hull: ['Nave de reserva', 'Una nave más en cada estación.'], crew: ['Centro de control', 'Una ayuda más en cada estación.'], tank: ['Depósito extra', 'Un 25 % más de margen cuando el combustible va justo.'], guide: ['Encendido de precisión', 'La franja dorada para apagar el motor es un 25 % más ancha.'], maps: ['Mapas amplios', 'Un sorteo más en cada estación.'],
  },
  place: {
    apollo11: 'el Apolo 11', apollo12: 'el Apolo 12', apollo14: 'el Apolo 14', apollo15: 'el Apolo 15', apollo16: 'el Apolo 16', apollo17: 'el Apolo 17', change3: 'la Chang’e 3', change4: 'la Chang’e 4', change5: 'la Chang’e 5', change6: 'la Chang’e 6', slim: 'la SLIM', chandrayaan3: 'la Chandrayaan-3',
    viking1: 'la Viking 1', viking2: 'la Viking 2', spirit: 'el Spirit', opportunity: 'el Opportunity', phoenix: 'la Phoenix', curiosity: 'el Curiosity', insight: 'la InSight', perseverance: 'el Perseverance', zhurong: 'el Zhurong',
  },
};
export const VOYAGE: Record<string, VoyageCopy> = { ko, en, ja, zh, fr, es };
