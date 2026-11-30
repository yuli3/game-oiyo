using System.Collections.Generic;
using UnityEngine;

// Sushi Conveyor. 2026-11-30 rework after the stage-sameness audit: the old 30 stages only raised the
// sales goal, the belt speed and the VIP count (13-30 by formula). Now five chapters of six stages,
// each adding a rule: plain orders (1-6), VIP diners who pay double but wait less (7-12), orders
// with or without wasabi that must match exactly (13-18), diners who want two dishes in a row
// (19-24) and rush hours when the belt speeds up and everyone orders at once (25-30). The HUD,
// prep buttons, stage list and results use the shared OiyoArcade toolkit (400 x 640 layout).
public sealed class SushiConveyorPlayer : MonoBehaviour
{
    static string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    static string F(string en, params object[] args) => string.Format(U(en), args);
    const string Slug = "sushi-conveyor";

    enum Topping { None, Salmon, Tuna, Tamago, Ebi, Ikura }
    static readonly string[] TopName = { "", "Salmon", "Tuna", "Tamago", "Ebi", "Ikura" };

    sealed class Plate
    {
        public float T;
        public Topping Top;
        public bool Wasabi;
        public GameObject Root;
    }

    sealed class Diner
    {
        public int SeatIdx;
        public float BeltT;
        public Vector3 SeatPos;
        public Topping Wanted;
        public bool WantsWasabi;
        public int Left;          // dishes still wanted in this visit (1 or 2)
        public float Patience, MaxPatience;
        public bool Active, IsVip;
        public GameObject Body;
        public float Cooldown;
    }

    enum Chapter { Plain, Vip, Wasabi, Doubles, Rush }
    static Chapter Ch(int st) => (Chapter)Mathf.Min(4, (st - 1) / 6);
    static readonly string[] Names =
    {
        "Morning Prep", "Lunch Opening", "Third Topping", "Full Counter", "Ikura Day", "Plain Exam",
        "First VIP", "VIP Corner", "Two VIPs", "Impatient Critics", "VIP Lunch Rush", "VIP Exam",
        "Wasabi Please", "Hold the Wasabi", "Mixed Wasabi", "Wasabi for VIPs", "Sharp Eyes", "Wasabi Exam",
        "Seconds", "Hungry Regulars", "Two by Two", "Doubles and Wasabi", "Big Appetites", "Doubles Exam",
        "First Rush", "Lunch Rush", "Rush and Wasabi", "Double Rush", "Year-End Party", "Legendary Counter",
    };
    static string ChName(Chapter c) => c == Chapter.Plain ? "Plain orders" : c == Chapter.Vip ? "VIP diners" : c == Chapter.Wasabi ? "Wasabi orders" : c == Chapter.Doubles ? "Two dishes" : "Rush hour";
    static string ChRule(Chapter c) => c == Chapter.Plain ? "Rice, then the fish the diner wants, then launch it on the belt."
        : c == Chapter.Vip ? "Gold seats are VIPs: they pay double but wait less."
        : c == Chapter.Wasabi ? "Green mark: the order wants wasabi. No mark: no wasabi. It must match."
        : c == Chapter.Doubles ? "Some diners want two dishes in a row before they leave happy."
        : "Every 20 seconds the belt speeds up and everyone orders at once.";
    static int Goal(int st) => new[] { 300, 450, 600, 750, 900, 1050, 900, 1050, 1200, 1300, 1400, 1500, 900, 1000, 1100, 1250, 1350, 1450, 1000, 1150, 1300, 1400, 1500, 1650, 1200, 1350, 1500, 1650, 1800, 2000 }[st - 1];
    static float BeltSpeed(int st) => 0.065f + Mathf.Min(st - 1, 11) * 0.006f + (st - 1) / 6 * 0.004f;
    static int Seats(int st) => st == 1 ? 2 : st < 4 ? 3 : 4;
    static int Toppings(int st) { int k = (st - 1) % 6; return st == 1 ? 2 : st <= 6 ? Mathf.Min(5, 2 + k) : Mathf.Min(5, 3 + k / 2); }
    static bool SeatIsVip(int st, int seat) => Ch(st) == Chapter.Vip ? (seat == 1 || (st >= 9 && seat == 2) || (st >= 11 && seat == 3)) : (st >= 16 && seat == 1) || (st >= 22 && seat == 2) || (st >= 28 && seat == 3);
    static float WasabiP(int st) => st < 13 ? 0f : Ch(st) == Chapter.Wasabi ? (st == 13 ? 1f : st == 14 ? 0f : 0.5f) : 0.4f;
    bool WasabiStage => _stage >= 13;
    static float DoubleP(int st) => st < 19 ? 0f : Ch(st) == Chapter.Doubles ? 0.35f + ((st - 1) % 6) * 0.08f : 0.35f;
    static bool HasRush(int st) => Ch(st) == Chapter.Rush;

