using System;
using System.Collections.Generic;
using UnityEngine;

public class TwoHandsPlayer : MonoBehaviour
{
    public enum Language { KO, EN, JA, ES }
    private Language currentLang = Language.KO;

    // Page language beyond the game's own four (scripts/unity/oiyo-i18n).
    string LangCode() => currentLang == Language.EN ? OiyoI18n.ForEnglish : currentLang.ToString().ToLowerInvariant();
    string U(string en) => OiyoI18n.Ui(en, LangCode());
    string F(string en, params object[] args) => string.Format(U(en), args);

    public enum ObstacleType { Spike, SyncRing, ShieldOrb, BossLaser }

    public class TrackObstacle
    {
        public bool isRightTrack; // false: Left Track (Cyan), true: Right Track (Magenta)
        public int lane; // 0: inner/left, 1: outer/right
        public float zDistance;
        public ObstacleType type;
        public GameObject go;
        public bool isCollected = false;
        public bool isPassed = false;
    }

    public class ParticleDebris
    {
        public Vector3 position;
        public Vector3 velocity;
        public Color color;
        public float life;
        public GameObject go;
    }

    public class StageData
    {
        public int id;
        public string titleKo;
        public string titleEn;
        public string titleJa;
        public string titleEs;
        public string descKo;
        public string descEn;
        public string descJa;
        public string descEs;
        public float targetDistance;
        public float trackSpeed;
        public bool isMirrored;
        public bool isQuantumInvert;
        public int chapter; // 0 for stages 1-12; 1 crossed hands, 2 fog, 3 flipping right hand
        public Action<List<TrackObstacle>, Transform> generatePattern;
    }

    // Camera & Track Setup
    private Camera mainCam;
    private Vector3 camOriginPos;
    private float shakeTrauma = 0f;

    // Track Coordinates
    // Left Track centered at X = -2.4f (Lane 0: -3.0f, Lane 1: -1.8f)
    // Right Track centered at X = +2.4f (Lane 0: +1.8f, Lane 1: +3.0f)
    private readonly float[] LeftLanesX = { -3.1f, -1.7f };
    private readonly float[] RightLanesX = { 1.7f, 3.1f };

    // Player State
    private int leftLane = 0;
    private int rightLane = 0;
    private Vector3 leftOrbPos;
    private Vector3 rightOrbPos;
    private GameObject leftOrbGo;
    private GameObject rightOrbGo;
    private GameObject leftShieldGo;
    private GameObject rightShieldGo;
    private bool hasLeftShield = false;
    private bool hasRightShield = false;

    // Game Flow
    private List<TrackObstacle> obstacles = new List<TrackObstacle>();
    private List<ParticleDebris> particles = new List<ParticleDebris>();
    private List<StageData> stages = new List<StageData>();

    private int currentStageIndex = 0;
    private float currentDistance = 0f;
    private int score = 0;
    private int dualSyncCount = 0;
    private int combo = 0;
    private int lives = 3;
    private bool isGameOver = false;
    private bool isVictory = false;
    private bool showStageSelect = false;
    private Vector2 stageSelectScroll;
    private float trackSpeed = 16f;

    // Sync Gate Tracking
    private float lastLeftRingTime = -1f;
    private float lastRightRingTime = -1f;

    // Toast & Audio
    private string toastMessage = "";
    private float toastTimer = 0f;
    private AudioSource audioSource;
    private bool soundEnabled = true;

    // chapter 3: the right hand's directions flip every FlipEvery seconds, with a warning for the last FlipWarn
    // a plain literal: build-fonts.py reads glyphs from string literals, and a quote nested inside $"..." hid both
    // the heart and the rest of that line's text from it (the HUD showed "점 :" with no hearts)
    private const string Heart = "♥";
    private const float FlipEvery = 7f, FlipWarn = 1.5f, FogSight = 26f;
    private float flipT;
    private bool flipped;

    // play checks (?oiyotest=1)
    private bool testLog;
    private int autoMode;
    private float testT, autoT;

    private void Awake()
    {
        switch (OiyoLang.Pick("ko", "en", "ja", "es")) { case "en": currentLang = Language.EN; break; case "ja": currentLang = Language.JA; break; case "es": currentLang = Language.ES; break; default: currentLang = Language.KO; break; }
        InitCamera();
        InitAudio();
        InitStages();
        CreateTrackVisuals();
        CreatePlayerVisuals();
        StartStage(0);
        string url = Application.absoluteURL ?? "";
        testLog = url.Contains("oiyotest=1");
        if (testLog)
        {
            int qi = url.IndexOf("oiyostage=", StringComparison.Ordinal);
            if (qi >= 0)
            {
                int n = 0, k = qi + 10;
                while (k < url.Length && char.IsDigit(url[k])) n = n * 10 + (url[k++] - '0');
                if (n >= 1) StartStage(n - 1);
            }
            autoMode = url.Contains("oiyoauto=1") ? 1 : url.Contains("oiyoauto=2") ? 2 : 0;
        }
    }

    private void InitCamera()
    {
        mainCam = Camera.main;
        if (mainCam == null)
        {
            var camGo = new GameObject("MainCamera");
            mainCam = camGo.AddComponent<Camera>();
        }
        mainCam.orthographic = false;
        mainCam.fieldOfView = 58;
        mainCam.transform.position = new Vector3(0f, 4.6f, -6.5f);
        mainCam.transform.rotation = Quaternion.Euler(22f, 0f, 0f);
        mainCam.backgroundColor = new Color(0.02f, 0.03f, 0.07f, 1f);
        mainCam.clearFlags = CameraClearFlags.SolidColor;
        camOriginPos = mainCam.transform.position;

        // Ambient Directional Light
        var lightGo = new GameObject("DirectionalLight");
        var light = lightGo.AddComponent<Light>();
        light.type = LightType.Directional;
        light.transform.rotation = Quaternion.Euler(50f, -25f, 0f);
        light.color = new Color(0.9f, 0.95f, 1.0f);
        light.intensity = 1.3f;
    }

    private void InitAudio()
    {
        audioSource = gameObject.AddComponent<AudioSource>();
        audioSource.playOnAwake = false;
    }

    // ---- Painted art (scripts/make_art.py -> Resources/TH/Art) ----
    private readonly List<Material> trackMats = new List<Material>();

    private static Material ArtMat(string tex, Color tint, bool blended = false)
    {
        var sh = blended ? null : Shader.Find("OIYO/UnlitCutout");
        var m = new Material(sh != null ? sh : Shader.Find("Sprites/Default"));
        var t = Resources.Load<Texture2D>("TH/Art/" + tex);
        if (t != null) { t.wrapMode = TextureWrapMode.Clamp; m.mainTexture = t; }
        m.color = tint;
        return m;
    }

    // Camera-facing painted card (the camera never turns, so set once).
    private GameObject ArtCard(string name, Material mat)
    {
        var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
        go.name = name;
        Destroy(go.GetComponent<Collider>());
        go.transform.rotation = mainCam.transform.rotation;
        go.GetComponent<MeshRenderer>().material = mat;
        return go;
    }

    private void CreateTrackVisuals()
    {
        // two-moon night sky far down the tracks
        var skyMat = ArtMat("sky", Color.white);
        skyMat.renderQueue = 1000;
        var sky = ArtCard("NightSky", skyMat);
        sky.transform.rotation = Quaternion.identity;
        sky.transform.position = new Vector3(0f, 2f, 70f);
        sky.transform.localScale = new Vector3(110f, 55f, 1f);

        // Left Track Bed (Cyan glow lines)
        CreateTrackBed(new Vector3(-2.4f, 0f, 20f), new Vector3(2.6f, 0.1f, 80f), new Color(0.05f, 0.12f, 0.25f), new Color(0.1f, 0.8f, 1.0f));

        // Right Track Bed (Magenta glow lines)
        CreateTrackBed(new Vector3(2.4f, 0f, 20f), new Vector3(2.6f, 0.1f, 80f), new Color(0.22f, 0.05f, 0.18f), new Color(1.0f, 0.2f, 0.7f));

        // Central Divider Ridge
        var divider = GameObject.CreatePrimitive(PrimitiveType.Cube);
        divider.name = "CentralDivider";
        divider.transform.position = new Vector3(0f, 0.25f, 20f);
        divider.transform.localScale = new Vector3(0.4f, 0.5f, 80f);
        var mat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default"));
        mat.color = new Color(0.2f, 0.3f, 0.5f);
        divider.GetComponent<MeshRenderer>().material = mat;
    }

