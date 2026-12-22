// 노을 슈트 / Dusk Suit: every word on screen, in the six site languages.
export type GameLocale = 'ko' | 'en' | 'ja' | 'zh' | 'fr' | 'es';

export interface SuitCopy {
  title: string;
  tagline: string;
  hero: string;
  start: string;
  stages: string;
  free: string;
  freeNote: string;
  loading: string;
  error: string;
  menu: string;
  back: string;
  retry: string;
  next: string;
  share: string;
  shared: string;
  shareText: string;
  mute: string;
  unmute: string;
  full: string;
  exitFull: string;
  locked: string;
  allStars: string;
  chapters: string[];
  chapterNotes: string[];
  stage: Record<string, string>;
  ring: string;
  pickup: string;
  dropPlaza: string;
  dropRoof: string;
  chase: string;
  hold: string;
  carrying: string;
  briefRings: string;
  briefRescue: string;
  briefChase: string;
  keys: string;
  touch: string;
  up: string;
  down: string;
  boost: string;
  hull: string;
  charge: string;
  time: string;
  par: string;
  best: string;
  newBest: string;
  cleared: string;
  crashed: string;
  timeout: string;
  dry: string;
  meters: string;
  help: string;
  credit: string;
}

type StageNames = Record<string, string>;
const ids = ['first-lift', 'bridge-line', 'first-call', 'river-run', 'kite-thief', 'two-roofs', 'glass-door', 'canyon', 'tower-call', 'spire-hop', 'mirror-drone', 'high-shift', 'quay-lights', 'crane-weave', 'container-call', 'gull-drone', 'harbour-loop', 'night-ferry', 'first-gust', 'storm-call', 'rain-canyon', 'storm-drone', 'blackout', 'last-light'];
const names = (list: string[]): StageNames => Object.fromEntries(ids.map((id, i) => [id, list[i]]));