    const float ShiftTime = 80f;
    Camera _cam;
    readonly List<Plate> _plates = new List<Plate>();
    readonly List<Diner> _diners = new List<Diner>();
    readonly List<Transform> _beltSlats = new List<Transform>();

    bool _hasRice;
    Topping _prepTopping = Topping.None;
    bool _hasWasabi;
    GameObject _prepRiceGo, _prepTopGo, _prepWasabiGo;

    int _stage = 1, _cash, _goalCash = 300, _streak, _missedOrders, _served, _acts, _starsWon;
    const int MaxMissed = 4;
    float _stageTimeLeft = ShiftTime, _rushCd = 20f, _rushT;
    bool _stageCleared, _stageFailed, _showStageMap, _ready = true, _paused;
    string _banner = "";
    float _bannerTimer;

    Material _woodMat, _beltMat, _boardMat, _riceMat, _plateMat, _vipMat, _dinerMat, _wasabiMat;
    readonly Dictionary<Topping, Material> _fishMats = new Dictionary<Topping, Material>();
    bool _testLog;

    void Start()
    {
        Application.targetFrameRate = 60;
        CreateMaterials();
        _wasabiMat = MakeMat(new Color(0.45f, 0.75f, 0.25f));
        SetupCameraAndLight();
        BuildBarEnvironment();
        _testLog = Application.absoluteURL.Contains("oiyotest=1");
        int ts = OiyoField.TestStage(30);
        StartStage(ts >= 0 ? ts + 1 : Mathf.Clamp(OiyoArcade.Unlocked(Slug), 1, 30));
        _ready = ts < 0;
    }


    static Material MakeMat(Color c)
    {
        var shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard") ?? Shader.Find("Unlit/Color");
        var m = new Material(OiyoShaders.Safe(shader));
        m.color = c;
        return m;
    }

    // ---- Painted art (scripts/make_art.py -> Resources/SC/Art) ----
    static Material Painted(Material m, string tex, float tile = 1f)
    {
        var t = Resources.Load<Texture2D>("SC/Art/" + tex);
        if (t != null)
        {
            t.wrapMode = tile != 1f ? TextureWrapMode.Repeat : TextureWrapMode.Clamp;
            m.mainTexture = t;
        }
        m.mainTextureScale = new Vector2(tile, tile);
        m.color = Color.white;
        if (m.HasProperty("_Glossiness")) m.SetFloat("_Glossiness", 0.15f);
        return m;
    }

    static Material Cutout(string tex)
    {
        var sh = Shader.Find("OIYO/UnlitCutout");
        var m = new Material(sh != null ? sh : Shader.Find("Sprites/Default"));
        m.mainTexture = Resources.Load<Texture2D>("SC/Art/" + tex);
        m.color = Color.white;
        return m;
    }

