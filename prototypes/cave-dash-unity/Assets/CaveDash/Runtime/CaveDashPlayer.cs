using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public enum CaveLanguage { KO, EN, JA, ES }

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

public class CaveDashPlayer : MonoBehaviour
{
    public enum GameState { Ready, Playing, StageClear, GameOver, AllCleared }

    [System.Serializable]
    public class StageData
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
        public float targetDistance;
        public float baseSpeed;
        public float caveGap;
        public float waveAmp;
        public float waveFreq;
        public bool hasWind;
        public bool hasGravityFlip;
        public bool hasMovingLasers;
        public bool hasFallingDebris;
        public bool isBoss;
        /** 0 = hand-made stages 1-12; 1 ice (slow thrust response), 2 dark (headlight only), 3 collapse (the gap closes as you fly). */
        public int chapter;
        public Color ambientColor;
        public Color caveColor;
        public Color crystalColor;
    }

    public struct CaveSegment
    {
        public float x;
        public float topY;
        public float bottomY;
        public float centerY;
    }

    public struct CavePickup
    {
        public Vector3 pos;
        public int type; // 0: Coin, 1: Energy/Boost, 2: Shield, 3: Hazard Spike
        public bool collected;
        public GameObject go;
    }

    public struct LaserBarrier
    {
        public float x;
        public float minY;
        public float maxY;
        public float currentY;
        public float speed;
        public float height;
        public GameObject go;
    }

    public struct DebrisPillar
    {
        public float x;
        public float y;
        public bool falling;
        public float fallSpeed;
        public GameObject go;
    }

    // Audio clips
    private AudioSource audioSource;
    private AudioClip thrustClip;
    private AudioClip coinClip;
    private AudioClip shieldClip;
    private AudioClip warningClip;
    private AudioClip crashClip;
    private AudioClip clearClip;
    private AudioClip gravityClip;

    // Game state
    private GameState state = GameState.Ready;
    private CaveLanguage lang = CaveLanguage.KO;

    // Page language beyond the game's own four (scripts/unity/oiyo-i18n).
    string LangCode() => lang == CaveLanguage.EN ? OiyoI18n.ForEnglish : lang.ToString().ToLowerInvariant();
    string U(string en) => OiyoI18n.Ui(en, LangCode());
    string F(string en, params object[] args) => string.Format(U(en), args);
    private int currentStageIndex = 0;
    private bool isEndless = false;
    private bool showStageSelect = false;
    private Vector2 stageSelectScroll;

    // Ship mechanics
    private GameObject shipRoot;
    private GameObject shipHull;
    private GameObject shieldBubble;
    private Light shipHeadlight;
    private Vector3 shipPos;
    private float velocityY = 0f;
    private float shipDistance = 0f;
    private int coinsCollected = 0;
    private int score = 0;
    private int bestScore = 0;
    private int shields = 1;
    private float energy = 100f;
    private bool isThrusting = false;
    private bool gravityInverted = false;
    private float gravityFlipTimer = 0f;
    private float invulnerableTimer = 0f;
    private float stageStartDistance = 0f;

    // Boss Mechanics (Stage 10)
    private GameObject bossWyrmRoot;
    private float bossX = -15f;
    private float bossY = 0f;
    private float bossTargetY = 0f;
    private float bossChargeTimer = 0f;

    // Cavern geometry
    private List<CaveSegment> caveSegments = new List<CaveSegment>();
    private List<GameObject> caveBlockPool = new List<GameObject>();
    private List<CavePickup> pickups = new List<CavePickup>();
    private List<LaserBarrier> lasers = new List<LaserBarrier>();
    private List<DebrisPillar> debris = new List<DebrisPillar>();
    private List<ParticleSystem> particlePool = new List<ParticleSystem>();

    // Visual juice
    private Camera mainCam;
    private float camShake = 0f;
    private float targetFov = 58f;
    private Material shipMat;
    private Material caveMat;
    private Material crystalMat;
    private Material shieldMat;
    private Material laserMat;
    private Material bossMat;

    // Particle exhaust
    private ParticleSystem thrustParticles;
    private ParticleSystem sparkParticles;

    // 12 hand-made stages; 13-30 are appended by AddAdvancedStages()
    private StageData[] stages = new StageData[]
    {
        new StageData {
            id = 1,
            nameKo = "메아리 동굴 입구", nameEn = "Echo Cavern Entrance", nameJa = "残響の洞窟 入口", nameEs = "Entrada Caverna Eco",
            descKo = "완만한 곡선과 넓은 통로에서 기본 비행을 익히세요.",
            descEn = "Master basic flight through gentle curves and wide passages.",
            descJa = "緩やかな曲線と広い通路で基本飛行を習得しましょう。",
            descEs = "Domina el vuelo básico en pasajes amplios y curvas suaves.",
            targetDistance = 400f, baseSpeed = 13.5f, caveGap = 7.5f, waveAmp = 1.2f, waveFreq = 0.04f,
            ambientColor = new Color(0.1f, 0.2f, 0.35f), caveColor = new Color(0.2f, 0.3f, 0.45f), crystalColor = new Color(0.2f, 0.8f, 1f)
        },
        new StageData {
            id = 2,
            nameKo = "종유석 미로", nameEn = "Stalactite Maze", nameJa = "鍾乳石の迷宮", nameEs = "Laberinto de Estalactitas",
            descKo = "날카롭게 솟아오른 종유석과 석순을 피해 코인을 모으세요.",
            descEn = "Dodge sharp stalactites and stalagmites while collecting coins.",
            descJa = "鋭い鍾乳石と石筍を回避しながらコインを集めましょう。",
            descEs = "Esquiva estalactitas afiladas y estalagmitas mientras recoges monedas.",
            targetDistance = 550f, baseSpeed = 15.0f, caveGap = 6.6f, waveAmp = 1.8f, waveFreq = 0.05f,
            ambientColor = new Color(0.15f, 0.18f, 0.3f), caveColor = new Color(0.35f, 0.32f, 0.45f), crystalColor = new Color(0.3f, 1f, 0.6f)
        },
        new StageData {
            id = 3,
            nameKo = "발광 균류 동굴", nameEn = "Bioluminescent Grotto", nameJa = "発光キノコの洞穴", nameEs = "Gruta Bioluminiscente",
            descKo = "신비로운 네온 버섯과 크리스탈이 어둠을 밝힙니다.",
            descEn = "Mystic neon mushrooms and glowing crystals light the dark abyss.",
            descJa = "神秘的なネオンキノコと結晶が闇を照らします。",
            descEs = "Hongos de neón y cristales brillantes iluminan el abismo oscuro.",
            targetDistance = 720f, baseSpeed = 16.5f, caveGap = 6.2f, waveAmp = 2.0f, waveFreq = 0.055f,
            ambientColor = new Color(0.12f, 0.28f, 0.25f), caveColor = new Color(0.2f, 0.45f, 0.4f), crystalColor = new Color(0.2f, 1f, 0.8f)
        },
        new StageData {
            id = 4,
            nameKo = "마그마 분출구", nameEn = "Magma Vent Rapids", nameJa = "マグマ噴出の急流", nameEs = "Rápidos de Magma",
            descKo = "뜨거운 화염 기둥과 상승 열기류를 조심하세요!",
            descEn = "Watch out for blazing thermal plumes and rising volcanic updrafts!",
            descJa = "熱い火炎柱と上昇気流に注意してください！",
            descEs = "¡Cuidado con las columnas de fuego y las corrientes térmicas!",
            targetDistance = 900f, baseSpeed = 17.5f, caveGap = 5.8f, waveAmp = 2.2f, waveFreq = 0.06f,
            ambientColor = new Color(0.35f, 0.12f, 0.1f), caveColor = new Color(0.5f, 0.2f, 0.15f), crystalColor = new Color(1f, 0.5f, 0.1f)
        },
        new StageData {
            id = 5,
            nameKo = "크리스탈 협곡", nameEn = "Crystal Crevasse", nameJa = "水晶の狭隘峡谷", nameEs = "Grieta de Cristal",
            descKo = "극도로 좁은 석영 틈새를 면도날처럼 날카롭게 통과하세요.",
            descEn = "Thread razor-thin passages between sparkling quartz needles.",
            descJa = "極めて狭い水晶の隙間をミリ単位で通り抜けましょう。",
            descEs = "Cruza pasajes ultrafinos entre brillantes agujas de cuarzo.",
            targetDistance = 1100f, baseSpeed = 18.5f, caveGap = 5.3f, waveAmp = 2.4f, waveFreq = 0.065f,
            ambientColor = new Color(0.25f, 0.1f, 0.35f), caveColor = new Color(0.4f, 0.2f, 0.55f), crystalColor = new Color(0.9f, 0.4f, 1f)
        },
        new StageData {
            id = 6,
            nameKo = "강풍 터널", nameEn = "Turbulent Wind Tunnel", nameJa = "強風乱流トンネル", nameEs = "Túnel de Viento Turbulento",
            descKo = "불규칙한 돌풍 기류가 비행선의 고도를 뒤흔듭니다.",
            descEn = "Erratic subterranean gale currents push and buffet your ship.",
            descJa = "不規則な突風気流が機体の高度を大きく揺さぶります。",
            descEs = "Corrientes de viento subterráneas azotan tu nave.",
            targetDistance = 1300f, baseSpeed = 19.5f, caveGap = 5.5f, waveAmp = 2.6f, waveFreq = 0.07f, hasWind = true,
            ambientColor = new Color(0.1f, 0.3f, 0.35f), caveColor = new Color(0.2f, 0.4f, 0.45f), crystalColor = new Color(0.4f, 1f, 0.9f)
        },
        new StageData {
            id = 7,
            nameKo = "중력 역전 지대", nameEn = "Gravity Well Anomaly", nameJa = "重力反転の異常地帯", nameEs = "Anomalía de Gravedad",
            descKo = "경고: 중력이 주기적으로 천장 방향으로 반전됩니다!",
            descEn = "Warning: Periodic gravitational anomalies invert gravity to the ceiling!",
            descJa = "警告：重力が周期的に天井方向へ反転します！",
            descEs = "¡Advertencia: La gravedad se invierte periódicamente hacia el techo!",
            targetDistance = 1550f, baseSpeed = 20.5f, caveGap = 5.2f, waveAmp = 2.8f, waveFreq = 0.075f, hasGravityFlip = true,
            ambientColor = new Color(0.3f, 0.05f, 0.35f), caveColor = new Color(0.45f, 0.1f, 0.5f), crystalColor = new Color(1f, 0.2f, 0.8f)
        },
        new StageData {
            id = 8,
            nameKo = "보호막과 레이저 요새", nameEn = "Laser Barrier Fortress", nameJa = "レーザー防壁の要塞", nameEs = "Fortaleza de Barreras Láser",
            descKo = "상하로 순찰하는 레이저 트랩을 타이밍 맞춰 돌파하세요.",
            descEn = "Time your thrust perfectly through oscillating vertical laser grids.",
            descJa = "上下に巡回するレーザートラップをタイミング良く突破しましょう。",
            descEs = "Atraviesa barreras láser oscilantes con precisión milimétrica.",
            targetDistance = 1800f, baseSpeed = 21.5f, caveGap = 5.4f, waveAmp = 3.0f, waveFreq = 0.08f, hasMovingLasers = true,
            ambientColor = new Color(0.08f, 0.18f, 0.4f), caveColor = new Color(0.2f, 0.3f, 0.6f), crystalColor = new Color(0.2f, 0.6f, 1f)
        },
        new StageData {
            id = 9,
            nameKo = "지하 고대 유적", nameEn = "Subterranean Ruins", nameJa = "古代の地下遺跡", nameEs = "Ruinas Subterráneas",
            descKo = "접근 시 무너져 내리는 고대 석조 기둥 잔해를 피하세요.",
            descEn = "Evade crumbling stone arches that crash down as you approach.",
            descJa = "接近すると崩れ落ちる古代石柱の瓦礫を回避しましょう。",
            descEs = "Evita los arcos de piedra que se derrumban al acercarte.",
            targetDistance = 2100f, baseSpeed = 22.5f, caveGap = 5.0f, waveAmp = 3.2f, waveFreq = 0.085f, hasFallingDebris = true,
            ambientColor = new Color(0.35f, 0.3f, 0.15f), caveColor = new Color(0.55f, 0.45f, 0.25f), crystalColor = new Color(1f, 0.85f, 0.2f)
        },
        new StageData {
            id = 10,
            nameKo = "심연의 거대 지룡 보스전", nameEn = "Boss: Wyrm of the Deep", nameJa = "ボス：深淵の地龍戦", nameEs = "Jefe: Gusano Abisal",
            descKo = "후방에서 맹렬히 추격해오는 고대 거대 지룡의 공격을 피하세요!",
            descEn = "Survive the terrifying assault of the ancient subterranean mechanical Wyrm!",
            descJa = "後方から激しく追撃してくる古代の巨大地龍を振り切りましょう！",
            descEs = "¡Sobrevive al asalto del titánico Gusano Mecánico Abisal!",
            targetDistance = 2450f, baseSpeed = 24.0f, caveGap = 6.2f, waveAmp = 3.4f, waveFreq = 0.09f, isBoss = true,
            ambientColor = new Color(0.45f, 0.08f, 0.08f), caveColor = new Color(0.6f, 0.15f, 0.12f), crystalColor = new Color(1f, 0.2f, 0.2f)
        },
        new StageData {
            id = 11,
            nameKo = "하이퍼 심연 블리츠", nameEn = "Hyper Abyss Blitz", nameJa = "ハイパー深淵ブリッツ", nameEs = "Asalto Hiper Abisal",
            descKo = "시속 100km 초고속으로 휘몰아치는 심연 터널 릴레이!",
            descEn = "Supersonic 100km/h sprint through winding subterranean wormholes!",
            descJa = "時速100km超高速で疾走する深淵トンネルリレー！",
            descEs = "¡Carrera supersónica a más de 100 km/h por túneles sinuosos!",
            targetDistance = 2850f, baseSpeed = 27.0f, caveGap = 4.8f, waveAmp = 3.6f, waveFreq = 0.095f, hasWind = true, hasMovingLasers = true,
            ambientColor = new Color(0.2f, 0.05f, 0.4f), caveColor = new Color(0.4f, 0.1f, 0.65f), crystalColor = new Color(0.9f, 0.3f, 1f)
        },
        new StageData {
            id = 12,
            nameKo = "지구의 중심 피날레", nameEn = "Core of the Earth", nameJa = "地球の中心 フィナーレ", nameEs = "Núcleo Terrestre Final",
            descKo = "지구 중심 핵의 마그마와 중력 이상을 돌파하는 12단계 궁극의 시험!",
            descEn = "The ultimate climax through pulsating magma core and shifting vortexes!",
            descJa = "地球中心核のマグマと重力異常を突破する最終試練！",
            descEs = "¡El desafío supremo a través del núcleo ardiente de la Tierra!",
            targetDistance = 3300f, baseSpeed = 29.0f, caveGap = 4.6f, waveAmp = 3.8f, waveFreq = 0.1f, hasGravityFlip = true, hasFallingDebris = true, hasMovingLasers = true,
            ambientColor = new Color(0.5f, 0.2f, 0.05f), caveColor = new Color(0.7f, 0.3f, 0.1f), crystalColor = new Color(1f, 0.8f, 0.3f)
        }
    };

    void Awake()
    {
        switch (OiyoLang.Pick("ko", "en", "ja", "es")) { case "en": lang = CaveLanguage.EN; break; case "ja": lang = CaveLanguage.JA; break; case "es": lang = CaveLanguage.ES; break; default: lang = CaveLanguage.KO; break; }
        Application.targetFrameRate = 60;
        mainCam = Camera.main;
        if (mainCam == null)
        {
            var camGo = new GameObject("MainCamera");
            mainCam = camGo.AddComponent<Camera>();
            camGo.tag = "MainCamera";
        }
        mainCam.backgroundColor = new Color(0.02f, 0.03f, 0.06f);
        mainCam.clearFlags = CameraClearFlags.SolidColor;
        mainCam.fieldOfView = 58f;

        audioSource = gameObject.AddComponent<AudioSource>();
        audioSource.playOnAwake = false;

        GenerateAudioClips();
        CreateMaterials();
        CreateShip();
        CreateBossWyrm();
        CreateParticleSystems();
        InitCavePool();

        bestScore = PlayerPrefs.GetInt("CaveDash_BestScore", 0);
        AddAdvancedStages();
        ResetToStage(0);
        // ?oiyotest=1 logs the run for the automated play check; &oiyostage=N opens stage N; &oiyoauto=1 flies the
        // careful autopilot, &oiyoauto=2 taps at random
        string url = Application.absoluteURL ?? "";
        testLog = url.Contains("oiyotest=1");
        if (testLog)
        {
            int qi = url.IndexOf("oiyostage=", StringComparison.Ordinal);
            if (qi >= 0)
            {
                int n = 0, k = qi + 10;
                while (k < url.Length && char.IsDigit(url[k])) n = n * 10 + (url[k++] - '0');
                if (n >= 1) ResetToStage(n - 1);
            }
            autoMode = url.Contains("oiyoauto=1") ? 1 : url.Contains("oiyoauto=2") ? 2 : 0;
        }
    }

    private bool testLog;
    private int autoMode;
    private float testT, autoRandT;
    private bool autoRandOn;

    // the careful pilot: aim for the middle of the passage a moment ahead, dodging round a laser in the way
    private bool AutoThrust(float dt)
    {
        if (autoMode == 2)
        {
            autoRandT -= dt;
            if (autoRandT <= 0f) { autoRandT = UnityEngine.Random.Range(0.08f, 0.5f); autoRandOn = UnityEngine.Random.value < 0.5f; }
            return autoRandOn;
        }
        // look-ahead pilot: fly both choices (thrust / coast, then the opposite half-way) for 0.45 s and keep the one
        // whose path stays farthest from walls, lasers and rocks
        float best = float.MinValue; bool bestThrust = false;
        foreach (float switchAt in new[] { 0.06f, 0.15f, 0.3f, 0.45f, 0.6f, 0.85f })
            for (int f = 0; f < 2; f++)
            {
                bool first = f == 0;
                float m = SimMargin(first, switchAt);
                if (m > best) { best = m; bestThrust = first; }
            }
        return bestThrust;
    }

    // the smallest clearance (m) to a wall, laser bar or falling rock along a simulated path
    private float SimMargin(bool thrustFirst, float switchAt)
    {
        var stg = stages[currentStageIndex];
        float y = shipPos.y, vy = velocityY, x = shipPos.x, h = 1f / 60f;
        float grip = stg.chapter == 1 ? 0.55f : 1f;
        float g = (gravityInverted ? 28f : -28f) * grip, th = (gravityInverted ? -58f : 58f) * grip;
        float minMargin = float.MaxValue;
        float flipIn = stg.hasGravityFlip ? FlipEvery - gravityFlipTimer : 99f;
        for (float t = h; t <= 0.85f; t += h)
        {
            if (t >= flipIn && flipIn > -1f) { g = -g; th = -th; flipIn = -99f; }
            bool thr = t < switchAt ? thrustFirst : !thrustFirst;
            vy = Mathf.Clamp(vy + (thr ? th : g) * h, -18f, 18f);
            y += vy * h;
            x += stg.baseSpeed * h;
            var seg = GetSegmentAt(x);
            float margin = Mathf.Min(seg.topY - y, y - seg.bottomY) - 0.38f;
            foreach (var l in lasers)
            {
                if (Mathf.Abs(l.x - x) > 0.7f) continue;
                float half = l.height * 0.5f, lo0 = l.minY + half, hi0 = l.maxY - half, span = Mathf.Max(0.01f, hi0 - lo0);
                float u = Mathf.Repeat((l.currentY - lo0) + l.speed * t, 2f * span);
                if (u > span) u = 2f * span - u;
                margin = Mathf.Min(margin, Mathf.Abs(lo0 + u - y) - half - 0.38f);
            }
            foreach (var d in debris)
            {
                if (Mathf.Abs(d.x - x) > 0.85f) continue;
                float dy = d.falling ? d.y - (d.fallSpeed * t + 15f * t * t) : d.y;
                margin = Mathf.Min(margin, Mathf.Abs(dy - y) - 1.3f);
            }
            // nearer trouble matters more than trouble at the end of the look
            minMargin = Mathf.Min(minMargin, margin + t * 0.5f);
        }
        return minMargin;
    }

    private void TestTick(float dt)
    {
        if (!testLog || (testT -= dt) > 0f) return;
        testT = 0.03f;
        var stg = stages[currentStageIndex];
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{currentStageIndex + 1},\"chapter\":{stg.chapter},\"dist\":{shipDistance:F1},\"target\":{stg.targetDistance:F0},\"y\":{shipPos.y:F2},\"vy\":{velocityY:F1},\"top\":{GetSegmentAt(shipPos.x).topY:F2},\"bot\":{GetSegmentAt(shipPos.x).bottomY:F2},\"inv\":{invulnerableTimer:F2},\"lasers\":{lasers.Count},\"rocks\":{debris.Count},\"shields\":{shields},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---- Painted art (scripts/make_art.py -> Resources/CD/Art) ----
    private static readonly Dictionary<string, Texture2D> artTex = new Dictionary<string, Texture2D>();
    private Material rockTopMat, rockBtmMat, backdropMat, shipArtMat;
    private GameObject backdropGo;

    private static Texture2D ArtTex(string name)
    {
        if (!artTex.TryGetValue(name, out var t))
        {
            t = Resources.Load<Texture2D>("CD/Art/" + name);
            if (t != null) t.wrapMode = TextureWrapMode.Clamp;
            artTex[name] = t;
        }
        return t;
    }

    private GameObject darkVeil;
    // A camera-sized black quad with a soft clear circle ahead of the ship: in the dark chapter you see only what the
    // headlight reaches (clear for about 2.4 m round a point 3.5 m ahead, black by 5 m).
    private void EnsureDarkVeil()
    {
        if (darkVeil != null) return;
        const int S = 128;
        var tex = new Texture2D(S, S, TextureFormat.RGBA32, false) { wrapMode = TextureWrapMode.Clamp, filterMode = FilterMode.Bilinear };
        var px = new Color32[S * S];
        for (int y = 0; y < S; y++)
            for (int x = 0; x < S; x++)
            {
                float dx = (x + 0.5f) / S - 0.5f, dy = (y + 0.5f) / S - 0.5f;
                float r = Mathf.Sqrt(dx * dx + dy * dy) / 0.5f;
                float a = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.2f, 0.42f, r));
                px[y * S + x] = new Color32(2, 2, 6, (byte)(a * 250));
            }
        tex.SetPixels32(px); tex.Apply(false);
        var mat = new Material(Shader.Find("Sprites/Default")) { mainTexture = tex, color = Color.white };
        darkVeil = ArtQuad("DarkVeil", null, mat);
        darkVeil.transform.localScale = new Vector3(24f, 24f, 1f);
        darkVeil.SetActive(false);
    }

    private static Material ArtMat(string tex, bool blended = false)
    {
        var sh = blended ? null : Shader.Find("OIYO/UnlitCutout");
        var m = new Material(sh != null ? sh : Shader.Find("Sprites/Default"));
        m.mainTexture = ArtTex(tex);
        m.color = Color.white;
        return m;
    }

    private static GameObject ArtQuad(string name, Transform parent, Material mat)
    {
        var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
        go.name = name;
        Destroy(go.GetComponent<Collider>());
        if (parent != null) go.transform.SetParent(parent, false);
        go.GetComponent<Renderer>().material = mat;
        return go;
    }

    private static Color CaveTint(Color c)
    {
        return Color.Lerp(Color.white, new Color(Mathf.Min(1f, c.r * 1.9f), Mathf.Min(1f, c.g * 1.9f), Mathf.Min(1f, c.b * 1.9f)), 0.6f);
    }

    private void CreateMaterials()
    {
        rockTopMat = ArtMat("rock_top");
        rockBtmMat = ArtMat("rock_btm");
        backdropMat = ArtMat("backdrop");
        backdropMat.mainTexture.wrapMode = TextureWrapMode.Repeat;
        backdropMat.renderQueue = 1000;
        shipArtMat = ArtMat("ship");

        var shader = Shader.Find("Mobile/Diffuse");
        if (shader == null) shader = Shader.Find("Diffuse");
        if (shader == null) shader = Shader.Find("Standard");

        shipMat = new Material(shader);
        shipMat.color = new Color(0.9f, 0.95f, 1f);

        caveMat = new Material(shader);
        caveMat.color = stages[0].caveColor;

        crystalMat = new Material(shader);
        crystalMat.color = stages[0].crystalColor;

        shieldMat = new Material(shader);
        shieldMat.color = new Color(0.1f, 0.8f, 1f, 0.4f);

        laserMat = new Material(shader);
        laserMat.color = new Color(1f, 0.1f, 0.2f);

        bossMat = new Material(shader);
        bossMat.color = new Color(0.85f, 0.15f, 0.1f);
    }

    private void CreateShip()
    {
        shipRoot = new GameObject("CaveShip");
        shipPos = new Vector3(0f, 0f, 0f);
        shipRoot.transform.position = shipPos;

        // Painted skimmer (side view, nose to +x)
        shipHull = ArtQuad("Skimmer", shipRoot.transform, shipArtMat);
        shipHull.transform.localPosition = new Vector3(0.05f, 0f, 0f);
        shipHull.transform.localScale = new Vector3(2.3f, 1.15f, 1f);

        // Shield Bubble
        shieldBubble = ArtQuad("ShieldBubble", shipRoot.transform, ArtMat("shield", true));
        shieldBubble.transform.localPosition = new Vector3(0f, 0f, -0.05f);
        shieldBubble.transform.localScale = new Vector3(1.75f, 1.75f, 1.75f);
        shieldBubble.SetActive(true);

        // Headlight
        var lightGo = new GameObject("ShipHeadlight");
        lightGo.transform.SetParent(shipRoot.transform);
        lightGo.transform.localPosition = new Vector3(0.5f, 0.1f, 0);
        shipHeadlight = lightGo.AddComponent<Light>();
        shipHeadlight.type = LightType.Spot;
        shipHeadlight.range = 22f;
        shipHeadlight.spotAngle = 65f;
        shipHeadlight.intensity = 2.4f;
        shipHeadlight.color = new Color(0.7f, 0.95f, 1f);
        lightGo.transform.localRotation = Quaternion.Euler(0, 90, 0);

        // Sun Directional Light
        var sunGo = new GameObject("DirectionalLight");
        var sun = sunGo.AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.intensity = 0.55f;
        sun.color = new Color(0.6f, 0.7f, 0.9f);
        sunGo.transform.rotation = Quaternion.Euler(35, 45, 0);
    }

    private void CreateBossWyrm()
    {
        bossWyrmRoot = new GameObject("BossWyrm");
        bossWyrmRoot.SetActive(false);

        // Painted head (facing +x, toward the ship) and plated body rings
        var head = ArtQuad("WyrmHead", bossWyrmRoot.transform, ArtMat("wyrm_head"));
        head.transform.localPosition = new Vector3(0.3f, 0.1f, -0.02f);
        head.transform.localScale = new Vector3(3.2f, 2.66f, 1f);

        var bodyMat = ArtMat("wyrm_body");
        for (int i = 1; i <= 3; i++)
        {
            var seg = ArtQuad("WyrmBody", bossWyrmRoot.transform, bodyMat);
            seg.transform.localPosition = new Vector3(-i * 1.6f, -0.1f * i, i * 0.02f);
            float sz = 2.1f - i * 0.3f;
            seg.transform.localScale = new Vector3(sz, sz, 1f);
        }
    }

    private void CreateParticleSystems()
    {
        // Thruster sparks
        var pGo = new GameObject("ThrusterParticles");
        pGo.transform.SetParent(shipRoot.transform);
        pGo.transform.localPosition = new Vector3(-0.95f, 0, 0);
        pGo.transform.localRotation = Quaternion.Euler(0, -90, 0);

        thrustParticles = pGo.AddComponent<ParticleSystem>();
        var main = thrustParticles.main;
        main.startSize = 0.2f;
        main.startLifetime = 0.35f;
        main.startSpeed = 8f;
        main.startColor = new Color(0.2f, 0.8f, 1f, 0.8f);
        main.simulationSpace = ParticleSystemSimulationSpace.World;

        var sparkMat = ArtMat("spark", true);
        pGo.GetComponent<ParticleSystemRenderer>().material = sparkMat;
        var emission = thrustParticles.emission;
        emission.rateOverTime = 45f;
        emission.enabled = false;

        // Crash sparks
        var sGo = new GameObject("SparkParticles");
        sparkParticles = sGo.AddComponent<ParticleSystem>();
        var sm = sparkParticles.main;
        sm.startSize = 0.3f;
        sm.startLifetime = 0.5f;
        sm.startSpeed = 12f;
        sm.startColor = new Color(1f, 0.7f, 0.2f);
        sm.simulationSpace = ParticleSystemSimulationSpace.World;
        sGo.GetComponent<ParticleSystemRenderer>().material = sparkMat;
        var se = sparkParticles.emission;
        se.rateOverTime = 0f;
    }

    private void InitCavePool()
    {
        for (int i = 0; i < 90; i++)
        {
            var topBlock = ArtQuad("CaveTop_" + i, null, rockTopMat);
            topBlock.SetActive(false);
            caveBlockPool.Add(topBlock);

            var btmBlock = ArtQuad("CaveBtm_" + i, null, rockBtmMat);
            btmBlock.SetActive(false);
            caveBlockPool.Add(btmBlock);
        }

        // Far cave wall: follows the camera, texture drifts slower than the run (parallax)
        backdropGo = ArtQuad("CaveBackdrop", null, backdropMat);
        backdropGo.transform.localScale = new Vector3(52f, 26f, 1f);
    }

    private void ResetToStage(int index)
    {
        currentStageIndex = Mathf.Clamp(index, 0, stages.Length - 1);
        var stg = stages[currentStageIndex];

        caveMat.color = stg.caveColor;
        crystalMat.color = stg.crystalColor;
        rockTopMat.color = CaveTint(stg.caveColor);
        rockBtmMat.color = CaveTint(stg.caveColor);
        backdropMat.color = Color.Lerp(Color.white, CaveTint(stg.caveColor), 0.7f);
        RenderSettings.ambientLight = stg.ambientColor;
        // dark chapter: a black veil with a hole round the ship's headlight
        EnsureDarkVeil();
        darkVeil.SetActive(stg.chapter == 2);

        shipPos = new Vector3(0f, 0f, 0f);
        velocityY = 0f;
        shipDistance = 0f;
        stageStartDistance = 0f;
        // from stage 12 on, two hits instead of one before the run ends: those runs are 2-3 minutes of lasers and rocks
        shields = stg.id >= 12 ? 2 : 1;
        energy = 100f;
        gravityInverted = false;
        gravityFlipTimer = 0f;
        invulnerableTimer = 0f;
        camShake = 0f;

        // Clear existing pickups & obstacles
        foreach (var p in pickups) if (p.go != null) Destroy(p.go);
        pickups.Clear();
        foreach (var l in lasers) if (l.go != null) Destroy(l.go);
        lasers.Clear();
        foreach (var d in debris) if (d.go != null) Destroy(d.go);
        debris.Clear();

        caveSegments.Clear();
        lastLaserX = -999f; lastDebrisX = -999f; revivesUsed = 0;
        for (int i = 0; i < caveBlockPool.Count; i++) caveBlockPool[i].SetActive(false);

        // Pre-generate initial cavern corridor
        float genX = -10f;
        while (genX < 75f)
        {
            AddCaveSegment(genX);
            genX += 1.5f;
        }
        // start in the middle of the passage: with a big wave the old fixed y = 0 sat inside the floor and cost the
        // only shield in the first frame (stages 12 and 23 crashed at ~47 m every time)
        shipPos.y = GetSegmentAt(0f).centerY;

        if (stg.isBoss)
        {
            bossWyrmRoot.SetActive(true);
            bossX = -18f;
            bossY = 0f;
            bossWyrmRoot.transform.position = new Vector3(bossX, bossY, 0);
        }
        else
        {
            bossWyrmRoot.SetActive(false);
        }

        state = GameState.Ready;
        UpdateVisuals();
    }

    private void AddCaveSegment(float x)
    {
        var stg = stages[currentStageIndex];
        float centerY = Mathf.Sin(x * stg.waveFreq) * stg.waveAmp + Mathf.Cos(x * 0.025f) * (stg.waveAmp * 0.6f);
        float gap = stg.caveGap;
        // collapse chapter: the passage closes to 78% of its width by the end of the run
        if (stg.chapter == 3 && !isEndless) gap *= Mathf.Lerp(1f, 0.78f, Mathf.Clamp01(x / Mathf.Max(1f, stg.targetDistance)));

        // In later stages or high distance, narrow the gap slightly
        if (isEndless)
        {
            gap = Mathf.Max(3.8f, 7.5f - (shipDistance / 800f));
        }

        float topY = centerY + gap * 0.5f;
        float bottomY = centerY - gap * 0.5f;

        // checkpoints: from stage 12 on, a shield waits in mid-passage at a third and two thirds of the run
        if (!isEndless && stg.id >= 12)
            foreach (float k in new[] { 1f / 3f, 2f / 3f })
            {
                float at = stg.targetDistance * k;
                if (x >= at && x - 1.5f < at) SpawnPickup(x, centerY, 2);
            }

        caveSegments.Add(new CaveSegment { x = x, topY = topY, bottomY = bottomY, centerY = centerY });

        // Spawn occasional pickups
        if (x > 15f && UnityEngine.Random.value < 0.28f)
        {
            SpawnPickup(x, UnityEngine.Random.Range(bottomY + 1.2f, topY - 1.2f));
        }

        // Spawn dynamic stage obstacles
        // spacing (2026-12-02): bars and rocks used to come as close as one segment apart, and a laser stage killed a
        // look-ahead pilot within 2 s (old stage 12 included); now there is room to line up for each one
        if (stg.hasMovingLasers && x > 25f && x - lastLaserX >= 46f && x - lastDebrisX >= 20f && UnityEngine.Random.value < 0.12f)
        {
            SpawnLaser(x, bottomY + 0.5f, topY - 0.5f);
            lastLaserX = x;
        }

        if (stg.hasFallingDebris && x > 30f && x - lastDebrisX >= 40f && Mathf.Abs(x - lastLaserX) >= 20f && UnityEngine.Random.value < 0.1f)
        {
            SpawnDebris(x, topY);
            lastDebrisX = x;
        }
    }

    private float lastLaserX = -999f, lastDebrisX = -999f;
    private int revivesUsed;

    // gravity turns over every 9 s (was 6: a flip every 175 m left no time to settle between lasers and rocks)
    private const float FlipEvery = 9f;

    private void SpawnPickup(float x, float y, int forced = -1)
    {
        float roll = UnityEngine.Random.value;
        int type = 0; // 0: Coin, 1: Energy, 2: Shield
        if (roll < 0.72f) type = 0;
        else if (roll < 0.90f) type = 1;
        else type = 2;
        if (forced >= 0) type = forced;

        string art = type == 0 ? "coin" : type == 1 ? "energy" : "shield_pick";
        var go = ArtQuad("Pickup_" + art, null, ArtMat(art, true));
        go.transform.position = new Vector3(x, y, 0);
        float size = type == 0 ? 0.75f : type == 1 ? 0.85f : 0.9f;
        go.transform.localScale = new Vector3(size, size, 1f);

        pickups.Add(new CavePickup { pos = new Vector3(x, y, 0), type = type, collected = false, go = go });
    }

    private void SpawnLaser(float x, float minY, float maxY)
    {
        var go = ArtQuad("Laser", null, ArtMat("laser", true));
        go.transform.position = new Vector3(x, (minY + maxY) * 0.5f, 0);
        go.transform.localScale = new Vector3(0.4f, (maxY - minY) * 0.38f + 0.3f, 1f); // drawn as tall as it hits

        lasers.Add(new LaserBarrier {
            x = x, minY = minY, maxY = maxY, currentY = (minY + maxY) * 0.5f,
            speed = UnityEngine.Random.Range(2.0f, 3.5f) * (UnityEngine.Random.value > 0.5f ? 1 : -1),
            height = (maxY - minY) * 0.38f, go = go
        });
    }

    private void SpawnDebris(float x, float topY)
    {
        var go = ArtQuad("FallingRock", null, ArtMat("debris"));
        go.transform.position = new Vector3(x, topY, -0.05f);
        go.transform.localScale = new Vector3(0.95f, 2.4f, 1f);

        debris.Add(new DebrisPillar { x = x, y = topY, falling = false, fallSpeed = 0f, go = go });
    }

    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("cave-dash", state, score);
        // capped: a long first frame (WebGL warm-up, a tab switch) used to move the ship 8 m in one step, through the ceiling
        float dt = Mathf.Min(Time.deltaTime, 1f / 30f);

        // Global inputs
        if (Input.GetKeyDown(KeyCode.Escape))
        {
            showStageSelect = !showStageSelect;
        }

        // Camera shake decay
        if (camShake > 0)
        {
            camShake = Mathf.Max(0, camShake - dt * 2.5f);
        }

        TestTick(dt);
        if (state == GameState.Ready)
        {
            if (autoMode != 0) state = GameState.Playing;
            if (Input.GetKeyDown(KeyCode.Space) || OiyoPointerInput.GetMouseButtonDown(0))
            {
                state = GameState.Playing;
            }
        }
        else if (state == GameState.Playing)
        {
            UpdateFlight(dt);
            UpdateCavern(dt);
            UpdateObstacles(dt);
            CheckCollisions();
            CheckStageProgression();
        }

        UpdateVisuals();
        if (darkVeil != null && darkVeil.activeSelf) darkVeil.transform.position = new Vector3(shipPos.x + 3.5f, shipPos.y, -1.2f);
    }

    private void UpdateFlight(float dt)
    {
        var stg = stages[currentStageIndex];

        // Controls: Space, Left Click, or Touch
        bool thrustInput = Input.GetKey(KeyCode.Space) || OiyoPointerInput.GetMouseButton(0);
        if (OiyoPointerInput.touchCount > 0) thrustInput = true;
        if (autoMode != 0) thrustInput = AutoThrust(dt);

        isThrusting = thrustInput && energy > 0f;

        // Gravity & Thrust Forces
        float gravity = gravityInverted ? 28f : -28f;
        float thrust = gravityInverted ? -58f : 58f;

        // Periodic gravity flip in stages with gravity anomaly
        if (stg.hasGravityFlip)
        {
            gravityFlipTimer += dt;
            if (gravityFlipTimer > FlipEvery)
            {
                gravityFlipTimer = 0f;
                gravityInverted = !gravityInverted;
                PlaySound(gravityClip, 0.7f);
                camShake = 0.4f;
            }
        }

        // Wind turbulence
        float windForce = 0f;
        if (stg.hasWind)
        {
            windForce = Mathf.Sin(Time.time * 3.5f + shipPos.x * 0.1f) * 8.5f;
        }

        // ice chapter: thrust and gravity bite at 55%, so the ship drifts and overshoots
        float grip = stg.chapter == 1 ? 0.55f : 1f;
        thrust *= grip; gravity *= grip;
        if (isThrusting)
        {
            velocityY += (thrust + windForce) * dt;
            energy = Mathf.Max(0f, energy - 15f * dt);
            if (!audioSource.isPlaying && thrustClip != null)
            {
                audioSource.clip = thrustClip;
                audioSource.loop = true;
                audioSource.volume = 0.4f;
                audioSource.Play();
            }
        }
        else
        {
            velocityY += (gravity + windForce) * dt;
            energy = Mathf.Min(100f, energy + 25f * dt);
            if (audioSource.isPlaying && audioSource.clip == thrustClip)
            {
                audioSource.Stop();
            }
        }

        velocityY = Mathf.Clamp(velocityY, -18f, 18f);
        shipPos.y += velocityY * dt;

        // Forward speed
        float forwardSpeed = stg.baseSpeed;
        if (Input.GetKey(KeyCode.LeftShift) && energy > 20f)
        {
            forwardSpeed *= 1.35f;
            energy -= 20f * dt;
        }
        shipPos.x += forwardSpeed * dt;
        shipDistance = shipPos.x;

        score = (int)(shipDistance * 10) + coinsCollected * 50;
        if (score > bestScore)
        {
            bestScore = score;
            PlayerPrefs.SetInt("CaveDash_BestScore", bestScore);
        }

        if (invulnerableTimer > 0f) invulnerableTimer -= dt;
    }

    private void UpdateCavern(float dt)
    {
        // Maintain continuous cavern corridor ahead of ship
        float leadDistance = shipPos.x + 85f;
        float lastX = caveSegments.Count > 0 ? caveSegments[caveSegments.Count - 1].x : shipPos.x - 10f;

        while (lastX < leadDistance)
        {
            lastX += 1.5f;
            AddCaveSegment(lastX);
        }

        // Clean up old segments behind ship
        while (caveSegments.Count > 0 && caveSegments[0].x < shipPos.x - 30f)
        {
            caveSegments.RemoveAt(0);
        }

        // Clean up passed pickups
        for (int i = pickups.Count - 1; i >= 0; i--)
        {
            if (pickups[i].pos.x < shipPos.x - 20f)
            {
                if (pickups[i].go != null) Destroy(pickups[i].go);
                pickups.RemoveAt(i);
            }
        }
    }

    private void UpdateObstacles(float dt)
    {
        var stg = stages[currentStageIndex];

        // Boss Wyrm behavior (Stage 10)
        if (stg.isBoss && bossWyrmRoot != null && bossWyrmRoot.activeSelf)
        {
            bossChargeTimer += dt;
            // Target Y tracks ship with delay
            bossTargetY = Mathf.Lerp(bossTargetY, shipPos.y, dt * 2.5f);
            bossY = Mathf.Lerp(bossY, bossTargetY, dt * 3.0f);

            // Wyrm chases 8m behind ship, occasionally lunges forward
            float targetBossX = shipPos.x - 7.5f;
            if (Mathf.Sin(bossChargeTimer * 1.5f) > 0.6f)
            {
                targetBossX = shipPos.x - 3.0f; // lunging attack!
            }

            bossX = Mathf.Lerp(bossX, targetBossX, dt * 4.0f);
            bossWyrmRoot.transform.position = new Vector3(bossX, bossY, 0);

            // Boss collision with ship
            if (Vector3.Distance(bossWyrmRoot.transform.position, shipPos) < 1.8f)
            {
                HitHazard();
            }
        }

        // Laser barriers
        for (int i = 0; i < lasers.Count; i++)
        {
            var l = lasers[i];
            l.currentY += l.speed * dt;
            if (l.currentY > l.maxY - l.height * 0.5f || l.currentY < l.minY + l.height * 0.5f)
            {
                l.speed = -l.speed;
            }
            if (l.go != null)
            {
                l.go.transform.position = new Vector3(l.x, l.currentY, 0);
            }
            lasers[i] = l;
        }

        // Debris pillars
        for (int i = 0; i < debris.Count; i++)
        {
            var d = debris[i];
            if (!d.falling && d.x - shipPos.x < 18f)
            {
                d.falling = true;
            }
            if (d.falling)
            {
                d.fallSpeed += 30f * dt;
                d.y -= d.fallSpeed * dt;
                if (d.go != null)
                {
                    d.go.transform.position = new Vector3(d.x, d.y, 0);
                }
            }
            debris[i] = d;
        }
    }

    private void CheckCollisions()
    {
        if (invulnerableTimer > 0f) return;

        float shipRadius = 0.38f;

        // Zero-Collider ceiling & floor math check
        CaveSegment currentSeg = GetSegmentAt(shipPos.x);

        if (shipPos.y + shipRadius >= currentSeg.topY || shipPos.y - shipRadius <= currentSeg.bottomY)
        {
            HitHazard();
            return;
        }

        // Pickups check
        for (int i = 0; i < pickups.Count; i++)
        {
            var p = pickups[i];
            if (!p.collected && Vector3.Distance(p.pos, shipPos) < 1.1f)
            {
                p.collected = true;
                if (p.go != null) Destroy(p.go);

                if (p.type == 0) // Coin
                {
                    coinsCollected++;
                    PlaySound(coinClip, 0.6f);
                }
                else if (p.type == 1) // Energy
                {
                    energy = Mathf.Min(100f, energy + 45f);
                    PlaySound(shieldClip, 0.5f);
                }
                else if (p.type == 2) // Shield
                {
                    shields = Mathf.Min(3, shields + 1);
                    PlaySound(shieldClip, 0.8f);
                }

                pickups[i] = p;
            }
        }

        // Lasers collision
        for (int i = 0; i < lasers.Count; i++)
        {
            var l = lasers[i];
            if (Mathf.Abs(l.x - shipPos.x) < 0.65f && Mathf.Abs(l.currentY - shipPos.y) < l.height * 0.5f + shipRadius)
            {
                HitHazard();
                return;
            }
        }

        // Debris collision
        for (int i = 0; i < debris.Count; i++)
        {
            var d = debris[i];
            if (Mathf.Abs(d.x - shipPos.x) < 0.8f && Mathf.Abs(d.y - shipPos.y) < 1.3f)
            {
                HitHazard();
                return;
            }
        }
    }

    private void HitHazard()
    {
        if (shields > 0)
        {
            shields--;
            invulnerableTimer = 1.6f;
            camShake = 0.6f;
            PlaySound(shieldClip, 0.9f);
            sparkParticles.transform.position = shipPos;
            sparkParticles.Emit(25);
            return;
        }

        // checkpoint: from stage 12 on, a crash past a third (or two thirds) of the run puts you back in the middle of
        // the passage once per checkpoint, instead of ending the run
        var cps = stages[currentStageIndex];
        if (!isEndless && cps.id >= 12)
        {
            int passed = shipDistance >= cps.targetDistance * 2f / 3f ? 2 : shipDistance >= cps.targetDistance / 3f ? 1 : 0;
            if (revivesUsed < passed + 1) // one revive from the start, one more per checkpoint passed
            {
                revivesUsed++;
                shipPos.y = GetSegmentAt(shipPos.x).centerY;
                velocityY = 0f;
                invulnerableTimer = 2.0f;
                camShake = 0.6f;
                PlaySound(shieldClip, 0.9f);
                return;
            }
        }

        // Fatal crash
        state = GameState.GameOver;
        camShake = 1.0f;
        PlaySound(crashClip, 1.0f);
        sparkParticles.transform.position = shipPos;
        sparkParticles.Emit(50);
        if (audioSource.isPlaying && audioSource.clip == thrustClip)
        {
            audioSource.Stop();
        }
    }

    private void CheckStageProgression()
    {
        if (isEndless) return;

        var stg = stages[currentStageIndex];
        if (shipDistance >= stg.targetDistance)
        {
            PlaySound(clearClip, 0.9f);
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

    private CaveSegment GetSegmentAt(float x)
    {
        for (int i = 0; i < caveSegments.Count - 1; i++)
        {
            if (x >= caveSegments[i].x && x <= caveSegments[i + 1].x)
            {
                float t = (x - caveSegments[i].x) / (caveSegments[i + 1].x - caveSegments[i].x);
                return new CaveSegment
                {
                    x = x,
                    topY = Mathf.Lerp(caveSegments[i].topY, caveSegments[i + 1].topY, t),
                    bottomY = Mathf.Lerp(caveSegments[i].bottomY, caveSegments[i + 1].bottomY, t),
                    centerY = Mathf.Lerp(caveSegments[i].centerY, caveSegments[i + 1].centerY, t)
                };
            }
        }
        if (caveSegments.Count > 0) return caveSegments[caveSegments.Count - 1];
        return new CaveSegment { x = x, topY = 4f, bottomY = -4f, centerY = 0f };
    }

    private void UpdateVisuals()
    {
        // Ship Position & Pitch Rotation
        shipRoot.transform.position = shipPos;
        float targetPitch = Mathf.Clamp(velocityY * 3.8f, -42f, 42f);
        shipRoot.transform.rotation = Quaternion.Euler(0, 0, targetPitch);

        // Shield bubble visibility & flicker
        if (shieldBubble != null)
        {
            shieldBubble.SetActive(shields > 0);
            if (shields > 0)
            {
                float scale = 1.75f + Mathf.Sin(Time.time * 6f) * 0.1f;
                shieldBubble.transform.localScale = new Vector3(scale, scale, scale);
            }
        }

        // Particle emission toggle
        var emission = thrustParticles.emission;
        emission.enabled = isThrusting;

        // Camera Follow
        Vector3 targetCamPos = new Vector3(shipPos.x + 4.2f, shipPos.y * 0.45f + 0.5f, -9.5f);
        if (camShake > 0)
        {
            targetCamPos += new Vector3(UnityEngine.Random.Range(-camShake, camShake), UnityEngine.Random.Range(-camShake, camShake), 0);
        }
        mainCam.transform.position = Vector3.Lerp(mainCam.transform.position, targetCamPos, Time.deltaTime * 6.5f);
        if (backdropGo != null)
        {
            var cp = mainCam.transform.position;
            backdropGo.transform.position = new Vector3(cp.x, cp.y, 9f);
            backdropMat.mainTextureOffset = new Vector2(cp.x * 0.008f, 0f);
        }

        // Render cavern blocks from pool
        int blockIdx = 0;
        for (int i = 0; i < caveSegments.Count; i += 2)
        {
            if (blockIdx >= caveBlockPool.Count - 1) break;

            var seg = caveSegments[i];
            if (seg.x < shipPos.x - 15f || seg.x > shipPos.x + 65f) continue;

            // Top Stalactite
            var topGo = caveBlockPool[blockIdx++];
            topGo.SetActive(true);
            float topHeight = 12f;
            // painted spikes poke ~0.3 past the collision line; columns overlap so no seams show
            topGo.transform.position = new Vector3(seg.x, seg.topY + topHeight * 0.5f - 0.3f, 0.1f + (i & 2) * 0.01f);
            topGo.transform.localScale = new Vector3(3.5f, topHeight, 1f);

            // Bottom Stalagmite
            var btmGo = caveBlockPool[blockIdx++];
            btmGo.SetActive(true);
            float btmHeight = 12f;
            btmGo.transform.position = new Vector3(seg.x, seg.bottomY - btmHeight * 0.5f + 0.3f, 0.1f + (i & 2) * 0.01f);
            btmGo.transform.localScale = new Vector3(3.5f, btmHeight, 1f);
        }

        // Deactivate unused blocks
        for (int i = blockIdx; i < caveBlockPool.Count; i++)
        {
            caveBlockPool[i].SetActive(false);
        }
    }

    private void PlaySound(AudioClip clip, float vol = 1.0f)
    {
        if (clip != null)
        {
            audioSource.PlayOneShot(clip, vol);
        }
    }

    private void GenerateAudioClips()
    {
        thrustClip = CreateSynthClip("thrust", 0.4f, (t) => (Mathf.PerlinNoise(t * 120f, 0) - 0.5f) * 0.6f + Mathf.Sin(t * 180f) * 0.2f);
        coinClip = CreateSynthClip("coin", 0.2f, (t) => Mathf.Sin(t * 1850f * Mathf.PI * 2f) * Mathf.Exp(-t * 12f));
        shieldClip = CreateSynthClip("shield", 0.35f, (t) => Mathf.Sin((440f + t * 600f) * Mathf.PI * 2f * t) * Mathf.Exp(-t * 6f));
        warningClip = CreateSynthClip("warn", 0.18f, (t) => Mathf.Sin(880f * Mathf.PI * 2f * t) * 0.5f);
        crashClip = CreateSynthClip("crash", 0.55f, (t) => (UnityEngine.Random.value - 0.5f) * Mathf.Exp(-t * 4.5f));
        clearClip = CreateSynthClip("clear", 0.65f, (t) => Mathf.Sin((523.25f + t * 450f) * Mathf.PI * 2f * t) * 0.6f);
        gravityClip = CreateSynthClip("gravity", 0.45f, (t) => Mathf.Sin((300f + Mathf.Sin(t * 30f) * 200f) * Mathf.PI * 2f * t));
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

    void OnGUI()
    {
        OiyoUiFont.Apply();
        // phones render at the device pixel ratio: scale the GUI so the text is at least 12 CSS px on a 375 px screen
        float gs = Mathf.Max(1f, Mathf.Min(Screen.width / 420f, Screen.height / 700f));
        GUI.matrix = Matrix4x4.Scale(new Vector3(gs, gs, 1f));
        int w = Mathf.RoundToInt(Screen.width / gs);
        int h = Mathf.RoundToInt(Screen.height / gs);
        bool narrow = w < 600;

        GUI.skin.label.fontSize = 14;
        GUI.skin.button.fontSize = 14;

        // Top Navigation Bar (Language Switcher & Stage Select)
        GUILayout.BeginArea(new Rect(15, 12, w - 30, 42));
        GUILayout.BeginHorizontal();

        GUI.color = Color.white;
        if (!narrow) GUILayout.Label($"<b>CAVE DASH 3D</b>", GUILayout.Width(130));

        // Language Buttons
        GUI.color = lang == CaveLanguage.KO ? Color.cyan : Color.white;
        if (GUILayout.Button("KO", GUILayout.Width(narrow ? 40 : 45), GUILayout.Height(narrow ? 34 : 28))) lang = CaveLanguage.KO;
        GUI.color = lang == CaveLanguage.EN ? Color.cyan : Color.white;
        if (GUILayout.Button(OiyoI18n.ForEnglish.ToUpperInvariant(), GUILayout.Width(narrow ? 40 : 45), GUILayout.Height(narrow ? 34 : 28))) lang = CaveLanguage.EN;
        GUI.color = lang == CaveLanguage.JA ? Color.cyan : Color.white;
        if (GUILayout.Button("JA", GUILayout.Width(narrow ? 40 : 45), GUILayout.Height(narrow ? 34 : 28))) lang = CaveLanguage.JA;
        GUI.color = lang == CaveLanguage.ES ? Color.cyan : Color.white;
        if (GUILayout.Button("ES", GUILayout.Width(narrow ? 40 : 45), GUILayout.Height(narrow ? 34 : 28))) lang = CaveLanguage.ES;

        GUILayout.FlexibleSpace();

        // Stage Select Button
        GUI.color = showStageSelect ? Color.yellow : Color.white;
        string stagesLabel = GetText("스테이지 선택", "Stages", "ステージ選択", "Etapas");
        if (GUILayout.Button(stagesLabel, GUILayout.Width(narrow ? 96 : 110), GUILayout.Height(narrow ? 34 : 28)))
        {
            showStageSelect = !showStageSelect;
        }

        // Endless Toggle
        GUI.color = isEndless ? Color.green : Color.white;
        string endlessLabel = GetText("무한 모드", "Endless", "エンドレス", "Infinito");
        if (GUILayout.Button(endlessLabel, GUILayout.Width(narrow ? 88 : 95), GUILayout.Height(narrow ? 34 : 28)))
        {
            isEndless = !isEndless;
            ResetToStage(currentStageIndex);
        }

        GUILayout.EndHorizontal();
        GUILayout.EndArea();

        // HUD Overlay during Gameplay
        if (state == GameState.Playing || state == GameState.Ready)
        {
            var stg = stages[currentStageIndex];
            GUILayout.BeginArea(new Rect(20, 60, 320, 240));

            GUI.color = Color.white;
            string stageTitle = isEndless ? GetText("무한 동굴 런", "Endless Cave Run", "エンドレス洞窟ラン", "Carrera Infinita")
                                          : $"{U("Stage")} {stg.id}: {GetStageName(stg)}";
            GUILayout.Label($"<size=17><b>{stageTitle}</b></size>");

            GUILayout.Space(4);
            string distLabel = GetText("거리", "Distance", "距離", "Distancia");
            string targetLabel = isEndless ? "∞" : $"{stg.targetDistance:0}m";
            GUILayout.Label($"{distLabel}: <b>{shipDistance:0.0}m / {targetLabel}</b>");

            string coinsLabel = GetText("코인", "Coins", "コイン", "Monedas");
            GUILayout.Label($"{coinsLabel}: <b>{coinsCollected}</b> | {U("Score")}: <b>{score}</b> ({U("Best")}: {bestScore})");

            string shieldLabel = GetText("쉴드", "Shields", "シールド", "Escudos");
            string shieldIcons = shields > 0 ? "🛡️".Repeat(shields) : GetText("없음", "None", "なし", "Ninguno");
            GUILayout.Label($"{shieldLabel}: {shieldIcons}");

            // Energy Bar
            string energyLabel = GetText("추진 연료", "Fuel Energy", "推進燃料", "Combustible");
            GUILayout.Label($"{energyLabel}: {energy:0}%");
            Rect energyRect = GUILayoutUtility.GetRect(200, 10);
            GUI.Box(energyRect, "");
            GUI.color = energy > 25f ? Color.green : Color.red;
            GUI.Box(new Rect(energyRect.x, energyRect.y, energyRect.width * (energy / 100f), energyRect.height), "");
            GUI.color = Color.white;

            // a one-second warning before gravity turns over
            if (stages[currentStageIndex].hasGravityFlip && gravityFlipTimer > FlipEvery - 1f && state == GameState.Playing)
            {
                GUI.color = Color.yellow;
                GUILayout.Label($"<b>⚠ {GetText("곧 중력이 뒤집혀요!", "Gravity flips in a second!", "まもなく重力が反転！", "¡La gravedad se invierte ya!")}</b>");
                GUI.color = Color.white;
            }
            // Gravity Inverted Alert
            if (gravityInverted)
            {
                GUI.color = Color.magenta;
                GUILayout.Label($"<b>⚠️ {GetText("중력 역전 활성화!", "GRAVITY REVERSED!", "重力反転中！", "¡GRAVEDAD INVERTIDA!")}</b>");
                GUI.color = Color.white;
            }

            GUILayout.EndArea();
        }

        // Center Modals (Ready, Clear, Game Over, All Cleared, Stage Select)
        if (showStageSelect)
        {
            RenderStageSelectModal(w, h);
        }
        else if (state == GameState.Ready)
        {
            RenderReadyModal(w, h);
        }
        else if (state == GameState.StageClear)
        {
            RenderStageClearModal(w, h);
        }
        else if (state == GameState.GameOver)
        {
            RenderGameOverModal(w, h);
        }
        else if (state == GameState.AllCleared)
        {
            RenderAllClearedModal(w, h);
        }
    }

    private void RenderReadyModal(int w, int h)
    {
        var stg = stages[currentStageIndex];
        float mw = Mathf.Min(420, w - 20);
        float mh = Mathf.Min(330, h - 40);
        Rect r = new Rect((w - mw) * 0.5f, Mathf.Max((h - mh) * 0.5f, w < 600 ? Mathf.Min(250f, h - mh - 10f) : 0f), mw, mh);
        GUI.Box(r, "");

        GUILayout.BeginArea(new Rect(r.x + 20, r.y + 15, r.width - 40, r.height - 30));
        GUI.color = Color.cyan;
        GUILayout.Label($"<size=22><b>{U("STAGE")} {stg.id}: {GetStageName(stg)}</b></size>", GUILayout.Height(32));
        GUI.color = Color.white;

        GUILayout.Space(8);
        GUILayout.Label(GetStageDesc(stg));

        GUILayout.Space(8);
        string targetText = isEndless ? GetText("목표: 최대 거리 생존", "Goal: Survive Maximum Distance", "目標：最大距離生存", "Meta: Sobrevive distancia máxima")
                                      : $"{GetText("목표 지점", "Target Goal", "目標地点", "Meta")}: <b>{stg.targetDistance:0}m</b>";
        GUILayout.Label(targetText);

        string controlInfo = GetText("조작: [스페이스] 또는 [클릭/터치] 추진 상승", "Controls: [Space] or [Click/Touch] to Thrust Up", "操作：[Space]または[クリック/タップ]で上昇", "Controles: [Espacio] o [Clic/Tocar] para propulsión");
        GUILayout.Label($"<color=#aaa>{controlInfo}</color>");

        GUILayout.FlexibleSpace();
        GUI.color = Color.green;
        string startBtn = GetText("비행 시작 (Start Flight)", "Start Flight", "フライト開始", "Iniciar Vuelo");
        if (GUILayout.Button($"<b>{startBtn}</b>", GUILayout.Height(44)))
        {
            state = GameState.Playing;
        }
        GUI.color = Color.white;

        GUILayout.EndArea();
    }

    private void RenderStageClearModal(int w, int h)
    {
        var stg = stages[currentStageIndex];
        float mw = Mathf.Min(420, w - 20);
        float mh = Mathf.Min(330, h - 40);
        Rect r = new Rect((w - mw) * 0.5f, Mathf.Max((h - mh) * 0.5f, w < 600 ? Mathf.Min(250f, h - mh - 10f) : 0f), mw, mh);
        GUI.Box(r, "");

        GUILayout.BeginArea(new Rect(r.x + 20, r.y + 15, r.width - 40, r.height - 30));
        GUI.color = Color.yellow;
        GUILayout.Label($"<size=22><b>🎉 STAGE {stg.id} {GetText("완료!", "CLEARED!", "クリア！", "¡COMPLETADA!")}</b></size>", GUILayout.Height(32));
        GUI.color = Color.white;

        GUILayout.Space(8);
        GUILayout.Label($"{GetText("달성 거리", "Distance Reached", "到達距離", "Distancia")}: <b>{shipDistance:0.0}m</b>");
        GUILayout.Label($"{GetText("획득 코인", "Coins Collected", "獲得コイン", "Monedas")}: <b>+{coinsCollected}</b>");
        GUILayout.Label($"{U("Score")}: <b>{score}</b> ({U("Best")}: {bestScore})");

        GUILayout.FlexibleSpace();
        GUI.color = Color.green;
        string nextBtn = GetText("다음 스테이지 ▶", "Next Stage ▶", "次のステージ ▶", "Siguiente Etapa ▶");
        if (GUILayout.Button($"<b>{nextBtn}</b>", GUILayout.Height(44)))
        {
            ResetToStage(currentStageIndex + 1);
            state = GameState.Playing;
        }
        GUI.color = Color.white;

        GUILayout.EndArea();
    }

    private void RenderGameOverModal(int w, int h)
    {
        float mw = Mathf.Min(420, w - 20);
        float mh = Mathf.Min(330, h - 40);
        Rect r = new Rect((w - mw) * 0.5f, Mathf.Max((h - mh) * 0.5f, w < 600 ? Mathf.Min(250f, h - mh - 10f) : 0f), mw, mh);
        GUI.Box(r, "");

        GUILayout.BeginArea(new Rect(r.x + 20, r.y + 15, r.width - 40, r.height - 30));
        GUI.color = Color.red;
        GUILayout.Label($"<size=22><b>💥 {GetText("비행선 파괴!", "SHIP DESTROYED!", "機体大破！", "¡NAVE DESTRUIDA!")}</b></size>", GUILayout.Height(32));
        GUI.color = Color.white;

        GUILayout.Space(8);
        GUILayout.Label($"{GetText("최종 거리", "Final Distance", "最終到達距離", "Distancia Final")}: <b>{shipDistance:0.0}m</b>");
        GUILayout.Label($"{U("Score")}: <b>{score}</b> ({U("Best")}: {bestScore})");

        GUILayout.FlexibleSpace();
        GUILayout.BeginHorizontal();

        GUI.color = Color.yellow;
        string retryBtn = GetText("다시 시도 (Retry)", "Retry", "リトライ", "Reintentar");
        if (GUILayout.Button($"<b>{retryBtn}</b>", GUILayout.Height(44)))
        {
            ResetToStage(currentStageIndex);
            state = GameState.Playing;
        }

        GUI.color = Color.white;
        string menuBtn = GetText("스테이지 목록", "Stage Select", "ステージ選択", "Etapas");
        if (GUILayout.Button($"<b>{menuBtn}</b>", GUILayout.Height(44)))
        {
            showStageSelect = true;
        }

        GUILayout.EndHorizontal();
        GUILayout.EndArea();
    }

    private void RenderAllClearedModal(int w, int h)
    {
        float mw = Mathf.Min(460, w - 20);
        float mh = Mathf.Min(360, h - 40);
        Rect r = new Rect((w - mw) * 0.5f, Mathf.Max((h - mh) * 0.5f, w < 600 ? Mathf.Min(250f, h - mh - 10f) : 0f), mw, mh);
        GUI.Box(r, "");

        GUILayout.BeginArea(new Rect(r.x + 20, r.y + 15, r.width - 40, r.height - 30));
        GUI.color = Color.yellow;
        GUILayout.Label($"<size=23><b>🏆 {GetText("30스테이지 전 구역 제패!", "ALL 30 STAGES CONQUERED!", "全30ステージ制覇！", "¡LAS 30 ETAPAS SUPERADAS!")}</b></size>", GUILayout.Height(34));
        GUI.color = Color.white;

        GUILayout.Space(8);
        GUILayout.Label(GetText("축하합니다! 지구 중심핵을 뚫고 궁극의 비행 마스터로 거듭났습니다.",
                                "Incredible! You pierced the Earth's molten core and mastered the deep abyss.",
                                "おめでとうございます！地球中心核を突破し、究極の飛行マスターとなりました。",
                                "¡Felicidades! Has atravesado el núcleo de la Tierra y dominado el abismo."));

        GUILayout.Space(8);
        GUILayout.Label($"{U("Final Score")}: <b>{score}</b> | {U("Coins")}: <b>{coinsCollected}</b>");

        GUILayout.FlexibleSpace();
        GUI.color = Color.green;
        string endlessBtn = GetText("무한 모드 도전 ▶", "Challenge Endless Mode ▶", "エンドレスモード挑戦 ▶", "Modo Infinito ▶");
        if (GUILayout.Button($"<b>{endlessBtn}</b>", GUILayout.Height(44)))
        {
            isEndless = true;
            ResetToStage(0);
            state = GameState.Playing;
        }
        GUI.color = Color.white;

        GUILayout.EndArea();
    }

    private void RenderStageSelectModal(int w, int h)
    {
        float mw = Mathf.Min(680, w - 30);
        float mh = Mathf.Min(480, h - 30);
        Rect r = new Rect((w - mw) * 0.5f, Mathf.Max((h - mh) * 0.5f, w < 600 ? Mathf.Min(250f, h - mh - 10f) : 0f), mw, mh);
        GUI.Box(r, "");

        GUILayout.BeginArea(new Rect(r.x + 15, r.y + 15, r.width - 30, r.height - 30));
        GUILayout.BeginHorizontal();
        GUI.color = Color.cyan;
        GUILayout.Label($"<size=20><b>{GetText("스테이지 선택 (30 Stages)", "Select Stage (30 Stages)", "ステージ選択 (全30ステージ)", "Seleccionar Etapa (30 Etapas)")}</b></size>");
        GUI.color = Color.white;
        GUILayout.FlexibleSpace();
        if (GUILayout.Button("×", GUILayout.Width(35), GUILayout.Height(28)))
        {
            showStageSelect = false;
        }
        GUILayout.EndHorizontal();

        GUILayout.Space(10);

        // 4 columns, scrolling for all 30 stages
        float btnW = (r.width - 30f - 24f - 4 * 6f) / 4f;
        stageSelectScroll = GUILayout.BeginScrollView(stageSelectScroll, false, true);
        for (int row = 0; row * 4 < stages.Length; row++)
        {
            GUILayout.BeginHorizontal();
            for (int col = 0; col < 4; col++)
            {
                int idx = row * 4 + col;
                if (idx < stages.Length)
                {
                    var stg = stages[idx];
                    GUI.color = idx == currentStageIndex ? Color.cyan : Color.white;

                    string btnText = $"<b>{U("Stage")} {stg.id}</b>\n<size=12>{GetStageName(stg)}</size>";
                    if (GUILayout.Button(btnText, GUILayout.Height(64), GUILayout.Width(btnW)))
                    {
                        showStageSelect = false;
                        isEndless = false;
                        ResetToStage(idx);
                        state = GameState.Ready;
                    }
                }
            }
            GUILayout.EndHorizontal();
            GUILayout.Space(6);
        }

        GUILayout.EndScrollView();

        GUI.color = Color.white;
        GUILayout.EndArea();
    }

    // Stages 13-30 keep climbing from stage 12: longer runs, faster flight, a slightly narrower
    // and wavier cave, and stacked hazards. Every fifth stage is a Wyrm chase with a wider cave.
    // Stages 13-30 (2026-12-02): three chapters of six, each with a rule of its own instead of the earlier rotation of
    // the same four hazards. Ice caverns: thrust and gravity bite at 55% (the ship drifts and overshoots). Dark
    // caverns: no cave light, only the headlight. Collapse: the passage narrows to 78% of its width by the end of the
    // run. Each chapter ends in a wyrm boss; hazards from stages 1-12 return, one more per stage.
    private void AddAdvancedStages()
    {
        if (stages.Length > 12) return;
        string[][] names = new string[][]
        {
            new[] { "Frost Mouth", "서리 동굴 입구", "霜の洞口", "Boca de Escarcha" },
            new[] { "Slippery Drift", "미끄러운 비행", "すべる飛行", "Deriva Resbaladiza" },
            new[] { "Icicle Wind", "고드름 돌풍", "つららの突風", "Viento de Carámbanos" },
            new[] { "Frozen Lasers", "얼어붙은 레이저", "凍てつくレーザー", "Láseres Helados" },
            new[] { "Glacier Flip", "빙하 중력 역전", "氷河の重力反転", "Giro del Glaciar" },
            new[] { "Boss: Ice Wyrm", "보스: 얼음 지룡", "ボス：氷の地龍", "Jefe: Gusano de Hielo" },
            new[] { "Lights Out", "불 꺼진 동굴", "消灯の洞窟", "Apagón" },
            new[] { "Headlight Only", "헤드라이트뿐", "ヘッドライトだけ", "Solo el Faro" },
            new[] { "Blind Wind", "보이지 않는 바람", "見えない風", "Viento a Ciegas" },
            new[] { "Dark Lasers", "어둠 속 레이저", "闇のレーザー", "Láseres en la Oscuridad" },
            new[] { "Gusts in the Dark", "어둠 속 돌풍", "闇の突風", "Ráfagas en la Oscuridad" },
            new[] { "Boss: Shadow Wyrm", "보스: 그림자 지룡", "ボス：影の地龍", "Jefe: Gusano de Sombra" },
            new[] { "First Tremor", "첫 진동", "最初の揺れ", "Primer Temblor" },
            new[] { "Closing Walls", "좁아지는 벽", "迫る壁", "Paredes que se Cierran" },
            new[] { "Crumbling Lasers", "무너지는 레이저 통로", "崩れるレーザー路", "Láseres que se Derrumban" },
            new[] { "Upside-Down Collapse", "뒤집힌 붕괴", "逆さまの崩落", "Derrumbe Invertido" },
            new[] { "Last Air Pocket", "마지막 공기 주머니", "最後の空気だまり", "Última Bolsa de Aire" },
            new[] { "Boss: Wyrm of the Core", "보스: 핵의 지룡", "ボス：核の地龍", "Jefe: Gusano del Núcleo" },
        };
        var list = new List<StageData>(stages);
        for (int k = 1; k <= names.Length; k++)
        {
            int n = 12 + k;
            int ch = (k - 1) / 6 + 1;
            int step = (k - 1) % 6;                  // 0..5 inside the chapter
            bool boss = step == 5;
            var src = stages[(k - 1) % 12];
            float t = k / 18f;
            var stg = new StageData
            {
                id = n,
                chapter = ch,
                nameEn = names[k - 1][0], nameKo = names[k - 1][1], nameJa = names[k - 1][2], nameEs = names[k - 1][3],
                targetDistance = 2000f + step * 200f + ch * 150f,
                baseSpeed = 22f + step * 0.8f + ch * 1.2f,
                caveGap = (boss ? 6.0f : 5.4f) - step * 0.08f,
                waveAmp = 2.6f + step * 0.15f,
                waveFreq = 0.07f + step * 0.004f,
                // the chapter's own rule plus one returning hazard per stage
                hasWind = step == 2 || (ch == 3 && step >= 3) || (ch == 2 && step == 4),
                hasMovingLasers = step == 3 || (ch >= 2 && step >= 4),
                hasGravityFlip = (step == 4 && ch != 2) || (ch == 3 && step == 3), // no flips in the dark: you could not see the new floor coming
                hasFallingDebris = ch == 3 && step >= 4, // the dark chapter keeps its rocks out: flips and bars in the dark are enough
                isBoss = boss,
                ambientColor = src.ambientColor,
                caveColor = src.caveColor,
                crystalColor = src.crystalColor,
            };
            if (ch == 1) { stg.caveColor = new Color(0.55f, 0.75f, 0.9f); stg.crystalColor = new Color(0.75f, 0.95f, 1f); stg.ambientColor = new Color(0.25f, 0.35f, 0.5f); }
            if (ch == 2) { stg.caveColor = new Color(0.12f, 0.12f, 0.16f); stg.crystalColor = new Color(0.4f, 0.9f, 1f); stg.ambientColor = new Color(0.02f, 0.02f, 0.03f); }
            if (ch == 3) { stg.caveColor = Color.Lerp(src.caveColor, new Color(0.55f, 0.2f, 0.12f), 0.6f); stg.crystalColor = new Color(1f, 0.55f, 0.2f); }
            if (boss)
            {
                stg.ambientColor = ch == 2 ? new Color(0.06f, 0.01f, 0.01f) : new Color(0.45f, 0.08f, 0.08f);
                stg.crystalColor = new Color(1f, 0.25f + t * 0.4f, 0.2f);
            }
            stg.descEn = AdvancedDesc(stg, "Fly {0} m at {1:0.0} m/s through a {2:0.0} m gap.", "en");
            stg.descKo = AdvancedDesc(stg, "{0}m를 {1:0.0}m/s로, 폭 {2:0.0}m 통로를 비행하세요.", "ko");
            stg.descJa = AdvancedDesc(stg, "{0}mを{1:0.0}m/sで、幅{2:0.0}mの通路を飛び抜けましょう。", "ja");
            stg.descEs = AdvancedDesc(stg, "Vuela {0} m a {1:0.0} m/s por un paso de {2:0.0} m.", "es");
            list.Add(stg);
        }
        stages = list.ToArray();
    }

    private string AdvancedDesc(StageData s, string fmt, string code)
    {
        // English text goes through the zh/fr table at stage-build time, like the hand-made stages do.
        var parts = new List<string>();
        if (s.chapter == 1) parts.Add(Hz(code, "ice: thrust responds slowly", "얼음: 추진이 느리게 먹혀요", "氷：推進の効きが遅い", "hielo: el impulso responde lento"));
        if (s.chapter == 2) parts.Add(Hz(code, "darkness: only your headlight", "어둠: 헤드라이트만 보여요", "闇：見えるのはヘッドライトだけ", "oscuridad: solo tu faro"));
        if (s.chapter == 3) parts.Add(Hz(code, "collapse: the passage narrows", "붕괴: 통로가 점점 좁아져요", "崩落：通路がだんだん狭まる", "derrumbe: el paso se estrecha"));
        if (s.isBoss) parts.Add(Hz(code, "Wyrm chase", "지룡 추격", "地龍の追撃", "persecución del gusano"));
        if (s.hasWind) parts.Add(Hz(code, "wind", "돌풍", "突風", "viento"));
        if (s.hasGravityFlip) parts.Add(Hz(code, "gravity flips", "중력 역전", "重力反転", "gravedad invertida"));
        if (s.hasMovingLasers) parts.Add(Hz(code, "lasers", "레이저", "レーザー", "láseres"));
        if (s.hasFallingDebris) parts.Add(Hz(code, "falling debris", "낙석", "落石", "derrumbes"));
        string head = string.Format(code == "en" ? OiyoI18n.En(fmt) : fmt, s.targetDistance.ToString("0"), s.baseSpeed, s.caveGap);
        string label = code == "ko" ? "위험" : code == "ja" ? "危険" : code == "es" ? "Peligros" : OiyoI18n.En("Hazards");
        string sep = code == "ja" ? "・" : ", ";
        return parts.Count == 0 ? head : head + " " + label + ": " + string.Join(sep, parts);
    }

    private static string Hz(string code, string en, string ko, string ja, string es)
    {
        return code == "ko" ? ko : code == "ja" ? ja : code == "es" ? es : OiyoI18n.En(en);
    }

    private string GetText(string ko, string en, string ja, string es)
    {
        switch (lang)
        {
            case CaveLanguage.KO: return ko;
            case CaveLanguage.EN: return OiyoI18n.En(en);
            case CaveLanguage.JA: return ja;
            case CaveLanguage.ES: return es;
            default: return en;
        }
    }

    private string GetStageName(StageData s)
    {
        switch (lang)
        {
            case CaveLanguage.KO: return s.nameKo;
            case CaveLanguage.EN: return OiyoI18n.En(s.nameEn);
            case CaveLanguage.JA: return s.nameJa;
            case CaveLanguage.ES: return s.nameEs;
            default: return s.nameEn;
        }
    }

    private string GetStageDesc(StageData s)
    {
        switch (lang)
        {
            case CaveLanguage.KO: return s.descKo;
            case CaveLanguage.EN: return OiyoI18n.En(s.descEn);
            case CaveLanguage.JA: return s.descJa;
            case CaveLanguage.ES: return s.descEs;
            default: return s.descEn;
        }
    }
}
