using System;
using System.Collections.Generic;
using UnityEngine;

public class BrickBreakerPlayer : MonoBehaviour
{
    public enum Language { KO, EN, JA, ES }
    // 2026-11-30: the language follows OiyoArcade.Lang (page language, cycled on the menu card).
    private Language currentLang => OiyoArcade.Lang == "ko" ? Language.KO : OiyoArcade.Lang == "ja" ? Language.JA : OiyoArcade.Lang == "es" ? Language.ES : Language.EN;

    // Page language beyond the game's own four (scripts/unity/oiyo-i18n).
    string LangCode() => OiyoArcade.Lang;
    string U(string en) => OiyoI18n.Ui(en, LangCode());
    string F(string en, params object[] args) => string.Format(U(en), args);

    public enum BrickType { Normal, Steel, TNT, MultiBall, Laser, WidePaddle, BossCore }

    public class Brick
    {
        public Vector3 position;
        public Vector3 size = new Vector3(1.1f, 0.45f, 0.5f);
        public BrickType type;
        public int hp;
        public int maxHp;
        public Color baseColor;
        public GameObject go;
        public bool isAlive = true;
        public float flashTime = 0f;
        // 2026-11-30 mechanics
        public float anchorX, slideAmp, slideSpeed, slidePhase;
        public bool isGenerator, shielded;
    }

    public class Ball
    {
        public Vector3 position;
        public Vector3 velocity;
        public float radius = 0.22f;
        public bool isAttached = true;
        public float attachOffset = 0f;
        public GameObject go;
        public bool isFireball = false;
    }

    public enum PowerupType { MultiBall, Laser, WidePaddle }

    public class PowerupDrop
    {
        public Vector3 position;
        public PowerupType type;
        public GameObject go;
        public bool isAlive = true;
    }

    public class LaserBeam
    {
        public Vector3 position;
        public GameObject go;
        public bool isAlive = true;
    }

    public class ParticleSpark
    {
        public Vector3 position;
        public Vector3 velocity;
        public Color color;
        public float life;
        public float maxLife;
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
        public int targetScore;
        public float minBallSpeed = 7.5f;
        public float descendEvery;   // seconds between wall steps (0 = the wall stays)
        public Action<List<Brick>, Transform> setupAction;
    }

    // World & Arena Bounds
    private const float ArenaMinX = -4.8f;
    private const float ArenaMaxX = 4.8f;
    private const float ArenaMinY = -5.8f;
    private const float ArenaMaxY = 6.2f;

    // Paddle State
    private Vector3 paddlePos = new Vector3(0f, -5.0f, 0f);
    private float paddleBaseWidth = 2.2f;
    private float paddleCurrentWidth = 2.2f;
    private float paddleHeight = 0.4f;
    private GameObject paddleGo;

    // Laser & Powerup timers
    private float laserTimer = 0f;
    private float widePaddleTimer = 0f;
    private float laserShootCooldown = 0f;

    // Game Objects
    private List<Ball> balls = new List<Ball>();
    private List<Brick> bricks = new List<Brick>();
    private List<PowerupDrop> powerups = new List<PowerupDrop>();
    private List<LaserBeam> lasers = new List<LaserBeam>();
    private List<ParticleSpark> particles = new List<ParticleSpark>();

    // Game Stats
    private int currentStageIndex = 0;
    private int score = 0;
    private int lives = 3;
    private int combo = 0;
    private int maxCombo = 0;
    private bool isGameOver = false;
    private bool isVictory = false;
    private bool isEndless = false;
    private bool showStageSelect = false;
    private Vector2 stageSelectScroll;

    // Camera & Juice
    private Camera mainCam;
    private Vector3 camOriginPos;
    private float shakeTrauma = 0f;
    private string toastMessage = "";
    private float toastTimer = 0f;

    // Audio Synth
    private AudioSource audioSource;
    private bool soundEnabled = true;

    // Stage Definitions
    private List<StageData> stages = new List<StageData>();

    private void Awake()
    {
        InitCamera();
        InitAudio();
        InitStages();
        CreateArenaVisuals();
        CreatePaddleVisual();
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        int ts = OiyoField.TestStage(30);
        StartStage(ts >= 0 ? ts : Mathf.Clamp(OiyoArcade.Unlocked("brick-breaker") - 1, 0, stages.Count - 1));
    }

    // 2026-11-30: pull the camera back far enough that the whole arena fits the screen's width
    // (a portrait phone used to lose the outer brick columns and the ball off the sides).
    private void FitCamera()
    {
        if (mainCam == null) return;
        float tanHalf = Mathf.Tan(mainCam.fieldOfView * 0.5f * Mathf.Deg2Rad);
        float d = Mathf.Max(7.4f / tanHalf, 5.4f / (tanHalf * Mathf.Max(0.3f, mainCam.aspect)));
        camOriginPos = new Vector3(0f, 0.55f, -d);
        if (shakeTrauma <= 0f) mainCam.transform.position = camOriginPos;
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
        mainCam.fieldOfView = 50;
        mainCam.transform.position = new Vector3(0f, 0f, -14.5f);
        mainCam.transform.rotation = Quaternion.identity;
        mainCam.backgroundColor = new Color(0.04f, 0.05f, 0.10f, 1f);
        mainCam.clearFlags = CameraClearFlags.SolidColor;
        camOriginPos = mainCam.transform.position;

        // Ambient Light
        var lightGo = new GameObject("DirectionalLight");
        var light = lightGo.AddComponent<Light>();
        light.type = LightType.Directional;
        light.transform.rotation = Quaternion.Euler(45f, -30f, 0f);
        light.color = new Color(0.9f, 0.95f, 1.0f);
        light.intensity = 1.2f;
    }

    private void InitAudio()
    {
        audioSource = gameObject.AddComponent<AudioSource>();
        audioSource.playOnAwake = false;
    }

    // ---- Painted art (scripts/make_art.py -> Resources/BK) ----
    private static readonly Dictionary<string, Texture2D> artTex = new Dictionary<string, Texture2D>();

    private static Texture2D ArtTex(string name)
    {
        if (!artTex.TryGetValue(name, out var t))
        {
            t = Resources.Load<Texture2D>("BK/" + name);
            if (t != null) t.wrapMode = TextureWrapMode.Clamp;
            artTex[name] = t;
        }
        return t;
    }

    private static Material ArtMat(string texName, Color tint, int queue = 3000)
    {
        var m = new Material(Shader.Find("Sprites/Default"));
        m.mainTexture = ArtTex(texName);
        m.color = tint;
        m.renderQueue = queue;
        return m;
    }

    private static GameObject ArtQuad(string name)
    {
        var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
        go.name = name;
        Destroy(go.GetComponent<Collider>());
        return go;
    }

    private void CreateArenaVisuals()
    {
        // 3D Boundary Frame with glowing neon edges
        CreateWall(new Vector3(ArenaMinX - 0.2f, (ArenaMinY + ArenaMaxY) * 0.5f, 0f), new Vector3(0.35f, ArenaMaxY - ArenaMinY, 0.8f), new Color(0.2f, 0.5f, 1.0f));
        CreateWall(new Vector3(ArenaMaxX + 0.2f, (ArenaMinY + ArenaMaxY) * 0.5f, 0f), new Vector3(0.35f, ArenaMaxY - ArenaMinY, 0.8f), new Color(0.2f, 0.5f, 1.0f));
        CreateWall(new Vector3(0f, ArenaMaxY + 0.2f, 0f), new Vector3(ArenaMaxX - ArenaMinX + 0.7f, 0.35f, 0.8f), new Color(0.2f, 0.5f, 1.0f));

        // Dark backplane with grid lines
        var backPlane = GameObject.CreatePrimitive(PrimitiveType.Quad);
        backPlane.name = "BackPlane";
        backPlane.transform.position = new Vector3(0f, (ArenaMinY + ArenaMaxY) * 0.5f, 0.6f);
        backPlane.transform.localScale = new Vector3(ArenaMaxX - ArenaMinX + 1.2f, ArenaMaxY - ArenaMinY + 1.2f, 1f);
        Destroy(backPlane.GetComponent<Collider>());
        backPlane.GetComponent<MeshRenderer>().material = ArtMat("backdrop", Color.white, 2500);
    }

    private void CreateWall(Vector3 pos, Vector3 scale, Color color)
    {
        var wall = GameObject.CreatePrimitive(PrimitiveType.Cube);
        wall.name = "Wall";
        wall.transform.position = pos;
        wall.transform.localScale = scale;
        wall.GetComponent<MeshRenderer>().material = ArtMat(scale.x < scale.y ? "rail_v" : "rail_h", Color.white, 2600);
    }