    void CreateMaterials()
    {
        _woodMat = MakeMat(new Color(0.54f, 0.36f, 0.20f));
        _beltMat = MakeMat(new Color(0.20f, 0.22f, 0.26f));
        _boardMat = MakeMat(new Color(0.84f, 0.72f, 0.46f));
        _riceMat = MakeMat(new Color(0.96f, 0.96f, 0.93f));
        _plateMat = MakeMat(new Color(0.90f, 0.92f, 0.95f));
        _vipMat = MakeMat(new Color(0.94f, 0.72f, 0.16f));
        _dinerMat = MakeMat(new Color(0.32f, 0.46f, 0.72f));

        _fishMats[Topping.Salmon] = MakeMat(new Color(0.98f, 0.48f, 0.30f));
        _fishMats[Topping.Tuna] = MakeMat(new Color(0.80f, 0.16f, 0.20f));
        _fishMats[Topping.Tamago] = MakeMat(new Color(0.96f, 0.84f, 0.22f));
        _fishMats[Topping.Ebi] = MakeMat(new Color(0.98f, 0.56f, 0.46f));
        _fishMats[Topping.Ikura] = MakeMat(new Color(0.95f, 0.34f, 0.12f));

        // the lantern light washes pale paint out, so these are toned down
        Painted(_woodMat, "counter", 3f).color = new Color(0.62f, 0.55f, 0.5f);
        Painted(_boardMat, "bamboo").color = new Color(0.78f, 0.74f, 0.68f);
        Painted(_beltMat, "slat").color = new Color(0.5f, 0.52f, 0.58f);
        Painted(_riceMat, "rice").color = new Color(0.86f, 0.86f, 0.84f);
        Painted(_fishMats[Topping.Salmon], "salmon");
        Painted(_fishMats[Topping.Tuna], "tuna");
        Painted(_fishMats[Topping.Tamago], "tamago");
        Painted(_fishMats[Topping.Ebi], "ebi");
        Painted(_fishMats[Topping.Ikura], "ikura");
        _dinerMat = Cutout("diner");
        _vipMat = Cutout("diner_vip");
    }

    void SetupCameraAndLight()
    {
        var camGo = new GameObject("Main Camera");
        camGo.tag = "MainCamera";
        _cam = camGo.AddComponent<Camera>();
        _cam.clearFlags = CameraClearFlags.SolidColor;
        _cam.backgroundColor = new Color(0.11f, 0.09f, 0.08f);
        _cam.fieldOfView = 45f;
        camGo.transform.position = new Vector3(0f, 13.5f, -7.8f);
        camGo.transform.rotation = Quaternion.Euler(59f, 0f, 0f);

        var sunGo = new GameObject("WarmLanternLight");
        var l = sunGo.AddComponent<Light>();
        l.type = LightType.Directional;
        l.intensity = 1.25f;
        l.color = new Color(1.0f, 0.94f, 0.85f);
        sunGo.transform.rotation = Quaternion.Euler(55f, -20f, 0f);
    }

    Vector3 BeltPoint(float t)
    {
        float ang = t * Mathf.PI * 2f;
        return new Vector3(Mathf.Cos(ang) * 5.6f, 0.28f, Mathf.Sin(ang) * 2.9f + 0.7f);
    }

    void BuildBarEnvironment()
    {
        var counter = GameObject.CreatePrimitive(PrimitiveType.Cube);
        counter.transform.position = new Vector3(0f, -0.45f, 0f);
        counter.transform.localScale = new Vector3(16f, 1f, 10f);
        counter.GetComponent<Renderer>().material = _woodMat;

        // Bamboo Cutting Board at bottom center
        var board = GameObject.CreatePrimitive(PrimitiveType.Cube);
        board.transform.position = new Vector3(0f, 0.12f, -3.5f);
        board.transform.localScale = new Vector3(3.4f, 0.14f, 2.0f);
        board.GetComponent<Renderer>().material = _boardMat;

        // Conveyor slats
        for (int i = 0; i < 28; i++)
        {
            var slat = GameObject.CreatePrimitive(PrimitiveType.Cube);
            slat.transform.localScale = new Vector3(1.1f, 0.08f, 1.1f);
            slat.GetComponent<Renderer>().material = _beltMat;
            _beltSlats.Add(slat.transform);
        }

        // 4 Diner Seats along top & sides
        float[] seatTs = { 0.08f, 0.22f, 0.36f, 0.48f };
        for (int i = 0; i < 4; i++)
        {
            Vector3 p = BeltPoint(seatTs[i]) + new Vector3(0f, 0.45f, 1.45f);
            // painted diner facing the camera
            var body = GameObject.CreatePrimitive(PrimitiveType.Quad);
            Destroy(body.GetComponent<Collider>());
            body.transform.position = p + new Vector3(0f, 0.25f, 0f);
            body.transform.rotation = _cam.transform.rotation;
            body.transform.localScale = new Vector3(1.6f, 1.87f, 1f);
            body.GetComponent<Renderer>().material = _dinerMat;
            _diners.Add(new Diner
            {
                SeatIdx = i,
                BeltT = seatTs[i],
                SeatPos = p,
                Body = body
            });
        }
    }

