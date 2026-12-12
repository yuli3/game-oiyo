using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public enum BeatLanguage { KO, EN, JA, ES }

public static class StringExtensions
{
    public static string Repeat(this string s, int n)
    {
        if (n <= 0 || string.IsNullOrEmpty(s)) return "";
        var sb = new System.Text.StringBuilder(s.Length * n);
        for (int i = 0; i < n; i++) sb.Append(s);
        return sb.ToString();
    }
}

public class BeatSlicePlayer : MonoBehaviour
{
    public enum GameState { Ready, Playing, StageClear, GameOver, AllCleared }

    [System.Serializable]
    public class TrackData
    {
        public int id;
        public string nameKo;
        public string nameEn;
        public string nameJa;
        public string nameEs;
        public string descKo;
        public string descEn;
        public string descJa;
        public string descEs;
        public float bpm;
        public int targetNotes;
        public float scrollSpeed;
        public bool hasBombs;
        public bool isBossTrack;
        public Color tunnelColor;
        public Color accentColor;
    }

    // 2026-11-30 stage rework: the 30 tracks used to differ only in tempo and note count. They now run
    // in six chapters of five, each adding a rule: basics, bombs, arrow notes that must be cut in their
    // direction, doubles (one note on each side at once), red walls to keep your sabers out of, and a mixed
    // finale. Tempo and note counts still rise inside each chapter.
    enum Mech { Basics, Bombs, Arrows, Doubles, Walls, Finale }
    Mech Chapter(int i) => (Mech)Mathf.Min(5, i / 5);
    static readonly string[] TrackNames =
    {
        "First Beats", "Steady Groove", "Both Hands", "Faster Lanes", "Basics Exam",
        "First Bombs", "Bomb Alley", "Mixed Signals", "Bomb Rain", "Bomb Exam",
        "Down Strokes", "Up and Down", "Four Directions", "Arrow Storm", "Arrow Exam",
        "Twin Notes", "Mirror Cuts", "Double Time", "Doubles and Bombs", "Doubles Exam",
        "First Walls", "Wall Dodge", "Narrow Gaps", "Walls and Bombs", "Wall Exam",
        "Arrows and Walls", "Everything at Once", "Overdrive", "Last Stand", "Grand Finale",
    };
    static string MechName(Mech m) => m == Mech.Basics ? "Basics" : m == Mech.Bombs ? "Bombs" : m == Mech.Arrows ? "Arrow notes" : m == Mech.Doubles ? "Doubles" : m == Mech.Walls ? "Walls" : "Finale";
    static string MechRule(Mech m) => m == Mech.Basics ? "Cyan notes with the left saber, pink with the right."
        : m == Mech.Bombs ? "Black bombs come with the notes. Keep your sabers off them."
        : m == Mech.Arrows ? "Arrow notes must be cut in the arrow's direction."
        : m == Mech.Doubles ? "Two notes arrive at once, one on each side."
        : m == Mech.Walls ? "Red walls fill lanes. Move your saber out of the way."
        : "Bombs, arrows, doubles and walls together.";
    bool UseBombs(Mech m, int i) => m == Mech.Bombs || m == Mech.Finale || i == 18 || i == 23;
    bool UseArrows(Mech m) => m == Mech.Arrows || m == Mech.Finale;
    bool UseDoubles(Mech m) => m == Mech.Doubles || m == Mech.Finale;
    bool UseWalls(Mech m) => m == Mech.Walls || m == Mech.Finale;

    public struct BeatNote
    {
        public int id;
        public float laneX;
        public float z;
        public int type; // 0: Cyan, 1: Magenta, 2: Gold, 3: Bomb, 4: Wall (laneX = centre of the two lanes it fills)
        public int cutDir; // 0: Any, 1: Down, 2: Up, 3: Left, 4: Right
        public bool sliced;
        public GameObject go;
        public GameObject arrowGo;
    }

    public struct SlicedHalf
    {
        public Vector3 pos;
        public Vector3 vel;
        public Vector3 rotVel;
        public float life;
        public GameObject go;
    }

    // Audio clips
    private AudioSource audioSource;
    private AudioSource musicSource;
    private AudioClip sliceClip;
    private AudioClip perfectClip;
    private AudioClip bombClip;
    private AudioClip feverClip;
    private AudioClip fanfareClip;
    // 2026-12-01 polish for portals: a miss and a combo sound, a synthesized backing loop per track,
    // music/effects volume and mute (PlayerPrefs), pause, a title screen and a first-play tutorial.
    private AudioClip missClip, comboClip, clickClip;
    private readonly Dictionary<int, AudioClip> musicCache = new Dictionary<int, AudioClip>();
    private float musicVol = 0.8f, sfxVol = 1f;
    private bool muted;
    private bool paused, showSettings;
    private float tutT = -1f;          // seconds into the first-play tutorial, -1 when off
    private int spawnTick;
    private float judgePop, comboPop, flashT, perfectRing;
    private Color flashCol = Color.red;
    private Bursts bursts;
    private GameObject strikeLine;
    private Material strikeMat;
    private Texture2D logoTex, icPause, icSound, icMute, icGear;
    const string PrefTutorial = "BeatSlice_TutorialDone", PrefMusic = "BeatSlice_MusicVol", PrefSfx = "BeatSlice_SfxVol", PrefMute = "BeatSlice_Muted";

    // Game state
    private GameState state = GameState.Ready;
    // 2026-11-30: the language follows OiyoArcade.Lang (page language, cycled on the ready card).
    private BeatLanguage lang => OiyoArcade.Lang == "ko" ? BeatLanguage.KO : OiyoArcade.Lang == "ja" ? BeatLanguage.JA : OiyoArcade.Lang == "es" ? BeatLanguage.ES : BeatLanguage.EN;

    // Page language beyond the game's own four (scripts/unity/oiyo-i18n).
    string LangCode() => OiyoArcade.Lang;
    string U(string en) => OiyoI18n.Ui(en, LangCode());
    string F(string en, params object[] args) => string.Format(U(en), args);
    private int currentStageIndex = 0;
    private bool isEndless = false;
    private bool showStageSelect = false;
    private Vector2 trackSelectScroll;

    // Scoring & Stats
    private int score = 0;
    private int bestScore = 0;
    private int combo = 0;
    private int maxCombo = 0;
    private int multiplier = 1;
    private int notesHit = 0;
    private int notesTotal = 0;
    private int perfectCount = 0;
    private int greatCount = 0;
    private int goodCount = 0;
    private int missCount = 0;
    private float health = 100f;
    private bool isFever = false;
    private float feverTimer = 0f;

    // Sabers
    private GameObject saberLeftGo;
    private GameObject saberRightGo;
    private Vector3 saberLeftPos = new Vector3(-1.2f, 1.2f, -1.0f);
    private Vector3 saberRightPos = new Vector3(1.2f, 1.2f, -1.0f);
    private Vector3 saberLeftPrevPos;
    private Vector3 saberRightPrevPos;
    private Vector3 saberLeftVel;
    private Vector3 saberRightVel;

    // Collections
    private List<BeatNote> notes = new List<BeatNote>();
    private List<SlicedHalf> slicedHalves = new List<SlicedHalf>();
    private List<Transform> tunnelPillars = new List<Transform>();

    // Visual juice
    private Camera mainCam;
    private float camShake = 0f;
    private ParticleSystem sparkParticles;
    private string lastJudgment = "";
    private Color lastJudgmentColor = Color.white;
    private float judgmentAlpha = 0f;

    // Materials
    private Material cyanMat;
    private Material magentaMat;
    private Material goldMat;
    private Material bombMat;
    private Material runwayMat;
    private Material saberLeftMat;
    private Material saberRightMat;
    private Material pillarMat;
    private float runwayScroll;

    // Rhythm sequencing
    private float beatTimer = 0f;
    private float songTime = 0f;
    private int nextNoteId = 0;