    private void CreatePaddleVisual()
    {
        paddleGo = ArtQuad("Paddle");
        paddleGo.transform.position = paddlePos;
        paddleGo.transform.localScale = new Vector3(paddleCurrentWidth, paddleHeight, 0.6f);
        paddleGo.GetComponent<MeshRenderer>().material = ArtMat("paddle", new Color(0.15f, 0.85f, 1.0f));
    }

    private void InitStages()
    {
        // 12 hand-crafted stages, then 13-30 from AddAdvancedStages()
        stages.Add(new StageData
        {
            id = 1,
            titleKo = "네온 클래식", titleEn = "Neon Classic", titleJa = "ネオン・クラシック", titleEs = "Neón Clásico",
            descKo = "기본 4행 네온 벽돌. 패들의 타격 각도와 반사각을 익히세요.",
            descEn = "4 rows of classic neon bricks. Master the paddle deflection angle.",
            descJa = "基本4段のネオンブロック。パドルの反射角を掴みましょう。",
            descEs = "4 filas de bloques neón. Domina el ángulo de rebote.",
            targetScore = 800,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 4; r++)
                {
                    Color rowCol = GetRowColor(r);
                    for (int c = -3; c <= 3; c++)
                    {
                        var type = (r == 1 && (c == -1 || c == 1)) ? BrickType.MultiBall : BrickType.Normal;
                        CreateBrick(bList, new Vector3(c * 1.25f, 4.8f - r * 0.65f, 0f), type, 1, type == BrickType.MultiBall ? new Color(0.2f, 1.0f, 0.5f) : rowCol, parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 2,
            titleKo = "피라미드 탑", titleEn = "Pyramid Apex", titleJa = "ピラミッド・タワー", titleEs = "Cúspide Piramidal",
            descKo = "계단식 삼각 피라미드. 정상의 멀티볼 보물을 획득하세요.",
            descEn = "Stepped triangular pyramid. Reach the multi-ball at the apex.",
            descJa = "階段状の三角ピラミッド。頂点のマルチボールを狙え。",
            descEs = "Pirámide escalonada. Alcanza la multibola en la cima.",
            targetScore = 1200,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 5; r++)
                {
                    int span = 4 - r;
                    Color rowCol = GetRowColor(r);
                    for (int c = -span; c <= span; c++)
                    {
                        var type = (r == 4 && c == 0) ? BrickType.Laser : ((r == 2 && (c == -1 || c == 1)) ? BrickType.MultiBall : BrickType.Normal);
                        CreateBrick(bList, new Vector3(c * 1.05f, 5.0f - r * 0.65f, 0f), type, 1, type == BrickType.Laser ? Color.yellow : (type == BrickType.MultiBall ? new Color(0.2f, 1f, 0.5f) : rowCol), parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 3,
            titleKo = "다이너마이트 연쇄", titleEn = "TNT Chains", titleJa = "TNTチェイン", titleEs = "Cadenas de TNT",
            descKo = "폭발 벽돌을 터뜨려 주변 블록들을 일거에 소탕하세요!",
            descEn = "Detonate TNT bricks to clear clustered blocks in one blast!",
            descJa = "TNTブロックを爆破して、周囲のブロックを一気に吹き飛ばせ！",
            descEs = "¡Detona bloques TNT para limpiar clusters de un solo impacto!",
            targetScore = 1600,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 5; r++)
                {
                    for (int c = -3; c <= 3; c++)
                    {
                        bool isTnt = (r == 2 && (c == -2 || c == 0 || c == 2)) || (r == 0 && c == 0);
                        var type = isTnt ? BrickType.TNT : ((r == 4 && (c == -2 || c == 2)) ? BrickType.WidePaddle : BrickType.Normal);
                        Color col = isTnt ? new Color(1f, 0.2f, 0.2f) : GetRowColor(r);
                        CreateBrick(bList, new Vector3(c * 1.25f, 5.0f - r * 0.65f, 0f), type, 1, col, parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 4,
            titleKo = "강철 요새", titleEn = "Steel Fortress", titleJa = "鋼鉄の要塞", titleEs = "Fortaleza de Acero",
            descKo = "단단한 3회 타격 강철 벙커를 레이저와 집중 타격으로 뚫으세요.",
            descEn = "Breach 3-hit reinforced steel bunkers with lasers and precision.",
            descJa = "3回打撃が必要な鋼鉄バンカーをレーザーと集中砲火で突破せよ。",
            descEs = "Traspasa búnkeres de acero de 3 golpes con láser y precisión.",
            targetScore = 2200,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 5; r++)
                {
                    for (int c = -3; c <= 3; c++)
                    {
                        bool isSteel = (r == 1 || r == 3) && (c == -3 || c == -1 || c == 1 || c == 3);
                        var type = isSteel ? BrickType.Steel : ((r == 0 && c == 0) ? BrickType.Laser : BrickType.Normal);
                        int hp = isSteel ? 3 : 1;
                        Color col = isSteel ? new Color(0.6f, 0.65f, 0.75f) : GetRowColor(r);
                        CreateBrick(bList, new Vector3(c * 1.25f, 5.0f - r * 0.65f, 0f), type, hp, col, parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 5,
            titleKo = "쌍둥이 타워", titleEn = "Twin Pillars", titleJa = "双子の巨塔", titleEs = "Torres Gemelas",
            descKo = "좁은 중앙 통로로 공을 침투시켜 상단 벽돌군을 파괴하세요.",
            descEn = "Infiltrate the narrow central corridor to destroy high-tier bricks.",
            descJa = "狭い中央の隙間にボールを送り込み、上部のブロック群を壊せ。",
            descEs = "Infiltra la bola por el pasillo central para destruir el techo.",
            targetScore = 2800,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 6; r++)
                {
                    for (int c = -3; c <= 3; c++)
                    {
                        if (c == 0 && r > 0) continue; // corridor
                        var type = (r == 0 && c == 0) ? BrickType.MultiBall : BrickType.Normal;
                        CreateBrick(bList, new Vector3(c * 1.25f, 5.2f - r * 0.65f, 0f), type, 1, GetRowColor(r), parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 6,
            titleKo = "스페이스 인베이더", titleEn = "Space Invader", titleJa = "スペースインベーダー", titleEs = "Invasor Espacial",
            descKo = "외계 함선 포메이션. 양 날개와 중심 코어 공략.",
            descEn = "Alien mothership formation. Target the wings and core.",
            descJa = "エイリアン母船フォーメーション。両翼とコアを攻略せよ。",
            descEs = "Formación alienígena. Ataca las alas y el núcleo.",
            targetScore = 3500,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 6; r++)
                {
                    for (int c = -3; c <= 3; c++)
                    {
                        if (r == 0 && (c < -1 || c > 1)) continue;
                        if (r == 5 && (c == -2 || c == 0 || c == 2)) continue;
                        var type = (r == 2 && c == 0) ? BrickType.Laser : ((r == 1 && (c == -2 || c == 2)) ? BrickType.TNT : BrickType.Normal);
                        Color col = type == BrickType.TNT ? new Color(1f, 0.2f, 0.2f) : (type == BrickType.Laser ? Color.yellow : GetRowColor(r));
                        CreateBrick(bList, new Vector3(c * 1.25f, 5.2f - r * 0.65f, 0f), type, 1, col, parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 7,
            titleKo = "다이아몬드 금고", titleEn = "Diamond Vault", titleJa = "ダイヤモンド・金庫", titleEs = "Cámara de Diamantes",
            descKo = "외곽의 강철 장벽을 뚫고 내부의 멀티볼 보물창고를 해제하세요.",
            descEn = "Break through the steel outer vault to unlock the multi-ball trove.",
            descJa = "外側の鋼鉄壁を突破し、内部のマルチボール宝物庫を解放せよ。",
            descEs = "Rompe la bóveda de acero para desbloquear el tesoro multibola.",
            targetScore = 4400,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 6; r++)
                {
                    for (int c = -3; c <= 3; c++)
                    {
                        bool isVaultBorder = (r == 0 || r == 5 || c == -3 || c == 3);
                        var type = isVaultBorder ? BrickType.Steel : BrickType.MultiBall;
                        int hp = isVaultBorder ? 2 : 1;
                        Color col = isVaultBorder ? new Color(0.6f, 0.65f, 0.75f) : new Color(0.2f, 1f, 0.5f);
                        CreateBrick(bList, new Vector3(c * 1.25f, 5.2f - r * 0.65f, 0f), type, hp, col, parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 8,
            titleKo = "레이저 스피드웨이", titleEn = "Laser Speedway", titleJa = "レーザー・スピードウェイ", titleEs = "Pista Láser",
            descKo = "초고속 볼 스피드! 다중 레이저로 고밀도 벽돌을 분쇄하세요.",
            descEn = "High velocity balls! Shred high-density grids with double lasers.",
            descJa = "超高速ボール！ツインレーザーで密集ブロックを一掃せよ。",
            descEs = "¡Bolas de alta velocidad! Destruye bloques densos con láser.",
            targetScore = 5400,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 5; r++)
                {
                    for (int c = -3; c <= 3; c++)
                    {
                        var type = (c == -2 || c == 2) ? BrickType.Laser : ((c == 0) ? BrickType.WidePaddle : BrickType.Normal);
                        Color col = type == BrickType.Laser ? Color.yellow : (type == BrickType.WidePaddle ? new Color(0.3f, 0.8f, 1f) : GetRowColor(r));
                        CreateBrick(bList, new Vector3(c * 1.25f, 5.0f - r * 0.65f, 0f), type, 1, col, parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 9,
            titleKo = "체커보드 지뢰밭", titleEn = "Checkerboard Hazard", titleJa = "チェッカー地雷原", titleEs = "Campo de Minas",
            descKo = "강철과 폭탄이 교차 배치된 지뢰밭. 전략적인 연쇄 폭발 유도.",
            descEn = "Alternating steel and explosive TNT mines. Trigger chain reactions.",
            descJa = "鋼鉄とTNTが交互に並ぶ地雷原。戦略的な連鎖爆発を誘発せよ。",
            descEs = "Minas de acero y TNT alternadas. Activa reacciones en cadena.",
            targetScore = 6500,
            setupAction = (bList, parent) => {
                for (int r = 0; r < 5; r++)
                {
                    for (int c = -3; c <= 3; c++)
                    {
                        bool isEven = ((r + c) % 2 == 0);
                        var type = isEven ? BrickType.TNT : BrickType.Steel;
                        int hp = isEven ? 1 : 2;
                        Color col = isEven ? new Color(1f, 0.2f, 0.2f) : new Color(0.6f, 0.65f, 0.75f);
                        CreateBrick(bList, new Vector3(c * 1.25f, 5.0f - r * 0.65f, 0f), type, hp, col, parent);
                    }
                }
            }
        });

        stages.Add(new StageData
        {
            id = 10,
            titleKo = "보스 코어: 드레드노트", titleEn = "Boss: Dreadnought", titleJa = "ボス：ドレッドノート", titleEs = "Jefe: Dreadnought",
            descKo = "HP 12의 거대 보스 코어 출현! 주변 호위 편대를 제거하고 코어를 파괴하라.",
            descEn = "Massive Boss Core with 12 HP! Eliminate escorts and destroy the core.",
            descJa = "HP 12の巨大ボスコア出現！護衛編隊を撃破しコアを粉砕せよ。",
            descEs = "¡Núcleo Jefe masivo con 12 HP! Elimina escoltas y destruye el núcleo.",
            targetScore = 8000,
            setupAction = (bList, parent) => {
                // Giant Boss Core in Center
                CreateBrick(bList, new Vector3(0f, 4.0f, 0f), BrickType.BossCore, 12, new Color(0.95f, 0.2f, 0.85f), parent, new Vector3(2.5f, 1.2f, 0.8f));

                // Escort Bricks surrounding boss
                for (int c = -3; c <= 3; c++)
                {
                    if (c == 0) continue;
                    CreateBrick(bList, new Vector3(c * 1.25f, 5.2f, 0f), BrickType.Steel, 2, new Color(0.6f, 0.65f, 0.75f), parent);
                    CreateBrick(bList, new Vector3(c * 1.25f, 2.8f, 0f), (c == -2 || c == 2) ? BrickType.Laser : BrickType.Normal, 1, Color.yellow, parent);
                }
            }
        });

        stages.Add(new StageData
        {
            id = 11,
            titleKo = "하이퍼 나선", titleEn = "Hyper Helix", titleJa = "ハイパー・ヘリックス", titleEs = "Híper Hélice",
            descKo = "이중 나선 패턴의 복합 전장. 멀티볼과 레이저 파워를 극대화하세요.",
            descEn = "Double helix brick formation. Maximize multi-ball and laser power.",
            descJa = "二重螺旋パターンの複雑な戦場。マルチボールとレーザーを最大活用せよ。",
            descEs = "Formación en doble hélice. Maximiza el poder multibola y láser.",
            targetScore = 9500,
            setupAction = (bList, parent) => {
                for (int i = 0; i < 28; i++)
                {
                    float angle = i * 0.45f;
                    float radius = 1.0f + (i * 0.1f);
                    float x = Mathf.Cos(angle) * radius;
                    float y = 4.2f + Mathf.Sin(angle) * (radius * 0.6f);
                    if (x < ArenaMinX + 0.8f || x > ArenaMaxX - 0.8f) continue;
                    var type = (i % 6 == 0) ? BrickType.MultiBall : ((i % 7 == 0) ? BrickType.Laser : BrickType.Normal);
                    Color col = (type == BrickType.MultiBall) ? new Color(0.2f, 1f, 0.5f) : ((type == BrickType.Laser) ? Color.yellow : GetRowColor(i % 5));
                    CreateBrick(bList, new Vector3(x, y, 0f), type, 1, col, parent);
                }
            }
        });

        stages.Add(new StageData
        {
            id = 12,
            titleKo = "우주 특이점", titleEn = "Cosmic Singularity", titleJa = "宇宙特異点", titleEs = "Singularidad Cósmica",
            descKo = "12단계 최종 결전! 전설의 벽돌깨기 마스터를 향한 궁극의 시험.",
            descEn = "Stage 12 Grand Finale! The ultimate trial for the legendary brick master.",
            descJa = "ステージ12最終決戦！伝説のブロック崩しマスターへの試練。",
            descEs = "¡Gran Final de la Etapa 12! La prueba definitiva del maestro de bloques.",
            targetScore = 12000,
            setupAction = (bList, parent) => {
                // Outer ring
                for (int c = -3; c <= 3; c++)
                {
                    CreateBrick(bList, new Vector3(c * 1.25f, 5.5f, 0f), BrickType.TNT, 1, new Color(1f, 0.2f, 0.2f), parent);
                    CreateBrick(bList, new Vector3(c * 1.25f, 2.5f, 0f), BrickType.Steel, 3, new Color(0.6f, 0.65f, 0.75f), parent);
                }
                // Center boss core & powerups
                CreateBrick(bList, new Vector3(0f, 4.0f, 0f), BrickType.BossCore, 15, new Color(0.2f, 0.9f, 1.0f), parent, new Vector3(2.6f, 1.3f, 0.8f));
                CreateBrick(bList, new Vector3(-2.2f, 4.0f, 0f), BrickType.Laser, 1, Color.yellow, parent);
                CreateBrick(bList, new Vector3(2.2f, 4.0f, 0f), BrickType.MultiBall, 1, new Color(0.2f, 1f, 0.5f), parent);
            }
        });

        AddAdvancedStages();
    }

    // Stages 13-30 keep climbing from stage 12: more rows, tougher normal and steel bricks,
    // a faster minimum ball speed, and a stronger boss core every fifth stage.
    // 2026-11-30 rework. Stages 13-30 used to come from one formula (more rows, more HP) under names
    // that promised mechanics the game did not have. Now three chapters of six, each with a new rule:
    //   13-18 sliding rows   whole rows glide left and right
    //   19-24 shield cores   cyan generator bricks make every steel brick unbreakable until they fall
    //   25-30 falling wall   the wall steps down every few seconds; if it reaches the paddle line you lose
    private void AddAdvancedStages()
    {
        var rows = new (string en, string ko, string ja, string es, string dEn, string dKo, string dJa, string dEs, int pattern, int nRows, int hp, int steel, int mech, float param)[]
        {
            ("Sliding Rows", "미끄러지는 줄", "スライドする列", "Filas deslizantes", "Two rows glide side to side. Time your shots.", "두 줄이 좌우로 움직여요. 타이밍을 맞추세요.", "2列が左右に動きます。タイミングを合わせましょう。", "Dos filas se deslizan. Calcula tus golpes.", 2, 5, 1, 2, 0, 1.0f),
            ("Conveyor Belt", "컨베이어 벨트", "ベルトコンベア", "Cinta transportadora", "Every other row slides the opposite way.", "한 줄 걸러 반대 방향으로 움직여요.", "1列おきに逆方向へ動きます。", "Filas alternas se mueven en sentido contrario.", 2, 6, 1, 2, 0, 1.2f),
            ("Moving Fortress", "움직이는 요새", "動く要塞", "Fortaleza móvil", "A steel fortress that drifts left and right.", "강철 요새가 좌우로 흘러가요.", "鋼鉄の要塞が左右に漂います。", "Una fortaleza de acero que se desplaza.", 1, 6, 1, 3, 0, 1.0f),
            ("Swinging Corridors", "흔들리는 복도", "揺れる回廊", "Pasillos oscilantes", "The gaps between steel columns keep moving.", "강철 기둥 사이 틈이 계속 움직여요.", "鋼の柱の隙間が動き続けます。", "Los huecos entre columnas se mueven.", 4, 6, 2, 3, 0, 1.3f),
            ("Fast Lanes", "빠른 차선", "高速レーン", "Carriles rápidos", "Faster rows and tougher bricks.", "더 빨리 움직이는 줄과 단단한 벽돌.", "速い列と硬いブロック。", "Filas más rápidas y bloques más duros.", 2, 7, 2, 3, 0, 1.7f),
            ("Sliding Exam", "미끄러지는 줄 시험", "スライドの試験", "Examen deslizante", "Every row moves. Use TNT to clear clusters.", "모든 줄이 움직여요. TNT로 한꺼번에 부수세요.", "全列が動きます。TNTでまとめて壊しましょう。", "Todas las filas se mueven. Usa la TNT.", 3, 7, 2, 4, 0, 1.5f),
            ("Shield Core", "방패 코어", "シールドコア", "Núcleo escudo", "Break the cyan generator first: until then steel cannot be hurt.", "먼저 하늘색 발전기를 부수세요. 그 전에는 강철이 부서지지 않아요.", "先に水色の発生器を壊しましょう。それまで鋼は壊れません。", "Rompe primero el generador cian: hasta entonces el acero es invulnerable.", 1, 6, 1, 3, 1, 1f),
            ("Twin Generators", "쌍둥이 발전기", "双子の発生器", "Generadores gemelos", "Two generators hide behind the steel walls.", "발전기 두 개가 강철 벽 뒤에 숨어 있어요.", "2つの発生器が鋼の壁の奥にあります。", "Dos generadores tras los muros de acero.", 4, 6, 1, 3, 2, 2f),
            ("Vault Shield", "금고 방패", "金庫のシールド", "Escudo de bóveda", "The generator sits inside a steel ring.", "발전기가 강철 고리 안에 있어요.", "発生器は鋼のリングの中です。", "El generador está dentro de un anillo de acero.", 0, 6, 1, 3, 1, 1f),
            ("Checker Shield", "체크무늬 방패", "市松のシールド", "Escudo a cuadros", "Steel checkerboard, three generators.", "강철 체크무늬와 발전기 세 개.", "鋼の市松模様と発生器3つ。", "Tablero de acero y tres generadores.", 3, 6, 2, 3, 3, 3f),
            ("Moving Generator", "움직이는 발전기", "動く発生器", "Generador móvil", "The generator row slides. Hit it on the move.", "발전기 줄이 움직여요. 움직이는 순간을 맞히세요.", "発生器の列が動きます。動く的を狙いましょう。", "La fila del generador se mueve.", 1, 6, 2, 4, 4, 1f),
            ("Shield Exam", "방패 시험", "シールドの試験", "Examen de escudo", "Generators, steel and TNT together.", "발전기, 강철, TNT가 함께 나와요.", "発生器・鋼・TNTの総合。", "Generadores, acero y TNT juntos.", 3, 7, 2, 4, 3, 3f),
            ("Falling Wall", "내려오는 벽", "迫る壁", "Muro que cae", "The wall steps down every 10 s. Clear it before it reaches you.", "벽이 10초마다 한 칸 내려와요. 닿기 전에 부수세요.", "壁が10秒ごとに1段下がります。届く前に壊しましょう。", "El muro baja cada 10 s. Despéjalo antes de que llegue.", 2, 5, 1, 2, 5, 10f),
            ("Quicker Descent", "더 빠른 하강", "速い下降", "Descenso rápido", "Every 8 s now.", "이제 8초마다 내려와요.", "8秒ごとに下がります。", "Ahora cada 8 s.", 2, 6, 1, 2, 5, 8f),
            ("Falling Fortress", "내려오는 요새", "迫る要塞", "Fortaleza que cae", "A steel fortress closes in.", "강철 요새가 다가와요.", "鋼鉄の要塞が迫ります。", "Una fortaleza de acero se acerca.", 1, 6, 1, 3, 5, 8f),
            ("Sliding and Falling", "미끄러지며 내려오는", "揺れながら迫る", "Desliza y cae", "Rows slide while the wall descends.", "줄이 움직이면서 벽이 내려와요.", "列が動きながら壁が下がります。", "Las filas se deslizan mientras el muro baja.", 2, 6, 2, 3, 6, 9f),
            ("Shielded Descent", "방패 벽의 하강", "シールド壁の下降", "Descenso blindado", "A shielded wall descends: find the generator fast.", "방패 벽이 내려와요. 발전기를 빨리 찾으세요.", "シールド壁が下がります。発生器を早く見つけましょう。", "Un muro blindado baja: encuentra el generador.", 4, 6, 2, 3, 7, 9f),
            ("Grand Finale", "그랜드 피날레", "グランドフィナーレ", "Gran final", "Sliding rows, shields and a falling wall, then the boss core.", "움직이는 줄, 방패, 내려오는 벽, 그리고 보스 코어.", "動く列・シールド・迫る壁、そしてボスコア。", "Filas móviles, escudos, muro que cae y el jefe.", 5, 7, 2, 4, 8, 8f),
        };
        for (int k = 0; k < rows.Length; k++)
        {
            var r = rows[k];
            int n = 13 + k;
            var copy = r;
            stages.Add(new StageData
            {
                id = n,
                titleEn = r.en, titleKo = r.ko, titleJa = r.ja, titleEs = r.es,
                descEn = r.dEn, descKo = r.dKo, descJa = r.dJa, descEs = r.dEs,
                targetScore = 12000 + k * 1000,
                minBallSpeed = 7.5f + k * 0.12f,
                descendEvery = r.mech >= 5 ? r.param : 0f,
                setupAction = (bList, parent) =>
                {
                    BuildAdvancedLayout(bList, parent, copy.pattern, copy.nRows, copy.hp, copy.steel, 14);
                    ApplyMechanic(bList, parent, copy.mech, copy.param, copy.nRows);
                }
            });
        }
    }

    // mech: 0 slide (param = speed), 1-4 shields with N generators (4 = a sliding generator row),
    // 5 falling wall, 6 slide + fall, 7 shield + fall, 8 everything
    private void ApplyMechanic(List<Brick> bList, Transform parent, int mech, float param, int nRows)
    {
        bool slide = mech == 0 || mech == 4 || mech == 6 || mech == 8;
        int gens = mech >= 1 && mech <= 3 ? mech : mech == 4 ? 1 : mech == 7 ? 2 : mech == 8 ? 2 : 0;
        if (slide)
        {
            float speed = mech == 0 ? param : 1.2f;
            var ys = new List<float>();
            foreach (var b in bList) if (!ys.Contains(b.position.y)) ys.Add(b.position.y);
            ys.Sort((a, c) => c.CompareTo(a));
            for (int i = 0; i < ys.Count; i++)
            {
                bool moves = mech == 0 && param >= 1.5f ? true : i % 2 == 1;
                if (!moves) continue;
                foreach (var b in bList)
                    if (Mathf.Abs(b.position.y - ys[i]) < 0.01f && b.type != BrickType.BossCore)
                    { b.anchorX = b.position.x; b.slideAmp = 0.9f; b.slideSpeed = speed * (i % 4 == 1 ? 1f : -1f); b.slidePhase = i * 0.7f; }
            }
        }
        if (gens > 0)
        {
            // generators replace normal bricks spread across the layout
            var normals = bList.FindAll(b => b.type == BrickType.Normal);
            normals.Sort((a, c) => a.position.y.CompareTo(c.position.y));
            for (int g = 0; g < gens && normals.Count > 0; g++)
            {
                var b = normals[(int)((g + 0.5f) / gens * (normals.Count - 1))];
                b.isGenerator = true; b.hp = b.maxHp = 2;
                b.baseColor = new Color(0.25f, 0.95f, 1f);
                if (b.go != null) b.go.GetComponent<MeshRenderer>().material.color = b.baseColor;
                if (mech == 4) { b.anchorX = b.position.x; b.slideAmp = 1.6f; b.slideSpeed = 1.1f; }
            }
            foreach (var b in bList) if (b.type == BrickType.Steel) b.shielded = true;
        }
    }

    // ?oiyotest=1: log the state every frame; "next" is where a careful player keeps the paddle
    // (the predicted landing point of the lowest falling ball). Balls launch by themselves.
    bool testLog; float testLaunch;
    void TestTick()
    {
        if (!testLog) return;
        if (AnyBallAttached() && !isVictory && !isGameOver) { testLaunch += Time.deltaTime; if (testLaunch > 0.6f) { testLaunch = 0f; LaunchAttachedBalls(); } }
        string nx = "null";
        Ball pick = null; float bestT = 99f;
        foreach (var b in balls)
        {
            if (b.isAttached || b.velocity.y >= 0f) continue;
            float tt = (b.position.y - paddlePos.y) / -b.velocity.y;
            if (tt < bestT) { bestT = tt; pick = b; }
        }
        if (pick == null) foreach (var b in balls) if (!b.isAttached) { pick = b; bestT = 0f; break; }
        if (pick != null)
        {
            float x = pick.position.x + pick.velocity.x * Mathf.Max(0f, bestT);
            float lo = ArenaMinX + pick.radius, hi = ArenaMaxX - pick.radius, span = hi - lo;
            float u = Mathf.Repeat(x - lo, 2f * span);
            x = lo + (u > span ? 2f * span - u : u);
            // meet it a little off-centre so it flies back toward the remaining bricks
            float tx = 0f; int n = 0;
            foreach (var br in bricks) if (br.isAlive && br.type != BrickType.Steel) { tx += br.position.x; n++; }
            if (n > 0) x += Mathf.Clamp((x - tx / n) * 0.18f, -0.6f, 0.6f);
            var sp = mainCam.WorldToScreenPoint(new Vector3(x, paddlePos.y, 0f));
            nx = $"[{sp.x:F1},{Screen.height - sp.y:F1}]";
        }
        string st = isVictory ? "Victory" : isGameOver ? "GameOver" : "Playing";
        int left = 0; foreach (var br in bricks) if (br.isAlive && br.type != BrickType.Steel) left++;
        Debug.Log($"OIYOTEST {{\"s\":\"{st}\",\"stage\":{currentStageIndex + 1},\"lives\":{lives},\"left\":{left},\"score\":{score},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    float descendTimer;
    private void UpdateMechanics()
    {
        if (isGameOver || isVictory || showStageSelect || paused) return;
        bool gensAlive = false;
        foreach (var b in bricks) if (b.isAlive && b.isGenerator) gensAlive = true;
        float t = Time.time;
        foreach (var b in bricks)
        {
            if (!b.isAlive) continue;
            if (b.shielded && !gensAlive) { b.shielded = false; if (b.go != null) b.go.GetComponent<MeshRenderer>().material.color = b.baseColor; }
            if (b.shielded && b.go != null) b.go.GetComponent<MeshRenderer>().material.color = Color.Lerp(b.baseColor, new Color(0.3f, 0.95f, 1f), 0.45f + 0.25f * Mathf.Sin(t * 5f));
            if (b.slideAmp > 0f)
            {
                b.position.x = b.anchorX + Mathf.Sin(t * b.slideSpeed + b.slidePhase) * b.slideAmp;
                if (b.go != null) b.go.transform.position = b.position;
            }
        }
        var st = stages[currentStageIndex];
        if (st.descendEvery > 0f && !AnyBallAttached())
        {
            descendTimer += Time.deltaTime;
            if (descendTimer >= st.descendEvery)
            {
                descendTimer = 0f;
                float lowest = 99f;
                foreach (var b in bricks)
                {
                    if (!b.isAlive) continue;
                    b.position.y -= 0.6f; if (b.go != null) b.go.transform.position = b.position;
                    if (b.type != BrickType.Steel) lowest = Mathf.Min(lowest, b.position.y - b.size.y * 0.5f);
                }
                shakeTrauma = Mathf.Max(shakeTrauma, 0.25f);
                PlayTone(130f, 0.18f);
                if (lowest < paddlePos.y + 1.6f)
                {
                    isGameOver = true;
                    endWhy = "The wall reached the paddle";
                }
            }
        }
    }

    private void BuildAdvancedLayout(List<Brick> bList, Transform parent, int pattern, int rows, int hp, int steelHp, int bossHp)
    {
        Color steel = new Color(0.6f, 0.65f, 0.75f);
        Color tnt = new Color(1f, 0.2f, 0.2f);
        Color multi = new Color(0.2f, 1f, 0.5f);
        Color wide = new Color(0.3f, 0.8f, 1f);
        float top = 5.5f;
        float step = 0.6f;
        if (pattern == 5)
        {
            // Boss: big core with a steel shield row above, escorts and power-ups below.
            CreateBrick(bList, new Vector3(0f, 3.6f, 0f), BrickType.BossCore, bossHp, new Color(0.95f, 0.2f, 0.85f), parent, new Vector3(2.6f, 1.3f, 0.8f));
            for (int c = -3; c <= 3; c++)
            {
                CreateBrick(bList, new Vector3(c * 1.25f, 5.5f, 0f), BrickType.Steel, steelHp, steel, parent);
                if (c != 0) CreateBrick(bList, new Vector3(c * 1.25f, 4.9f, 0f), BrickType.Normal, hp, GetRowColor(1), parent);
                var t = (c == -3 || c == 3) ? BrickType.Laser : ((c == -1 || c == 1) ? BrickType.MultiBall : BrickType.TNT);
                CreateBrick(bList, new Vector3(c * 1.25f, 2.3f, 0f), t, t == BrickType.TNT ? 1 : hp, t == BrickType.Laser ? Color.yellow : (t == BrickType.MultiBall ? multi : tnt), parent);
            }
            for (int r = 0; r < rows - 5; r++)
                for (int c = -3; c <= 3; c += 2)
                    CreateBrick(bList, new Vector3(c * 1.25f, 1.7f - r * step, 0f), BrickType.Normal, hp, GetRowColor(r + 2), parent);
            return;
        }
        for (int r = 0; r < rows; r++)
        {
            for (int c = -3; c <= 3; c++)
            {
                float y = top - r * step;
                BrickType type = BrickType.Normal;
                int bhp = hp;
                switch (pattern)
                {
                    case 1: // fortress: steel crown and walls, power-ups in the keep
                        if (r == 0 || ((c == -3 || c == 3) && r < rows - 1)) type = BrickType.Steel;
                        else if (r == rows / 2 && c == 0) type = BrickType.MultiBall;
                        else if (r == rows / 2 && (c == -2 || c == 2)) type = BrickType.TNT;
                        break;
                    case 2: // inverted pyramid
                        if (Mathf.Abs(c) > 3 - r * 3 / (rows - 1)) continue;
                        if (r == 0 && (c == -3 || c == 3)) type = BrickType.Steel;
                        else if (r == rows - 1) type = BrickType.Laser;
                        else if (r == 1 && c == 0) type = BrickType.MultiBall;
                        break;
                    case 3: // checker of steel and bricks with TNT seeds
                        if ((r + c) % 2 == 0) type = BrickType.Steel;
                        else if ((r * 7 + c) % 5 == 0) type = BrickType.TNT;
                        if (r == rows - 1 && c == 0) type = BrickType.MultiBall;
                        break;
                    case 4: // corridors: steel columns with gaps the ball has to find
                        if ((c == -2 || c == 2) && r % 3 != 2) type = BrickType.Steel;
                        else if (r == 0 && (c == -3 || c == 3)) type = BrickType.Laser;
                        else if (r == rows - 1 && c == 0) type = BrickType.WidePaddle;
                        else if (r == 1 && c == 0) type = BrickType.MultiBall;
                        break;
                    default: // vault: steel ring around a TNT core
                        bool ring = r == 0 || r == rows - 1 || c == -3 || c == 3;
                        if (ring) type = (r == rows - 1 && c == 0) ? BrickType.MultiBall : BrickType.Steel;
                        else if (c == 0 && r == rows / 2) type = BrickType.TNT;
                        else if ((c == -1 || c == 1) && r == rows / 2) type = BrickType.Laser;
                        break;
                }
                if (type == BrickType.Steel) bhp = steelHp;
                else if (type != BrickType.Normal) bhp = 1;
                Color col = type == BrickType.Steel ? steel : type == BrickType.TNT ? tnt : type == BrickType.Laser ? Color.yellow
                          : type == BrickType.MultiBall ? multi : type == BrickType.WidePaddle ? wide : GetRowColor(r);
                CreateBrick(bList, new Vector3(c * 1.25f, y, 0f), type, bhp, col, parent);
            }
        }
    }

    private Color GetRowColor(int r)
    {
        switch (r % 5)
        {
            case 0: return new Color(0.95f, 0.25f, 0.45f); // Neon Magenta/Red
            case 1: return new Color(1.0f, 0.55f, 0.15f);  // Orange
            case 2: return new Color(1.0f, 0.85f, 0.2f);   // Yellow
            case 3: return new Color(0.2f, 0.85f, 0.4f);   // Neon Green
            default: return new Color(0.2f, 0.6f, 1.0f);   // Cyan
        }
    }

    private void CreateBrick(List<Brick> list, Vector3 pos, BrickType type, int hp, Color color, Transform parent, Vector3? customSize = null)
    {
        var b = new Brick
        {
            position = pos,
            type = type,
            hp = hp,
            maxHp = hp,
            baseColor = color
        };
        if (customSize.HasValue) b.size = customSize.Value;
        b.anchorX = pos.x;

        var go = ArtQuad("Brick_" + type);
        go.transform.position = pos;
        go.transform.localScale = b.size;
        go.transform.SetParent(parent);

        go.GetComponent<MeshRenderer>().material = ArtMat("brick_" + type, color);
        b.go = go;

        list.Add(b);
    }

    private void StartStage(int stageIdx)
    {
        currentStageIndex = Mathf.Clamp(stageIdx, 0, stages.Count - 1);
        isVictory = false;
        isGameOver = false;
        combo = 0;
        laserTimer = 0f;
        widePaddleTimer = 0f;

        // Cleanup Bricks, Balls, Powerups, Lasers
        ClearObjects();
        descendTimer = 0f; paused = false; endWhy = "";
        if (lives <= 0) lives = 3;

        // Spawn Stage Bricks
        var stageData = stages[currentStageIndex];
        stageData.setupAction(bricks, transform);

        // Spawn Primary Ball
        SpawnBall(true);

        ShowToast(GetLocalizedStageTitle(stageData) + " - " + U("START!"));
        PlayTone(523.25f, 0.15f); // C5 Start Jingle
    }

    private void ClearObjects()
    {
        foreach (var b in bricks) if (b.go != null) Destroy(b.go);
        bricks.Clear();

        foreach (var ball in balls) if (ball.go != null) Destroy(ball.go);
        balls.Clear();

        foreach (var p in powerups) if (p.go != null) Destroy(p.go);
        powerups.Clear();

        foreach (var l in lasers) if (l.go != null) Destroy(l.go);
        lasers.Clear();

        foreach (var ps in particles) if (ps.go != null) Destroy(ps.go);
        particles.Clear();
    }

    private void SpawnBall(bool attachToPaddle, Vector3? customPos = null, Vector3? customVel = null)
    {
        var ball = new Ball();
        ball.isAttached = attachToPaddle;
        ball.attachOffset = 0f;

        var go = ArtQuad("Ball");
        // the painted ball fills 72% of its texture; the rest is its glow
        go.transform.localScale = new Vector3(ball.radius * 2f / 0.72f, ball.radius * 2f / 0.72f, 1f);
        go.GetComponent<MeshRenderer>().material = ArtMat("ball", new Color(0.9f, 0.95f, 1.0f), 3050);
        ball.go = go;

        if (attachToPaddle)
        {
            ball.position = paddlePos + new Vector3(0f, paddleHeight * 0.5f + ball.radius, 0f);
            ball.velocity = Vector3.zero;
        }
        else
        {
            ball.position = customPos ?? (paddlePos + Vector3.up);
            ball.velocity = customVel ?? new Vector3(UnityEngine.Random.Range(-3f, 3f), 6.5f, 0f);
        }
        go.transform.position = ball.position;
        balls.Add(ball);
    }

    private void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.TrackEnded("brick-breaker", isGameOver || isVictory, isVictory, score);
        FitCamera();
        TestTick();
        if (paused) return;
        HandleInput();
        UpdateMechanics();
        UpdatePaddle();
        UpdateLasers();
        UpdateBalls();
        UpdatePowerups();
        UpdateParticles();
        UpdateCameraShake();
        CheckStageClear();

        if (toastTimer > 0f) toastTimer -= Time.deltaTime;
        if (laserTimer > 0f) laserTimer -= Time.deltaTime;
        if (widePaddleTimer > 0f)
        {
            widePaddleTimer -= Time.deltaTime;
            paddleCurrentWidth = paddleBaseWidth * 1.5f;
        }
        else
        {
            paddleCurrentWidth = paddleBaseWidth;
        }
        if (paddleGo != null) paddleGo.transform.localScale = new Vector3(paddleCurrentWidth, paddleHeight, 1f);
    }

    private void HandleInput()
    {
        if (isGameOver || isVictory || showStageSelect) return;
        if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) { paused = true; return; }
        if (OiyoArcade.OverUi(Input.mousePosition) && Input.touchCount == 0) return;

        // Mouse or Touch positioning
        if (OiyoPointerInput.GetMouseButton(0) || OiyoPointerInput.touchCount > 0)
        {
            Vector3 screenPos = OiyoPointerInput.touchCount > 0 ? (Vector3)Input.GetTouch(0).position : OiyoPointerInput.mousePosition;
            Ray ray = mainCam.ScreenPointToRay(screenPos);
            Plane plane = new Plane(Vector3.forward, Vector3.zero);
            if (plane.Raycast(ray, out float enter))
            {
                Vector3 hitPoint = ray.GetPoint(enter);
                paddlePos.x = Mathf.Clamp(hitPoint.x, ArenaMinX + paddleCurrentWidth * 0.5f, ArenaMaxX - paddleCurrentWidth * 0.5f);
            }
        }

        // Keyboard Arrow / AD
        float horizontal = Input.GetAxisRaw("Horizontal");
        if (Mathf.Abs(horizontal) > 0.01f)
        {
            paddlePos.x += horizontal * 11f * Time.deltaTime;
            paddlePos.x = Mathf.Clamp(paddlePos.x, ArenaMinX + paddleCurrentWidth * 0.5f, ArenaMaxX - paddleCurrentWidth * 0.5f);
        }

        // Launch Ball
        if (Input.GetKeyDown(KeyCode.Space) || (OiyoPointerInput.GetMouseButtonDown(0) && AnyBallAttached()))
        {
            LaunchAttachedBalls();
        }

        // Fire Lasers if armed
        if (laserTimer > 0f)
        {
            laserShootCooldown -= Time.deltaTime;
            if ((Input.GetKey(KeyCode.Space) || OiyoPointerInput.GetMouseButton(0)) && laserShootCooldown <= 0f)
            {
                ShootLasers();
                laserShootCooldown = 0.22f;
            }
        }
    }

    private bool AnyBallAttached()
    {
        foreach (var b in balls) if (b.isAttached) return true;
        return false;
    }

    private void LaunchAttachedBalls()
    {
        foreach (var b in balls)
        {
            if (b.isAttached)
            {
                b.isAttached = false;
                float angleVariance = UnityEngine.Random.Range(-0.35f, 0.35f);
                b.velocity = new Vector3(angleVariance * 4.5f, 7.5f, 0f);
                PlayTone(440f, 0.1f);
            }
        }
    }

    private void ShootLasers()
    {
        SpawnLaser(paddlePos + new Vector3(-paddleCurrentWidth * 0.35f, paddleHeight * 0.5f + 0.2f, 0f));
        SpawnLaser(paddlePos + new Vector3(paddleCurrentWidth * 0.35f, paddleHeight * 0.5f + 0.2f, 0f));
        PlayTone(880f, 0.05f);
    }

    private void SpawnLaser(Vector3 pos)
    {
        var laser = new LaserBeam { position = pos };
        var go = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        go.name = "LaserBeam";
        go.transform.position = pos;
        go.transform.localScale = new Vector3(0.08f, 0.4f, 0.08f);
        var mat = new Material(Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default"));
        mat.color = Color.yellow;
        go.GetComponent<MeshRenderer>().material = mat;
        laser.go = go;
        lasers.Add(laser);
    }

    private void UpdatePaddle()
    {
        if (paddleGo != null)
        {
            paddleGo.transform.position = paddlePos;
            // Tint paddle if laser armed
            var rend = paddleGo.GetComponent<MeshRenderer>();
            if (rend != null)
            {
                if (laserTimer > 0f) rend.material.color = new Color(1f, 0.85f, 0.1f);
                else if (widePaddleTimer > 0f) rend.material.color = new Color(0.2f, 1f, 0.6f);
                else rend.material.color = new Color(0.15f, 0.85f, 1.0f);
            }
        }
    }

    private void UpdateLasers()
    {
        for (int i = lasers.Count - 1; i >= 0; i--)
        {
            var l = lasers[i];
            l.position.y += 18f * Time.deltaTime;
            l.go.transform.position = l.position;

            // Check hit against bricks
            bool hit = false;
            foreach (var br in bricks)
            {
                if (!br.isAlive) continue;
                if (Mathf.Abs(l.position.x - br.position.x) < br.size.x * 0.5f + 0.1f &&
                    Mathf.Abs(l.position.y - br.position.y) < br.size.y * 0.5f + 0.2f)
                {
                    DamageBrick(br, 1);
                    hit = true;
                    break;
                }
            }

            if (hit || l.position.y > ArenaMaxY + 0.5f)
            {
                Destroy(l.go);
                lasers.RemoveAt(i);
            }
        }
    }

    private void UpdateBalls()
    {
        for (int i = balls.Count - 1; i >= 0; i--)
        {
            var b = balls[i];

            if (b.isAttached)
            {
                b.position = paddlePos + new Vector3(b.attachOffset, paddleHeight * 0.5f + b.radius, 0f);
                b.go.transform.position = b.position;
                continue;
            }

            // Move ball
            b.position += b.velocity * Time.deltaTime;

            // Fireball status based on combo
            b.isFireball = (combo >= 3);
            var ballRend = b.go.GetComponent<MeshRenderer>();
            if (ballRend != null)
            {
                ballRend.material.color = b.isFireball ? new Color(1f, 0.35f, 0.05f) : new Color(0.9f, 0.95f, 1.0f);
            }

            // Arena Walls Collision (Left, Right, Top)
            if (b.position.x - b.radius < ArenaMinX)
            {
                b.position.x = ArenaMinX + b.radius;
                b.velocity.x = Mathf.Abs(b.velocity.x);
                PlayTone(330f, 0.05f);
            }
            else if (b.position.x + b.radius > ArenaMaxX)
            {
                b.position.x = ArenaMaxX - b.radius;
                b.velocity.x = -Mathf.Abs(b.velocity.x);
                PlayTone(330f, 0.05f);
            }

            if (b.position.y + b.radius > ArenaMaxY)
            {
                b.position.y = ArenaMaxY - b.radius;
                b.velocity.y = -Mathf.Abs(b.velocity.y);
                PlayTone(330f, 0.05f);
            }

            // Paddle Collision (Deflection angle based on hit offset)
            if (b.velocity.y < 0f &&
                b.position.y - b.radius <= paddlePos.y + paddleHeight * 0.5f &&
                b.position.y + b.radius >= paddlePos.y - paddleHeight * 0.5f &&
                b.position.x >= paddlePos.x - paddleCurrentWidth * 0.5f - b.radius &&
                b.position.x <= paddlePos.x + paddleCurrentWidth * 0.5f + b.radius)
            {
                b.position.y = paddlePos.y + paddleHeight * 0.5f + b.radius;
                float hitOffset = (b.position.x - paddlePos.x) / (paddleCurrentWidth * 0.5f);
                hitOffset = Mathf.Clamp(hitOffset, -0.92f, 0.92f);

                float currentSpeed = Mathf.Max(b.velocity.magnitude, stages[currentStageIndex].minBallSpeed);
                float bounceAngle = hitOffset * 65f * Mathf.Deg2Rad; // up to 65 deg deflection
                b.velocity = new Vector3(Mathf.Sin(bounceAngle) * currentSpeed, Mathf.Cos(bounceAngle) * currentSpeed, 0f);

                combo = 0; // Reset combo on paddle return
                shakeTrauma = Mathf.Max(shakeTrauma, 0.12f);
                PlayTone(220f, 0.08f);
            }

            // Brick Collisions
            foreach (var br in bricks)
            {
                if (!br.isAlive) continue;

                float halfW = br.size.x * 0.5f;
                float halfH = br.size.y * 0.5f;

                if (b.position.x + b.radius >= br.position.x - halfW &&
                    b.position.x - b.radius <= br.position.x + halfW &&
                    b.position.y + b.radius >= br.position.y - halfH &&
                    b.position.y - b.radius <= br.position.y + halfH)
                {
                    // Calculate penetration side
                    float overlapX = (halfW + b.radius) - Mathf.Abs(b.position.x - br.position.x);
                    float overlapY = (halfH + b.radius) - Mathf.Abs(b.position.y - br.position.y);

                    if (!b.isFireball || br.type == BrickType.Steel || br.type == BrickType.BossCore)
                    {
                        if (overlapX < overlapY)
                        {
                            b.velocity.x *= -1f;
                            b.position.x += (b.position.x > br.position.x ? overlapX : -overlapX);
                        }
                        else
                        {
                            b.velocity.y *= -1f;
                            b.position.y += (b.position.y > br.position.y ? overlapY : -overlapY);
                        }
                    }

                    combo++;
                    if (combo > maxCombo) maxCombo = combo;
                    DamageBrick(br, b.isFireball ? 2 : 1);
                    break;
                }
            }

            // Ball dropped below bottom arena
            if (b.position.y < ArenaMinY - 0.8f)
            {
                Destroy(b.go);
                balls.RemoveAt(i);
            }
            else
            {
                b.go.transform.position = b.position;
            }
        }

        // If all balls lost, deduct life and respawn attached ball
        if (balls.Count == 0 && !isGameOver && !isVictory)
        {
            lives--;
            combo = 0;
            laserTimer = 0f;
            widePaddleTimer = 0f;
            shakeTrauma = 0.45f;
            PlayTone(146.83f, 0.35f); // D3 Loss

            if (lives <= 0)
            {
                isGameOver = true;
                ShowToast(GetLocalizedText("GAME OVER!", "게임 오버!", "ゲームオーバー！", "¡FIN DEL JUEGO!"));
            }
            else
            {
                SpawnBall(true);
            }
        }
    }

    private void DamageBrick(Brick br, int amount)
    {
        if (br.shielded)
        {
            // shielded steel: a spark and nothing else until the generators fall
            SpawnDebris(br.position, new Color(0.4f, 0.95f, 1f), 3);
            PlayTone(1400f, 0.03f);
            return;
        }
        br.hp -= amount;
        br.flashTime = 0.08f;
        SpawnDebris(br.position, br.baseColor, 5);

        // Pentatonic Scale Chimes based on combo
        float[] pentatonic = { 523.25f, 587.33f, 659.25f, 783.99f, 880.0f, 1046.50f };
        float pitch = pentatonic[Mathf.Min(combo, pentatonic.Length - 1)];
        PlayTone(pitch, 0.08f);

        if (br.hp <= 0)
        {
            br.isAlive = false;
            if (br.go != null) Destroy(br.go);

            int pts = 100 * Mathf.Max(1, combo);
            score += pts;

            // Type special behaviors
            if (br.type == BrickType.TNT)
            {
                DetonateTNT(br.position);
            }
            else if (br.type == BrickType.MultiBall)
            {
                SpawnPowerup(br.position, PowerupType.MultiBall);
            }
            else if (br.type == BrickType.Laser)
            {
                SpawnPowerup(br.position, PowerupType.Laser);
            }
            else if (br.type == BrickType.WidePaddle)
            {
                SpawnPowerup(br.position, PowerupType.WidePaddle);
            }
            else if (br.type == BrickType.BossCore)
            {
                score += 2500;
                shakeTrauma = 0.6f;
                ShowToast(U("BOSS DESTROYED! +2500"));
                PlayTone(659.25f, 0.4f);
            }
        }
        else
        {
            // Dim color for damaged multi-hit bricks
            if (br.go != null)
            {
                var rend = br.go.GetComponent<MeshRenderer>();
                if (rend != null)
                {
                    float ratio = (float)br.hp / br.maxHp;
                    rend.material.color = Color.Lerp(Color.white, br.baseColor, ratio);
                    if (br.type == BrickType.Normal) rend.material.mainTexture = ArtTex("brick_Cracked");
                }
            }
        }
    }

    private void DetonateTNT(Vector3 pos)
    {
        shakeTrauma = 0.5f;
        PlayTone(110f, 0.3f); // Bass explosion
        SpawnDebris(pos, new Color(1f, 0.3f, 0.1f), 18);

        // Explode 3x3 radius
        foreach (var other in bricks)
        {
            if (!other.isAlive) continue;
            float dist = Vector3.Distance(pos, other.position);
            if (dist < 2.2f)
            {
                DamageBrick(other, 3);
            }
        }
    }

    private void SpawnPowerup(Vector3 pos, PowerupType type)
    {
        var p = new PowerupDrop { position = pos, type = type };
        var go = ArtQuad("Powerup_" + type);
        go.transform.position = pos;
        go.transform.localScale = new Vector3(0.8f, 0.5f, 1f);

        Color pCol = (type == PowerupType.MultiBall) ? new Color(0.2f, 1f, 0.5f) : ((type == PowerupType.Laser) ? Color.yellow : new Color(0.3f, 0.8f, 1f));
        go.GetComponent<MeshRenderer>().material = ArtMat("pow_" + type, Color.white, 3020);
        p.go = go;

        powerups.Add(p);
    }

    private void UpdatePowerups()
    {
        for (int i = powerups.Count - 1; i >= 0; i--)
        {
            var p = powerups[i];
            p.position.y -= 3.2f * Time.deltaTime;
            p.go.transform.position = p.position;
            p.go.transform.rotation = Quaternion.Euler(0f, 0f, Mathf.Sin(Time.time * 5f) * 12f);

            // Collect by paddle
            if (Mathf.Abs(p.position.y - paddlePos.y) < paddleHeight * 0.5f + 0.3f &&
                Mathf.Abs(p.position.x - paddlePos.x) < paddleCurrentWidth * 0.5f + 0.3f)
            {
                ApplyPowerup(p.type);
                Destroy(p.go);
                powerups.RemoveAt(i);
                continue;
            }

            if (p.position.y < ArenaMinY - 1f)
            {
                Destroy(p.go);
                powerups.RemoveAt(i);
            }
        }
    }

    private void ApplyPowerup(PowerupType type)
    {
        shakeTrauma = 0.2f;
        PlayTone(880f, 0.2f);

        switch (type)
        {
            case PowerupType.MultiBall:
                ShowToast(GetLocalizedText("MULTI-BALL x3!", "멀티볼 3구 분신!", "マルチボール×3！", "¡MULTIBOLA x3!"));
                // Duplicate active balls
                var currentBalls = new List<Ball>(balls);
                foreach (var b in currentBalls)
                {
                    if (!b.isAttached)
                    {
                        SpawnBall(false, b.position, Quaternion.Euler(0, 0, 25f) * b.velocity);
                        SpawnBall(false, b.position, Quaternion.Euler(0, 0, -25f) * b.velocity);
                    }
                    else
                    {
                        SpawnBall(false, paddlePos + Vector3.up, new Vector3(-3f, 6.5f, 0f));
                        SpawnBall(false, paddlePos + Vector3.up, new Vector3(3f, 6.5f, 0f));
                    }
                }
                break;

            case PowerupType.Laser:
                ShowToast(GetLocalizedText("LASER PADDLE ARMED!", "레이저 패들 장착! (스페이스/클릭)", "レーザーパドル装備！", "¡PÁDEL LÁSER ARMADO!"));
                laserTimer = 10f;
                break;

            case PowerupType.WidePaddle:
                ShowToast(GetLocalizedText("WIDE PADDLE +50%!", "패들 확장 1.5배!", "パドル拡張＋50%！", "¡PÁDEL EXPANDIDO!"));
                widePaddleTimer = 12f;
                break;
        }
    }

    private void SpawnDebris(Vector3 pos, Color col, int count)
    {
        for (int i = 0; i < count; i++)
        {
            var p = new ParticleSpark
            {
                position = pos,
                velocity = new Vector3(UnityEngine.Random.Range(-4f, 4f), UnityEngine.Random.Range(-3f, 5f), UnityEngine.Random.Range(-2f, 2f)),
                color = col,
                life = 0.5f,
                maxLife = 0.5f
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
            float shake = shakeTrauma * shakeTrauma * 0.35f;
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

    private void CheckStageClear()
    {
        if (isGameOver || isVictory) return;

        bool hasTargetRemaining = false;
        foreach (var b in bricks)
        {
            if (b.isAlive && b.type != BrickType.Steel) // Steel is optional or breaks eventually
            {
                hasTargetRemaining = true;
                break;
            }
        }

        if (!hasTargetRemaining)
        {
            isVictory = true;
            starsWon = lives >= 3 ? 3 : lives == 2 ? 2 : 1;
            OiyoArcade.Record("brick-breaker", currentStageIndex, starsWon, score, stages.Count);
            PlayTone(659.25f, 0.15f); // E5
            PlayTone(880.0f, 0.35f);  // A5 Victory Fanfare
            ShowToast(GetLocalizedText("STAGE CLEAR!", "스테이지 클리어!", "ステージクリア！", "¡ETAPA SUPERADA!"));
        }
    }

    private void ShowToast(string msg)
    {
        toastMessage = msg;
        toastTimer = 2.4f;
    }

    private void PlayTone(float freq, float duration)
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
        audioSource.PlayOneShot(clip);
    }

    // --- GUI (2026-11-30: OiyoArcade, laid out on a 400 x 640 scale so text stays readable on phones) ---
    bool paused;
    int starsWon;
    string endWhy = "";
    static readonly Color Accent = new Color(0.1f, 0.62f, 0.85f, 0.97f);
    static readonly Color Dark = new Color(0.03f, 0.05f, 0.12f, 0.9f);

    private void OnGUI()
    {
        OiyoArcade.Begin();
        float w = OiyoArcade.W, h = OiyoArcade.H;
        var stage = stages[currentStageIndex];
        if (showStageSelect)
        {
            int pick = OiyoScreens.Stages(w, h, Dark, Accent, "brick-breaker", stages.Count, U("Choose a stage"), U("Back"), U("Stage"));
            if (pick == -2) showStageSelect = false; else if (pick >= 0) { showStageSelect = false; lives = 3; StartStage(pick); }
            return;
        }
        var bar = new Rect(8f, 8f, w - 16f, 62f);
        OiyoArcade.Panel(bar, Dark);
        OiyoArcade.Text(new Rect(20f, 13f, w - 120f, 22f), "<b>" + F("Stage {0}", currentStageIndex + 1) + " · " + GetLocalizedStageTitle(stage) + "</b>", 15, new Color(0.6f, 0.95f, 1f));
        string comboTxt = combo > 1 ? $"   <color=#ffaa33>{F("Combo x{0}", combo)}</color>" : "";
        string power = (laserTimer > 0f ? $"   <color=#ffe14d>{U("LASER")} {laserTimer:F0}s</color>" : "") + (widePaddleTimer > 0f ? $"   <color=#7dff9a>{U("WIDE")} {widePaddleTimer:F0}s</color>" : "");
        OiyoArcade.Text(new Rect(20f, 37f, w - 120f, 24f), $"{U("Score")} <b>{score}</b>   <color=#ff6b6b>{"♥".Repeat(lives)}</color>{comboTxt}{power}", 15, Color.white);
        if (OiyoArcade.Button(new Rect(w - 104f, 14f, 40f, 50f), "<b>≡</b>", OiyoScreens.Slate, 16)) showStageSelect = true;
        if (OiyoArcade.Button(new Rect(w - 58f, 14f, 44f, 50f), "<b>II</b>", OiyoScreens.Slate, 16)) paused = !paused;
        if (stage.descendEvery > 0f && !isGameOver && !isVictory)
            OiyoArcade.Bar(new Rect(14f, 72f, w - 28f, 4f), descendTimer / stage.descendEvery, new Color(1f, 1f, 1f, 0.12f), new Color(1f, 0.45f, 0.35f));
        if (toastTimer > 0f && !isVictory && !isGameOver)
            OiyoArcade.Shadowed(new Rect(0f, 84f, w, 30f), toastMessage, 18, new Color(1f, 0.9f, 0.4f), TextAnchor.MiddleCenter);
        if (AnyBallAttached() && !isVictory && !isGameOver && !paused)
            OiyoScreens.Hint(w, h, Dark, GetLocalizedStageTitle(stage), GetLocalizedDesc(stage) + "\n" + U("Tap to launch"), 120f, 96f);
        if (paused)
        {
            int p = OiyoScreens.Pause(w, h, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) paused = false; else if (p == 2) { lives = 3; StartStage(currentStageIndex); } else if (p == 3) { paused = false; showStageSelect = true; }
        }
        if (isVictory || isGameOver)
        {
            bool won = isVictory;
            string detail = won ? $"<size=30>{OiyoArcade.StarString(starsWon)}</size>" : U(endWhy.Length > 0 ? endWhy : "All balls were lost");
            string body = $"{U("Score")} <b>{score}</b>\n<size=14>{F("Max combo {0}", maxCombo)}</size>";
            int r = OiyoScreens.Result(w, h, Dark, Accent, won, true, won ? U("Stage clear!") : U("Try again"), detail, body,
                won && currentStageIndex < stages.Count - 1 ? U("Next stage") : null, won && currentStageIndex == stages.Count - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) { lives = 3; StartStage(currentStageIndex + 1); }
            else if (r == 2) { lives = 3; StartStage(currentStageIndex); }
            else if (r == 3) { lives = 3; showStageSelect = true; isVictory = isGameOver = false; }
        }
    }

    private string GetLocalizedDesc(StageData stage)
    {
        switch (currentLang)
        {
            case Language.KO: return stage.descKo;
            case Language.EN: return OiyoI18n.Ui(stage.descEn, OiyoArcade.Lang);
            case Language.JA: return stage.descJa;
            case Language.ES: return stage.descEs;
            default: return stage.descKo;
        }
    }

    private string GetLocalizedStageTitle(StageData stage)
    {
        switch (currentLang)
        {
            case Language.KO: return stage.titleKo;
            case Language.EN: return OiyoI18n.Ui(stage.titleEn, OiyoArcade.Lang);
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
            case Language.EN: return OiyoI18n.Ui(en, OiyoArcade.Lang);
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