    void StartStage(int st)
    {
        _stage = Mathf.Clamp(st, 1, 30);
        for (int i = 0; i < _plates.Count; i++) Destroy(_plates[i].Root);
        _plates.Clear();
        ClearPrepBoard();
        _cash = 0; _streak = 0; _missedOrders = 0; _served = 0; _starsWon = 0;
        _goalCash = Goal(_stage);
        _stageTimeLeft = ShiftTime; _rushCd = 12f; _rushT = 0f;
        _stageCleared = false; _stageFailed = false; _showStageMap = false; _paused = false; _ready = true;
        int seats = Seats(_stage);
        for (int i = 0; i < _diners.Count; i++)
        {
            var d = _diners[i];
            d.Active = i < seats;
            d.IsVip = SeatIsVip(_stage, i);
            d.Body.SetActive(d.Active);
            d.Body.GetComponent<Renderer>().material = d.IsVip ? _vipMat : _dinerMat;
            d.Wanted = Topping.None; d.Left = 0;
            d.Cooldown = 0.6f + i * 0.9f;
        }
    }

    void SetBanner(string msg) { _banner = msg; _bannerTimer = 2.2f; }

    void ClearPrepBoard()
    {
        _hasRice = false; _prepTopping = Topping.None; _hasWasabi = false;
        if (_prepRiceGo != null) Destroy(_prepRiceGo);
        if (_prepTopGo != null) Destroy(_prepTopGo);
        if (_prepWasabiGo != null) Destroy(_prepWasabiGo);
        _prepRiceGo = _prepTopGo = _prepWasabiGo = null;
    }

    void AddRice()
    {
        _acts++;
        if (_hasRice) return;
        _hasRice = true;
        _prepRiceGo = GameObject.CreatePrimitive(PrimitiveType.Cube);
        _prepRiceGo.transform.position = new Vector3(0f, 0.35f, -3.5f);
        _prepRiceGo.transform.localScale = new Vector3(0.95f, 0.36f, 0.65f);
        _prepRiceGo.GetComponent<Renderer>().material = _riceMat;
    }

    void AddTopping(Topping top)
    {
        _acts++;
        if (!_hasRice) { SetBanner(U("Rice first!")); return; }
        if (_prepTopping != Topping.None) { SetBanner(U("Launch this one first.")); return; }
        _prepTopping = top;
        _prepTopGo = GameObject.CreatePrimitive(PrimitiveType.Cube);
        _prepTopGo.transform.position = new Vector3(0f, 0.62f, -3.5f);
        _prepTopGo.transform.localScale = new Vector3(1.05f, 0.22f, 0.72f);
        _prepTopGo.GetComponent<Renderer>().material = _fishMats[top];
    }

    void ToggleWasabi()
    {
        _acts++;
        if (!_hasRice) { SetBanner(U("Rice first!")); return; }
        _hasWasabi = !_hasWasabi;
        if (_hasWasabi)
        {
            _prepWasabiGo = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            _prepWasabiGo.transform.position = new Vector3(0.55f, 0.6f, -3.5f);
            _prepWasabiGo.transform.localScale = Vector3.one * 0.3f;
            _prepWasabiGo.GetComponent<Renderer>().material = _wasabiMat;
        }
        else if (_prepWasabiGo != null) { Destroy(_prepWasabiGo); _prepWasabiGo = null; }
    }