    // 30 Defined Stages (BPM 110 to 218)
    private TrackData[] stages = new TrackData[]
    {
        new TrackData {
            id = 1,
            nameKo = "네온 프렐류드", nameEn = "Neon Prelude", nameJa = "ネオン・プレリュード", nameEs = "Preludio de Neón",
            descKo = "완만한 하우스 템포에서 양손 레이저 세이버의 기본 슬라이스를 익히세요.",
            descEn = "Master basic dual-saber slicing to a steady house groove.",
            descJa = "穏やかなハウステンポで両手セーバーの基本スライスを習得しましょう。",
            descEs = "Domina el corte básico con sables duales a ritmo house constante.",
            bpm = 110f, targetNotes = 30, scrollSpeed = 16f,
            tunnelColor = new Color(0.08f, 0.2f, 0.4f), accentColor = Color.cyan
        },
        new TrackData {
            id = 2,
            nameKo = "사이버 러시", nameEn = "Cyber Rush", nameJa = "サイバー・ラッシュ", nameEs = "Asalto Cibernético",
            descKo = "정석 128 BPM 일렉트로 비트에 맞춘 연속 8분음표 교차 슬라이스!",
            descEn = "Continuous 8th-note alternating slices to classic 128 BPM electro.",
            descJa = "定番の128 BPMエレクトロビートに合わせた連続8分音符スライス！",
            descEs = "Cortes alternos continuos al clásico ritmo electro de 128 BPM.",
            bpm = 128f, targetNotes = 45, scrollSpeed = 18f,
            tunnelColor = new Color(0.2f, 0.08f, 0.35f), accentColor = Color.magenta
        },
        new TrackData {
            id = 3,
            nameKo = "글리치 홉 시티", nameEn = "Glitch Hop City", nameJa = "グリッチホップ・シティ", nameEs = "Ciudad Glitch Hop",
            descKo = "통통 튀는 당김음 싱코페이션 리듬과 트릭 비트 블록을 정밀 타격하세요.",
            descEn = "Strike syncopated off-beat rhythms and unexpected trick blocks.",
            descJa = "跳ねるシンコペーションリズムと不意打ちブロックを正確に斬撃！",
            descEs = "Golpea ritmos sincopados y bloques trampa inesperados.",
            bpm = 135f, targetNotes = 60, scrollSpeed = 19f,
            tunnelColor = new Color(0.1f, 0.35f, 0.25f), accentColor = new Color(0.2f, 1f, 0.6f)
        },
        new TrackData {
            id = 4,
            nameKo = "신스웨이브 석양", nameEn = "Synthwave Sunset", nameJa = "シンセウェーブの夕暮れ", nameEs = "Atardecer Synthwave",
            descKo = "감미로운 레트로 신스 멜로디와 연속 4단 아르페지오 슬라이스 런웨이.",
            descEn = "Lush retro-synth melodies paired with rapid 4-lane arpeggios.",
            descJa = "甘美なレトロシンセメロディと連続4レーンアルペジオスライス。",
            descEs = "Melodías retro-synth emparejadas con arpegios rápidos de 4 carriles.",
            bpm = 124f, targetNotes = 75, scrollSpeed = 18f,
            tunnelColor = new Color(0.35f, 0.12f, 0.25f), accentColor = new Color(1f, 0.4f, 0.7f)
        },
        new TrackData {
            id = 5,
            nameKo = "드럼앤베이스 블리츠", nameEn = "Drum & Bass Blitz", nameJa = "ドラムンベース・電撃戦", nameEs = "Relámpago Drum & Bass",
            descKo = "160 BPM 초고속 브레이크비트 폭풍 속에서 극한의 손맛을 느껴보세요!",
            descEn = "Experience intense tactile frenzy amid 160 BPM breakbeat torrents!",
            descJa = "160 BPM超高速ブレイクビートの嵐の中で極上の爽快感を体感！",
            descEs = "¡Experimenta un frenesí táctil intenso en torrentes de breakbeat a 160 BPM!",
            bpm = 160f, targetNotes = 90, scrollSpeed = 22f,
            tunnelColor = new Color(0.05f, 0.25f, 0.35f), accentColor = Color.cyan
        },
        new TrackData {
            id = 6,
            nameKo = "일렉트로 볼텍스", nameEn = "Electro Vortex", nameJa = "エレクトロ・ヴォルテックス", nameEs = "Vórtice Electro",
            descKo = "양손이 쉴 새 없이 교차하는 크로스오버 나선 패턴 챌린지.",
            descEn = "Master dynamic crossover patterns demanding relentless hand coordination.",
            descJa = "両手が絶え間なく交差するクロスオーバー螺旋パターンに挑戦。",
            descEs = "Domina patrones cruzados dinámicos que exigen coordinación constante.",
            bpm = 145f, targetNotes = 105, scrollSpeed = 21f,
            tunnelColor = new Color(0.3f, 0.05f, 0.35f), accentColor = Color.yellow
        },
        new TrackData {
            id = 7,
            nameKo = "하드스타일 오버드라이브", nameEn = "Hardstyle Overdrive", nameJa = "ハードスタイル・過負荷", nameEs = "Sobrecarga Hardstyle",
            descKo = "묵직한 디스토션 킥 사운드와 위험천만한 스파이크 폭탄 회피!",
            descEn = "Heavy distorted kick drums paired with lethal spiked bomb obstacles!",
            descJa = "重厚な歪みキックと危険なトゲ爆弾を回避しながらスライス！",
            descEs = "¡Bombos distorsionados pesados junto con peligrosas bombas de pinchos!",
            bpm = 150f, targetNotes = 120, scrollSpeed = 23f, hasBombs = true,
            tunnelColor = new Color(0.35f, 0.1f, 0.05f), accentColor = Color.red
        },
        new TrackData {
            id = 8,
            nameKo = "더브스텝 디스트로이어", nameEn = "Dubstep Destroyer", nameJa = "ダブステップ・デストロイヤー", nameEs = "Destructor Dubstep",
            descKo = "헤비 베이스 드롭과 불규칙 워블 베이스 타이밍 정밀 베기!",
            descEn = "Drop the heavy sub-bass and slice through erratic wobble rhythms!",
            descJa = "ヘビーベースドロップと不規則ウォブルベースの精密スラッシュ！",
            descEs = "¡Suelta el sub-bajo pesado y corta a través de ritmos wobble irregulares!",
            bpm = 140f, targetNotes = 140, scrollSpeed = 22f, hasBombs = true,
            tunnelColor = new Color(0.18f, 0.05f, 0.3f), accentColor = new Color(0.5f, 0.2f, 1f)
        },
        new TrackData {
            id = 9,
            nameKo = "스피드코어 나이트메어", nameEn = "Speedcore Nightmare", nameJa = "スピードコア・悪夢", nameEs = "Pesadilla Speedcore",
            descKo = "175 BPM 극한의 속도전! 쉴 틈 없이 쏟아지는 폭풍 릴레이.",
            descEn = "Extreme 175 BPM supersonic assault with zero room for error.",
            descJa = "175 BPM極限の超高速戦！休む間もなく押し寄せる嵐の連打。",
            descEs = "Asalto supersónico extremo a 175 BPM sin margen de error.",
            bpm = 175f, targetNotes = 165, scrollSpeed = 25f, hasBombs = true,
            tunnelColor = new Color(0.35f, 0.05f, 0.1f), accentColor = Color.white
        },
        new TrackData {
            id = 10,
            nameKo = "보스 트랙: 네온 타이탄", nameEn = "Boss: Neon Titan", nameJa = "ボストラック：ネオンタイタン", nameEs = "Jefe: Titán de Neón",
            descKo = "거대 사이버 네온 타이탄이 전방에서 탄막 비트 큐브를 폭사합니다!",
            descEn = "Face the colossal Neon Titan unleashing relentless rhythmic barrages!",
            descJa = "巨大サイバータイタンが正面から弾幕ビートキューブを一斉発射！",
            descEs = "¡Enfréntate al titánico Jefe de Neón y sus implacables ráfagas rítmicas!",
            bpm = 165f, targetNotes = 190, scrollSpeed = 24f, hasBombs = true, isBossTrack = true,
            tunnelColor = new Color(0.4f, 0.15f, 0.05f), accentColor = Color.red
        },
        new TrackData {
            id = 11,
            nameKo = "초차원 레이브", nameEn = "Hyperdimension Rave", nameJa = "超次元レイヴ", nameEs = "Rave Hiperdimensional",
            descKo = "185 BPM 변박자 폴리리듬과 초광속 네온 블록의 극한 시험대!",
            descEn = "Hyper-speed polyrhythmic madness testing the limits of human reflexes!",
            descJa = "185 BPM変拍子ポリリズムと超光速ネオンブロックの極限試練！",
            descEs = "¡Locura polirrítmica a 185 BPM que pondrá a prueba tus reflejos!",
            bpm = 185f, targetNotes = 220, scrollSpeed = 27f, hasBombs = true,
            tunnelColor = new Color(0.1f, 0.05f, 0.35f), accentColor = Color.cyan
        },
        new TrackData {
            id = 12,
            nameKo = "코스믹 심포니 피날레", nameEn = "Cosmic Symphony Finale", nameJa = "コズミック・シンフォニー 終曲", nameEs = "Sinfonía Cósmica Final",
            descKo = "200 BPM 궁극의 마스터 피날레! 모든 테크닉을 쏟아부어 완주하세요.",
            descEn = "The ultimate 200 BPM climax! Unleash every skill to achieve perfection.",
            descJa = "200 BPM究極のマスター終曲！全技術を注ぎ込み完全制覇を達成せよ。",
            descEs = "¡El clímax definitivo a 200 BPM! Despliega toda tu maestría rítmica.",
            bpm = 200f, targetNotes = 260, scrollSpeed = 29f, hasBombs = true, isBossTrack = true,
            tunnelColor = new Color(0.4f, 0.25f, 0.05f), accentColor = Color.yellow
        },
        // 13-30: BPM +1, target slices +10 and scroll +0.3 per track after track 12
        new TrackData {
            id = 13,
            nameKo = "오로라 펄스", nameEn = "Aurora Pulse", nameJa = "オーロラ・パルス", nameEs = "Pulso Aurora",
            descKo = "200 BPM을 넘어선 첫 무대. 길어진 노트 행렬을 끝까지 버티세요.",
            descEn = "The first stage past 200 BPM. Hold out through a longer stream of notes.",
            descJa = "200 BPMを超えた最初の舞台。長くなったノーツ列を最後まで耐え抜こう。",
            descEs = "El primer escenario por encima de 200 BPM. Resiste una corriente de notas más larga.",
            bpm = 201f, targetNotes = 270, scrollSpeed = 29.3f, hasBombs = true,
            tunnelColor = new Color(0.05f, 0.3f, 0.3f), accentColor = new Color(0.3f, 1f, 0.8f)
        },
        new TrackData {
            id = 14,
            nameKo = "크롬 타이드", nameEn = "Chrome Tide", nameJa = "クローム・タイド", nameEs = "Marea Cromada",
            descKo = "금속빛 물결처럼 좌우로 밀려오는 블록을 번갈아 베세요.",
            descEn = "Blocks surge from side to side like a metal tide. Alternate your cuts.",
            descJa = "金属の波のように左右から押し寄せるブロックを交互に斬ろう。",
            descEs = "Los bloques llegan de lado a lado como una marea metálica. Alterna los cortes.",
            bpm = 202f, targetNotes = 280, scrollSpeed = 29.6f, hasBombs = true,
            tunnelColor = new Color(0.2f, 0.22f, 0.3f), accentColor = Color.white
        },
        new TrackData {
            id = 15,
            nameKo = "미드나잇 브레이크비트", nameEn = "Midnight Breakbeat", nameJa = "ミッドナイト・ブレイクビート", nameEs = "Breakbeat de Medianoche",
            descKo = "잘게 쪼갠 드럼 사이로 폭탄이 숨어 있어요. 색을 끝까지 확인하세요.",
            descEn = "Bombs hide between chopped-up drums. Check every colour before you cut.",
            descJa = "細かく刻んだドラムの間に爆弾が潜む。色を最後まで確かめよう。",
            descEs = "Las bombas se esconden entre tambores troceados. Mira el color antes de cortar.",
            bpm = 203f, targetNotes = 290, scrollSpeed = 29.9f, hasBombs = true,
            tunnelColor = new Color(0.06f, 0.06f, 0.25f), accentColor = new Color(0.5f, 0.6f, 1f)
        },
        new TrackData {
            id = 16,
            nameKo = "레이저 라군", nameEn = "Laser Lagoon", nameJa = "レーザー・ラグーン", nameEs = "Laguna Láser",
            descKo = "물빛 터널 속에서 빨라진 스크롤 속도에 눈을 맞추세요.",
            descEn = "Tune your eyes to a faster scroll inside a watery tunnel.",
            descJa = "水色のトンネルで速くなったスクロールに目を慣らそう。",
            descEs = "Adapta la vista a un desplazamiento más rápido en un túnel acuático.",
            bpm = 204f, targetNotes = 300, scrollSpeed = 30.2f, hasBombs = true,
            tunnelColor = new Color(0.02f, 0.28f, 0.38f), accentColor = Color.cyan
        },
        new TrackData {
            id = 17,
            nameKo = "프리즘 캐스케이드", nameEn = "Prism Cascade", nameJa = "プリズム・カスケード", nameEs = "Cascada Prisma",
            descKo = "빛이 갈라지듯 네 레인에 고르게 쏟아지는 노트를 받아내세요.",
            descEn = "Notes pour evenly across all four lanes like split light. Catch them all.",
            descJa = "光が分かれるように4レーンへ均等に降るノーツを受け止めよう。",
            descEs = "Las notas caen por los cuatro carriles como luz dividida. Atrápalas todas.",
            bpm = 205f, targetNotes = 310, scrollSpeed = 30.5f, hasBombs = true,
            tunnelColor = new Color(0.3f, 0.1f, 0.38f), accentColor = new Color(1f, 0.6f, 1f)
        },
        new TrackData {
            id = 18,
            nameKo = "스태틱 스톰", nameEn = "Static Storm", nameJa = "スタティック・ストーム", nameEs = "Tormenta Estática",
            descKo = "지지직거리는 잡음 속에서도 박자를 놓치지 마세요.",
            descEn = "Keep the beat even through crackling static.",
            descJa = "ノイズがはじける中でもリズムを外さないで。",
            descEs = "No pierdas el ritmo ni entre la estática crepitante.",
            bpm = 206f, targetNotes = 320, scrollSpeed = 30.8f, hasBombs = true,
            tunnelColor = new Color(0.25f, 0.25f, 0.08f), accentColor = Color.yellow
        },
        new TrackData {
            id = 19,
            nameKo = "베이스라인 협곡", nameEn = "Bassline Canyon", nameJa = "ベースライン峡谷", nameEs = "Cañón del Bajo",
            descKo = "낮게 울리는 베이스가 협곡을 흔들어요. 긴 구간을 체력 관리하며 버티세요.",
            descEn = "A deep bassline shakes the canyon. Pace your health over a long run.",
            descJa = "低く響くベースが峡谷を揺らす。長い区間を体力配分で乗り切ろう。",
            descEs = "Un bajo profundo sacude el cañón. Administra tu vida en un tramo largo.",
            bpm = 207f, targetNotes = 330, scrollSpeed = 31.1f, hasBombs = true,
            tunnelColor = new Color(0.38f, 0.18f, 0.06f), accentColor = new Color(1f, 0.55f, 0.2f)
        },
        new TrackData {
            id = 20,
            nameKo = "보스 트랙: 천둥 지휘자", nameEn = "Boss: Thunder Conductor", nameJa = "ボストラック：雷の指揮者", nameEs = "Jefe: Director del Trueno",
            descKo = "번개를 지휘봉 삼은 두 번째 보스. 300개가 넘는 슬라이스가 필요해요.",
            descEn = "The second boss conducts with lightning. Over 300 slices to clear.",
            descJa = "稲妻を指揮棒にする第2のボス。300を超えるスライスが必要だ。",
            descEs = "El segundo jefe dirige con relámpagos. Necesitas más de 300 cortes.",
            bpm = 208f, targetNotes = 340, scrollSpeed = 31.4f, hasBombs = true, isBossTrack = true,
            tunnelColor = new Color(0.12f, 0.12f, 0.4f), accentColor = new Color(0.7f, 0.8f, 1f)
        },
        new TrackData {
            id = 21,
            nameKo = "쿼츠 서킷", nameEn = "Quartz Circuit", nameJa = "クォーツ・サーキット", nameEs = "Circuito de Cuarzo",
            descKo = "보스 뒤의 정밀 회로. 빠르지만 규칙적인 박을 깔끔하게 끊으세요.",
            descEn = "A precise circuit after the boss. Cut a fast but steady pulse cleanly.",
            descJa = "ボスの後の精密回路。速いが規則正しい拍をきれいに刻もう。",
            descEs = "Un circuito preciso tras el jefe. Corta un pulso rápido pero constante.",
            bpm = 209f, targetNotes = 350, scrollSpeed = 31.7f, hasBombs = true,
            tunnelColor = new Color(0.3f, 0.3f, 0.34f), accentColor = new Color(0.85f, 0.9f, 1f)
        },
        new TrackData {
            id = 22,
            nameKo = "태양 플레어 드롭", nameEn = "Solar Flare Drop", nameJa = "ソーラーフレア・ドロップ", nameEs = "Caída de Llamarada Solar",
            descKo = "뜨거운 드롭이 쏟아져요. 피버를 유지해 점수를 끌어올리세요.",
            descEn = "A blazing drop pours in. Keep fever alive to push your score.",
            descJa = "灼熱のドロップが降り注ぐ。フィーバーを保ってスコアを伸ばそう。",
            descEs = "Cae un drop ardiente. Mantén la fiebre para subir la puntuación.",
            bpm = 210f, targetNotes = 360, scrollSpeed = 32.0f, hasBombs = true,
            tunnelColor = new Color(0.42f, 0.2f, 0.02f), accentColor = new Color(1f, 0.75f, 0.1f)
        },
        new TrackData {
            id = 23,
            nameKo = "벨벳 볼티지", nameEn = "Velvet Voltage", nameJa = "ベルベット・ボルテージ", nameEs = "Voltaje de Terciopelo",
            descKo = "부드러운 음색 뒤에 높은 전압이 숨어 있어요. 방심하면 콤보가 끊겨요.",
            descEn = "High voltage hides behind a soft tone. Relax and the combo breaks.",
            descJa = "柔らかな音色の裏に高電圧。油断するとコンボが途切れる。",
            descEs = "Alto voltaje tras un tono suave. Si te relajas, el combo se rompe.",
            bpm = 211f, targetNotes = 370, scrollSpeed = 32.3f, hasBombs = true,
            tunnelColor = new Color(0.32f, 0.04f, 0.2f), accentColor = new Color(1f, 0.3f, 0.6f)
        },
        new TrackData {
            id = 24,
            nameKo = "혜성 꼬리 질주", nameEn = "Comet Tail Rush", nameJa = "彗星の尾ラッシュ", nameEs = "Carrera de Cola de Cometa",
            descKo = "혜성의 꼬리를 따라 노트가 끝없이 이어져요. 긴 연타를 견디세요.",
            descEn = "Notes trail on like a comet's tail. Endure a long barrage.",
            descJa = "彗星の尾のようにノーツが続く。長い連打に耐えよう。",
            descEs = "Las notas se alargan como la cola de un cometa. Aguanta la ráfaga.",
            bpm = 212f, targetNotes = 380, scrollSpeed = 32.6f, hasBombs = true,
            tunnelColor = new Color(0.08f, 0.18f, 0.4f), accentColor = new Color(0.6f, 0.85f, 1f)
        },
        new TrackData {
            id = 25,
            nameKo = "보스 트랙: 거울 히드라", nameEn = "Boss: Mirror Hydra", nameJa = "ボストラック：鏡のヒドラ", nameEs = "Jefe: Hidra Espejo",
            descKo = "머리가 여럿인 세 번째 보스. 양손을 동시에 쓰는 구간이 계속돼요.",
            descEn = "The many-headed third boss keeps both hands busy at once.",
            descJa = "頭が多い第3のボス。両手を同時に使う区間が続く。",
            descEs = "El tercer jefe de muchas cabezas mantiene ocupadas ambas manos.",
            bpm = 213f, targetNotes = 390, scrollSpeed = 32.9f, hasBombs = true, isBossTrack = true,
            tunnelColor = new Color(0.05f, 0.32f, 0.22f), accentColor = new Color(0.3f, 1f, 0.5f)
        },
        new TrackData {
            id = 26,
            nameKo = "오버클럭 엔진", nameEn = "Overclock Engine", nameJa = "オーバークロック・エンジン", nameEs = "Motor Overclock",
            descKo = "한계를 넘겨 돌아가는 엔진. 스크롤이 눈에 띄게 빨라져요.",
            descEn = "An engine running past its limit. The scroll gets noticeably faster.",
            descJa = "限界を超えて回るエンジン。スクロールがはっきり速くなる。",
            descEs = "Un motor por encima de su límite. El desplazamiento se acelera mucho.",
            bpm = 214f, targetNotes = 400, scrollSpeed = 33.2f, hasBombs = true,
            tunnelColor = new Color(0.4f, 0.08f, 0.05f), accentColor = new Color(1f, 0.35f, 0.2f)
        },
        new TrackData {
            id = 27,
            nameKo = "하이퍼라이트 터널", nameEn = "Hyperlight Tunnel", nameJa = "ハイパーライト・トンネル", nameEs = "Túnel Hiperlumínico",
            descKo = "빛보다 빠른 터널. 판정 구간에 시선을 고정하세요.",
            descEn = "A tunnel faster than light. Keep your eyes on the strike zone.",
            descJa = "光より速いトンネル。判定ゾーンから目を離さないで。",
            descEs = "Un túnel más rápido que la luz. Mira fijo la zona de corte.",
            bpm = 215f, targetNotes = 410, scrollSpeed = 33.5f, hasBombs = true,
            tunnelColor = new Color(0.15f, 0.05f, 0.42f), accentColor = new Color(0.75f, 0.5f, 1f)
        },
        new TrackData {
            id = 28,
            nameKo = "별똥별 레퀴엠", nameEn = "Starfall Requiem", nameJa = "星降りレクイエム", nameEs = "Réquiem de Estrellas Fugaces",
            descKo = "쏟아지는 별 사이로 폭탄이 섞여 떨어져요. 마지막 세 곡의 시작입니다.",
            descEn = "Bombs fall among the shooting stars. The last three tracks begin here.",
            descJa = "降り注ぐ星に爆弾が混ざる。最後の3曲の始まり。",
            descEs = "Caen bombas entre las estrellas fugaces. Empiezan las tres últimas pistas.",
            bpm = 216f, targetNotes = 420, scrollSpeed = 33.8f, hasBombs = true,
            tunnelColor = new Color(0.1f, 0.1f, 0.22f), accentColor = new Color(1f, 0.95f, 0.6f)
        },
        new TrackData {
            id = 29,
            nameKo = "사건의 지평선 비트", nameEn = "Event Horizon Beat", nameJa = "事象の地平線ビート", nameEs = "Ritmo del Horizonte de Sucesos",
            descKo = "한번 놓치면 돌아올 수 없는 경계. 피날레 직전의 최종 시험이에요.",
            descEn = "A border with no way back. The final test before the finale.",
            descJa = "一度逃せば戻れない境界。フィナーレ直前の最終試験。",
            descEs = "Una frontera sin retorno. La prueba final antes del gran cierre.",
            bpm = 217f, targetNotes = 430, scrollSpeed = 34.1f, hasBombs = true,
            tunnelColor = new Color(0.04f, 0.02f, 0.1f), accentColor = new Color(1f, 0.5f, 0.1f)
        },
        new TrackData {
            id = 30,
            nameKo = "보스 트랙: 초신성 서곡", nameEn = "Boss: Supernova Overture", nameJa = "ボストラック：超新星序曲", nameEs = "Jefe: Obertura Supernova",
            descKo = "218 BPM, 440 슬라이스의 최종 보스. 모든 기술을 쏟아 30트랙을 완주하세요.",
            descEn = "The final boss at 218 BPM and 440 slices. Give everything to finish all 30 tracks.",
            descJa = "218 BPM・440スライスの最終ボス。全技術で30トラックを完走しよう。",
            descEs = "Jefe final a 218 BPM y 440 cortes. Da todo para completar las 30 pistas.",
            bpm = 218f, targetNotes = 440, scrollSpeed = 34.4f, hasBombs = true, isBossTrack = true,
            tunnelColor = new Color(0.45f, 0.3f, 0.05f), accentColor = Color.white
        }
    };