export const SUIT_COPY: Record<GameLocale, SuitCopy> = {
  ko: {
    title: '노을 슈트',
    tagline: '제트 슈트를 입고 노을 진 도시를 날아요. 공중에 멈춰 떠 있다가, 한 번에 빌딩 사이로 튀어 나가요.',
    hero: '가람시 옥상 구조대원 하루의 손바닥 분사 슈트',
    start: '날아오르기', stages: '구역과 단계', free: '자유 비행', freeNote: '목표 없이 도시를 날아요. 뒤로 가기로 끝내요.',
    loading: '도시를 세우는 중…', error: '이 브라우저에서는 3D 화면을 열 수 없어요. 다른 브라우저나 기기에서 해 보세요.',
    menu: '단계 고르기', back: '뒤로', retry: '다시', next: '다음 단계', share: '기록 공유', shared: '복사했어요',
    shareText: '노을 슈트 「{name}」 {time}초 {stars}', mute: '소리 끄기', unmute: '소리 켜기', full: '전체 화면', exitFull: '전체 화면 끝내기',
    locked: '잠김', allStars: '별 {n} / {m}',
    chapters: ['강변 구시가', '유리 숲', '항구', '폭풍의 밤'],
    chapterNotes: ['낮은 지붕과 강, 다리 세 개. 노을빛 아래 첫 비행.', '200m 유리 탑 사이 골목 비행. 높이를 읽어야 해요.', '크레인과 컨테이너가 선 부두. 기둥 사이를 꿰어요.', '밤비와 돌풍. 바람이 몸을 밀어요.'],
    stage: names(['첫 이륙', '다리 따라', '첫 구조 요청', '강 따라 달리기', '연 도둑 드론', '두 옥상', '유리 문', '협곡', '탑 꼭대기 구조', '첨탑 건너뛰기', '거울 드론', '높은 교대 근무', '부두 불빛', '크레인 사이로', '컨테이너 구조', '갈매기 드론', '항구 한 바퀴', '밤 나룻배', '첫 돌풍', '폭풍 속 구조', '빗속 협곡', '폭풍 드론', '정전', '마지막 빛']),
    ring: '고리 {n} / {m} 통과', pickup: '옥상의 구조 요청자에게 가서 멈춰 떠 있기', dropPlaza: '광장 구급차 옆에 내려 주기', dropRoof: '병원 옥상에 내려 주기', chase: '드론을 따라잡아 붙잡기',
    hold: '멈춰 떠 있기 {p}%', carrying: '함께 비행 중',
    briefRings: '빛나는 고리를 차례로 지나가요. 화면 가장자리 화살표가 다음 고리를 가리켜요.',
    briefRescue: '빛기둥이 선 옥상으로 가서 천천히 멈춰 떠 있으면 손을 잡아요. 내려 줄 곳에서도 똑같이.',
    briefChase: '도망치는 드론을 붙잡아요. 부스트는 길게 눌러야 충전이 덜 새요.',
    keys: 'WASD 이동 · 마우스 끌기 시점 · Space 위 · C 아래 · Shift 부스트',
    touch: '왼쪽 엄지로 이동 · 오른쪽 끌기로 시점 · 버튼으로 위·아래·부스트',
    up: '위로', down: '아래로', boost: '부스트', hull: '슈트', charge: '충전', time: '시간', par: '기준', best: '최고',
    newBest: '새 최고 기록', cleared: '임무 완료', crashed: '슈트가 버티지 못했어요', timeout: '시간이 다 됐어요', dry: '충전이 바닥났어요. 잠깐 쉬면 다시 차요',
    meters: '{d}m', help: '제트 슈트로 도시 위를 나는 3D 비행 화면',
    credit: '오이요 오리지널. 도시·주인공·소리 모두 코드로 그 자리에서 만들어요. 그림·소리 파일 0개.',
  },
  en: {
    title: 'Dusk Suit',
    tagline: 'Put on a jet suit and fly a city at sunset. Hang still in the air, then shoot off between the towers.',
    hero: 'The palm-jet suit of Haru, rooftop rescuer of Garam City',
    start: 'Take off', stages: 'Districts & stages', free: 'Free flight', freeNote: 'Fly the city with no goal. Use Back to finish.',
    loading: 'Building the city…', error: 'This browser cannot open the 3D view. Try another browser or device.',
    menu: 'Choose a stage', back: 'Back', retry: 'Retry', next: 'Next stage', share: 'Share', shared: 'Copied',
    shareText: 'Dusk Suit "{name}" {time}s {stars}', mute: 'Mute', unmute: 'Unmute', full: 'Full screen', exitFull: 'Exit full screen',
    locked: 'Locked', allStars: 'Stars {n} / {m}',
    chapters: ['Old Riverside', 'Glass Forest', 'Harbour', 'Storm Night'],
    chapterNotes: ['Low roofs, a river and three bridges. A first flight in the sunset.', 'Alleys between 200 m glass towers. Read the heights.', 'A quay of cranes and containers. Thread between the legs.', 'Night rain and gusts. The wind pushes you.'],
    stage: names(['First Lift', 'Bridge Line', 'First Call', 'River Run', 'Kite Thief', 'Two Roofs', 'Glass Door', 'Canyon', 'Tower Call', 'Spire Hop', 'Mirror Drone', 'High Shift', 'Quay Lights', 'Crane Weave', 'Container Call', 'Gull Drone', 'Harbour Loop', 'Night Ferry', 'First Gust', 'Storm Call', 'Rain Canyon', 'Storm Drone', 'Blackout', 'Last Light']),
    ring: 'Pass ring {n} / {m}', pickup: 'Reach the caller on the roof and hover still', dropPlaza: 'Set them down by the ambulance in the plaza', dropRoof: 'Set them down on the hospital roof', chase: 'Catch the drone',
    hold: 'Hover still {p}%', carrying: 'Flying together',
    briefRings: 'Fly through the glowing rings in order. The arrow at the screen edge points to the next one.',
    briefRescue: 'Go to the roof with the light beam and hover still to take their hand. Do the same where you drop them.',
    briefChase: 'Catch the fleeing drone. Hold boost in long bursts: short taps leak charge.',
    keys: 'WASD move · drag to look · Space up · C down · Shift boost',
    touch: 'Left thumb moves · drag right side to look · buttons for up, down, boost',
    up: 'Up', down: 'Down', boost: 'Boost', hull: 'Suit', charge: 'Charge', time: 'Time', par: 'Par', best: 'Best',
    newBest: 'New best', cleared: 'Mission complete', crashed: 'The suit gave out', timeout: 'Out of time', dry: 'Charge empty. Rest a moment to refill',
    meters: '{d} m', help: '3D view of flying over a city in a jet suit',
    credit: 'An OIYO original. The city, the hero and every sound are made by code on the spot. Zero image or audio files.',
  },
  ja: {
    title: '夕焼けスーツ',
    tagline: 'ジェットスーツで夕焼けの街を飛ぼう。空中でぴたりと止まり、一気にビルの間へ飛び出す。',
    hero: 'ガラム市の屋上救助隊員ハルの、手のひら噴射スーツ',
    start: '飛び立つ', stages: '地区とステージ', free: '自由飛行', freeNote: '目標なしで街を飛びます。戻るで終了。',
    loading: '街を建てています…', error: 'このブラウザでは3D画面を開けません。別のブラウザか端末でお試しください。',
    menu: 'ステージ選択', back: '戻る', retry: 'もう一度', next: '次のステージ', share: '記録を共有', shared: 'コピーしました',
    shareText: '夕焼けスーツ「{name}」{time}秒 {stars}', mute: '消音', unmute: '音を出す', full: '全画面', exitFull: '全画面を終了',
    locked: 'ロック中', allStars: '星 {n} / {m}',
    chapters: ['川辺の旧市街', 'ガラスの森', '港', '嵐の夜'],
    chapterNotes: ['低い屋根と川、三つの橋。夕焼けの初飛行。', '200mのガラスの塔の間を飛ぶ。高さを読もう。', 'クレーンとコンテナの埠頭。脚の間を縫う。', '夜の雨と突風。風が体を押す。'],
    stage: names(['初離陸', '橋に沿って', '初めての救助', '川沿いを駆ける', '凧泥棒ドローン', '二つの屋上', 'ガラスの扉', '峡谷', '塔の上の救助', '尖塔渡り', '鏡のドローン', '高所の交代', '埠頭の灯', 'クレーンの間へ', 'コンテナ救助', 'カモメドローン', '港を一周', '夜の渡し船', '初めての突風', '嵐の救助', '雨の峡谷', '嵐のドローン', '停電', '最後の光']),
    ring: 'リング {n} / {m} を通過', pickup: '屋上の救助要請者のところで静止ホバー', dropPlaza: '広場の救急車のそばに降ろす', dropRoof: '病院の屋上に降ろす', chase: 'ドローンに追いついて捕まえる',
    hold: '静止ホバー {p}%', carrying: '一緒に飛行中',
    briefRings: '光るリングを順番にくぐろう。画面端の矢印が次のリングを指します。',
    briefRescue: '光の柱が立つ屋上でゆっくり静止すると手をつかめます。降ろす場所でも同じように。',
    briefChase: '逃げるドローンを捕まえよう。ブーストは長押しで。短く押すと充電が漏れます。',
    keys: 'WASD移動 · マウスドラッグで視点 · Space上昇 · C下降 · Shiftブースト',
    touch: '左の親指で移動 · 右側ドラッグで視点 · ボタンで上昇・下降・ブースト',
    up: '上昇', down: '下降', boost: 'ブースト', hull: 'スーツ', charge: '充電', time: '時間', par: '基準', best: 'ベスト',
    newBest: '自己ベスト', cleared: '任務完了', crashed: 'スーツが持たなかった', timeout: '時間切れ', dry: '充電切れ。少し休めばまた溜まります',
    meters: '{d}m', help: 'ジェットスーツで街の上を飛ぶ3D画面',
    credit: 'OIYOオリジナル。街も主人公も音も、すべてコードがその場で作ります。画像・音声ファイル0個。',
  },
  zh: {
    title: '暮光飞行服',
    tagline: '穿上喷气飞行服，在夕阳下的城市飞翔。先在空中悬停，再一口气冲进高楼之间。',
    hero: '伽蓝市屋顶救援队员哈鲁的掌心喷射飞行服',
    start: '起飞', stages: '城区与关卡', free: '自由飞行', freeNote: '没有目标，随意飞遍城市。按返回结束。',
    loading: '正在建造城市…', error: '此浏览器无法打开3D画面，请换个浏览器或设备试试。',
    menu: '选择关卡', back: '返回', retry: '重来', next: '下一关', share: '分享成绩', shared: '已复制',
    shareText: '暮光飞行服「{name}」{time}秒 {stars}', mute: '静音', unmute: '开启声音', full: '全屏', exitFull: '退出全屏',
    locked: '未解锁', allStars: '星星 {n} / {m}',
    chapters: ['河畔老城', '玻璃森林', '港口', '风暴之夜'],
    chapterNotes: ['低矮屋顶、一条河和三座桥。夕阳下的第一次飞行。', '在200米玻璃高塔间的巷道飞行，要看准高度。', '起重机和集装箱林立的码头，从支腿之间穿过。', '夜雨和阵风，风会推着你走。'],
    stage: names(['初次起飞', '沿桥飞行', '第一次救援', '沿河疾飞', '偷风筝的无人机', '两座屋顶', '玻璃之门', '峡谷', '塔顶救援', '尖塔跳跃', '镜面无人机', '高空换班', '码头灯火', '穿梭起重机', '集装箱救援', '海鸥无人机', '港口一圈', '夜渡', '第一阵风', '风暴救援', '雨中峡谷', '风暴无人机', '停电', '最后的光']),
    ring: '穿过光环 {n} / {m}', pickup: '飞到屋顶求救者身边并悬停', dropPlaza: '把人送到广场救护车旁', dropRoof: '把人送到医院屋顶', chase: '追上并抓住无人机',
    hold: '悬停 {p}%', carrying: '正在一起飞行',
    briefRings: '依次穿过发光的光环。屏幕边缘的箭头指向下一个。',
    briefRescue: '飞到有光柱的屋顶，慢慢悬停就能拉住对方的手。送达地点也一样。',
    briefChase: '抓住逃跑的无人机。加速要长按，短按会漏电。',
    keys: 'WASD移动 · 鼠标拖动视角 · 空格上升 · C下降 · Shift加速',
    touch: '左手拇指移动 · 右侧拖动视角 · 按钮上升、下降、加速',
    up: '上升', down: '下降', boost: '加速', hull: '飞行服', charge: '能量', time: '时间', par: '基准', best: '最佳',
    newBest: '新纪录', cleared: '任务完成', crashed: '飞行服撑不住了', timeout: '时间到了', dry: '能量耗尽，稍等片刻会重新充满',
    meters: '{d}米', help: '穿着喷气飞行服在城市上空飞行的3D画面',
    credit: 'OIYO原创。城市、主角和所有声音都由代码当场生成，图片和音频文件为0个。',
  },
  fr: {
    title: 'Combinaison Crépuscule',
    tagline: 'Enfilez une combinaison à réaction et survolez une ville au coucher du soleil. Restez suspendu, puis filez entre les tours.',
    hero: 'La combinaison à jets de paume de Haru, sauveteuse des toits de Garam',
    start: 'Décoller', stages: 'Quartiers et étapes', free: 'Vol libre', freeNote: 'Survolez la ville sans objectif. Retour pour terminer.',
    loading: 'Construction de la ville…', error: "Ce navigateur ne peut pas ouvrir la vue 3D. Essayez un autre navigateur ou appareil.",
    menu: 'Choisir une étape', back: 'Retour', retry: 'Rejouer', next: 'Étape suivante', share: 'Partager', shared: 'Copié',
    shareText: 'Combinaison Crépuscule « {name} » {time} s {stars}', mute: 'Couper le son', unmute: 'Activer le son', full: 'Plein écran', exitFull: 'Quitter le plein écran',
    locked: 'Verrouillé', allStars: 'Étoiles {n} / {m}',
    chapters: ['Vieux quais', 'Forêt de verre', 'Port', "Nuit d'orage"],
    chapterNotes: ['Toits bas, une rivière et trois ponts. Premier vol au couchant.', 'Ruelles entre des tours de verre de 200 m. Lisez les hauteurs.', 'Un quai de grues et de conteneurs. Faufilez-vous entre les pieds.', 'Pluie nocturne et rafales. Le vent vous pousse.'],
    stage: names(['Premier envol', 'Le long du pont', 'Premier appel', 'Course sur la rivière', 'Le drone voleur', 'Deux toits', 'Porte de verre', 'Canyon', 'Appel en haut de la tour', 'Saut de flèches', 'Drone miroir', 'Relève en altitude', 'Lumières du quai', 'Entre les grues', 'Appel aux conteneurs', 'Drone mouette', 'Tour du port', 'Bac de nuit', 'Première rafale', "Appel dans l'orage", 'Canyon sous la pluie', "Drone d'orage", 'Panne générale', 'Dernière lumière']),
    ring: 'Anneau {n} / {m}', pickup: 'Rejoignez la personne sur le toit et restez immobile', dropPlaza: "Déposez-la près de l'ambulance sur la place", dropRoof: "Déposez-la sur le toit de l'hôpital", chase: 'Rattrapez le drone',
    hold: 'Restez immobile {p} %', carrying: 'Vol à deux',
    briefRings: "Passez les anneaux lumineux dans l'ordre. La flèche au bord de l'écran montre le suivant.",
    briefRescue: "Allez au toit marqué d'un faisceau et restez immobile pour prendre la main. Pareil pour la déposer.",
    briefChase: "Attrapez le drone en fuite. Tenez le boost longtemps : les petites pressions gaspillent l'énergie.",
    keys: 'ZQSD/WASD bouger · glisser pour regarder · Espace monter · C descendre · Maj boost',
    touch: 'Pouce gauche pour bouger · glisser à droite pour regarder · boutons monter, descendre, boost',
    up: 'Monter', down: 'Descendre', boost: 'Boost', hull: 'Combinaison', charge: 'Énergie', time: 'Temps', par: 'Référence', best: 'Record',
    newBest: 'Nouveau record', cleared: 'Mission accomplie', crashed: 'La combinaison a lâché', timeout: 'Temps écoulé', dry: "Plus d'énergie. Une courte pause la recharge",
    meters: '{d} m', help: 'Vue 3D du vol au-dessus de la ville en combinaison à réaction',
    credit: "Une création originale OIYO. La ville, l'héroïne et chaque son sont produits par le code sur place. Aucun fichier image ou audio.",
  },
  es: {
    title: 'Traje Ocaso',
    tagline: 'Ponte un traje a reacción y vuela una ciudad al atardecer. Quédate suspendido en el aire y sal disparado entre las torres.',
    hero: 'El traje de propulsores en las palmas de Haru, rescatista de azoteas de Garam',
    start: 'Despegar', stages: 'Barrios y fases', free: 'Vuelo libre', freeNote: 'Vuela la ciudad sin objetivo. Usa Atrás para terminar.',
    loading: 'Levantando la ciudad…', error: 'Este navegador no puede abrir la vista 3D. Prueba con otro navegador o dispositivo.',
    menu: 'Elegir fase', back: 'Atrás', retry: 'Reintentar', next: 'Siguiente fase', share: 'Compartir', shared: 'Copiado',
    shareText: 'Traje Ocaso «{name}» {time} s {stars}', mute: 'Silenciar', unmute: 'Activar sonido', full: 'Pantalla completa', exitFull: 'Salir de pantalla completa',
    locked: 'Bloqueado', allStars: 'Estrellas {n} / {m}',
    chapters: ['Ribera antigua', 'Bosque de cristal', 'Puerto', 'Noche de tormenta'],
    chapterNotes: ['Tejados bajos, un río y tres puentes. Primer vuelo al atardecer.', 'Callejones entre torres de cristal de 200 m. Lee las alturas.', 'Un muelle de grúas y contenedores. Pasa entre las patas.', 'Lluvia nocturna y ráfagas. El viento te empuja.'],
    stage: names(['Primer despegue', 'Junto al puente', 'Primera llamada', 'Carrera por el río', 'El dron ladrón', 'Dos azoteas', 'Puerta de cristal', 'Cañón', 'Rescate en la torre', 'Saltos entre agujas', 'Dron espejo', 'Turno en las alturas', 'Luces del muelle', 'Entre grúas', 'Rescate en los contenedores', 'Dron gaviota', 'Vuelta al puerto', 'Ferry nocturno', 'Primera ráfaga', 'Rescate en la tormenta', 'Cañón bajo la lluvia', 'Dron de tormenta', 'Apagón', 'Última luz']),
    ring: 'Aro {n} / {m}', pickup: 'Llega a la persona de la azotea y quédate quieto', dropPlaza: 'Déjala junto a la ambulancia de la plaza', dropRoof: 'Déjala en la azotea del hospital', chase: 'Alcanza al dron',
    hold: 'Quieto en el aire {p} %', carrying: 'Volando juntos',
    briefRings: 'Cruza los aros brillantes en orden. La flecha en el borde de la pantalla señala el siguiente.',
    briefRescue: 'Ve a la azotea con el haz de luz y quédate quieto para tomar su mano. Igual donde la dejas.',
    briefChase: 'Atrapa al dron que huye. Mantén el turbo en ráfagas largas: los toques cortos pierden carga.',
    keys: 'WASD mover · arrastra para mirar · Espacio subir · C bajar · Mayús turbo',
    touch: 'Pulgar izquierdo para moverte · arrastra a la derecha para mirar · botones subir, bajar, turbo',
    up: 'Subir', down: 'Bajar', boost: 'Turbo', hull: 'Traje', charge: 'Carga', time: 'Tiempo', par: 'Referencia', best: 'Récord',
    newBest: 'Nuevo récord', cleared: 'Misión cumplida', crashed: 'El traje no aguantó', timeout: 'Se acabó el tiempo', dry: 'Sin carga. Descansa un momento para recargar',
    meters: '{d} m', help: 'Vista 3D de vuelo sobre la ciudad con un traje a reacción',
    credit: 'Original de OIYO. La ciudad, la protagonista y cada sonido los crea el código al momento. Cero archivos de imagen o audio.',
  },
};

export const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ''));