    void LaunchToBelt()
    {
        _acts++;
        if (!_hasRice || _prepTopping == Topping.None) { SetBanner(U("Rice and fish first, then launch.")); return; }
        var root = new GameObject($"Plate_{_prepTopping}");
        var plate = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        plate.transform.SetParent(root.transform, false);
        plate.transform.localScale = new Vector3(1.1f, 0.08f, 1.1f);
        plate.GetComponent<Renderer>().material = _plateMat;
        var rice = GameObject.CreatePrimitive(PrimitiveType.Cube);
        rice.transform.SetParent(root.transform, false);
        rice.transform.localPosition = new Vector3(0f, 0.2f, 0f);
        rice.transform.localScale = new Vector3(0.65f, 0.24f, 0.45f);
        rice.GetComponent<Renderer>().material = _riceMat;
        var fish = GameObject.CreatePrimitive(PrimitiveType.Cube);
        fish.transform.SetParent(root.transform, false);
        fish.transform.localPosition = new Vector3(0f, 0.36f, 0f);
        fish.transform.localScale = new Vector3(0.72f, 0.16f, 0.52f);
        fish.GetComponent<Renderer>().material = _fishMats[_prepTopping];
        if (_hasWasabi)
        {
            var w = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            w.transform.SetParent(root.transform, false);
            w.transform.localPosition = new Vector3(0.42f, 0.32f, 0f);
            w.transform.localScale = Vector3.one * 0.22f;
            w.GetComponent<Renderer>().material = _wasabiMat;
        }
        _plates.Add(new Plate { T = 0.75f, Top = _prepTopping, Wasabi = _hasWasabi, Root = root });
        ClearPrepBoard();
    }

    void Update()
    {
        OiyoResult.TrackEnded("sushi-conveyor", _stageCleared || _stageFailed, _stageCleared, 0);
        float dt = Mathf.Min(Time.deltaTime, 0.05f);
        if (_bannerTimer > 0f) _bannerTimer -= dt;
        float beltSpeed = BeltSpeed(_stage) * (_rushT > 0f ? 1.8f : 1f);
        for (int i = 0; i < _beltSlats.Count; i++)
        {
            float st = ((i / (float)_beltSlats.Count) + Time.time * beltSpeed) % 1f;
            _beltSlats[i].position = BeltPoint(st);
        }
        TestTick();
        if (_stageCleared || _stageFailed || _showStageMap || _ready || _paused)
        {
            if (Input.GetKeyDown(KeyCode.Return) && _ready && !_showStageMap) _ready = false;
            return;
        }
        HandleKeys();
        if (HasRush(_stage))
        {
            if (_rushT > 0f) _rushT -= dt;
            else if ((_rushCd -= dt) <= 0f)
            {
                _rushT = 6f; _rushCd = 20f;
                SetBanner(U("Rush hour!"));
                foreach (var d in _diners) if (d.Active && d.Wanted == Topping.None) d.Cooldown = 0f;
            }
        }
        UpdateBeltPlates(dt, beltSpeed);
        UpdateDiners(dt);
        _stageTimeLeft -= dt;
        if (_cash >= _goalCash)
        {
            _stageCleared = true;
            _starsWon = _missedOrders == 0 ? 3 : _missedOrders == 1 ? 2 : 1;
            OiyoArcade.Record(Slug, _stage - 1, _starsWon, _cash, 30);
            return;
        }
        if (_stageTimeLeft <= 0f || _missedOrders >= MaxMissed) _stageFailed = true;
    }