    private void CreateTrackBed(Vector3 pos, Vector3 scale, Color baseCol, Color neonBorder)
    {
        var bed = GameObject.CreatePrimitive(PrimitiveType.Cube);
        bed.name = "TrackBed";
        bed.transform.position = pos;
        bed.transform.localScale = scale;
        // neon grid tinted toward the border colour, scrolled as you run (see AdvanceDistance)
        var mat = ArtMat("track", Color.Lerp(baseCol * 3f, neonBorder, 0.45f));
        mat.mainTexture.wrapMode = TextureWrapMode.Repeat;
        mat.mainTextureScale = new Vector2(1f, scale.z / 2.6f);
        trackMats.Add(mat);
        bed.GetComponent<MeshRenderer>().material = mat;

        // Side neon borders
        CreateNeonBorder(new Vector3(pos.x - scale.x * 0.5f, pos.y + 0.1f, pos.z), scale.z, neonBorder);
        CreateNeonBorder(new Vector3(pos.x + scale.x * 0.5f, pos.y + 0.1f, pos.z), scale.z, neonBorder);
    }

    private void CreateNeonBorder(Vector3 pos, float length, Color col)
    {
        var border = GameObject.CreatePrimitive(PrimitiveType.Cube);
        border.name = "NeonBorder";
        border.transform.position = pos;
        border.transform.localScale = new Vector3(0.12f, 0.22f, length);
        var mat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default"));
        mat.color = col;
        border.GetComponent<MeshRenderer>().material = mat;
    }

    private void CreatePlayerVisuals()
    {
        // Painted orbs with bubble shields (cards facing the camera)
        leftOrbGo = ArtCard("LeftOrb", ArtMat("orb_cyan", Color.white, true));
        leftOrbGo.transform.localScale = Vector3.one * 0.95f;
        leftShieldGo = ArtCard("LeftShield", ArtMat("bubble", new Color(0.4f, 0.95f, 1f, 0.9f), true));
        leftShieldGo.transform.SetParent(leftOrbGo.transform, false);
        leftShieldGo.transform.localRotation = Quaternion.identity;
        leftShieldGo.transform.localPosition = new Vector3(0f, 0f, -0.01f);
        leftShieldGo.transform.localScale = Vector3.one * 1.4f;
        leftShieldGo.SetActive(false);

        rightOrbGo = ArtCard("RightOrb", ArtMat("orb_pink", Color.white, true));
        rightOrbGo.transform.localScale = Vector3.one * 0.95f;
        rightShieldGo = ArtCard("RightShield", ArtMat("bubble", new Color(1f, 0.5f, 0.85f, 0.9f), true));
        rightShieldGo.transform.SetParent(rightOrbGo.transform, false);
        rightShieldGo.transform.localRotation = Quaternion.identity;
        rightShieldGo.transform.localPosition = new Vector3(0f, 0f, -0.01f);
        rightShieldGo.transform.localScale = Vector3.one * 1.4f;
        rightShieldGo.SetActive(false);
    }

    private void InitStages()
    {
        stages.Add(new StageData
        {
            id = 1,
            titleKo = "평행의 각성", titleEn = "Parallel Awakening", titleJa = "並行の覚醒", titleEs = "Despertar Paralelo",
            descKo = "양손의 기본 조작. 왼손은 A/D, 오른손은 좌우 화살표로 장애물을 피하세요.",
            descEn = "Basic bilateral control. Left: A/D, Right: Left/Right arrows.",
            descJa = "両手の基本操作。左手はA/D、右手は矢印キーで障害物を回避。",
            descEs = "Control bilateral básico. Izq: A/D, Der: Flechas Izq/Der.",
            targetDistance = 350f, trackSpeed = 16f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateIntervalObstacles(list, parent, 350f, 25f, 0.15f, 0.25f)
        });

        stages.Add(new StageData
        {
            id = 2,
            titleKo = "교차 리듬", titleEn = "Alternate Rhythm", titleJa = "交差リズム", titleEs = "Ritmo Alterno",
            descKo = "엇박자로 쏟아지는 장애물. 왼손과 오른손의 독립적인 타이밍을 유지하세요.",
            descEn = "Syncopated hazards. Maintain independent timing for both hands.",
            descJa = "交互に押し寄せる障害物。左手と右手で独立したリズムを保て。",
            descEs = "Obstáculos sincopados. Mantén tiempos independientes en ambas manos.",
            targetDistance = 450f, trackSpeed = 17f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateAlternatingObstacles(list, parent, 450f, 22f)
        });

        stages.Add(new StageData
        {
            id = 3,
            titleKo = "양손 동시 통과", titleEn = "Dual Sync Gates", titleJa = "両手同時通過", titleEs = "Puertas de Sincronía",
            descKo = "골든 링을 양손으로 동시에 획득하여 듀얼 싱크 콤보를 달성하세요!",
            descEn = "Collect golden rings simultaneously with both hands for sync combos!",
            descJa = "ゴールデンリングを両手で同時に獲得し、デュアルシンクを決めろ！",
            descEs = "¡Recoge anillos dorados a la vez con ambas manos para lograr combos!",
            targetDistance = 550f, trackSpeed = 18f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateSyncGatePattern(list, parent, 550f, 24f)
        });

        stages.Add(new StageData
        {
            id = 4,
            titleKo = "거울 차원", titleEn = "Mirror Dimension", titleJa = "ミラー・ディメンション", titleEs = "Dimensión Espejo",
            descKo = "완벽한 좌우 대칭 장애물. 양손을 안쪽/바깥쪽으로 대칭 이동해야 합니다.",
            descEn = "Symmetric hazard walls. Move both hands symmetrically in or out.",
            descJa = "完全左右対称の障害物。両手を内側・外側へ対称に動かせ。",
            descEs = "Paredes simétricas. Mueve ambas manos simétricamente hacia dentro o fuera.",
            targetDistance = 680f, trackSpeed = 18.5f, isMirrored = true, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateMirrorPattern(list, parent, 680f, 20f)
        });

        stages.Add(new StageData
        {
            id = 5,
            titleKo = "양자 반전", titleEn = "Quantum Inversion", titleJa = "量子反転", titleEs = "Inversión Cuántica",
            descKo = "인지 트위스트! 오른손 조작 방향이 반대로 적용됩니다.",
            descEn = "Cognitive twist! Right hand steering inputs are inverted.",
            descJa = "認知ツイスト！右手の操作方向が反転します。",
            descEs = "¡Giro cognitivo! Los controles de la mano derecha están invertidos.",
            targetDistance = 800f, trackSpeed = 19f, isMirrored = false, isQuantumInvert = true,
            generatePattern = (list, parent) => GenerateIntervalObstacles(list, parent, 800f, 20f, 0.2f, 0.3f)
        });

        stages.Add(new StageData
        {
            id = 6,
            titleKo = "초고속 오버드라이브", titleEn = "Speedway Overdrive", titleJa = "オーバードライブ", titleEs = "Sobremarcha Veloz",
            descKo = "1.5배 가속 전장! 눈 깜짝할 사이에 다가오는 장애물을 전광석화로 회피.",
            descEn = "1.5x accelerated track! Lightning fast reaction time required.",
            descJa = "1.5倍加速戦場！電光石火の反射神経で障害物をかわせ。",
            descEs = "¡Pista a 1.5x de velocidad! Reacciona a la velocidad del rayo.",
            targetDistance = 950f, trackSpeed = 23.5f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateIntervalObstacles(list, parent, 950f, 26f, 0.2f, 0.3f)
        });

        stages.Add(new StageData
        {
            id = 7,
            titleKo = "지뢰와 보호막", titleEn = "Shield & Hazards", titleJa = "シールドと地雷", titleEs = "Escudo y Peligros",
            descKo = "고밀도 지뢰밭. 블루 쉴드를 전략적으로 획득하여 돌파구를 만드세요.",
            descEn = "Dense minefields. Secure blue shields strategically to survive.",
            descJa = "高密度地雷原。青いシールドを戦略的に確保して突破口を開け。",
            descEs = "Campos de minas densos. Consigue escudos azules para sobrevivir.",
            targetDistance = 1100f, trackSpeed = 20f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateShieldHazardPattern(list, parent, 1100f, 18f)
        });

        stages.Add(new StageData
        {
            id = 8,
            titleKo = "인지 비대칭", titleEn = "Cognitive Asymmetry", titleJa = "認知非対称", titleEs = "Asimetría Cognitiva",
            descKo = "왼손은 느리고 둔중한 리듬, 오른손은 숨 쉴 틈 없는 연속 회피.",
            descEn = "Slow heavy beats on the left, rapid-fire dodges on the right.",
            descJa = "左手は重くゆったり、右手は休む暇のない連続回避。",
            descEs = "Ritmo pesado a la izquierda, esquivas frenéticas a la derecha.",
            targetDistance = 1250f, trackSpeed = 20.5f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateAsymmetricPattern(list, parent, 1250f)
        });

        stages.Add(new StageData
        {
            id = 9,
            titleKo = "사이버 보스: 듀얼 골리앗", titleEn = "Boss: Dual Goliath", titleJa = "ボス：デュアル・ゴリアテ", titleEs = "Jefe: Goliat Dual",
            descKo = "보스 거대 레이저 출현! 양쪽 트랙으로 번갈아 발사되는 빔을 회피하라.",
            descEn = "Massive Boss Laser! Dodge alternating beam sweeps on both tracks.",
            descJa = "巨大ボスレーザー出現！両トラックへ交互に放たれる極太ビームをかわせ。",
            descEs = "¡Láser de Jefe masivo! Esquiva los barridos de rayos en ambas pistas.",
            targetDistance = 1400f, trackSpeed = 21f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateBossPattern(list, parent, 1400f)
        });

        stages.Add(new StageData
        {
            id = 10,
            titleKo = "하이퍼 시냅스", titleEn = "Hyper Synapse", titleJa = "ハイパー・シナプス", titleEs = "Híper Sinapsis",
            descKo = "양손 뇌 분할 멀티태스킹의 극한! 고난도 연속 복합 장애물.",
            descEn = "Extreme split-brain multitasking! Complex consecutive gauntlets.",
            descJa = "両脳分割マルチタスクの極致！超難関の連続複合障害物。",
            descEs = "¡Multitarea cerebral extrema! Desafíos consecutivos complejos.",
            targetDistance = 1600f, trackSpeed = 22f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateIntervalObstacles(list, parent, 1600f, 16f, 0.25f, 0.35f)
        });

        stages.Add(new StageData
        {
            id = 11,
            titleKo = "카오스 인버전", titleEn = "Chaos Inversion", titleJa = "カオス・インバージョン", titleEs = "Inversión Caótica",
            descKo = "양자 반전과 초고속 엇박자의 악마적 융합 전장.",
            descEn = "Devilish combination of quantum inversion and high-speed alternate rhythm.",
            descJa = "量子反転と超高速交差リズムが融合した悪魔の戦場。",
            descEs = "Combinación diabólica de inversión cuántica y velocidad extrema.",
            targetDistance = 1800f, trackSpeed = 22.5f, isMirrored = false, isQuantumInvert = true,
            generatePattern = (list, parent) => GenerateAlternatingObstacles(list, parent, 1800f, 17f)
        });

        stages.Add(new StageData
        {
            id = 12,
            titleKo = "초월한 정신", titleEn = "Transcendent Mind", titleJa = "超越せし精神", titleEs = "Mente Trascendente",
            descKo = "12단계 최종 마스터 결전! 두 손의 완전한 조화와 반사 신경의 피날레.",
            descEn = "Stage 12 Grand Master Finale! Complete bilateral harmony and reflex mastery.",
            descJa = "ステージ12最終決戦！両手の完全な調和と反射神経のフィナーレ。",
            descEs = "¡Gran Final de la Etapa 12! Armonía bilateral absoluta y reflejos supremos.",
            targetDistance = 2000f, trackSpeed = 24f, isMirrored = false, isQuantumInvert = false,
            generatePattern = (list, parent) => GenerateFinalePattern(list, parent, 2000f)
        });

        AddAdvancedStages();
    }