    void Awake()
    {
        Application.targetFrameRate = 60;
        mainCam = Camera.main;
        if (mainCam == null)
        {
            var camGo = new GameObject("MainCamera");
            mainCam = camGo.AddComponent<Camera>();
            camGo.tag = "MainCamera";
        }
        mainCam.backgroundColor = new Color(0.02f, 0.03f, 0.07f);
        mainCam.clearFlags = CameraClearFlags.SolidColor;
        mainCam.transform.position = new Vector3(0, 2.4f, -4.8f);
        mainCam.transform.rotation = Quaternion.Euler(15f, 0, 0);

        audioSource = gameObject.AddComponent<AudioSource>();
        audioSource.playOnAwake = false;

        musicSource = gameObject.AddComponent<AudioSource>();
        musicSource.playOnAwake = false;
        musicSource.loop = true;

        GenerateAudioClips();
        CreateMaterials();
        CreateRunwayAndTunnel();
        CreateSabers();
        CreateParticleSystems();

        bestScore = PlayerPrefs.GetInt("BeatSlice_BestScore", 0);
        musicVol = PlayerPrefs.GetFloat(PrefMusic, 0.8f);
        sfxVol = PlayerPrefs.GetFloat(PrefSfx, 1f);
        muted = PlayerPrefs.GetInt(PrefMute, 0) == 1;
        ApplyVolumes();
        // HUD text at least 14px on an 800x450 frame (CrazyGames checks that size)
        OiyoArcade.MinScale = 1f;
        logoTex = OiyoArcade.Art("BS/Art/logo");
        icPause = OiyoArcade.Art("BS/Art/icon_pause");
        icSound = OiyoArcade.Art("BS/Art/icon_sound");
        icMute = OiyoArcade.Art("BS/Art/icon_mute");
        icGear = OiyoArcade.Art("BS/Art/icon_gear");
        bursts = new Bursts(transform, 0.9f);
        // the strike line: cut notes as they cross it for PERFECT
        strikeMat = FlatMat(new Color(0.55f, 0.95f, 1f, 0.55f));
        strikeLine = GameObject.CreatePrimitive(PrimitiveType.Cube);
        strikeLine.name = "StrikeLine";
        Destroy(strikeLine.GetComponent<Collider>());
        strikeLine.transform.position = new Vector3(0f, 0.04f, -1f);
        strikeLine.transform.localScale = new Vector3(6.2f, 0.03f, 0.12f);
        strikeLine.GetComponent<Renderer>().material = strikeMat;
        string url = Application.absoluteURL ?? "";
        testLog = url.Contains("oiyotest=1");
        testAuto = !testLog ? 0 : url.Contains("oiyoauto=2") ? 2 : url.Contains("oiyoauto=1") ? 1 : 0;
        int ts = OiyoField.TestStage(stages.Length);
        ResetToStage(ts >= 0 ? ts : Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, stages.Length - 1));
        if (testLog) PlayerPrefs.SetInt(PrefTutorial, 1); // the automated play check skips the tutorial
        if (testAuto > 0) StartPlay(); else PlayMusic(0.45f, 0f);
    }

    // ---- Flow, audio and settings (2026-12-01) ----
    void StartPlay()
    {
        state = GameState.Playing;
        paused = false; showSettings = false; showStageSelect = false;
        spawnTick = 0; beatTimer = 0f;
        tutT = currentStageIndex == 0 && PlayerPrefs.GetInt(PrefTutorial, 0) == 0 ? 0f : -1f;
        var trk = stages[currentStageIndex];
        // start the loop so notes reach the strike line on its eighth-note grid
        float hb = 30f / trk.bpm, travel = 39f / trk.scrollSpeed;
        PlayMusic(1f, Mathf.Repeat(travel, hb));
    }

    void EndTutorial()
    {
        tutT = -1f;
        PlayerPrefs.SetInt(PrefTutorial, 1);
        PlayerPrefs.Save();
    }

    void SetPaused(bool on)
    {
        if (state != GameState.Playing) on = false;
        paused = on;
        if (!on) showSettings = false;
        if (musicSource == null) return;
        if (on) musicSource.Pause(); else musicSource.UnPause();
    }

    void OnApplicationFocus(bool focus)
    {
        if (!focus && state == GameState.Playing && testAuto == 0) SetPaused(true);
    }

    float musicLevel = 1f;
    void ApplyVolumes()
    {
        if (audioSource != null) audioSource.volume = muted ? 0f : sfxVol;
        if (musicSource != null) musicSource.volume = muted ? 0f : musicVol * 0.5f * musicLevel;
    }

    void SaveVolumes()
    {
        PlayerPrefs.SetFloat(PrefMusic, musicVol);
        PlayerPrefs.SetFloat(PrefSfx, sfxVol);
        PlayerPrefs.SetInt(PrefMute, muted ? 1 : 0);
        PlayerPrefs.Save();
        ApplyVolumes();
    }

    void PlayMusic(float level, float delay)
    {
        var trk = stages[currentStageIndex];
        int key = Mathf.RoundToInt(trk.bpm) * 10 + (int)Chapter(currentStageIndex);
        if (!musicCache.TryGetValue(key, out var clip) || clip == null)
            musicCache[key] = clip = MakeMusic(trk.bpm, (int)Chapter(currentStageIndex));
        musicLevel = level;
        musicSource.Stop();
        musicSource.clip = clip;
        ApplyVolumes();
        if (delay > 0.001f) musicSource.PlayDelayed(delay); else musicSource.Play();
    }

    // Four bars of drums, bass and a soft arpeggio (Am F C G), synthesized at load like the effects.
    static AudioClip MakeMusic(float bpm, int chapter)
    {
        float beat = 60f / bpm;
        int bars = 4;
        float len = beat * 4 * bars;
        var buf = new float[Mathf.CeilToInt(len * Synth.Rate)];
        float[] roots = { 110f, 87.31f, 130.81f, 98f };
        float[][] chords = { new[] { 220f, 261.63f, 329.63f }, new[] { 174.61f, 220f, 261.63f }, new[] { 261.63f, 329.63f, 392f }, new[] { 196f, 246.94f, 293.66f } };
        int seed = 7;
        for (int b = 0; b < bars; b++)
            for (int q = 0; q < 4; q++)
            {
                float t = (b * 4 + q) * beat;
                // kick on every beat
                Synth.Render(buf, t, 150f, 0.28f, Wave.Sine, 0.9f, 42f, 9f);
                // clap on 2 and 4, hats on the off-beats (busier from the bomb chapter on)
                if (q % 2 == 1) Synth.Render(buf, t, 1f, 0.16f, Wave.Noise, 0.32f, 0f, 22f, seed++);
                Synth.Render(buf, t + beat * 0.5f, 1f, 0.05f, Wave.Noise, 0.14f, 0f, 60f, seed++);
                if (chapter >= 1) { Synth.Render(buf, t + beat * 0.25f, 1f, 0.03f, Wave.Noise, 0.07f, 0f, 80f, seed++); Synth.Render(buf, t + beat * 0.75f, 1f, 0.03f, Wave.Noise, 0.07f, 0f, 80f, seed++); }
                // bass on the eighths
                Synth.Render(buf, t, roots[b], beat * 0.45f, Wave.Saw, 0.3f, 0f, 5f);
                Synth.Render(buf, t + beat * 0.5f, roots[b] * (q == 3 ? 1.5f : 1f), beat * 0.45f, Wave.Saw, 0.24f, 0f, 5f);
                // arpeggio on the sixteenths
                for (int s16 = 0; s16 < 4; s16++)
                {
                    float f = chords[b][(q * 4 + s16) % 3] * (s16 == 3 ? 2f : 1f);
                    Synth.Render(buf, t + s16 * beat * 0.25f, f, beat * 0.22f, Wave.Triangle, 0.1f, 0f, 9f);
                }
            }
        float peak = 0.001f;
        foreach (var v in buf) peak = Mathf.Max(peak, Mathf.Abs(v));
        float g = 0.9f / peak;
        for (int i = 0; i < buf.Length; i++) buf[i] *= g;
        var clip = AudioClip.Create("music", buf.Length, 1, Synth.Rate, false);
        clip.SetData(buf, 0);
        return clip;
    }

    // ---- Painted art (scripts/make_art.py -> Resources/BS/Art) ----
    private Material hiltMat;
    private Material backdropMat;

    private static Material ArtMat(string tex, Color tint, float tileY = 1f)
    {
        var sh = Shader.Find("OIYO/UnlitCutout");
        var m = new Material(sh != null ? sh : Shader.Find("Sprites/Default"));
        var t = Resources.Load<Texture2D>("BS/Art/" + tex);
        if (t != null)
        {
            t.wrapMode = tileY != 1f ? TextureWrapMode.Repeat : TextureWrapMode.Clamp;
            m.mainTexture = t;
        }
        m.mainTextureScale = new Vector2(1f, tileY);
        m.color = tint;
        return m;
    }

    private static Material FlatMat(Color c)
    {
        var m = new Material(Shader.Find("Sprites/Default"));
        m.color = c;
        return m;
    }

    private void CreateMaterials()
    {
        // Notes glow on their own, so they are unlit painted glass tiles.
        cyanMat = ArtMat("note_cyan", Color.white);
        magentaMat = ArtMat("note_magenta", Color.white);
        goldMat = ArtMat("note_gold", Color.white);
        bombMat = ArtMat("note_bomb", Color.white);
        runwayMat = ArtMat("runway", Color.white, 14f);
        saberLeftMat = ArtMat("blade", new Color(0.35f, 0.97f, 1.0f));
        saberRightMat = ArtMat("blade", new Color(1.0f, 0.42f, 0.78f));
        pillarMat = ArtMat("pillar", stages[0].tunnelColor);
        hiltMat = ArtMat("hilt", Color.white);
        backdropMat = ArtMat("horizon", Color.white);
        backdropMat.renderQueue = 1000; // sky: drawn first
    }

    private void CreateRunwayAndTunnel()
    {
        // 4-lane Floor Runway
        var floor = GameObject.CreatePrimitive(PrimitiveType.Cube);
        floor.name = "RunwayFloor";
        floor.transform.position = new Vector3(0, -0.1f, 25f);
        floor.transform.localScale = new Vector3(6.2f, 0.2f, 70f);
        floor.GetComponent<Renderer>().material = runwayMat;

        // Lane Separator Lines
        for (int i = -1; i <= 1; i++)
        {
            var line = GameObject.CreatePrimitive(PrimitiveType.Cube);
            line.transform.position = new Vector3(i * 1.5f, 0.02f, 25f);
            line.transform.localScale = new Vector3(0.06f, 0.05f, 70f);
            line.GetComponent<Renderer>().material = FlatMat(new Color(0.3f, 0.5f, 0.95f));
        }

        // Tunnel Neon Arches / Pillars along the track
        for (int i = 0; i < 20; i++)
        {
            float z = i * 4.0f;
            // Left pillar
            var pL = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            pL.transform.position = new Vector3(-3.4f, 2.5f, z);
            pL.transform.localScale = new Vector3(0.18f, 2.8f, 0.18f);
            pL.GetComponent<Renderer>().material = pillarMat;
            tunnelPillars.Add(pL.transform);

            // Right pillar
            var pR = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            pR.transform.position = new Vector3(3.4f, 2.5f, z);
            pR.transform.localScale = new Vector3(0.18f, 2.8f, 0.18f);
            pR.GetComponent<Renderer>().material = pillarMat;
            tunnelPillars.Add(pR.transform);

            // Top Arch Crossbar
            var bar = GameObject.CreatePrimitive(PrimitiveType.Cube);
            bar.transform.position = new Vector3(0, 5.2f, z);
            bar.transform.localScale = new Vector3(7.0f, 0.15f, 0.15f);
            bar.GetComponent<Renderer>().material = pillarMat;
            tunnelPillars.Add(bar.transform);
        }

        // Painted night sky and skyline behind the far end of the runway
        var sky = GameObject.CreatePrimitive(PrimitiveType.Quad);
        sky.name = "Horizon";
        Destroy(sky.GetComponent<Collider>());
        sky.transform.position = new Vector3(0f, 3f, 64f);
        sky.transform.localScale = new Vector3(150f, 75f, 1f);
        sky.GetComponent<Renderer>().material = backdropMat;

        // Directional Light
        var sunGo = new GameObject("RunwayLight");
        var sun = sunGo.AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.intensity = 0.85f;
        sun.color = new Color(0.7f, 0.85f, 1f);
        sunGo.transform.rotation = Quaternion.Euler(35, 20, 0);
    }

    private void CreateSabers()
    {
        // Left Saber (Cyan)
        saberLeftGo = new GameObject("SaberLeft");
        saberLeftGo.transform.position = saberLeftPos;

        var bladeL = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        bladeL.transform.SetParent(saberLeftGo.transform);
        bladeL.transform.localPosition = new Vector3(0, 0.8f, 0.4f);
        bladeL.transform.localRotation = Quaternion.Euler(45, 0, 0);
        bladeL.transform.localScale = new Vector3(0.1f, 0.9f, 0.1f);
        bladeL.GetComponent<Renderer>().material = saberLeftMat;

        var hiltL = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        hiltL.transform.SetParent(saberLeftGo.transform);
        hiltL.transform.localPosition = Vector3.zero;
        hiltL.transform.localRotation = Quaternion.Euler(45, 0, 0);
        hiltL.transform.localScale = new Vector3(0.14f, 0.25f, 0.14f);
        hiltL.GetComponent<Renderer>().material = hiltMat;

        // Right Saber (Magenta)
        saberRightGo = new GameObject("SaberRight");
        saberRightGo.transform.position = saberRightPos;

        var bladeR = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        bladeR.transform.SetParent(saberRightGo.transform);
        bladeR.transform.localPosition = new Vector3(0, 0.8f, 0.4f);
        bladeR.transform.localRotation = Quaternion.Euler(45, 0, 0);
        bladeR.transform.localScale = new Vector3(0.1f, 0.9f, 0.1f);
        bladeR.GetComponent<Renderer>().material = saberRightMat;

        var hiltR = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        hiltR.transform.SetParent(saberRightGo.transform);
        hiltR.transform.localPosition = Vector3.zero;
        hiltR.transform.localRotation = Quaternion.Euler(45, 0, 0);
        hiltR.transform.localScale = new Vector3(0.14f, 0.25f, 0.14f);
        hiltR.GetComponent<Renderer>().material = hiltMat;
    }

    private void CreateParticleSystems()
    {
        var pGo = new GameObject("SparkParticles");
        sparkParticles = pGo.AddComponent<ParticleSystem>();
        var pm = sparkParticles.main;
        pm.startSize = 0.25f;
        pm.startLifetime = 0.45f;
        pm.startSpeed = 8f;
        pm.startColor = Color.cyan;
        pm.simulationSpace = ParticleSystemSimulationSpace.World;
        // WebGL has no default particle material (it rendered as magenta squares)
        var pr = pGo.GetComponent<ParticleSystemRenderer>();
        var spark = new Material(Shader.Find("Sprites/Default"));
        spark.mainTexture = Resources.Load<Texture2D>("BS/Art/spark");
        pr.material = spark;
        var pe = sparkParticles.emission;
        pe.rateOverTime = 0f;
    }

    private void ResetToStage(int index)
    {
        currentStageIndex = Mathf.Clamp(index, 0, stages.Length - 1);
        var trk = stages[currentStageIndex];

        pillarMat.color = trk.tunnelColor;
        backdropMat.color = Color.Lerp(Color.white, trk.tunnelColor, 0.3f);
        mainCam.backgroundColor = new Color(trk.tunnelColor.r * 0.2f, trk.tunnelColor.g * 0.2f, trk.tunnelColor.b * 0.2f);

        score = 0;
        combo = 0;
        multiplier = 1;
        notesHit = 0;
        notesTotal = 0;
        perfectCount = 0;
        greatCount = 0;
        goodCount = 0;
        missCount = 0;
        health = 100f;
        isFever = false;
        feverTimer = 0f;
        beatTimer = 0f;
        songTime = 0f;
        nextNoteId = 0;
        lastJudgment = "";
        judgmentAlpha = 0f;
        camShake = 0f;
        paused = false; showSettings = false; tutT = -1f;
        judgePop = comboPop = flashT = perfectRing = 0f;

        // Clear existing notes & sliced halves
        foreach (var n in notes)
        {
            if (n.go != null) Destroy(n.go);
        }
        notes.Clear();

        foreach (var h in slicedHalves)
        {
            if (h.go != null) Destroy(h.go);
        }
        slicedHalves.Clear();

        state = GameState.Ready;
    }

    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("beat-slice-3d", state, score);
        if (testLog) Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{currentStageIndex + 1},\"hit\":{notesHit},\"need\":{stages[currentStageIndex].targetNotes},\"miss\":{missCount},\"hp\":{health:F0},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
        float dt = Time.deltaTime;

        // P (or Esc) pauses; Space/Enter starts from the title
        if (Input.GetKeyDown(KeyCode.P) || Input.GetKeyDown(KeyCode.Escape))
        {
            if (state == GameState.Playing) SetPaused(!paused);
            else if (showSettings) showSettings = false;
            else if (showStageSelect) showStageSelect = false;
        }
        judgePop = Mathf.Max(0f, judgePop - dt * 4f);
        comboPop = Mathf.Max(0f, comboPop - dt * 5f);
        flashT = Mathf.Max(0f, flashT - dt * 3f);
        perfectRing = Mathf.Max(0f, perfectRing - dt * 3f);
        if (strikeLine != null) strikeLine.SetActive(state == GameState.Playing);
        if (strikeMat != null)
        {
            var trk0 = stages[currentStageIndex];
            float pulse = state == GameState.Playing ? Mathf.Pow(1f - Mathf.Repeat(songTime * trk0.bpm / 60f, 1f), 3f) : 0.3f;
            strikeMat.color = new Color(0.55f, 0.95f, 1f, 0.35f + 0.45f * Mathf.Max(pulse, perfectRing));
        }
        if (paused) return;

        // Camera: a slow drift on the title, shake on hits and misses (decays back to rest)
        // portrait screens: widen the vertical view so both outer lanes and sabers stay in frame
        float aspect = Screen.width / (float)Mathf.Max(1, Screen.height);
        mainCam.fieldOfView = Mathf.Clamp(2f * Mathf.Atan(0.92f / aspect) * Mathf.Rad2Deg, 60f, 100f);
        camShake = Mathf.Max(0, camShake - dt * 3.5f);
        Vector3 camBase = state == GameState.Ready
            ? new Vector3(Mathf.Sin(Time.time * 0.4f) * 0.35f, 2.4f + Mathf.Sin(Time.time * 0.3f) * 0.12f, -4.8f)
            : new Vector3(0f, 2.4f, -4.8f);
        if (!paused)
            mainCam.transform.position = camBase + new Vector3(UnityEngine.Random.Range(-camShake, camShake), UnityEngine.Random.Range(-camShake, camShake) * 0.5f, 0f);

        // Judgment fade
        if (judgmentAlpha > 0)
        {
            judgmentAlpha = Mathf.Max(0, judgmentAlpha - dt * 2.0f);
        }

        // Fever decay
        if (isFever)
        {
            feverTimer -= dt;
            if (feverTimer <= 0)
            {
                isFever = false;
                multiplier = Mathf.Max(1, multiplier / 2);
            }
        }

        UpdateTunnel(dt);

        if (state == GameState.Ready)
        {
            if (!showStageSelect && !showSettings && (Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.Return)))
                StartPlay();
        }
        else if (state == GameState.Playing)
        {
            songTime += dt;
            if (tutT >= 0f) { tutT += dt; if (tutT > 11f) EndTutorial(); }
            UpdateSabers(dt);
            UpdateRhythmSpawns(dt);
            UpdateNotes(dt);
            UpdateSlicedHalves(dt);
            CheckStageProgression();
        }

        UpdateVisuals();
    }

    private void UpdateTunnel(float dt)
    {
        var trk = stages[currentStageIndex];
        float speed = trk.scrollSpeed * dt;
        runwayScroll += speed;
        runwayMat.mainTextureOffset = new Vector2(0f, runwayScroll * 14f / 70f);

        for (int i = 0; i < tunnelPillars.Count; i++)
        {
            var p = tunnelPillars[i];
            p.position -= new Vector3(0, 0, speed);
            if (p.position.z < -4.0f)
            {
                p.position = new Vector3(p.position.x, p.position.y, p.position.z + 80f);
            }
        }
    }

    private void UpdateSabers(float dt)
    {
        saberLeftPrevPos = saberLeftPos;
        saberRightPrevPos = saberRightPos;

        // Mouse & Touch Control
        Vector3 mouseScreen = OiyoPointerInput.mousePosition;
        Ray ray = mainCam.ScreenPointToRay(mouseScreen);
        Plane plane = new Plane(Vector3.forward, new Vector3(0, 0, -1.0f));
        float dist;

        if (testAuto == 0 && plane.Raycast(ray, out dist))
        {
            Vector3 hitPoint = ray.GetPoint(dist);
            // If mouse left button held or cursor in left half
            if (hitPoint.x < 0)
            {
                saberLeftPos = Vector3.Lerp(saberLeftPos, new Vector3(Mathf.Clamp(hitPoint.x, -2.8f, -0.3f), Mathf.Clamp(hitPoint.y, 0.4f, 2.6f), -1.0f), dt * 25f);
            }
            else
            {
                saberRightPos = Vector3.Lerp(saberRightPos, new Vector3(Mathf.Clamp(hitPoint.x, 0.3f, 2.8f), Mathf.Clamp(hitPoint.y, 0.4f, 2.6f), -1.0f), dt * 25f);
            }
        }

        // Keyboard Quick Cuts (A/S/K/L primary; D/F/J and Arrow keys supported so portal players never hit dead keys, 2026-12-13)
        if (Input.GetKeyDown(KeyCode.A) || Input.GetKeyDown(KeyCode.D) || Input.GetKeyDown(KeyCode.LeftArrow)) { saberLeftPos = new Vector3(-2.25f, 1.2f, -1.0f); TriggerManualCut(saberLeftPos, 0); }
        if (Input.GetKeyDown(KeyCode.S) || Input.GetKeyDown(KeyCode.F) || Input.GetKeyDown(KeyCode.DownArrow)) { saberLeftPos = new Vector3(-0.75f, 1.2f, -1.0f); TriggerManualCut(saberLeftPos, 0); }
        if (Input.GetKeyDown(KeyCode.K) || Input.GetKeyDown(KeyCode.J) || Input.GetKeyDown(KeyCode.UpArrow)) { saberRightPos = new Vector3(0.75f, 1.2f, -1.0f); TriggerManualCut(saberRightPos, 1); }
        if (Input.GetKeyDown(KeyCode.L) || Input.GetKeyDown(KeyCode.RightArrow)) { saberRightPos = new Vector3(2.25f, 1.2f, -1.0f); TriggerManualCut(saberRightPos, 1); }

        if (testAuto > 0) AutoSabers(dt);
        saberLeftGo.transform.position = saberLeftPos;
        saberRightGo.transform.position = saberRightPos;

        saberLeftVel = (saberLeftPos - saberLeftPrevPos) / Mathf.Max(0.001f, dt);
        saberRightVel = (saberRightPos - saberRightPrevPos) / Mathf.Max(0.001f, dt);
    }

    // ?oiyotest=1&oiyoauto=1 plays the track the careful way (each saber meets its own notes, cuts
    // arrows in their direction and stands clear of walls and bombs); oiyoauto=2 waves the sabers at
    // random. Used by the automated play check only.
    int testAuto; float autoT;
    void AutoSabers(float dt)
    {
        autoT += dt;
        if (testAuto == 2)
        {
            saberLeftPos = new Vector3(-1.55f + Mathf.Sin(autoT * 3.1f) * 1.2f, 1.5f + Mathf.Sin(autoT * 4.3f) * 1f, -1f);
            saberRightPos = new Vector3(1.55f + Mathf.Sin(autoT * 2.7f + 1f) * 1.2f, 1.5f + Mathf.Sin(autoT * 3.7f) * 1f, -1f);
            return;
        }
        saberLeftPos = AutoSide(0, saberLeftPos, dt);
        saberRightPos = AutoSide(1, saberRightPos, dt);
    }
    Vector3 AutoSide(int side, Vector3 cur, float dt)
    {
        float lo = side == 0 ? -2.8f : 0.3f, hi = side == 0 ? -0.3f : 2.8f;
        BeatNote best = default; bool found = false; float bz = 99f;
        foreach (var n in notes)
        {
            if (n.sliced || n.z < -1.6f || n.z > 7f) continue;
            bool mine = n.type == (side == 0 ? 0 : 1) || (n.type == 2 && (n.laneX < 0) == (side == 0));
            if (mine && n.z < bz) { bz = n.z; best = n; found = true; }
        }
        Vector3 want = new Vector3(side == 0 ? -1.55f : 1.55f, 0.55f, -1f);
        if (found)
        {
            var d = Dirs[best.cutDir];
            float lead = Mathf.Clamp((best.z + 1f) / 6f, 0f, 1f); // 1 far away, 0 at the strike line
            Vector2 p = new Vector2(best.laneX, 1.15f) - d * 0.9f * lead + d * 0.5f * (1f - lead);
            want = new Vector3(p.x, p.y, -1f);
        }
        // keep out of walls and bombs that are about to pass
        foreach (var n in notes)
        {
            if (n.sliced || n.z < -2f || n.z > 3.5f) continue;
            if (n.type == 4 && Mathf.Abs(want.x - n.laneX) < 1.05f) want.x = n.laneX + (want.x < n.laneX ? -1.1f : 1.1f);
            if (n.type == 3 && Mathf.Abs(want.x - n.laneX) < 1.05f && Mathf.Abs(want.y - 1.15f) < 1.05f) want.y = want.y > 1.15f ? 2.6f : 0.4f;
        }
        want.x = Mathf.Clamp(want.x, lo, hi); want.y = Mathf.Clamp(want.y, 0.4f, 2.6f);
        return Vector3.MoveTowards(cur, want, dt * 14f);
    }

    private void TriggerManualCut(Vector3 cutPos, int saberSide)
    {
        // Check collision against nearby notes in strike zone
        for (int i = 0; i < notes.Count; i++)
        {
            var n = notes[i];
            if (!n.sliced && n.type < 3 && Mathf.Abs(n.z - cutPos.z) < 1.4f && Mathf.Abs(n.laneX - cutPos.x) < 0.9f)
            {
                SliceNote(i, cutPos);
                break;
            }
        }
    }

    private void UpdateRhythmSpawns(float dt)
    {
        var trk = stages[currentStageIndex];
        float beatInterval = 60f / trk.bpm;
        beatTimer += dt;

        if (beatTimer >= beatInterval * 0.5f) // 8th note resolution
        {
            beatTimer -= beatInterval * 0.5f;
            spawnTick++;
            // first-play tutorial: nothing for 3.5 s, then one note every one and a half beats
            if (tutT >= 0f && (tutT < 3.5f || spawnTick % 3 != 0)) return;
            if (notesTotal < trk.targetNotes || isEndless)
            {
                SpawnRhythmNote();
            }
        }
    }

    private void SpawnRhythmNote()
    {
        var trk = stages[currentStageIndex];
        notesTotal++;

        // 4 Lanes: -2.25 (Left Outer), -0.75 (Left Inner), +0.75 (Right Inner), +2.25 (Right Outer)
        float[] lanes = new float[] { -2.25f, -0.75f, 0.75f, 2.25f };
        int laneIdx = UnityEngine.Random.Range(0, 4);
        float laneX = lanes[laneIdx];

        int type = laneX < 0 ? 0 : 1; // 0: Cyan, 1: Magenta
        var mech = Chapter(currentStageIndex);
        // only notes you can cut count toward the track's goal (bombs used to, which left bomb tracks unwinnable)
        if (UseWalls(mech) && UnityEngine.Random.value < 0.14f) { notesTotal--; SpawnWall(laneIdx < 2 ? -1.5f : 1.5f); return; }
        if (UseBombs(mech, currentStageIndex) && UnityEngine.Random.value < 0.16f) { type = 3; notesTotal--; } // Bomb
        else if (UnityEngine.Random.value < 0.08f) type = 2; // Gold Star
        int dir = 0;
        if (UseArrows(mech) && type < 2 && UnityEngine.Random.value < (mech == Mech.Arrows ? 0.25f + (currentStageIndex % 5) * 0.12f : 0.35f))
            dir = currentStageIndex == 10 ? 1 : currentStageIndex == 11 ? 1 + UnityEngine.Random.Range(0, 2) : 1 + UnityEngine.Random.Range(0, 4);
        if (UseDoubles(mech) && type < 2 && dir == 0 && UnityEngine.Random.value < (mech == Mech.Doubles ? 0.3f + (currentStageIndex % 5) * 0.08f : 0.3f))
        {
            float other = laneX < 0 ? lanes[UnityEngine.Random.Range(2, 4)] : lanes[UnityEngine.Random.Range(0, 2)];
            AddNote(other, other < 0 ? 0 : 1, 0);
            notesTotal++;
        }

        AddNote(laneX, type, dir);
    }

    private void AddNote(float laneX, int type, int dir)
    {
        var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
        go.transform.position = new Vector3(laneX, 1.15f, 38f);
        go.transform.localScale = new Vector3(0.85f, 0.85f, 0.85f);

        var r = go.GetComponent<Renderer>();
        if (type == 0) r.material = cyanMat;
        else if (type == 1) r.material = magentaMat;
        else if (type == 2) r.material = goldMat;
        else r.material = bombMat;

        // The cut glyph is painted on the tile itself (note_*.png).
        GameObject arrow = null;

        notes.Add(new BeatNote
        {
            id = nextNoteId++,
            laneX = laneX,
            z = 38f,
            type = type,
            cutDir = dir,
            sliced = false,
            go = go,
            arrowGo = arrow
        });
    }

    private Material wallMat;
    private void SpawnWall(float centreX)
    {
        wallMat ??= FlatMat(new Color(1f, 0.15f, 0.2f, 0.55f));
        var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
        go.transform.position = new Vector3(centreX, 1.2f, 38f);
        go.transform.localScale = new Vector3(1.9f, 2.2f, 0.4f);
        go.GetComponent<Renderer>().material = wallMat;
        notes.Add(new BeatNote { id = nextNoteId++, laneX = centreX, z = 38f, type = 4, cutDir = 0, sliced = false, go = go });
    }

    // an arrow note counts only when the saber that cuts it moves in the arrow's direction
    static readonly Vector2[] Dirs = { Vector2.zero, Vector2.down, Vector2.up, Vector2.left, Vector2.right };
    bool RightWay(BeatNote n, Vector3 vel) => n.cutDir == 0 || (vel.magnitude > 2.5f && Vector2.Dot(new Vector2(vel.x, vel.y).normalized, Dirs[n.cutDir]) > 0.5f);

    private void UpdateNotes(float dt)
    {
        var trk = stages[currentStageIndex];
        float speed = trk.scrollSpeed;

        for (int i = notes.Count - 1; i >= 0; i--)
        {
            var n = notes[i];
            n.z -= speed * dt;

            if (n.go != null)
            {
                n.go.transform.position = new Vector3(n.laneX, 1.15f, n.z);
            }

            // walls: a saber inside the wall as it passes costs health
            if (n.type == 4)
            {
                if (!n.sliced && n.z < 0.2f && n.z > -2.0f)
                {
                    bool inL = Mathf.Abs(saberLeftPos.x - n.laneX) < 0.95f, inR = Mathf.Abs(saberRightPos.x - n.laneX) < 0.95f;
                    if (inL || inR)
                    {
                        n.sliced = true; combo = 0; multiplier = 1; camShake = 0.5f;
                        health = Mathf.Max(0f, health - 15f);
                        ShowJudgment(U("WALL!"), Color.red);
                        flashT = 1f; flashCol = new Color(1f, 0.15f, 0.2f);
                        PlaySound(bombClip, 0.6f);
                        if (health <= 0f) state = GameState.GameOver;
                    }
                }
                if (n.z < -3.0f) { if (n.go != null) Destroy(n.go); notes.RemoveAt(i); }
                else notes[i] = n;
                continue;
            }
            // Saber Slice Check in Strike Zone (Z between -1.8 and -0.2)
            if (!n.sliced && n.z < 0.2f && n.z > -2.0f)
            {
                // Check Left Saber
                if ((n.type == 0 || n.type == 2) && Vector3.Distance(new Vector3(n.laneX, 1.15f, n.z), saberLeftPos) < 1.15f && RightWay(n, saberLeftVel))
                {
                    SliceNote(i, saberLeftPos);
                    continue;
                }
                // Check Right Saber
                else if ((n.type == 1 || n.type == 2) && Vector3.Distance(new Vector3(n.laneX, 1.15f, n.z), saberRightPos) < 1.15f && RightWay(n, saberRightVel))
                {
                    SliceNote(i, saberRightPos);
                    continue;
                }
                // Bomb cut (hazard)
                else if (n.type == 3 && (Vector3.Distance(new Vector3(n.laneX, 1.15f, n.z), saberLeftPos) < 1.0f || Vector3.Distance(new Vector3(n.laneX, 1.15f, n.z), saberRightPos) < 1.0f))
                {
                    SliceBomb(i);
                    continue;
                }
            }

            // Note missed past the player
            if (!n.sliced && n.z < -3.0f)
            {
                if (n.type < 3) // Missed normal note
                {
                    missCount++;
                    combo = 0;
                    multiplier = 1;
                    health = Mathf.Max(0f, health - 12f);
                    ShowJudgment(U("MISS"), Color.red);
                    PlaySound(missClip, 0.7f);
                    camShake = Mathf.Max(camShake, 0.18f);
                    flashT = 1f; flashCol = new Color(1f, 0.15f, 0.2f);
                    if (health <= 0f)
                    {
                        state = GameState.GameOver;
                    }
                }

                if (n.go != null) Destroy(n.go);
                notes.RemoveAt(i);
            }
            else
            {
                notes[i] = n;
            }
        }
    }

    private void SliceNote(int index, Vector3 cutPos)
    {
        var n = notes[index];
        n.sliced = true;
        notesHit++;

        float zAccuracy = Mathf.Abs(n.z - (-1.0f));
        int pts = 350;

        if (zAccuracy < 0.35f)
        {
            pts = 1000;
            perfectCount++;
            ShowJudgment(U("PERFECT"), new Color(1f, 0.9f, 0.35f));
            PlaySound(perfectClip, 0.7f);
            perfectRing = 1f;
            camShake = Mathf.Max(camShake, 0.1f);
        }
        else if (zAccuracy < 0.75f)
        {
            pts = 650;
            greatCount++;
            ShowJudgment(U("GREAT"), new Color(0.45f, 1f, 0.6f));
            PlaySound(sliceClip, 0.6f);
            camShake = Mathf.Max(camShake, 0.05f);
        }
        else
        {
            pts = 350;
            goodCount++;
            ShowJudgment(U("GOOD"), Color.yellow);
            PlaySound(sliceClip, 0.5f);
        }

        combo++;
        comboPop = 1f;
        if (combo % 25 == 0) { PlaySound(comboClip, 0.8f); flashT = 0.6f; flashCol = new Color(0.4f, 0.9f, 1f); }
        if (combo > maxCombo) maxCombo = combo;
        multiplier = 1 + (combo / 10);
        if (multiplier > 8) multiplier = 8;

        // Fever activation
        if (n.type == 2 || (combo >= 20 && !isFever))
        {
            isFever = true;
            feverTimer = 8.0f;
            multiplier *= 2;
            PlaySound(feverClip, 0.9f);
            flashT = 0.8f; flashCol = new Color(1f, 0.8f, 0.2f);
        }

        score += pts * multiplier;
        if (score > bestScore)
        {
            bestScore = score;
            PlayerPrefs.SetInt("BeatSlice_BestScore", bestScore);
        }

        health = Mathf.Min(100f, health + 4f);

        // Spawn 2 tumbling halved slices
        SpawnHalves(n.go.transform.position, n.type);

        // Spark explosion in the note's colour; PERFECT adds a white burst
        Color nc = n.type == 0 ? new Color(0.35f, 0.95f, 1f) : n.type == 1 ? new Color(1f, 0.4f, 0.8f) : new Color(1f, 0.85f, 0.3f);
        Vector3 at = n.go != null ? n.go.transform.position : cutPos;
        sparkParticles.transform.position = at;
        sparkParticles.Emit(18);
        bursts.Emit(at, nc, 26, 6f, 0.28f, 0.5f, new Vector3(0f, 1.5f, -2f));
        if (zAccuracy < 0.35f) bursts.Emit(at, Color.white, 16, 9f, 0.2f, 0.35f);

        if (n.go != null) Destroy(n.go);
        notes.RemoveAt(index);
    }

    private void SliceBomb(int index)
    {
        var n = notes[index];
        n.sliced = true;

        camShake = 0.8f;
        PlaySound(bombClip, 0.9f);
        ShowJudgment(U("BOMB HIT!"), Color.red);
        flashT = 1.2f; flashCol = new Color(1f, 0.35f, 0.1f);

        combo = 0;
        multiplier = 1;
        health = Mathf.Max(0f, health - 25f);

        sparkParticles.transform.position = n.go.transform.position;
        sparkParticles.Emit(40);
        bursts.Emit(n.go.transform.position, new Color(1f, 0.45f, 0.15f), 40, 8f, 0.4f, 0.7f);

        if (n.go != null) Destroy(n.go);
        notes.RemoveAt(index);

        if (health <= 0f)
        {
            state = GameState.GameOver;
        }
    }

    private void SpawnHalves(Vector3 center, int type)
    {
        for (int i = 0; i < 2; i++)
        {
            var h = GameObject.CreatePrimitive(PrimitiveType.Cube);
            h.transform.position = center + new Vector3((i == 0 ? -0.22f : 0.22f), 0, 0);
            h.transform.localScale = new Vector3(0.4f, 0.85f, 0.85f);
            var m = new Material(type == 0 ? cyanMat : (type == 1 ? magentaMat : goldMat));
            h.GetComponent<Renderer>().material = m;

            Vector3 vel = new Vector3((i == 0 ? -4.5f : 4.5f), UnityEngine.Random.Range(2f, 5f), -8f);
            Vector3 rotVel = new Vector3(UnityEngine.Random.Range(-300f, 300f), UnityEngine.Random.Range(-300f, 300f), UnityEngine.Random.Range(-300f, 300f));

            slicedHalves.Add(new SlicedHalf { pos = h.transform.position, vel = vel, rotVel = rotVel, life = 0.7f, go = h });
        }
    }

    private void UpdateSlicedHalves(float dt)
    {
        for (int i = slicedHalves.Count - 1; i >= 0; i--)
        {
            var h = slicedHalves[i];
            h.life -= dt;
            h.vel += new Vector3(0, -18f * dt, 0); // Gravity
            h.pos += h.vel * dt;

            if (h.go != null)
            {
                h.go.transform.position = h.pos;
                h.go.transform.Rotate(h.rotVel * dt);
            }

            if (h.life <= 0f)
            {
                if (h.go != null) Destroy(h.go);
                slicedHalves.RemoveAt(i);
            }
            else
            {
                slicedHalves[i] = h;
            }
        }
    }

    private void ShowJudgment(string text, Color col)
    {
        lastJudgment = text;
        lastJudgmentColor = col;
        judgmentAlpha = 1.0f;
        judgePop = 1f;
    }

    private void CheckStageProgression()
    {
        if (isEndless) return;

        var trk = stages[currentStageIndex];
        // the track ends once every note has been dealt and has passed; 80 % of the notes clears it
        // (a single miss used to leave the track running forever, short of its note count)
        bool pending = false;
        foreach (var n in notes) if (!n.sliced && n.type < 3) pending = true;
        bool done = notesTotal >= trk.targetNotes && !pending;
        if (done && notesHit < Mathf.CeilToInt(trk.targetNotes * 0.8f)) { state = GameState.GameOver; return; }
        if (notesHit >= trk.targetNotes || done)
        {
            if (tutT >= 0f) EndTutorial();
            PlaySound(fanfareClip, 0.9f);
            int hitPct = Mathf.RoundToInt(100f * notesHit / Mathf.Max(1, notesHit + missCount));
            starsWon = health >= 70f && hitPct >= 90 ? 3 : health >= 40f ? 2 : 1;
            OiyoArcade.Record(Slug, currentStageIndex, starsWon, score, stages.Length);
            if (currentStageIndex >= stages.Length - 1)
            {
                state = GameState.AllCleared;
            }
            else
            {
                state = GameState.StageClear;
            }
        }
    }

    private void UpdateVisuals()
    {
        // Fever pulse colors
        if (isFever)
        {
            float hue = Mathf.PingPong(Time.time * 2f, 1f);
            Color feverCol = Color.HSVToRGB(hue, 0.8f, 1f);
            pillarMat.color = feverCol;
        }
    }

    private void PlaySound(AudioClip clip, float vol = 1.0f)
    {
        if (clip != null) audioSource.PlayOneShot(clip, vol);
    }

    private void GenerateAudioClips()
    {
        sliceClip = CreateSynthClip("slice", 0.12f, (t) => Mathf.Sin((900f - t * 4500f) * Mathf.PI * 2f * t));
        perfectClip = CreateSynthClip("perfect", 0.18f, (t) => Mathf.Sin(1760f * Mathf.PI * 2f * t) * 0.7f + Mathf.Sin(880f * Mathf.PI * 2f * t) * 0.3f);
        bombClip = CreateSynthClip("bomb", 0.45f, (t) => (UnityEngine.Random.value - 0.5f) * Mathf.Exp(-t * 4.0f));
        feverClip = CreateSynthClip("fever", 0.55f, (t) => Mathf.Sin((523.25f + t * 659.25f) * Mathf.PI * 2f * t));
        fanfareClip = CreateSynthClip("fanfare", 0.8f, (t) => Mathf.Sin((440f + t * 440f) * Mathf.PI * 2f * t) * 0.6f);
        missClip = CreateSynthClip("miss", 0.28f, (t) => (Mathf.Sin((180f - t * 300f) * Mathf.PI * 2f * t) * 0.7f + (UnityEngine.Random.value - 0.5f) * 0.3f) * Mathf.Exp(-t * 9f));
        comboClip = CreateSynthClip("combo", 0.42f, (t) => Mathf.Sin((t < 0.14f ? 659.25f : t < 0.28f ? 783.99f : 1046.5f) * Mathf.PI * 2f * t) * 0.6f * Mathf.Exp(-(t % 0.14f) * 10f));
        clickClip = CreateSynthClip("click", 0.06f, (t) => Mathf.Sin(1200f * Mathf.PI * 2f * t) * Mathf.Exp(-t * 60f) * 0.6f);
    }

    private AudioClip CreateSynthClip(string name, float duration, Func<float, float> waveFunc)
    {
        int sampleRate = 22050;
        int sampleCount = (int)(duration * sampleRate);
        var clip = AudioClip.Create(name, sampleCount, 1, sampleRate, false);
        float[] data = new float[sampleCount];
        for (int i = 0; i < sampleCount; i++)
        {
            float t = (float)i / sampleRate;
            data[i] = Mathf.Clamp(waveFunc(t), -1f, 1f);
        }
        clip.SetData(data, 0);
        return clip;
    }

    const string Slug = "beat-slice";
    int starsWon;
    bool testLog;
    static readonly Color Accent = new Color(0.12f, 0.62f, 0.9f, 0.97f);
    static readonly Color Dark = new Color(0.04f, 0.03f, 0.12f, 0.9f);

    string TrackTitle(int i) => F("Track {0}", i + 1) + " · " + U(TrackNames[i]);

    static readonly Color Pink = new Color(0.92f, 0.25f, 0.62f, 0.97f);

    bool IconButton(Rect r, Texture2D icon, Color bg)
    {
        bool hit = OiyoArcade.Button(r, "", bg, 16);
        if (icon != null) GUI.DrawTexture(new Rect(r.x + r.width * 0.2f, r.y + r.height * 0.2f, r.width * 0.6f, r.height * 0.6f), icon, ScaleMode.ScaleToFit);
        if (hit) PlaySound(clickClip, 0.5f);
        return hit;
    }

    bool Btn(Rect r, string label, Color bg, int size)
    {
        bool hit = OiyoArcade.Button(r, label, bg, size);
        if (hit) PlaySound(clickClip, 0.5f);
        return hit;
    }

    // Dark bands top and bottom so the title and HUD read over any track colour.
    void Shade(float w, float h, float top, float bottom)
    {
        const int steps = 12;
        for (int i = 0; i < steps; i++)
        {
            float a = 0.5f * (1f - i / (float)steps);
            if (top > 0f) OiyoArcade.Fill(new Rect(0f, top * i / steps, w, top / steps + 1f), new Color(0.01f, 0.01f, 0.05f, a));
            if (bottom > 0f) OiyoArcade.Fill(new Rect(0f, h - bottom * (i + 1) / steps, w, bottom / steps + 1f), new Color(0.01f, 0.01f, 0.05f, a));
        }
    }

    void OnGUI()
    {
        OiyoArcade.Begin();
        float w = OiyoArcade.W, h = OiyoArcade.H;
        var trk = stages[currentStageIndex];
        var mech = Chapter(currentStageIndex);
        if (flashT > 0f) OiyoArcade.Fill(new Rect(0f, 0f, w, h), new Color(flashCol.r, flashCol.g, flashCol.b, 0.22f * Mathf.Min(1f, flashT)));
        if (showSettings) { SettingsPanel(w, h); return; }
        if (showStageSelect)
        {
            int pick = OiyoScreens.Stages(w, h, Dark, Accent, Slug, stages.Length, U("Choose a track"), U("Back"), U("Track"));
            if (pick == -2) { PlaySound(clickClip, 0.5f); showStageSelect = false; }
            else if (pick >= 0) { ResetToStage(pick); StartPlay(); }
            return;
        }
        if (state == GameState.Ready) { TitleScreen(w, h, trk, mech); return; }

        // ---- HUD ----
        Shade(w, h, 96f, 0f);
        float bw = 48f, right = w - 10f;
        if (IconButton(new Rect(right - bw, 10f, bw, bw), icPause, OiyoScreens.Slate) && state == GameState.Playing) SetPaused(true);
        if (IconButton(new Rect(right - bw * 2f - 8f, 10f, bw, bw), muted ? icMute : icSound, OiyoScreens.Slate)) { muted = !muted; SaveVolumes(); }
        float tw = right - bw * 2f - 28f;
        OiyoArcade.Shadowed(new Rect(14f, 10f, tw, 24f), TrackTitle(currentStageIndex), 16, new Color(0.7f, 0.95f, 1f));
        OiyoArcade.Shadowed(new Rect(14f, 34f, tw, 26f), $"{U("Score")} <b>{score:N0}</b>   <size=15>{F("Notes {0}/{1}", notesHit, trk.targetNotes)}</size>", 18, Color.white);
        OiyoArcade.Bar(new Rect(14f, 66f, w - 28f, 7f), health / 100f, new Color(1f, 1f, 1f, 0.15f), health > 30f ? new Color(0.3f, 0.95f, 1f) : new Color(1f, 0.35f, 0.35f));
        // arrows over arrow notes
        foreach (var n in notes)
        {
            if (n.cutDir == 0 || n.sliced || n.z < -1.5f || n.z > 30f || n.go == null) continue;
            var sp = mainCam.WorldToScreenPoint(n.go.transform.position);
            if (sp.z <= 0f) continue;
            var g = OiyoArcade.ToGui(new Vector2(sp.x, sp.y));
            string a = n.cutDir == 1 ? "↓" : n.cutDir == 2 ? "↑" : n.cutDir == 3 ? "←" : "→";
            int size = Mathf.RoundToInt(Mathf.Clamp(260f / Mathf.Max(2f, n.z + 4f), 14f, 40f));
            OiyoArcade.Shadowed(new Rect(g.x - 30f, g.y - 30f, 60f, 60f), $"<b>{a}</b>", size, Color.white, TextAnchor.MiddleCenter);
        }
        if (judgmentAlpha > 0f)
        {
            int js = Mathf.RoundToInt(30f + 14f * judgePop);
            OiyoArcade.Shadowed(new Rect(0f, h * 0.42f, w, 56f), "<b>" + lastJudgment + "</b>", js, new Color(lastJudgmentColor.r, lastJudgmentColor.g, lastJudgmentColor.b, judgmentAlpha), TextAnchor.MiddleCenter);
        }
        if (state == GameState.Playing && combo >= 2)
        {
            int cs = Mathf.RoundToInt(34f + 12f * comboPop);
            string cl = isFever ? $"<color=#ffd54a>{F("Fever x{0}", multiplier)}</color>" : F("x{0} multiplier", multiplier);
            OiyoArcade.Shadowed(new Rect(0f, 84f, w, 46f), $"<b>{combo}</b>", cs, isFever ? new Color(1f, 0.84f, 0.3f) : Color.white, TextAnchor.MiddleCenter);
            OiyoArcade.Shadowed(new Rect(0f, 128f, w, 22f), U("COMBO") + "  ·  " + cl, 15, new Color(0.75f, 0.95f, 1f), TextAnchor.MiddleCenter);
        }
        if (state == GameState.Playing && tutT >= 0f && !paused) TutorialCard(w, h);
        if (paused) { PauseCard(w, h); return; }
        if (state == GameState.StageClear || state == GameState.AllCleared || state == GameState.GameOver)
        {
            bool won = state != GameState.GameOver;
            int hitPct = Mathf.RoundToInt(100f * notesHit / Mathf.Max(1, notesHit + missCount));
            string detail = won ? $"<size=30>{OiyoArcade.StarString(starsWon)}</size>" : health <= 0f ? U("Out of health") : U("Hit 80% of the notes to clear");
            string body = $"{U("Score")} <b>{score:N0}</b>\n<size=15>{F("Hit rate {0}%", hitPct)} · {F("Max combo {0}", maxCombo)}</size>";
            if (won && currentStageIndex + 1 < stages.Length && Chapter(currentStageIndex + 1) != mech)
                body += $"\n<size=15><color=#ffd54a>{F("Next: {0}", U(MechName(Chapter(currentStageIndex + 1))))}</color></size>";
            int r = OiyoScreens.Result(w, h, Dark, Accent, won, true, won ? U("Track clear!") : U("Try again"), detail, body,
                state == GameState.StageClear ? U("Next track") : null, state == GameState.AllCleared ? U("You cleared all 30 tracks!") : null, U("Retry"), U("Track list"));
            if (r != 0) PlaySound(clickClip, 0.5f);
            if (r == 1) { ResetToStage(currentStageIndex + 1); StartPlay(); }
            else if (r == 2) { ResetToStage(currentStageIndex); StartPlay(); }
            else if (r == 3) { ResetToStage(currentStageIndex); PlayMusic(0.45f, 0f); showStageSelect = true; }
        }
    }

    void TitleScreen(float w, float h, TrackData trk, Mech mech)
    {
        Shade(w, h, h * 0.45f, h * 0.4f);
        float logoW = Mathf.Min(w - 32f, 540f, (h - 270f) * 2.5f);
        float logoH = logoTex != null ? logoW * logoTex.height / logoTex.width : 0f;
        float block = logoH + 258f;
        float y = Mathf.Max(8f, (h - block) * 0.5f);
        if (logoTex != null)
        {
            float bob = Mathf.Sin(Time.time * 2f) * 4f;
            GUI.DrawTexture(new Rect(w * 0.5f - logoW * 0.5f, y + bob, logoW, logoH), logoTex, ScaleMode.ScaleToFit);
        }
        else OiyoArcade.Shadowed(new Rect(0f, y, w, 60f), "<b>" + U("Beat Slice 3D") + "</b>", 40, new Color(0.7f, 0.95f, 1f), TextAnchor.MiddleCenter);
        y += Mathf.Max(logoH, 60f) + 4f;
        float cw = Mathf.Min(420f, w - 32f), x = w * 0.5f - cw * 0.5f;
        OiyoArcade.Shadowed(new Rect(x, y, cw, 24f), U("Slice the beat with two neon sabers."), 16, Color.white, TextAnchor.MiddleCenter, false);
        y += 26f;
        OiyoArcade.Shadowed(new Rect(x, y, cw, 22f), TrackTitle(currentStageIndex) + $" · {trk.bpm:0} BPM", 15, OiyoScreens.Gold, TextAnchor.MiddleCenter);
        y += 22f;
        OiyoArcade.Shadowed(new Rect(x, y, cw, 40f), U(MechName(mech)) + " — " + U(MechRule(mech)), 14, new Color(0.8f, 0.92f, 1f), TextAnchor.UpperCenter, false);
        y += 44f;
        float pulse = 1f + Mathf.Sin(Time.time * 4f) * 0.025f;
        float pw = (cw - 40f) * pulse, ph = 58f * pulse;
        if (Btn(new Rect(w * 0.5f - pw * 0.5f, y + 29f - ph * 0.5f, pw, ph), "<b>▶  " + F("Play track {0}", currentStageIndex + 1) + "</b>", Accent, 22)) StartPlay();
        y += 68f;
        float gw = 48f;
        if (Btn(new Rect(x + 20f, y, cw - 40f - gw - 10f, 48f), U("All 30 tracks") + $"  ★ {OiyoArcade.TotalStars(Slug, stages.Length)}", OiyoScreens.Slate, 17)) showStageSelect = true;
        if (IconButton(new Rect(x + cw - 20f - gw, y, gw, 48f), icGear, OiyoScreens.Slate)) showSettings = true;
        if (bestScore > 0)
            OiyoArcade.Shadowed(new Rect(x, y + 52f, cw, 22f), F("Best score {0}", bestScore.ToString("N0")), 14, new Color(1f, 1f, 1f, 0.75f), TextAnchor.MiddleCenter, false);
    }

    void PauseCard(float w, float h)
    {
        OiyoArcade.Fill(new Rect(0f, 0f, w, h), new Color(0f, 0f, 0.05f, 0.55f));
        float cw = Mathf.Min(340f, w - 24f), ch = 300f;
        var card = new Rect(w * 0.5f - cw * 0.5f, h * 0.5f - ch * 0.5f, cw, ch);
        OiyoArcade.Panel(card, Dark);
        OiyoArcade.Shadowed(new Rect(card.x, card.y + 12f, cw, 36f), "<b>" + U("Paused") + "</b>", 26, Color.white, TextAnchor.MiddleCenter);
        float y = card.y + 58f, bx = card.x + 24f, bw = cw - 48f;
        if (Btn(new Rect(bx, y, bw, 52f), "<b>▶ " + U("Resume") + "</b>", Accent, 19)) SetPaused(false);
        y += 60f;
        if (Btn(new Rect(bx, y, bw, 44f), U("Restart"), OiyoScreens.Slate, 17)) { ResetToStage(currentStageIndex); StartPlay(); return; }
        y += 52f;
        if (Btn(new Rect(bx, y, bw, 44f), U("Settings"), OiyoScreens.Slate, 17)) showSettings = true;
        y += 52f;
        if (Btn(new Rect(bx, y, bw, 44f), U("Main menu"), OiyoScreens.Slate, 17)) { ResetToStage(currentStageIndex); PlayMusic(0.45f, 0f); }
    }

    void SettingsPanel(float w, float h)
    {
        OiyoArcade.Fill(new Rect(0f, 0f, w, h), new Color(0f, 0f, 0.05f, 0.6f));
        float cw = Mathf.Min(380f, w - 24f), ch = 372f;
        var card = new Rect(w * 0.5f - cw * 0.5f, Mathf.Max(6f, h * 0.5f - ch * 0.5f), cw, ch);
        OiyoArcade.Panel(card, Dark);
        OiyoArcade.Shadowed(new Rect(card.x, card.y + 10f, cw, 34f), "<b>" + U("Settings") + "</b>", 24, Color.white, TextAnchor.MiddleCenter);
        float y = card.y + 54f, x = card.x + 18f, iw = cw - 36f;
        bool changed = false;
        VolumeRow(new Rect(x, y, iw, 46f), U("Music"), ref musicVol, ref changed); y += 54f;
        VolumeRow(new Rect(x, y, iw, 46f), U("Effects"), ref sfxVol, ref changed); y += 54f;
        if (Btn(new Rect(x, y, iw, 46f), (muted ? U("Sound: off") : U("Sound: on")), muted ? new Color(0.5f, 0.2f, 0.25f, 0.95f) : OiyoScreens.Slate, 17)) { muted = !muted; changed = true; }
        y += 54f;
        if (Btn(new Rect(x, y, iw, 46f), U("Language") + ":  " + OiyoArcade.Lang.ToUpperInvariant(), OiyoScreens.Slate, 17)) OiyoArcade.NextLang();
        y += 54f;
        bool tutOn = PlayerPrefs.GetInt(PrefTutorial, 0) == 0;
        if (Btn(new Rect(x, y, iw, 46f), tutOn ? U("Tutorial: next time on track 1") : U("Show the tutorial again"), OiyoScreens.Slate, 16))
        { PlayerPrefs.SetInt(PrefTutorial, tutOn ? 1 : 0); PlayerPrefs.Save(); }
        y += 54f;
        if (Btn(new Rect(x + iw * 0.2f, y, iw * 0.6f, 44f), "<b>" + U("Back") + "</b>", Accent, 18)) showSettings = false;
        if (changed) SaveVolumes();
    }

    void VolumeRow(Rect r, string label, ref float vol, ref bool changed)
    {
        OiyoArcade.Text(new Rect(r.x, r.y, r.width * 0.34f, r.height), label, 16, Color.white, TextAnchor.MiddleLeft);
        float bx = r.x + r.width * 0.36f, bwid = r.width * 0.64f, step = 46f;
        if (Btn(new Rect(bx, r.y, step, r.height), "<b>−</b>", OiyoScreens.Slate, 22)) { vol = Mathf.Max(0f, Mathf.Round(vol * 10f - 1f) / 10f); changed = true; }
        if (Btn(new Rect(bx + bwid - step, r.y, step, r.height), "<b>+</b>", OiyoScreens.Slate, 22)) { vol = Mathf.Min(1f, Mathf.Round(vol * 10f + 1f) / 10f); changed = true; }
        var bar = new Rect(bx + step + 8f, r.y + r.height * 0.5f - 5f, bwid - step * 2f - 16f, 10f);
        OiyoArcade.Bar(bar, vol, new Color(1f, 1f, 1f, 0.15f), new Color(0.3f, 0.9f, 1f));
        OiyoArcade.Text(new Rect(bar.x, r.y - 2f, bar.width, 18f), Mathf.RoundToInt(vol * 100f) + "%", 14, new Color(1f, 1f, 1f, 0.8f), TextAnchor.UpperCenter);
    }

    // First play of track 1: three short steps over about ten seconds, skippable.
    void TutorialCard(float w, float h)
    {
        int step = tutT < 3.5f ? 0 : tutT < 7f ? 1 : 2;
        string body = step == 0
            ? (Application.isMobilePlatform ? U("Drag your finger. The left half of the screen moves the cyan saber, the right half the pink one.")
                                            : U("Move the mouse. The left half of the screen moves the cyan saber, the right half the pink one. Keys: A S and K L."))
            : step == 1 ? U("Swing the cyan saber through cyan notes and the pink saber through pink notes.")
            : U("Cut a note as it crosses the glowing line for PERFECT. Missed notes cost health.");
        float cw = Mathf.Min(440f, w - 24f), ch = 132f;
        var r = new Rect(w * 0.5f - cw * 0.5f, h - ch - 14f, cw, ch);
        OiyoArcade.Panel(r, new Color(0.05f, 0.05f, 0.16f, 0.92f));
        OiyoArcade.Text(new Rect(r.x + 14f, r.y + 8f, cw - 120f, 22f), "<b>" + U("How to play") + $"</b>  {step + 1}/3", 15, OiyoScreens.Gold);
        OiyoArcade.Text(new Rect(r.x + 14f, r.y + 32f, cw - 28f, ch - 46f), body, 15, Color.white);
        OiyoArcade.Bar(new Rect(r.x + 14f, r.yMax - 10f, cw - 28f, 4f), Mathf.Clamp01(tutT / 10.5f), new Color(1f, 1f, 1f, 0.12f), OiyoScreens.Gold);
        if (Btn(new Rect(r.xMax - 92f, r.y + 6f, 80f, 30f), U("Skip"), OiyoScreens.Slate, 14)) EndTutorial();
        // point at the saber the step is about
        if (step < 2)
        {
            foreach (var pos in step == 0 ? new[] { saberLeftPos, saberRightPos } : new[] { saberLeftPos })
            {
                var sp = mainCam.WorldToScreenPoint(pos + new Vector3(0f, 0.6f, 0.3f));
                if (sp.z <= 0f) continue;
                var g = OiyoArcade.ToGui(new Vector2(sp.x, sp.y));
                float s = 70f + Mathf.Sin(Time.time * 6f) * 10f;
                GUI.color = pos.x < 0 ? new Color(0.4f, 0.95f, 1f, 0.8f) : new Color(1f, 0.45f, 0.8f, 0.8f);
                GUI.DrawTexture(new Rect(g.x - s * 0.5f, g.y - s * 0.5f, s, s), OiyoArcade.GlowTexture());
                GUI.color = Color.white;
            }
        }
    }

    private string GetText(string ko, string en, string ja, string es)
    {
        switch (lang)
        {
            case BeatLanguage.KO: return ko;
            case BeatLanguage.EN: return OiyoI18n.En(en);
            case BeatLanguage.JA: return ja;
            case BeatLanguage.ES: return es;
            default: return en;
        }
    }

    private string GetTrackName(TrackData t)
    {
        switch (lang)
        {
            case BeatLanguage.KO: return t.nameKo;
            case BeatLanguage.EN: return OiyoI18n.En(t.nameEn);
            case BeatLanguage.JA: return t.nameJa;
            case BeatLanguage.ES: return t.nameEs;
            default: return t.nameEn;
        }
    }

    private string GetTrackDesc(TrackData t)
    {
        switch (lang)
        {
            case BeatLanguage.KO: return t.descKo;
            case BeatLanguage.EN: return OiyoI18n.En(t.descEn);
            case BeatLanguage.JA: return t.descJa;
            case BeatLanguage.ES: return t.descEs;
            default: return t.descEn;
        }
    }
}