    void HandleKeys()
    {
        if (Input.GetKeyDown(KeyCode.Alpha1)) AddRice();
        for (int k = 1; k <= 5; k++) if (Input.GetKeyDown(KeyCode.Alpha1 + k) && k <= Toppings(_stage)) AddTopping((Topping)k);
        if (Input.GetKeyDown(KeyCode.W) && WasabiStage) ToggleWasabi();
        if (Input.GetKeyDown(KeyCode.Space)) LaunchToBelt();
        if (Input.GetKeyDown(KeyCode.X)) { _acts++; ClearPrepBoard(); }
        if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) _paused = true;
    }

    bool Fits(Diner d, Plate p) => d.Active && d.Wanted == p.Top && (!WasabiStage || d.WantsWasabi == p.Wasabi);

    void UpdateBeltPlates(float dt, float beltSpeed)
    {
        for (int i = _plates.Count - 1; i >= 0; i--)
        {
            var p = _plates[i];
            p.T = (p.T + beltSpeed * dt) % 1f;
            p.Root.transform.position = BeltPoint(p.T) + Vector3.up * 0.1f;
            foreach (var d in _diners)
            {
                if (!Fits(d, p) || Mathf.Abs(p.T - d.BeltT) >= 0.035f) continue;
                ServeDiner(d);
                Destroy(p.Root);
                _plates.RemoveAt(i);
                break;
            }
        }
    }

    void ServeDiner(Diner d)
    {
        _streak++; _served++;
        int total = (d.IsVip ? 200 : 100) + _streak * 15 + (d.WantsWasabi ? 25 : 0);
        _cash += total;
        d.Left--;
        if (d.Left > 0)
        {
            d.Wanted = PickTopping(); d.WantsWasabi = Random.value < WasabiP(_stage);
            d.Patience = Mathf.Min(d.MaxPatience, d.Patience + d.MaxPatience * 0.6f);
            SetBanner(F("Seat {0} wants another!", d.SeatIdx + 1));
        }
        else
        {
            d.Wanted = Topping.None;
            d.Cooldown = Random.Range(1.6f, 3.0f) * (_rushT > 0f ? 0.3f : 1f);
            SetBanner(F("+¥{0}", total));
        }
    }

    Topping PickTopping() => (Topping)Random.Range(1, Toppings(_stage) + 1);

    void UpdateDiners(float dt)
    {
        foreach (var d in _diners)
        {
            if (!d.Active) continue;
            if (d.Wanted == Topping.None)
            {
                d.Cooldown -= dt;
                if (d.Cooldown > 0f) continue;
                d.Wanted = PickTopping();
                d.WantsWasabi = Random.value < WasabiP(_stage);
                d.Left = Random.value < DoubleP(_stage) ? 2 : 1;
                d.MaxPatience = (d.IsVip ? 17f : 24f) - ((_stage - 1) % 6) * 0.8f;
                d.Patience = d.MaxPatience;
            }
            else if ((d.Patience -= dt) <= 0f)
            {
                _streak = 0; _missedOrders++;
                SetBanner(F("Seat {0} walked out! ({1}/{2})", d.SeatIdx + 1, _missedOrders, MaxMissed));
                d.Wanted = Topping.None; d.Left = 0; d.Cooldown = 2f;
            }
        }
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.85f, 0.32f, 0.2f, 0.97f);
    static readonly Color Dark = new Color(0.12f, 0.07f, 0.04f, 0.9f);
    static readonly Color Gold = new Color(1f, 0.83f, 0.3f);
    readonly List<(Rect r, int act)> _buttons = new List<(Rect, int)>();

    string StageLine(int st) => F("Stage {0}", st) + " · " + U(Names[st - 1]);

    void OnGUI()
    {
        OiyoArcade.Begin();
        float w = OiyoArcade.W, h = OiyoArcade.H;
        var ch = Ch(_stage);
        if (_showStageMap)
        {
            int pick = OiyoScreens.Stages(w, h, Dark, Accent, Slug, 30, U("Choose a stage"), U("Back"), U("Stage"));
            if (pick == -2) _showStageMap = false; else if (pick >= 0) StartStage(pick + 1);
            return;
        }
        if (_ready)
        {
            int m = OiyoScreens.Menu(w, h, Dark, Accent, Gold, U("Sushi Conveyor"), U(ChName(ch)) + " — " + U(ChRule(ch)), StageLine(_stage) + " · " + F("Goal ¥{0}", _goalCash),
                F("Play stage {0}", _stage), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, 30)}");
            if (m == 1) _ready = false; else if (m == 2) _showStageMap = true;
            return;
        }
        // top bar
        OiyoArcade.Panel(new Rect(8f, 8f, w - 16f, 62f), Dark);
        OiyoArcade.Text(new Rect(20f, 13f, w - 80f, 22f), "<b>" + StageLine(_stage) + "</b>", 15, Gold);
        string rush = _rushT > 0f ? $"   <color=#ff7a59><b>{U("Rush hour!")}</b></color>" : "";
        OiyoArcade.Text(new Rect(20f, 37f, w - 80f, 22f), $"¥{_cash} / ¥{_goalCash}   {F("{0}s", Mathf.CeilToInt(_stageTimeLeft))}   {F("Missed {0}/{1}", _missedOrders, MaxMissed)}{rush}", 15, Color.white);
        if (OiyoArcade.Button(new Rect(w - 60f, 14f, 44f, 50f), "<b>II</b>", OiyoScreens.Slate, 16)) _paused = true;
        // order bubbles
        foreach (var d in _diners)
        {
            if (!d.Active || d.Wanted == Topping.None) continue;
            var sp = _cam.WorldToScreenPoint(d.SeatPos + Vector3.up * 1.5f);
            if (sp.z <= 0f) continue;
            var g = OiyoArcade.ToGui(new Vector2(sp.x, sp.y));
            var r = new Rect(g.x - 44f, g.y - 40f, 88f, 44f);
            OiyoArcade.Panel(r, d.IsVip ? new Color(0.45f, 0.32f, 0.05f, 0.92f) : new Color(0.1f, 0.1f, 0.12f, 0.9f));
            string wz = WasabiStage ? (d.WantsWasabi ? " <color=#8fe35a>●</color>" : " <color=#ffffff55>○</color>") : "";
            string two = d.Left > 1 ? " ×2" : "";
            OiyoArcade.Text(new Rect(r.x + 4f, r.y + 3f, r.width - 8f, 22f), $"<b>{U(TopName[(int)d.Wanted])}</b>{wz}{two}", 13, Color.white, TextAnchor.MiddleCenter);
            OiyoArcade.Bar(new Rect(r.x + 8f, r.y + 32f, r.width - 16f, 5f), d.Patience / d.MaxPatience, new Color(0f, 0f, 0f, 0.4f), d.Patience < 5f ? new Color(1f, 0.4f, 0.3f) : new Color(0.5f, 1f, 0.55f));
        }
        if (_bannerTimer > 0f) OiyoArcade.Shadowed(new Rect(0f, 80f, w, 28f), _banner, 17, Gold, TextAnchor.MiddleCenter);
        // prep buttons: two rows at the bottom
        _buttons.Clear();
        int nTop = Toppings(_stage);
        float bw = (w - 16f - 5f * 6f) / 6f, bh = 48f, y2 = h - bh - 10f, y1 = y2 - bh - 6f;
        string board = (_hasRice ? U("Rice") : "") + (_prepTopping != Topping.None ? " + " + U(TopName[(int)_prepTopping]) : "") + (_hasWasabi ? " + " + U("Wasabi") : "");
        OiyoArcade.Shadowed(new Rect(0f, y1 - 28f, w, 24f), board.Length > 0 ? board : U("Board empty"), 15, Color.white, TextAnchor.MiddleCenter);
        void Btn(Rect r, string label, Color c, int act, bool on = true)
        {
            _buttons.Add((r, act));
            if (OiyoArcade.Button(r, label, c, 14, null, on)) DoAct(act);
        }
        Btn(new Rect(8f, y1, bw, bh), "<b>" + U("Rice") + "</b>", new Color(0.75f, 0.72f, 0.62f, 0.95f), 0);
        for (int k = 1; k <= 5; k++) Btn(new Rect(8f + k * (bw + 6f), y1, bw, bh), U(TopName[k]), new Color(0.6f, 0.25f, 0.18f, 0.95f), k, k <= nTop);
        float bw2 = (w - 16f - 2f * 6f) / 3f;
        Btn(new Rect(8f, y2, bw2, bh), (_hasWasabi ? "● " : "") + U("Wasabi"), new Color(0.3f, 0.5f, 0.2f, 0.95f), 6, WasabiStage);
        Btn(new Rect(8f + bw2 + 6f, y2, bw2, bh), "<b>" + U("Launch") + "</b>", Accent, 7);
        Btn(new Rect(8f + 2f * (bw2 + 6f), y2, bw2, bh), U("Trash"), OiyoScreens.Slate, 8);
        if (_paused)
        {
            int p = OiyoScreens.Pause(w, h, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) _paused = false; else if (p == 2) { StartStage(_stage); _ready = false; } else if (p == 3) { _paused = false; _showStageMap = true; }
        }
        if (_stageCleared || _stageFailed)
        {
            bool won = _stageCleared;
            string detail = won ? $"<size=30>{OiyoArcade.StarString(_starsWon)}</size>" : (_missedOrders >= MaxMissed ? U("Too many diners walked out") : U("The shift is over"));
            string body = $"¥{_cash} / ¥{_goalCash}\n<size=14>{F("{0} dishes served", _served)} · {F("Missed {0}/{1}", _missedOrders, MaxMissed)}</size>";
            if (won && _stage < 30 && Ch(_stage + 1) != ch) body += $"\n<size=14><color=#ffd54a>{F("Next: {0}", U(ChName(Ch(_stage + 1))))}</color></size>";
            int r = OiyoScreens.Result(w, h, Dark, Accent, won, true, won ? U("Shift cleared!") : U("Try again"), detail, body,
                won && _stage < 30 ? U("Next stage") : null, won && _stage == 30 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) { StartStage(_stage + 1); _ready = false; } else if (r == 2) { StartStage(_stage); _ready = false; } else if (r == 3) _showStageMap = true;
        }
    }

    void DoAct(int act)
    {
        if (_ready || _stageCleared || _stageFailed || _paused) return;
        if (act == 0) AddRice();
        else if (act <= 5) AddTopping((Topping)act);
        else if (act == 6) ToggleWasabi();
        else if (act == 7) LaunchToBelt();
        else { _acts++; ClearPrepBoard(); }
    }

    // ?oiyotest=1 logs the state each frame; "next" is the screen point of the button a careful cook presses next:
    // build the dish for the waiting order that has no matching plate on the belt yet.
    void TestTick()
    {
        if (!_testLog) return;
        int want = -1;
        if (!_stageCleared && !_stageFailed && !_ready)
        {
            Diner pick = null;
            foreach (var d in _diners)
            {
                if (!d.Active || d.Wanted == Topping.None) continue;
                bool covered = false;
                foreach (var p in _plates) if (Fits(d, p)) covered = true;
                if (!covered && (pick == null || d.Patience < pick.Patience)) pick = d;
            }
            if (pick != null)
            {
                if (_prepTopping != Topping.None && (_prepTopping != pick.Wanted || (WasabiStage && _hasWasabi != pick.WantsWasabi))) want = 8;
                else if (!_hasRice) want = 0;
                else if (WasabiStage && _hasWasabi != pick.WantsWasabi) want = 6;
                else if (_prepTopping == Topping.None) want = (int)pick.Wanted;
                else want = 7;
            }
        }
        string nx = "null";
        foreach (var b in _buttons)
            if (b.act == want)
            {
                float s = OiyoArcade.Scale;
                nx = $"[{b.r.center.x * s:F1},{b.r.center.y * s:F1}]";
            }
        string state = _ready ? "Ready" : _stageCleared ? "Victory" : _stageFailed ? "GameOver" : "Playing";
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{_stage},\"cash\":{_cash},\"goal\":{_goalCash},\"missed\":{_missedOrders},\"acts\":{_acts},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }
}