    // Stages 13-30 (2026-12-03): three chapters of six with a rule each, instead of one formula that only got faster.
    // Crossed wires: each hand's keys and touch side steer the other track. Fog: obstacles show only within 26 m.
    // Flip: the right hand's left and right swap every 7 s, with a 1.5 s warning. The sixth stage of each chapter is a
    // boss: a beam fills a whole track and only the shield picked up just before it gets through.
    private void AddAdvancedStages()
    {
        string[][] titles = new string[][]
        {
            new[] { "Crossed Wires", "교차 배선", "クロス配線", "Cables Cruzados" },
            new[] { "Swapped Hands", "바뀐 두 손", "入れ替わる両手", "Manos Cambiadas" },
            new[] { "Left Is Right", "왼쪽이 오른쪽", "左が右", "La Izquierda Es la Derecha" },
            new[] { "Cross Talk", "혼선", "混線", "Interferencia" },
            new[] { "Tangled Signals", "엉킨 신호", "もつれた信号", "Señales Enredadas" },
            new[] { "Boss: Twin Colossus", "보스: 쌍둥이 거상", "ボス：双子の巨像", "Jefe: Coloso Gemelo" },
            new[] { "Into the Fog", "안개 속으로", "霧の中へ", "Hacia la Niebla" },
            new[] { "Grey Lanes", "잿빛 차선", "灰色のレーン", "Carriles Grises" },
            new[] { "Short Sight", "짧은 시야", "短い視界", "Vista Corta" },
            new[] { "Fog Bank", "안개 둑", "霧の壁", "Banco de Niebla" },
            new[] { "Blind Rhythm", "보이지 않는 박자", "見えないリズム", "Ritmo a Ciegas" },
            new[] { "Boss: Mist Hydra", "보스: 안개 히드라", "ボス：霧のヒドラ", "Jefe: Hidra de Niebla" },
            new[] { "Phase Shift", "위상 전환", "位相シフト", "Cambio de Fase" },
            new[] { "Flip Clock", "뒤집히는 시계", "反転する時計", "Reloj Invertido" },
            new[] { "Quantum Pulse", "양자 맥박", "量子パルス", "Pulso Cuántico" },
            new[] { "Unstable Right", "불안한 오른손", "不安定な右手", "Derecha Inestable" },
            new[] { "Ambidextrous Apex", "양손잡이의 정점", "両利きの頂点", "Cima Ambidiestra" },
            new[] { "Boss: Singular Mind", "보스: 하나의 정신", "ボス：ひとつの精神", "Jefe: Mente Única" },
        };
        string[] ruleEn = { "", "each hand steers the other track", "obstacles show only up close", "the right hand flips now and then" };
        string[] ruleKo = { "", "손마다 반대쪽 트랙을 움직여요", "장애물이 가까이 와야 보여요", "가끔 오른손 방향이 뒤집혀요" };
        string[] ruleJa = { "", "左右の手が反対側のトラックを動かす", "障害物は近づくまで見えない", "ときどき右手の向きが反転する" };
        string[] ruleEs = { "", "cada mano guía la otra pista", "los obstáculos solo se ven de cerca", "la mano derecha se invierte a ratos" };
        for (int k = 1; k <= titles.Length; k++)
        {
            int n = 12 + k;
            int ch = (k - 1) / 6 + 1;
            int stp = (k - 1) % 6;
            float dist = 2000f + stp * 150f + ch * 150f;   // 2150 .. 2900
            float speed = 22.5f + stp * 0.5f + ch * 0.8f;   // 23.3 .. 27.4
            float tight = stp * 0.4f + ch * 0.5f;
            var tt = titles[k - 1];
            Action<List<TrackObstacle>, Transform> gen;
            switch (stp)
            {
                case 0: gen = (l, p) => GenerateIntervalObstacles(l, p, dist, 17f - tight, 0.2f, 0.3f); break;
                case 1: gen = (l, p) => GenerateAlternatingObstacles(l, p, dist, 18f - tight); break;
                case 2: gen = (l, p) => GenerateSyncGatePattern(l, p, dist, 22f - tight); break;
                case 3: gen = (l, p) => GenerateShieldHazardPattern(l, p, dist, 19f - tight); break;
                case 4: gen = (l, p) => GenerateFinalePattern(l, p, dist, 16f - tight * 0.5f); break;
                default: gen = (l, p) => GenerateBossPattern(l, p, dist, 22f - tight); break;
            }
            stages.Add(new StageData
            {
                id = n,
                chapter = ch,
                titleEn = tt[0], titleKo = tt[1], titleJa = tt[2], titleEs = tt[3],
                descEn = string.Format("Stage {0}: {1:0} m at {2:0.0} m/s.", n, dist, speed) + " " + ruleEn[ch],
                descKo = string.Format("{0}단계: {2:0.0} m/s로 {1:0} m.", n, dist, speed) + " " + ruleKo[ch],
                descJa = string.Format("ステージ{0}：{2:0.0} m/sで{1:0} m。", n, dist, speed) + " " + ruleJa[ch],
                descEs = string.Format("Etapa {0}: {1:0} m a {2:0.0} m/s.", n, dist, speed) + " " + ruleEs[ch],
                targetDistance = dist, trackSpeed = speed, isMirrored = false, isQuantumInvert = false,
                generatePattern = gen
            });
        }
    }

    private void StartStage(int stageIdx)
    {
        currentStageIndex = Mathf.Clamp(stageIdx, 0, stages.Count - 1);
        var st = stages[currentStageIndex];
        currentDistance = 0f;
        trackSpeed = st.trackSpeed;
        leftLane = 0;
        rightLane = 0;
        hasLeftShield = false;
        hasRightShield = false;
        combo = 0;
        lives = 3; // every stage starts whole (a crash on one stage no longer follows you into the next)
        isGameOver = false;
        isVictory = false;
        flipT = 0f;
        flipped = false;
        lastLeftRingTime = -1f;
        lastRightRingTime = -2f;
        autoT = 0f;
        if (mainCam != null) mainCam.backgroundColor = st.chapter == 2 ? new Color(0.16f, 0.17f, 0.2f, 1f) : new Color(0.02f, 0.03f, 0.07f, 1f);

        // Clear existing obstacles and particles
        foreach (var ob in obstacles) if (ob.go != null) Destroy(ob.go);
        obstacles.Clear();

        foreach (var p in particles) if (p.go != null) Destroy(p.go);
        particles.Clear();

        // Generate Stage Obstacles
        st.generatePattern(obstacles, transform);

        UpdateOrbPositions(true);
        ShowToast($"{GetLocalizedStageTitle(st)} - {U("START!")}");
        PlayTone(523.25f, 0.15f, 0f); // Center C5
    }

    private void GenerateIntervalObstacles(List<TrackObstacle> list, Transform parent, float maxDist, float interval, float shieldChance, float syncChance)
    {
        for (float z = 30f; z < maxDist; z += interval)
        {
            float roll = UnityEngine.Random.value;
            if (roll < syncChance)
            {
                // Sync Gate on both tracks at same Z
                int lLane = UnityEngine.Random.Range(0, 2);
                int rLane = UnityEngine.Random.Range(0, 2);
                CreateObstacle(list, false, lLane, z, ObstacleType.SyncRing, parent);
                CreateObstacle(list, true, rLane, z, ObstacleType.SyncRing, parent);
            }
            else if (roll < syncChance + shieldChance)
            {
                bool right = UnityEngine.Random.value > 0.5f;
                CreateObstacle(list, right, UnityEngine.Random.Range(0, 2), z, ObstacleType.ShieldOrb, parent);
            }
            else
            {
                // Regular Spikes
                CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z, ObstacleType.Spike, parent);
                CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z + UnityEngine.Random.Range(-3f, 3f), ObstacleType.Spike, parent);
            }
        }
    }

    private void GenerateAlternatingObstacles(List<TrackObstacle> list, Transform parent, float maxDist, float interval)
    {
        for (float z = 30f; z < maxDist; z += interval)
        {
            // Left spike, followed by Right spike offset by half interval
            CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z, ObstacleType.Spike, parent);
            CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z + interval * 0.5f, ObstacleType.Spike, parent);

            if (z % (interval * 3) < interval)
            {
                CreateObstacle(list, false, 0, z + interval * 0.25f, ObstacleType.SyncRing, parent);
                CreateObstacle(list, true, 0, z + interval * 0.25f, ObstacleType.SyncRing, parent);
            }
        }
    }

    private void GenerateSyncGatePattern(List<TrackObstacle> list, Transform parent, float maxDist, float interval)
    {
        for (float z = 25f; z < maxDist; z += interval)
        {
            int lLane = (int)(z / interval) % 2;
            int rLane = (int)(z / interval) % 2;

            // Spikes on other lanes, rings on target lanes
            CreateObstacle(list, false, lLane, z, ObstacleType.SyncRing, parent);
            CreateObstacle(list, true, rLane, z, ObstacleType.SyncRing, parent);

            CreateObstacle(list, false, 1 - lLane, z, ObstacleType.Spike, parent);
            CreateObstacle(list, true, 1 - rLane, z, ObstacleType.Spike, parent);
        }
    }

    private void GenerateMirrorPattern(List<TrackObstacle> list, Transform parent, float maxDist, float interval)
    {
        for (float z = 30f; z < maxDist; z += interval)
        {
            int mirrorType = UnityEngine.Random.Range(0, 2);
            if (mirrorType == 0)
            {
                // Both inner lanes have spikes (must move to outer lanes)
                CreateObstacle(list, false, 1, z, ObstacleType.Spike, parent); // left track outer is 0, inner is 1
                CreateObstacle(list, true, 0, z, ObstacleType.Spike, parent);  // right track inner is 0, outer is 1
            }
            else
            {
                // Both outer lanes have spikes (must move to inner lanes)
                CreateObstacle(list, false, 0, z, ObstacleType.Spike, parent);
                CreateObstacle(list, true, 1, z, ObstacleType.Spike, parent);
            }
        }
    }

    private void GenerateShieldHazardPattern(List<TrackObstacle> list, Transform parent, float maxDist, float interval)
    {
        for (float z = 25f; z < maxDist; z += interval)
        {
            CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z, ObstacleType.ShieldOrb, parent);
            CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z + 6f, ObstacleType.Spike, parent);
            CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z + 3f, ObstacleType.ShieldOrb, parent);
            CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z + 9f, ObstacleType.Spike, parent);
        }
    }

    private void GenerateAsymmetricPattern(List<TrackObstacle> list, Transform parent, float maxDist)
    {
        // Left hand has slow spaced obstacles (every 35m)
        for (float z = 30f; z < maxDist; z += 35f)
        {
            CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z, ObstacleType.Spike, parent);
            CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z + 15f, ObstacleType.SyncRing, parent);
        }
        // Right hand has fast rapid obstacles (every 14m)
        for (float z = 25f; z < maxDist; z += 14f)
        {
            CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z, ObstacleType.Spike, parent);
        }
    }

    private void GenerateBossPattern(List<TrackObstacle> list, Transform parent, float maxDist, float step = 22f)
    {
        for (float z = 30f; z < maxDist; z += step)
        {
            bool isBossLaser = (z % (step * 2f) < step);
            if (isBossLaser)
            {
                // Giant Boss Beam on one full track
                // the beam fills a whole track, so a shield waits on that track 12 m before it (before 2026-12-03
                // there was none and every beam cost a life: boss stages could not be cleared)
                bool rightBeam = UnityEngine.Random.value > 0.5f;
                CreateObstacle(list, rightBeam, UnityEngine.Random.Range(0, 2), z - 12f, ObstacleType.ShieldOrb, parent);
                CreateObstacle(list, rightBeam, 0, z, ObstacleType.BossLaser, parent);
                CreateObstacle(list, rightBeam, 1, z, ObstacleType.BossLaser, parent);
            }
            else
            {
                CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z, ObstacleType.SyncRing, parent);
                CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z, ObstacleType.SyncRing, parent);
            }
        }
    }

    private void GenerateFinalePattern(List<TrackObstacle> list, Transform parent, float maxDist, float step = 15f)
    {
        for (float z = 25f; z < maxDist; z += step)
        {
            CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z, ObstacleType.Spike, parent);
            CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z + step / 3f, ObstacleType.Spike, parent);
            if (z % (step * 2f) < step)
            {
                CreateObstacle(list, false, UnityEngine.Random.Range(0, 2), z + 10f, ObstacleType.SyncRing, parent);
                CreateObstacle(list, true, UnityEngine.Random.Range(0, 2), z + 10f, ObstacleType.SyncRing, parent);
            }
        }
    }

    private void CreateObstacle(List<TrackObstacle> list, bool rightTrack, int lane, float z, ObstacleType type, Transform parent)
    {
        var ob = new TrackObstacle
        {
            isRightTrack = rightTrack,
            lane = Mathf.Clamp(lane, 0, 1),
            zDistance = z,
            type = type
        };

        float x = rightTrack ? RightLanesX[ob.lane] : LeftLanesX[ob.lane];
        string art = type == ObstacleType.SyncRing ? "ring" : type == ObstacleType.ShieldOrb ? "shield_pickup" : type == ObstacleType.BossLaser ? "laser" : "spike";
        var go = ArtCard("Obstacle_" + type, ArtMat(art, Color.white));
        go.transform.position = new Vector3(x, 0.45f, z);

        Color col = Color.red;
        if (type == ObstacleType.Spike)
        {
            go.transform.localScale = new Vector3(1.0f, 1.0f, 1f);
            col = new Color(1f, 0.2f, 0.25f);
        }
        else if (type == ObstacleType.SyncRing)
        {
            go.transform.localScale = new Vector3(1.2f, 1.2f, 1f);
            col = new Color(1.0f, 0.85f, 0.1f);
        }
        else if (type == ObstacleType.ShieldOrb)
        {
            go.transform.localScale = new Vector3(0.95f, 0.95f, 1f);
            col = new Color(0.2f, 0.8f, 1.0f);
        }
        else if (type == ObstacleType.BossLaser)
        {
            go.transform.localScale = new Vector3(1.3f, 1.5f, 1f);
            col = new Color(1.0f, 0.1f, 0.9f);
        }

        go.transform.SetParent(parent);
        ob.go = go;

        list.Add(ob);
    }

    private void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.TrackEnded("two-hands", isGameOver || isVictory, isVictory, score);
        TestTick();
        // a portrait phone must still see both outer lanes (x = ±3.1): widen the view until 29° each side fits
        if (mainCam != null)
            mainCam.fieldOfView = Mathf.Clamp(2f * Mathf.Atan(Mathf.Tan(29f * Mathf.Deg2Rad) / Mathf.Max(0.3f, mainCam.aspect)) * Mathf.Rad2Deg, 58f, 95f);
        if (isGameOver || isVictory || showStageSelect) return;

        if (stages[currentStageIndex].chapter == 3 && (flipT += Time.deltaTime) >= FlipEvery)
        {
            flipT = 0f;
            flipped = !flipped;
            shakeTrauma = Mathf.Max(shakeTrauma, 0.15f);
            PlayTone(300f, 0.12f, 0.7f);
            ShowToast(U("RIGHT HAND FLIPPED!"));
        }
        if (autoMode > 0) AutoPlay();
        HandleInput();
        AdvanceDistance();
        UpdateOrbPositions(false);
        UpdateObstacles();
        UpdateParticles();
        UpdateCameraShake();

        if (toastTimer > 0f) toastTimer -= Time.deltaTime;

        // Check Victory
        var st = stages[currentStageIndex];
        if (currentDistance >= st.targetDistance)
        {
            isVictory = true;
            PlayTone(880f, 0.4f, 0f);
            ShowToast(GetLocalizedText("STAGE CLEAR!", "스테이지 클리어!", "ステージクリア！", "¡ETAPA SUPERADA!"));
        }
    }

    private void HandleInput()
    {
        // Left hand (A / D, or the left half of the touch bar)
        if (Input.GetKeyDown(KeyCode.A)) PressLeftHand(0);
        if (Input.GetKeyDown(KeyCode.D)) PressLeftHand(1);

        // Right hand (Left / Right arrow, J / L, or the right half of the touch bar)
        if (Input.GetKeyDown(KeyCode.LeftArrow) || Input.GetKeyDown(KeyCode.J)) PressRightHand(0);
        if (Input.GetKeyDown(KeyCode.RightArrow) || Input.GetKeyDown(KeyCode.L)) PressRightHand(1);

        // Mouse/touch on the bottom bar, in quarters
        if (OiyoPointerInput.GetMouseButtonDown(0))
        {
            Vector3 mPos = OiyoPointerInput.mousePosition;
            if (mPos.y < Screen.height * 0.35f)
            {
                if (mPos.x < Screen.width * 0.25f) PressLeftHand(0);
                else if (mPos.x < Screen.width * 0.5f) PressLeftHand(1);
                else if (mPos.x < Screen.width * 0.75f) PressRightHand(0);
                else PressRightHand(1);
            }
        }
    }

    // true while the right hand's left and right are swapped (stage 5/11 rule, or a chapter 3 flip)
    private bool RightInverted()
    {
        var st = stages[currentStageIndex];
        return st.isQuantumInvert || (st.chapter == 3 && flipped);
    }

    // which orb a hand moves: chapter 1 crosses the wires
    private void PressLeftHand(int side)
    {
        if (stages[currentStageIndex].chapter == 1) SetRightLane(side);
        else SetLeftLane(side);
    }

    private void PressRightHand(int side)
    {
        int lane = RightInverted() ? 1 - side : side;
        if (stages[currentStageIndex].chapter == 1) SetLeftLane(lane);
        else SetRightLane(lane);
    }

    // ?oiyotest=1 logs the run; &oiyostage=N opens stage N; &oiyoauto=1 steers both orbs with a look-ahead pilot (through
    // the stage's own hand mapping, so crossed and flipped hands are exercised), &oiyoauto=2 presses at random
    private void TestTick()
    {
        if (!testLog || (testT -= Time.deltaTime) > 0f) return;
        testT = 0.05f;
        var st = stages[currentStageIndex];
        string s = isVictory ? "Victory" : isGameOver ? "GameOver" : "Playing";
        Debug.Log($"OIYOTEST {{\"s\":\"{s}\",\"stage\":{currentStageIndex + 1},\"chapter\":{st.chapter},\"dist\":{currentDistance:F0},\"target\":{st.targetDistance:F0},\"lives\":{lives},\"flipped\":{(flipped ? 1 : 0)},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    private void AutoPlay()
    {
        if ((autoT -= Time.deltaTime) > 0f) return;
        if (autoMode == 2)
        {
            autoT = 0.3f;
            int r = UnityEngine.Random.Range(0, 4);
            if (r < 2) PressLeftHand(r); else PressRightHand(r - 2);
            return;
        }
        autoT = 0.05f;
        bool crossed = stages[currentStageIndex].chapter == 1;
        int wantL = BestLane(false, leftLane), wantR = BestLane(true, rightLane);
        if (wantL != leftLane) { if (crossed) PressRightHand(RightInverted() ? 1 - wantL : wantL); else PressLeftHand(wantL); }
        if (wantR != rightLane) { if (crossed) PressLeftHand(wantR); else PressRightHand(RightInverted() ? 1 - wantR : wantR); }
    }

    // the lane with the most room before its next spike or beam (sees only what the player sees), preferring a pickup
    private int BestLane(bool right, int cur)
    {
        float sight = stages[currentStageIndex].chapter == 2 ? FogSight : 40f;
        float[] hz = { 999f, 999f }, pk = { 999f, 999f };
        foreach (var ob in obstacles)
        {
            if (ob.isCollected || ob.isPassed || ob.isRightTrack != right) continue;
            float relZ = ob.zDistance - currentDistance;
            if (relZ > sight) continue;
            bool hazard = ob.type == ObstacleType.Spike || ob.type == ObstacleType.BossLaser;
            if (hazard) hz[ob.lane] = Mathf.Min(hz[ob.lane], relZ);
            else pk[ob.lane] = Mathf.Min(pk[ob.lane], relZ);
        }
        float best = -1f; int bestLane = cur;
        for (int l = 0; l < 2; l++)
        {
            float score = Mathf.Min(hz[l], 12f) * 10f + (pk[l] < hz[l] && hz[l] > 8f && pk[l] < 25f ? 50f : 0f);
            if (score > best + (l == cur ? -0.01f : 0.01f)) { best = score; bestLane = l; }
        }
        return bestLane;
    }

    private void SetLeftLane(int lane)
    {
        if (leftLane != lane)
        {
            leftLane = lane;
            PlayTone(350f, 0.05f, -0.7f); // Left pan tone
        }
    }

    private void SetRightLane(int lane)
    {
        if (rightLane != lane)
        {
            rightLane = lane;
            PlayTone(450f, 0.05f, 0.7f); // Right pan tone
        }
    }

    private void AdvanceDistance()
    {
        float dt = Mathf.Min(Time.deltaTime, 0.05f); // a stalled frame must not jump the orbs over a whole row
        currentDistance += trackSpeed * dt;
        for (int i = 0; i < trackMats.Count; i++) trackMats[i].mainTextureOffset = new Vector2(0f, currentDistance / 2.6f);
        score += (int)(trackSpeed * dt * 5f);
    }

    private void UpdateOrbPositions(bool instant)
    {
        Vector3 targetLeft = new Vector3(LeftLanesX[leftLane], 0.45f, 0f);
        Vector3 targetRight = new Vector3(RightLanesX[rightLane], 0.45f, 0f);

        if (instant)
        {
            leftOrbPos = targetLeft;
            rightOrbPos = targetRight;
        }
        else
        {
            leftOrbPos = Vector3.Lerp(leftOrbPos, targetLeft, 22f * Time.deltaTime);
            rightOrbPos = Vector3.Lerp(rightOrbPos, targetRight, 22f * Time.deltaTime);
        }

        if (leftOrbGo != null) leftOrbGo.transform.position = leftOrbPos;
        if (rightOrbGo != null) rightOrbGo.transform.position = rightOrbPos;

        if (leftShieldGo != null) leftShieldGo.SetActive(hasLeftShield);
        if (rightShieldGo != null) rightShieldGo.SetActive(hasRightShield);
    }

    private void UpdateObstacles()
    {
        float checkZ = 0f;
        bool fog = stages[currentStageIndex].chapter == 2;

        for (int i = obstacles.Count - 1; i >= 0; i--)
        {
            var ob = obstacles[i];
            float relZ = ob.zDistance - currentDistance;

            if (ob.go != null)
            {
                float x = ob.isRightTrack ? RightLanesX[ob.lane] : LeftLanesX[ob.lane];
                ob.go.transform.position = new Vector3(x, 0.45f, relZ);
                // chapter 2 fog: an obstacle shows only within FogSight
                if (fog) ob.go.SetActive(relZ < FogSight);

                // Rotate rings and shield orbs
                if (ob.type == ObstacleType.SyncRing || ob.type == ObstacleType.ShieldOrb)
                {
                    ob.go.transform.Rotate(0f, 120f * Time.deltaTime, 0f);
                }
            }

            // Collision Check with respective Orb
            // checked once, when the row reaches the orbs: a slow frame can no longer skip over it
            if (!ob.isCollected && !ob.isPassed && relZ <= checkZ)
            {
                ob.isPassed = true;
                int playerLane = ob.isRightTrack ? rightLane : leftLane;
                if (playerLane == ob.lane)
                {
                    HandleCollision(ob);
                }
            }

            // Cleanup passed obstacles
            if (relZ < -10f)
            {
                if (ob.go != null) Destroy(ob.go);
                obstacles.RemoveAt(i);
            }
        }
    }

    private void HandleCollision(TrackObstacle ob)
    {
        ob.isCollected = true;
        if (ob.go != null) Destroy(ob.go);

        if (ob.type == ObstacleType.Spike || ob.type == ObstacleType.BossLaser)
        {
            // Check shield protection
            if (!ob.isRightTrack && hasLeftShield)
            {
                hasLeftShield = false;
                shakeTrauma = 0.25f;
                ShowToast(U("LEFT SHIELD BROKEN!"));
                PlayTone(220f, 0.1f, -0.6f);
                SpawnSparks(leftOrbPos, Color.cyan, 12);
                return;
            }
            if (ob.isRightTrack && hasRightShield)
            {
                hasRightShield = false;
                shakeTrauma = 0.25f;
                ShowToast(U("RIGHT SHIELD BROKEN!"));
                PlayTone(220f, 0.1f, 0.6f);
                SpawnSparks(rightOrbPos, Color.magenta, 12);
                return;
            }

            // Crash!
            lives--;
            combo = 0;
            shakeTrauma = 0.5f;
            Vector3 crashPos = ob.isRightTrack ? rightOrbPos : leftOrbPos;
            SpawnSparks(crashPos, Color.red, 18);
            PlayTone(110f, 0.25f, ob.isRightTrack ? 0.7f : -0.7f);

            if (lives <= 0)
            {
                isGameOver = true;
                ShowToast(GetLocalizedText("CRASH! GAME OVER", "충돌! 게임 오버", "衝突！ゲームオーバー", "¡CHOQUE! FIN DEL JUEGO"));
            }
            else
            {
                ShowToast(F("CRASH! -1 LIFE ({0} LEFT)", lives));
            }
        }
        else if (ob.type == ObstacleType.SyncRing)
        {
            float now = Time.time;
            if (ob.isRightTrack) lastRightRingTime = now;
            else lastLeftRingTime = now;

            // Check bilateral synchronization (within 0.25s)
            if (Mathf.Abs(lastLeftRingTime - lastRightRingTime) < 0.25f)
            {
                dualSyncCount++;
                combo++;
                score += 500 * combo;
                shakeTrauma = 0.2f;
                ShowToast("★ " + F("DUAL SYNC x{0}! +{1}", combo, 500 * combo) + " ★");
                PlayTone(880f, 0.15f, 0f);
                SpawnSparks((leftOrbPos + rightOrbPos) * 0.5f, Color.yellow, 20);
            }
            else
            {
                score += 150;
                PlayTone(660f, 0.08f, ob.isRightTrack ? 0.7f : -0.7f);
                SpawnSparks(ob.isRightTrack ? rightOrbPos : leftOrbPos, Color.yellow, 8);
            }
        }
        else if (ob.type == ObstacleType.ShieldOrb)
        {
            if (ob.isRightTrack) hasRightShield = true;
            else hasLeftShield = true;

            shakeTrauma = 0.15f;
            ShowToast(ob.isRightTrack ? U("RIGHT SHIELD ACQUIRED!") : U("LEFT SHIELD ACQUIRED!"));
            PlayTone(784f, 0.15f, ob.isRightTrack ? 0.7f : -0.7f);
        }
    }

    private void SpawnSparks(Vector3 pos, Color col, int count)
    {
        for (int i = 0; i < count; i++)
        {
            var p = new ParticleDebris
            {
                position = pos,
                velocity = new Vector3(UnityEngine.Random.Range(-3f, 3f), UnityEngine.Random.Range(1f, 5f), UnityEngine.Random.Range(-3f, 3f)),
                color = col,
                life = 0.45f
            };
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.transform.position = pos;
            go.transform.localScale = Vector3.one * UnityEngine.Random.Range(0.08f, 0.16f);
            var mat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default"));
            mat.color = col;
            go.GetComponent<MeshRenderer>().material = mat;
            p.go = go;
            particles.Add(p);
        }
    }

    private void UpdateParticles()
    {
        for (int i = particles.Count - 1; i >= 0; i--)
        {
            var p = particles[i];
            p.life -= Time.deltaTime;
            p.position += p.velocity * Time.deltaTime;
            p.velocity.y -= 9.8f * Time.deltaTime;
            p.go.transform.position = p.position;

            if (p.life <= 0f)
            {
                Destroy(p.go);
                particles.RemoveAt(i);
            }
        }
    }

    private void UpdateCameraShake()
    {
        if (shakeTrauma > 0f)
        {
            shakeTrauma -= Time.deltaTime * 1.5f;
            float shake = shakeTrauma * shakeTrauma * 0.4f;
            mainCam.transform.position = camOriginPos + new Vector3(
                UnityEngine.Random.Range(-shake, shake),
                UnityEngine.Random.Range(-shake, shake),
                0f
            );
        }
        else
        {
            mainCam.transform.position = camOriginPos;
        }
    }

    private void PlayTone(float freq, float duration, float pan)
    {
        if (!soundEnabled || audioSource == null) return;
        int sampleRate = 44100;
        int sampleCount = (int)(sampleRate * duration);
        float[] samples = new float[sampleCount];
        for (int i = 0; i < sampleCount; i++)
        {
            float t = (float)i / sampleRate;
            float envelope = 1f - (float)i / sampleCount;
            samples[i] = Mathf.Sin(2 * Mathf.PI * freq * t) * envelope * 0.35f;
        }
        var clip = AudioClip.Create("Tone", sampleCount, 1, sampleRate, false);
        clip.SetData(samples, 0);
        audioSource.panStereo = pan;
        audioSource.PlayOneShot(clip);
    }

    private void ShowToast(string msg)
    {
        toastMessage = msg;
        toastTimer = 2.4f;
    }

    // --- OnGUI Real-Time Multi-Language HUD & Modals ---
    static float GuiScale() => Mathf.Max(1f, Mathf.Min(Screen.width / 420f, Screen.height / 700f));
    static float GuiW => Screen.width / GuiScale();
    static float GuiH => Screen.height / GuiScale();

    private void OnGUI()
    {
        // phones render at the device pixel ratio: scale the GUI so its text is at least 12 CSS px on a 375 px screen
        GUI.matrix = Matrix4x4.Scale(new Vector3(GuiScale(), GuiScale(), 1f));
        OiyoUiFont.Apply();
        DrawHUD();
        DrawMobileTouchControls();

        if (toastTimer > 0f)
        {
            var toastStyle = new GUIStyle(GUI.skin.box);
            toastStyle.fontSize = 20;
            toastStyle.fontStyle = FontStyle.Bold;
            toastStyle.normal.textColor = Color.yellow;
            toastStyle.alignment = TextAnchor.MiddleCenter;
            GUI.Box(new Rect(GuiW * 0.5f - Mathf.Min(220f, GuiW * 0.5f - 8f), narrowToastY(), Mathf.Min(440f, GuiW - 16f), 45), toastMessage, toastStyle);
        }

        if (showStageSelect)
        {
            DrawStageSelectModal();
        }
        else if (isVictory)
        {
            DrawVictoryModal();
        }
        else if (isGameOver)
        {
            DrawGameOverModal();
        }
    }

    private float narrowToastY() => GuiW < 600f ? 160f : 120f;

    private void DrawHUD()
    {
        // a phone gets the HUD in rows with two buttons on the right; the language buttons stay on wide screens
        // (the page already sets the language)
        bool narrow = GuiW < 600f;
        var st = stages[currentStageIndex];
        float textW = narrow ? GuiW - 140f : 300f;
        GUI.Label(new Rect(10, 6, textW, 24), $"<b>TWO HANDS 3D</b> · {U("STAGE")} {currentStageIndex + 1}/{stages.Count}", GetLabelStyle(16, Color.cyan));
        GUI.Label(new Rect(10, 30, textW, 20), GetLocalizedStageTitle(st), GetLabelStyle(13, Color.white));
        float infoX = narrow ? 10f : 320f, infoY = narrow ? 50f : 6f;
        GUI.Label(new Rect(infoX, infoY, 280, 20), $"{GetLocalizedText("DISTANCE", "진행 거리", "距離", "DISTANCIA")}: <b>{(int)currentDistance}m / {(int)st.targetDistance}m</b>", GetLabelStyle(13, Color.white));
        GUI.Label(new Rect(infoX, infoY + 20, 280, 20), $"{GetLocalizedText("SCORE", "점수", "スコア", "PUNTOS")}: <b>{score}</b>  <color=#ff5577>{Heart.Repeat(lives)}</color>", GetLabelStyle(13, Color.yellow));

        string soundTxt = soundEnabled ? GetLocalizedText("SOUND ON", "소리 켬", "サウンド オン", "SONIDO SÍ") : GetLocalizedText("SOUND OFF", "소리 끔", "サウンド オフ", "SONIDO NO");
        string stagesTxt = GetLocalizedText("STAGES", "스테이지", "ステージ", "ETAPAS");
        if (narrow)
        {
            if (GUI.Button(new Rect(GuiW - 120, 8, 110, 30), soundTxt, GetButtonStyle(false))) soundEnabled = !soundEnabled;
            if (GUI.Button(new Rect(GuiW - 120, 44, 110, 30), stagesTxt, GetButtonStyle(false))) showStageSelect = !showStageSelect;
        }
        else
        {
            float bx = GuiW - 10 - 4 * 46 - 2 * 104;
            string[] codes = { "KO", "EN", "JA", "ES" };
            for (int i = 0; i < 4; i++)
                if (GUI.Button(new Rect(bx + i * 46, 10, 42, 30), codes[i], GetButtonStyle((int)currentLang == i))) currentLang = (Language)i;
            if (GUI.Button(new Rect(bx + 184, 10, 100, 30), soundTxt, GetButtonStyle(false))) soundEnabled = !soundEnabled;
            if (GUI.Button(new Rect(bx + 288, 10, 100, 30), stagesTxt, GetButtonStyle(false))) showStageSelect = !showStageSelect;
        }

        // the chapter's rule, always on screen, and the right hand's state in chapter 3
        string rule = ChapterRule(st.chapter);
        float ry = narrow ? 94f : 54f;
        if (rule.Length > 0)
        {
            Color rc = st.chapter == 1 ? new Color(1f, 0.6f, 0.2f) : st.chapter == 2 ? new Color(0.75f, 0.8f, 0.9f) : new Color(1f, 0.45f, 0.95f);
            var rs = GetLabelStyle(13, rc);
            rs.wordWrap = true;
            GUI.Label(new Rect(10, ry, GuiW - 20, 38), "◆ " + rule, rs);
            if (st.chapter == 3)
            {
                float left = FlipEvery - flipT;
                string state = (flipped ? U("RIGHT HAND: FLIPPED") : U("RIGHT HAND: NORMAL")) + (left < FlipWarn ? " · " + F("FLIP IN {0:0.0}s", left) : "");
                GUI.Label(new Rect(10, ry + 38, GuiW - 20, 22), "<b>" + state + "</b>", GetLabelStyle(14, left < FlipWarn ? Color.yellow : flipped ? new Color(1f, 0.45f, 0.95f) : Color.white));
            }
        }

        GUI.Label(new Rect(10, GuiH - 35, GuiW - 20, 25),
            GetLocalizedText(
                "Controls: [Left: A / D] ◀▶ [Right: ◀ / ▶] · Mobile: Touch Bottom L/R", "조작: [왼손: A / D] ◀▶ [오른손: ◀ / ▶] · 모바일: 하단 좌/우 터치",
                "操作: [左手: A / D] ◀▶ [右手: ◀ / ▶] · モバイル: 画面下部タッチ",
                "Controles: [Izq: A / D] ◀▶ [Der: ◀ / ▶] · Móvil: Tocar abajo"),
            GetLabelStyle(12, Color.gray));
    }

    private string ChapterRule(int ch)
    {
        switch (ch)
        {
            case 1: return U("CROSSED: each hand steers the other track");
            case 2: return U("FOG: obstacles show only up close");
            case 3: return U("FLIP: the right hand swaps sides every 7 s");
            default: return "";
        }
    }

    private void DrawMobileTouchControls()
    {
        // On-screen Touch Guidance Buttons on Bottom
        float h = 56;
        float y = GuiH - h - 40;
        float w = GuiW * 0.23f;

        if (GUI.Button(new Rect(10, y, w, h), "◀ [A]", GetButtonStyle(false))) PressLeftHand(0);
        if (GUI.Button(new Rect(14 + w, y, w, h), "[D] ▶", GetButtonStyle(false))) PressLeftHand(1);

        float rStart = GuiW - w * 2 - 14;
        if (GUI.Button(new Rect(rStart, y, w, h), "◀ [J]", GetButtonStyle(false))) PressRightHand(0);
        if (GUI.Button(new Rect(rStart + w + 4, y, w, h), "[L] ▶", GetButtonStyle(false))) PressRightHand(1);
    }

    private void DrawStageSelectModal()
    {
        GUI.Box(new Rect(0, 0, GuiW, GuiH), "");
        float w = Mathf.Min(650, GuiW - 40);
        float h = Mathf.Min(480, GuiH - 40);
        Rect rect = new Rect((GuiW - w) * 0.5f, (GuiH - h) * 0.5f, w, h);

        GUI.Box(rect, $"<b>{GetLocalizedText("SELECT STAGE", "스테이지 선택", "ステージ選択", "SELECCIONAR ETAPA")} (1~{stages.Count})</b>");

        GUILayout.BeginArea(new Rect(rect.x + 20, rect.y + 40, rect.width - 40, rect.height - 50));
        GUILayout.Label(GetLocalizedText("Select from 30 bilateral brain coordination stages.", "30개 양손 인지 조율 전장 중 도전할 스테이지를 선택하세요.", "30の両手認知調和ステージから挑戦を選択してください。", "Selecciona entre 30 etapas de coordinación cerebral bilateral."), GetLabelStyle(12, Color.gray));

        GUILayout.Space(10);
        int cols = 4;
        float btnW = (rect.width - 40f - 24f - cols * 6f) / cols;
        stageSelectScroll = GUILayout.BeginScrollView(stageSelectScroll, false, true);
        for (int i = 0; i < stages.Count; i += cols)
        {
            GUILayout.BeginHorizontal();
            for (int c = 0; c < cols; c++)
            {
                int sIdx = i + c;
                if (sIdx < stages.Count)
                {
                    var st = stages[sIdx];
                    string btnTxt = $"{U("Stage")} {sIdx + 1}\n{GetLocalizedStageTitle(st)}";
                    if (GUILayout.Button(btnTxt, GUILayout.Width(btnW), GUILayout.Height(44)))
                    {
                        showStageSelect = false;
                        StartStage(sIdx);
                    }
                }
            }
            GUILayout.EndHorizontal();
            GUILayout.Space(6);
        }
        GUILayout.EndScrollView();

        GUILayout.FlexibleSpace();
        if (GUILayout.Button(GetLocalizedText("Close", "닫기", "閉じる", "Cerrar"), GUILayout.Height(36)))
        {
            showStageSelect = false;
        }
        GUILayout.EndArea();
    }

    private void DrawVictoryModal()
    {
        float w = Mathf.Min(450, GuiW - 40);
        float h = 280;
        Rect rect = new Rect((GuiW - w) * 0.5f, (GuiH - h) * 0.5f, w, h);

        GUI.Box(rect, $"<b>★ {GetLocalizedText("STAGE CLEAR!", "스테이지 클리어!", "ステージクリア！", "¡ETAPA SUPERADA!")}</b>");

        GUILayout.BeginArea(new Rect(rect.x + 20, rect.y + 40, rect.width - 40, rect.height - 50));
        GUILayout.Label($"{GetLocalizedText("Stage", "스테이지", "ステージ", "Etapa")} {currentStageIndex + 1} {GetLocalizedStageTitle(stages[currentStageIndex])}", GetLabelStyle(15, Color.green));
        GUILayout.Space(8);
        GUILayout.Label($"{GetLocalizedText("Final Score", "최종 점수", "最終スコア", "Puntuación Final")}: <b>{score}</b>", GetLabelStyle(14, Color.white));
        GUILayout.Label($"{GetLocalizedText("Dual Syncs", "듀얼 싱크 횟수", "デュアルシンク回数", "Sincronías Duales")}: <b>{dualSyncCount}</b>", GetLabelStyle(14, Color.yellow));

        GUILayout.Space(15);
        GUILayout.BeginHorizontal();
        if (currentStageIndex < stages.Count - 1)
        {
            if (GUILayout.Button(GetLocalizedText("Next Stage ▶", "다음 스테이지 ▶", "次のステージ ▶", "Siguiente Etapa ▶"), GUILayout.Height(44)))
            {
                StartStage(currentStageIndex + 1);
            }
        }
        else
        {
            if (GUILayout.Button(GetLocalizedText("Grand Finale Completed! (Restart)", "피날레 정복 완료! (다시하기)", "フィナーレ制覇達成！（再挑戦）", "¡Gran Final Completado!"), GUILayout.Height(44)))
            {
                StartStage(0);
            }
        }
        if (GUILayout.Button(GetLocalizedText("Retry", "다시 도전", "リトライ", "Reintentar"), GUILayout.Height(44)))
        {
            StartStage(currentStageIndex);
        }
        GUILayout.EndHorizontal();
        GUILayout.EndArea();
    }

    private void DrawGameOverModal()
    {
        float w = Mathf.Min(420, GuiW - 40);
        float h = 260;
        Rect rect = new Rect((GuiW - w) * 0.5f, (GuiH - h) * 0.5f, w, h);

        GUI.Box(rect, $"<b>{GetLocalizedText("GAME OVER", "게임 오버", "ゲームオーバー", "FIN DEL JUEGO")}</b>");

        GUILayout.BeginArea(new Rect(rect.x + 20, rect.y + 40, rect.width - 40, rect.height - 50));
        GUILayout.Label(GetLocalizedText("Energy depleted due to collisions!", "장애물에 충돌하여 에너지가 소진되었습니다!", "障害物に衝突しエネルギーが尽きました！", "¡Energía agotada por colisiones!"), GetLabelStyle(14, Color.red));
        GUILayout.Space(8);
        GUILayout.Label($"{GetLocalizedText("Distance Reached", "달성 거리", "到達距離", "Distancia Alcanzada")}: <b>{(int)currentDistance}m</b>", GetLabelStyle(14, Color.white));
        GUILayout.Label($"{GetLocalizedText("Reached Score", "도달 점수", "スコア", "Puntuación")}: <b>{score}</b>", GetLabelStyle(13, Color.yellow));

        GUILayout.Space(15);
        GUILayout.BeginHorizontal();
        if (GUILayout.Button(GetLocalizedText("Retry", "다시 시도", "リトライ", "Reintentar"), GUILayout.Height(44)))
        {
            lives = 3;
            StartStage(currentStageIndex);
        }
        if (GUILayout.Button(GetLocalizedText("Stage Select", "스테이지 선택", "ステージ選択", "Elegir Etapa"), GUILayout.Height(44)))
        {
            lives = 3;
            showStageSelect = true;
        }
        GUILayout.EndHorizontal();
        GUILayout.EndArea();
    }

    private string GetLocalizedStageTitle(StageData stage)
    {
        switch (currentLang)
        {
            case Language.KO: return stage.titleKo;
            case Language.EN: return OiyoI18n.En(stage.titleEn);
            case Language.JA: return stage.titleJa;
            case Language.ES: return stage.titleEs;
            default: return stage.titleKo;
        }
    }

    private string GetLocalizedText(string en, string ko, string ja, string es)
    {
        switch (currentLang)
        {
            case Language.KO: return ko;
            case Language.EN: return OiyoI18n.En(en);
            case Language.JA: return ja;
            case Language.ES: return es;
            default: return ko;
        }
    }

    private GUIStyle GetLabelStyle(int size, Color color)
    {
        var style = new GUIStyle(GUI.skin.label);
        style.fontSize = size;
        style.richText = true;
        style.normal.textColor = color;
        return style;
    }

    private GUIStyle GetButtonStyle(bool active)
    {
        var style = new GUIStyle(GUI.skin.button);
        style.fontSize = 12;
        style.fontStyle = active ? FontStyle.Bold : FontStyle.Normal;
        style.normal.textColor = active ? Color.cyan : Color.white;
        return style;
    }
}

public static class StringExtensions
{
    public static string Repeat(this string s, int n)
    {
        if (n <= 0) return "";
        var sb = new System.Text.StringBuilder();
        for (int i = 0; i < n; i++) sb.Append(s);
        return sb.ToString();
    }
}
