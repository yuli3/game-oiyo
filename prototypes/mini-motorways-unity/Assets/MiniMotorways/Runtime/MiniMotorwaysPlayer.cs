using System.Collections.Generic;
using UnityEngine;

public sealed class MiniMotorwaysPlayer : MonoBehaviour
{
    // Page language for English UI text (scripts/unity/oiyo-i18n).
    static string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    static string F(string en, params object[] args) => string.Format(U(en), args);
    // 2026-11-30 rework: one endless run of ten weeks (malls got hungrier each week) became 20 stages
    // in four chapters, each a fixed town with its own rule: first roads (1-5), a wide river with only
    // a bridge or two to share (6-10), rocky ground you have to route around on a tight road budget
    // (11-15), and far-apart towns you can only link in time with an expressway (16-20). Make the
    // stage's trips before the clock runs out, without letting a mall overflow.
    const string Slug = "road-weaver";
    const int StageCount = 20;
    static int Ch(int st) => Mathf.Min(3, st / 5);
    static readonly string[] StageNames =
    {
        "First Road", "Two Colours", "Across the River", "Busy Malls", "Roads Exam",
        "Wide River", "One Bridge", "Shared Bridge", "Three Towns", "Bridge Exam",
        "Rocky Field", "Around the Hill", "Tight Budget", "Boulder Maze", "Rock Exam",
        "Far Away", "Expressway", "Two Expressways", "Rush Across", "Grand Network",
    };
    static string ChName(int c) => c == 0 ? "First roads" : c == 1 ? "Wide river" : c == 2 ? "Rocky ground" : "Expressways";
    static string ChRule(int c) => c == 0 ? "Drag across the grid to lay roads from each house to the mall of its colour."
        : c == 1 ? "The river is wide and bridges are scarce. Let every colour share the same crossing."
        : c == 2 ? "Rocks block the way and road tiles are few. Find the short way around."
        : "The towns are far apart. Tap Expressway, then two cells, to link them in one jump.";
    int _stage;
    float _timeLeft;
    int _goalTrips, _starsWon;
    bool _showStages, _ready = true, _paused;
    enum Tool { Draw, Erase, Expressway }
    const int GridW = 14;
    const int GridH = 10;
    const float CellSize = 1.6f;

    enum CellKind
    {
        Empty,
        River,
        House,
        Mall,
        Rock
    }

    enum ColorGroup
    {
        Red,
        Blue,
        Yellow,
        Green
    }

    sealed class Cell
    {
        public int X;
        public int Y;
        public CellKind Kind;
        public ColorGroup Group;
        public bool HasRoad;
        public bool IsBridge;
        public GameObject RoadGo;
        public GameObject StructureGo;
        public List<GameObject> PinGos = new List<GameObject>();
        public int Demand;
        public float DemandTimer;
        public float OverloadTimer;
        public float SpawnCarCooldown;
    }

    sealed class Motorway
    {
        public Vector2Int Start;
        public Vector2Int End;
        public GameObject ArcGo;
    }

    sealed class Car
    {
        public ColorGroup Group;
        public Cell Home;
        public Cell TargetMall;
        public List<Vector2Int> Path;
        public int PathIdx;
        public bool Returning;
        public GameObject Go;
        public Vector3 Pos;
        public float Speed = 4.6f;
    }

    Camera _cam;
    Cell[,] _grid;
    readonly List<Cell> _houses = new List<Cell>();
    readonly List<Cell> _malls = new List<Cell>();
    readonly List<Car> _cars = new List<Car>();
    readonly List<Motorway> _motorways = new List<Motorway>();

    int _roadTiles = 26;
    int _bridges = 2;
    int _motorwayCount = 1;
    int _trips;
    int _week = 1;
    const int FinalWeek = 10;
    bool _victory;
    float _weekTimer;
    const float WeekDuration = 28f;
    bool _pendingUpgradeChoice;
    bool _eraseMode;
    bool _motorwayMode;
    Vector2Int? _motorwayStart;
    bool _isDragging;
    Vector2Int? _lastDragCell;
    bool _gameOver;
    string _statusMsg = "Drag across cells to build roads! Right-click/E erases.";
    float _statusTimer = 5f;

    Material _groundMat;
    Material _riverMat;
    Material _roadMat;
    Material _bridgeMat;
    Material _motorwayMat;
    Material _pinMat;
    readonly Dictionary<ColorGroup, Material> _groupMats = new Dictionary<ColorGroup, Material>();

    void Start()
    {
        Application.targetFrameRate = 60;
        CreateMaterials();
        SetupCameraAndLight();
        _stage = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        ResetCity();
    }

    static Material MakeMat(Color c)
    {
        var shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard") ?? Shader.Find("Unlit/Color");
        var m = new Material(OiyoShaders.Safe(shader));
        m.color = c;
        return m;
    }

    // ---- Painted art (scripts/make_art.py -> Resources/MM/Art) ----
    readonly Dictionary<ColorGroup, Material> _roofMats = new Dictionary<ColorGroup, Material>();
    readonly Dictionary<ColorGroup, Material> _awningMats = new Dictionary<ColorGroup, Material>();
    readonly Dictionary<ColorGroup, Material> _carMats = new Dictionary<ColorGroup, Material>();

    static Material Painted(string tex, Color tint)
    {
        var m = MakeMat(tint);
        var t = Resources.Load<Texture2D>("MM/Art/" + tex);
        if (t != null) { t.wrapMode = TextureWrapMode.Clamp; m.mainTexture = t; }
        if (m.HasProperty("_Glossiness")) m.SetFloat("_Glossiness", 0.1f);
        return m;
    }

    void CreateMaterials()
    {
        _groundMat = MakeMat(new Color(0.92f, 0.91f, 0.87f));
        _riverMat = MakeMat(new Color(0.40f, 0.72f, 0.88f));
        _roadMat = MakeMat(new Color(0.24f, 0.26f, 0.30f));
        _bridgeMat = MakeMat(new Color(0.55f, 0.56f, 0.60f));
        _motorwayMat = MakeMat(new Color(0.32f, 0.34f, 0.42f));
        _pinMat = MakeMat(new Color(0.16f, 0.16f, 0.20f));

        _groupMats[ColorGroup.Red] = MakeMat(new Color(0.92f, 0.28f, 0.30f));
        _groupMats[ColorGroup.Blue] = MakeMat(new Color(0.22f, 0.52f, 0.90f));
        _groupMats[ColorGroup.Yellow] = MakeMat(new Color(0.95f, 0.74f, 0.18f));
        _groupMats[ColorGroup.Green] = MakeMat(new Color(0.22f, 0.72f, 0.46f));

        _groundMat = Painted("meadow", new Color(0.74f, 0.76f, 0.7f)); // the sun washes pale paint out; tone it down
        _riverMat = Painted("river", Color.white);
        _roadMat = Painted("road", Color.white);
        _bridgeMat = Painted("bridge", Color.white);
        _motorwayMat = Painted("expressway", Color.white);
        foreach (var kv in _groupMats)
        {
            _roofMats[kv.Key] = Painted("roof", kv.Value.color);
            _awningMats[kv.Key] = Painted("awning", kv.Value.color);
            _carMats[kv.Key] = Painted("car", kv.Value.color);
        }
    }

    void SetupCameraAndLight()
    {
        var camGo = new GameObject("Main Camera");
        camGo.tag = "MainCamera";
        _cam = camGo.AddComponent<Camera>();
        _cam.clearFlags = CameraClearFlags.SolidColor;
        _cam.backgroundColor = new Color(0.86f, 0.85f, 0.81f);
        _cam.fieldOfView = 44f;
        camGo.transform.position = new Vector3(0f, 22.5f, -6.5f);
        camGo.transform.rotation = Quaternion.Euler(73f, 0f, 0f);

        var lightGo = new GameObject("Sun");
        var l = lightGo.AddComponent<Light>();
        l.type = LightType.Directional;
        l.intensity = 1.2f;
        l.color = new Color(1.0f, 0.98f, 0.94f);
        lightGo.transform.rotation = Quaternion.Euler(55f, -25f, 0f);
    }

    Vector3 CellToWorld(int x, int y, float h = 0f)
    {
        float wx = (x - (GridW - 1) * 0.5f) * CellSize;
        float wz = (y - (GridH - 1) * 0.5f) * CellSize;
        return new Vector3(wx, h, wz);
    }

    Vector2Int? WorldToCell(Vector3 w)
    {
        int gx = Mathf.RoundToInt(w.x / CellSize + (GridW - 1) * 0.5f);
        int gy = Mathf.RoundToInt(w.z / CellSize + (GridH - 1) * 0.5f);
        if (gx < 0 || gx >= GridW || gy < 0 || gy >= GridH) return null;
        return new Vector2Int(gx, gy);
    }

    void ResetCity()
    {
        if (_grid != null)
        {
            for (int x = 0; x < GridW; x++)
            {
                for (int y = 0; y < GridH; y++)
                {
                    var c = _grid[x, y];
                    if (c.RoadGo != null) Destroy(c.RoadGo);
                    if (c.StructureGo != null) Destroy(c.StructureGo);
                    for (int p = 0; p < c.PinGos.Count; p++) Destroy(c.PinGos[p]);
                }
            }
        }
        for (int i = 0; i < _cars.Count; i++) Destroy(_cars[i].Go);
        for (int i = 0; i < _motorways.Count; i++) Destroy(_motorways[i].ArcGo);
        _houses.Clear();
        _malls.Clear();
        _cars.Clear();
        _motorways.Clear();

        _grid = new Cell[GridW, GridH];
        var oldTiles = GameObject.Find("CityGroundRoot");
        if (oldTiles != null) Destroy(oldTiles);
        var groundRoot = new GameObject("CityGroundRoot");

        for (int x = 0; x < GridW; x++)
        {
            for (int y = 0; y < GridH; y++)
            {
                int chs = Ch(_stage);
                bool river = chs == 1 ? (x == 6 || x == 7) : (x == 7 && y >= 0 && y <= 5) || (x == 8 && y >= 4 && y <= 9);
                var c = new Cell
                {
                    X = x,
                    Y = y,
                    Kind = river ? CellKind.River : CellKind.Empty
                };
                _grid[x, y] = c;

                var tile = GameObject.CreatePrimitive(PrimitiveType.Cube);
                tile.transform.SetParent(groundRoot.transform, false);
                tile.transform.position = CellToWorld(x, y, river ? -0.18f : -0.1f);
                tile.transform.localScale = new Vector3(CellSize * 0.96f, 0.16f, CellSize * 0.96f);
                tile.GetComponent<Renderer>().material = river ? _riverMat : _groundMat;
            }
        }

        _trips = 0;
        _week = 1;
        _weekTimer = 0f;
        _pendingUpgradeChoice = false;
        _eraseMode = false;
        _motorwayMode = false;
        _motorwayStart = null;
        _gameOver = false;
        _victory = false;

        BuildStageTown();
    }

    // every stage is a fixed town from its own seed
    void BuildStageTown()
    {
        int ch = Ch(_stage), k = _stage % 5;
        var rng = new System.Random(7700 + _stage * 131);
        int colours = ch == 0 ? (k == 0 ? 1 : 2) : ch == 1 ? (k < 2 ? 2 : 3) : ch == 2 ? (k < 3 ? 2 : 3) : (k < 2 ? 2 : 3);
        if (ch == 2)
        {
            // boulder fields: a few ridges with gaps, plus loose rocks
            int ridges = 2 + k / 2;
            for (int r = 0; r < ridges; r++)
            {
                int rx = 2 + rng.Next(GridW - 4), gap = rng.Next(GridH);
                for (int y = 0; y < GridH; y++) if (Mathf.Abs(y - gap) > 1 && _grid[rx, y].Kind == CellKind.Empty) AddRock(rx, y);
            }
            for (int i = 0; i < 6 + k * 2; i++) { int x = rng.Next(GridW), y = rng.Next(GridH); if (_grid[x, y].Kind == CellKind.Empty) AddRock(x, y); }
        }
        ColorGroup[] groups = { ColorGroup.Red, ColorGroup.Blue, ColorGroup.Yellow, ColorGroup.Green };
        for (int g = 0; g < colours; g++)
        {
            int houses = ch == 0 && k < 2 ? 1 : 2;
            for (int hcount = 0; hcount < houses; hcount++)
            {
                int hxMax = ch == 3 ? 2 : 5;
                for (int tries = 0; tries < 60; tries++)
                {
                    int hx = rng.Next(0, hxMax + 1), hy = rng.Next(0, GridH);
                    if (_grid[hx, hy].Kind == CellKind.Empty && !_grid[hx, hy].HasRoad && Clear(hx, hy)) { AddHouse(hx, hy, groups[g]); break; }
                }
            }
            int mxMin = ch == 3 ? GridW - 3 : 9;
            for (int tries = 0; tries < 60; tries++)
            {
                int mx = rng.Next(mxMin, GridW), my = rng.Next(0, GridH);
                if (_grid[mx, my].Kind == CellKind.Empty && !_grid[mx, my].HasRoad && Clear(mx, my)) { AddMall(mx, my, groups[g]); break; }
            }
        }
        _roadTiles = ch == 0 ? 30 + colours * 4 : ch == 1 ? 26 + colours * 4 : ch == 2 ? 22 + colours * 4 : 8 + colours * 2;
        _bridges = ch == 1 ? (k < 3 ? 2 : 4) : 2; // the wide river takes two bridge tiles per crossing
        _motorwayCount = ch == 3 ? (k < 2 ? 2 : colours) : 0;
        _goalTrips = 6 + k * 2 + ch * 3 + colours * 2;
        _timeLeft = 90f;
    }

    // keep a free ring around buildings so every one can be reached
    bool Clear(int x, int y)
    {
        for (int dx = -1; dx <= 1; dx++)
            for (int dy = -1; dy <= 1; dy++)
            {
                int nx = x + dx, ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= GridW || ny >= GridH) continue;
                var c = _grid[nx, ny];
                if (c.Kind == CellKind.House || c.Kind == CellKind.Mall) return false;
            }
        return true;
    }

    Material _rockMat;
    void AddRock(int x, int y)
    {
        var c = _grid[x, y];
        c.Kind = CellKind.Rock;
        _rockMat ??= MakeMat(new Color(0.45f, 0.43f, 0.4f));
        var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
        go.transform.position = CellToWorld(x, y, 0.3f);
        go.transform.localScale = new Vector3(CellSize * 0.85f, 0.6f, CellSize * 0.85f);
        go.transform.rotation = Quaternion.Euler(0f, (x * 37 + y * 53) % 30, 0f);
        go.GetComponent<Renderer>().material = _rockMat;
        c.StructureGo = go;
    }

    void AddHouse(int x, int y, ColorGroup group)
    {
        var c = _grid[x, y];
        c.Kind = CellKind.House;
        c.Group = group;
        c.HasRoad = true;
        var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
        go.transform.position = CellToWorld(x, y, 0.35f);
        go.transform.localScale = new Vector3(0.88f, 0.7f, 0.88f);
        go.GetComponent<Renderer>().material = _roofMats[group];
        c.StructureGo = go;
        _houses.Add(c);
    }

    void AddMall(int x, int y, ColorGroup group)
    {
        var c = _grid[x, y];
        c.Kind = CellKind.Mall;
        c.Group = group;
        c.HasRoad = true;
        c.Demand = 1;
        var go = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        go.transform.position = CellToWorld(x, y, 0.45f);
        go.transform.localScale = new Vector3(1.22f, 0.45f, 1.22f);
        go.GetComponent<Renderer>().material = _awningMats[group];
        c.StructureGo = go;
        _malls.Add(c);
        RefreshMallPins(c);
    }

    void RefreshMallPins(Cell mall)
    {
        for (int i = 0; i < mall.PinGos.Count; i++) Destroy(mall.PinGos[i]);
        mall.PinGos.Clear();
        int shown = Mathf.Min(mall.Demand, 6);
        for (int i = 0; i < shown; i++)
        {
            var pin = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            float ang = (i / 6f) * Mathf.PI * 2f;
            pin.transform.position = CellToWorld(mall.X, mall.Y, 1.05f) + new Vector3(Mathf.Cos(ang) * 0.42f, 0f, Mathf.Sin(ang) * 0.42f);
            pin.transform.localScale = Vector3.one * 0.24f;
            pin.GetComponent<Renderer>().material = _pinMat;
            mall.PinGos.Add(pin);
        }
    }

    void SetStatus(string msg)
    {
        _statusMsg = msg;
        _statusTimer = 3.5f;
    }

    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.TrackEnded("road-weaver", _victory || _gameOver, _victory, _trips);
        float dt = Mathf.Min(Time.deltaTime, 0.05f);
        if (_statusTimer > 0f) _statusTimer -= dt;
        TestTick(dt);
        if (_gameOver || _ready || _paused || _showStages) return;
        if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) { _paused = true; return; }
        if (Input.GetKeyDown(KeyCode.E)) { _eraseMode = !_eraseMode; if (_eraseMode) _motorwayMode = false; }
        if (Input.GetKeyDown(KeyCode.M) && _motorwayCount > 0) { _motorwayMode = !_motorwayMode; if (_motorwayMode) _eraseMode = false; _motorwayStart = null; }
        HandlePointer();
        UpdateMallsAndSpawns(dt);
        UpdateCars(dt);
        _timeLeft -= dt;
        if (_trips >= _goalTrips)
        {
            _victory = true; _gameOver = true;
            float tl = _timeLeft / 90f;
            _starsWon = tl >= 0.35f ? 3 : tl >= 0.15f ? 2 : 1;
            OiyoArcade.Record(Slug, _stage, _starsWon, _trips, StageCount);
            return;
        }
        if (_timeLeft <= 0f) { _timeLeft = 0f; _gameOver = true; _overloaded = false; }
    }

    bool _overloaded;

    void HandlePointer()
    {
        if (OiyoArcade.OverUi(OiyoPointerInput.mousePosition)) { _isDragging = false; return; }
        var ray = _cam.ScreenPointToRay(OiyoPointerInput.mousePosition);
        if (!new Plane(Vector3.up, Vector3.zero).Raycast(ray, out float enter)) return;
        Vector3 hit = ray.GetPoint(enter);
        Vector2Int? cellPos = WorldToCell(hit);

        if (_motorwayMode)
        {
            if (OiyoPointerInput.GetMouseButtonDown(0) && cellPos.HasValue)
            {
                if (!_motorwayStart.HasValue)
                {
                    _motorwayStart = cellPos.Value;
                    SetStatus(U("Select destination cell for Expressway end!"));
                }
                else
                {
                    BuildMotorway(_motorwayStart.Value, cellPos.Value);
                    _motorwayStart = null;
                    _motorwayMode = false;
                }
            }
            return;
        }

        bool rightDown = OiyoPointerInput.GetMouseButton(1) || OiyoPointerInput.GetMouseButtonDown(1);
        bool leftDown = OiyoPointerInput.GetMouseButton(0) || OiyoPointerInput.GetMouseButtonDown(0);

        if (OiyoPointerInput.GetMouseButtonDown(0) || OiyoPointerInput.GetMouseButtonDown(1))
        {
            _isDragging = true;
            _lastDragCell = null;
        }
        if (OiyoPointerInput.GetMouseButtonUp(0) || OiyoPointerInput.GetMouseButtonUp(1))
        {
            _isDragging = false;
            _lastDragCell = null;
        }

        if (_isDragging && cellPos.HasValue && (leftDown || rightDown))
        {
            var gp = cellPos.Value;
            if (_lastDragCell.HasValue && _lastDragCell.Value == gp) return;

            bool erase = rightDown || _eraseMode || Input.GetKey(KeyCode.LeftShift);
            if (_lastDragCell.HasValue && !erase)
            {
                // Interpolate 1-step Manhattan bridge if pointer moved fast
                Vector2Int prev = _lastDragCell.Value;
                int dx = Mathf.Clamp(gp.x - prev.x, -1, 1);
                int dy = Mathf.Clamp(gp.y - prev.y, -1, 1);
                TryToggleRoad(prev.x + dx, prev.y, false);
                TryToggleRoad(prev.x + dx, prev.y + dy, false);
            }
            TryToggleRoad(gp.x, gp.y, erase);
            _lastDragCell = gp;
        }
    }

    void TryToggleRoad(int x, int y, bool erase)
    {
        if (x < 0 || x >= GridW || y < 0 || y >= GridH) return;
        var c = _grid[x, y];
        if (c.Kind == CellKind.House || c.Kind == CellKind.Mall || c.Kind == CellKind.Rock) return;

        if (erase)
        {
            if (!c.HasRoad) return;
            c.HasRoad = false;
            if (c.IsBridge) _bridges++;
            else _roadTiles++;
            c.IsBridge = false;
            if (c.RoadGo != null) Destroy(c.RoadGo);
            c.RoadGo = null;
        }
        else
        {
            if (c.HasRoad) return;
            if (c.Kind == CellKind.River)
            {
                if (_bridges <= 0)
                {
                    SetStatus(U("Out of Bridges! Pick Bridges at week end."));
                    return;
                }
                _bridges--;
                c.IsBridge = true;
            }
            else
            {
                if (_roadTiles <= 0)
                {
                    SetStatus(U("Out of Road Tiles! Erase unused roads or await week supply."));
                    return;
                }
                _roadTiles--;
            }

            c.HasRoad = true;
            var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.transform.position = CellToWorld(x, y, c.IsBridge ? 0.08f : 0.03f);
            go.transform.localScale = new Vector3(CellSize * 0.72f, 0.08f, CellSize * 0.72f);
            go.GetComponent<Renderer>().material = c.IsBridge ? _bridgeMat : _roadMat;
            c.RoadGo = go;
        }
    }

    void BuildMotorway(Vector2Int a, Vector2Int b)
    {
        if (_motorwayCount <= 0)
        {
            SetStatus(U("No roads remaining!"));
            return;
        }
        if (a == b) return;
        _motorwayCount--;
        _grid[a.x, a.y].HasRoad = true;
        _grid[b.x, b.y].HasRoad = true;

        Vector3 wa = CellToWorld(a.x, a.y, 0.55f);
        Vector3 wb = CellToWorld(b.x, b.y, 0.55f);
        Vector3 mid = (wa + wb) * 0.5f + Vector3.up * 0.5f;
        var arc = GameObject.CreatePrimitive(PrimitiveType.Cube);
        arc.transform.position = mid;
        arc.transform.rotation = Quaternion.LookRotation((wb - wa).normalized, Vector3.up);
        arc.transform.localScale = new Vector3(0.55f, 0.14f, Vector3.Distance(wa, wb));
        arc.GetComponent<Renderer>().material = _motorwayMat;

        _motorways.Add(new Motorway { Start = a, End = b, ArcGo = arc });
        SetStatus(U("Expressway opened!"));
    }

    void SpawnNewBuildingsForWeek()
    {
        ColorGroup[] groups = { ColorGroup.Red, ColorGroup.Blue, ColorGroup.Yellow, ColorGroup.Green };
        var g = groups[(_week - 1) % groups.Length];
        // Spawn a house on left side, mall on right or vice versa
        for (int tries = 0; tries < 30; tries++)
        {
            int hx = Random.Range(0, 6);
            int hy = Random.Range(0, GridH);
            if (_grid[hx, hy].Kind == CellKind.Empty && !_grid[hx, hy].HasRoad)
            {
                AddHouse(hx, hy, g);
                break;
            }
        }
        if (_week % 2 == 0)
        {
            for (int tries = 0; tries < 30; tries++)
            {
                int mx = Random.Range(9, GridW);
                int my = Random.Range(0, GridH);
                if (_grid[mx, my].Kind == CellKind.Empty && !_grid[mx, my].HasRoad)
                {
                    AddMall(mx, my, g);
                    break;
                }
            }
        }
    }

    void UpdateMallsAndSpawns(float dt)
    {
        for (int i = 0; i < _malls.Count; i++)
        {
            var m = _malls[i];
            m.DemandTimer += dt;
            if (m.DemandTimer >= (Ch(_stage) == 3 ? 3.2f : 4.4f) - (_stage % 5) * 0.2f)
            {
                m.DemandTimer = 0f;
                m.Demand++;
                RefreshMallPins(m);
            }

            if (m.Demand >= 6)
            {
                m.OverloadTimer += dt;
                if (m.OverloadTimer >= 12f)
                {
                    _gameOver = true; _overloaded = true;
                    return;
                }
            }
            else
            {
                m.OverloadTimer = Mathf.Max(0f, m.OverloadTimer - dt * 1.5f);
            }
        }

        for (int i = 0; i < _houses.Count; i++)
        {
            var h = _houses[i];
            h.SpawnCarCooldown -= dt;
            if (h.SpawnCarCooldown > 0f) continue;

            // Find matching mall with highest demand and reachable path
            Cell bestMall = null;
            List<Vector2Int> bestPath = null;
            int bestDemand = 0;
            for (int j = 0; j < _malls.Count; j++)
            {
                var m = _malls[j];
                if (m.Group != h.Group || m.Demand <= 0) continue;
                var path = FindPath(new Vector2Int(h.X, h.Y), new Vector2Int(m.X, m.Y));
                if (path != null && m.Demand > bestDemand)
                {
                    bestDemand = m.Demand;
                    bestMall = m;
                    bestPath = path;
                }
            }

            if (bestMall != null && bestPath != null)
            {
                h.SpawnCarCooldown = 2.6f;
                var go = GameObject.CreatePrimitive(PrimitiveType.Cube);
                go.transform.position = CellToWorld(h.X, h.Y, 0.24f);
                go.transform.localScale = new Vector3(0.45f, 0.28f, 0.65f);
                go.GetComponent<Renderer>().material = _carMats[h.Group];
                _cars.Add(new Car
                {
                    Group = h.Group,
                    Home = h,
                    TargetMall = bestMall,
                    Path = bestPath,
                    PathIdx = 0,
                    Returning = false,
                    Go = go,
                    Pos = go.transform.position
                });
            }
        }
    }

    List<Vector2Int> FindPath(Vector2Int start, Vector2Int goal)
    {
        var q = new Queue<Vector2Int>();
        var cameFrom = new Dictionary<Vector2Int, Vector2Int>();
        q.Enqueue(start);
        cameFrom[start] = start;

        Vector2Int[] dirs = { Vector2Int.up, Vector2Int.down, Vector2Int.left, Vector2Int.right };
        while (q.Count > 0)
        {
            var cur = q.Dequeue();
            if (cur == goal)
            {
                var path = new List<Vector2Int>();
                var step = goal;
                while (step != start)
                {
                    path.Add(step);
                    step = cameFrom[step];
                }
                path.Add(start);
                path.Reverse();
                return path;
            }

            // 4-dir neighbors
            for (int i = 0; i < 4; i++)
            {
                var nxt = cur + dirs[i];
                if (nxt.x < 0 || nxt.x >= GridW || nxt.y < 0 || nxt.y >= GridH) continue;
                if (cameFrom.ContainsKey(nxt)) continue;
                var cell = _grid[nxt.x, nxt.y];
                if (!cell.HasRoad) continue;
                cameFrom[nxt] = cur;
                q.Enqueue(nxt);
            }

            // Motorway shortcuts
            for (int m = 0; m < _motorways.Count; m++)
            {
                var mw = _motorways[m];
                if (cur == mw.Start && !cameFrom.ContainsKey(mw.End))
                {
                    cameFrom[mw.End] = cur;
                    q.Enqueue(mw.End);
                }
                else if (cur == mw.End && !cameFrom.ContainsKey(mw.Start))
                {
                    cameFrom[mw.Start] = cur;
                    q.Enqueue(mw.Start);
                }
            }
        }
        return null;
    }

    void UpdateCars(float dt)
    {
        for (int i = _cars.Count - 1; i >= 0; i--)
        {
            var c = _cars[i];
            if (c.Path == null || c.PathIdx >= c.Path.Count)
            {
                Destroy(c.Go);
                _cars.RemoveAt(i);
                continue;
            }

            var wp = c.Path[c.PathIdx];
            Vector3 targetPos = CellToWorld(wp.x, wp.y, 0.24f);
            Vector3 toTarget = targetPos - c.Pos;
            if (toTarget.magnitude < 0.12f)
            {
                c.PathIdx++;
                if (c.PathIdx >= c.Path.Count)
                {
                    if (!c.Returning)
                    {
                        if (c.TargetMall.Demand > 0)
                        {
                            c.TargetMall.Demand--;
                            RefreshMallPins(c.TargetMall);
                            _trips++;
                        }
                        c.Returning = true;
                        c.Path.Reverse();
                        c.PathIdx = 0;
                    }
                    else
                    {
                        Destroy(c.Go);
                        _cars.RemoveAt(i);
                    }
                }
            }
            else
            {
                Vector3 dir = toTarget.normalized;
                c.Pos += dir * (c.Speed * dt);
                c.Go.transform.position = c.Pos;
                c.Go.transform.rotation = Quaternion.LookRotation(dir, Vector3.up);
            }
        }
    }

    // ---------------- GUI (OiyoArcade) ----------------
    static readonly Color Accent = new Color(0.2f, 0.5f, 0.85f, 0.97f);
    static readonly Color Dark = new Color(0.12f, 0.13f, 0.15f, 0.88f);
    static readonly Color Cream = new Color(1f, 0.95f, 0.82f);
    string StageLine(int st) => F("Stage {0}", st + 1) + " · " + U(StageNames[st]);

    void LoadStage(int st, bool ready)
    {
        _stage = Mathf.Clamp(st, 0, StageCount - 1);
        ResetCity();
        _ready = ready; _paused = false; _showStages = false; _starsWon = 0; _overloaded = false;
    }

    void OnGUI()
    {
        OiyoArcade.Begin();
        float w = OiyoArcade.W, h = OiyoArcade.H;
        int ch = Ch(_stage);
        FitCamera();
        if (_showStages)
        {
            int pick = OiyoScreens.Stages(w, h, Dark, Accent, Slug, StageCount, U("Choose a stage"), U("Back"), U("Stage"));
            if (pick == -2) _showStages = false; else if (pick >= 0) LoadStage(pick, false);
            return;
        }
        if (_ready)
        {
            int m = OiyoScreens.Menu(w, h, Dark, Accent, Cream, U("Road Weaver"), U(ChName(ch)) + " — " + U(ChRule(ch)),
                StageLine(_stage) + " · " + F("{0} trips", _goalTrips), F("Play stage {0}", _stage + 1), U("All 20 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) _ready = false; else if (m == 2) _showStages = true;
            return;
        }
        OiyoArcade.Panel(new Rect(8f, 8f, w - 16f, 62f), Dark);
        OiyoArcade.Text(new Rect(20f, 13f, w - 80f, 22f), "<b>" + StageLine(_stage) + "</b>", 15, Cream);
        OiyoArcade.Text(new Rect(20f, 37f, w - 80f, 22f), $"{F("Trips {0}/{1}", _trips, _goalTrips)}   {F("{0}s", Mathf.CeilToInt(_timeLeft))}   {F("Road {0}", _roadTiles)} · {F("Bridge {0}", _bridges)}" + (_motorwayCount > 0 || ch == 3 ? " · " + F("Expressway {0}", _motorwayCount) : ""), 14, Color.white);
        if (OiyoArcade.Button(new Rect(w - 60f, 14f, 44f, 50f), "<b>II</b>", OiyoScreens.Slate, 16)) _paused = true;
        // tool buttons
        float bw = (w - 16f - 12f) / 3f, by = h - 58f;
        if (OiyoArcade.Button(new Rect(8f, by, bw, 50f), U("Draw"), !_eraseMode && !_motorwayMode ? Accent : OiyoScreens.Slate, 15)) { _eraseMode = false; _motorwayMode = false; }
        if (OiyoArcade.Button(new Rect(8f + bw + 6f, by, bw, 50f), U("Erase"), _eraseMode ? Accent : OiyoScreens.Slate, 15)) { _eraseMode = !_eraseMode; _motorwayMode = false; }
        if (OiyoArcade.Button(new Rect(8f + 2f * (bw + 6f), by, bw, 50f), F("Expressway {0}", _motorwayCount), _motorwayMode ? Accent : OiyoScreens.Slate, 14, null, _motorwayCount > 0)) { _motorwayMode = !_motorwayMode; _eraseMode = false; _motorwayStart = null; }
        if (_statusTimer > 0f) OiyoArcade.Shadowed(new Rect(0f, by - 30f, w, 26f), _statusMsg, 14, Cream, TextAnchor.MiddleCenter);
        if (_paused)
        {
            int p = OiyoScreens.Pause(w, h, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) _paused = false; else if (p == 2) LoadStage(_stage, false); else if (p == 3) { _paused = false; _showStages = true; }
        }
        if (_gameOver)
        {
            bool won = _victory;
            string detail = won ? $"<size=30>{OiyoArcade.StarString(_starsWon)}</size>" : _overloaded ? U("A mall waited too long") : U("Time is up");
            string body = F("Trips {0}/{1}", _trips, _goalTrips);
            if (won && _stage + 1 < StageCount && Ch(_stage + 1) != ch) body += $"\n<size=14><color=#ffd54a>{F("Next: {0}", U(ChName(Ch(_stage + 1))))}</color></size>";
            int r = OiyoScreens.Result(w, h, Dark, Accent, won, true, won ? U("Town connected!") : U("Try again"), detail, body,
                won && _stage < StageCount - 1 ? U("Next stage") : null, won && _stage == StageCount - 1 ? U("You cleared all 20 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(_stage + 1, false); else if (r == 2) LoadStage(_stage, false); else if (r == 3) _showStages = true;
        }
    }

    // fit the 14 x 10 grid to the screen, leaving room for the top bar and the tool buttons
    void FitCamera()
    {
        float aspect = Mathf.Max(0.3f, _cam.aspect);
        float halfW = GridW * CellSize * 0.55f, halfH = GridH * CellSize * 0.55f;
        float tanV = Mathf.Tan(_cam.fieldOfView * 0.5f * Mathf.Deg2Rad);
        float d = Mathf.Max(halfH * 1.35f / tanV, halfW / (tanV * aspect));
        var fwd = Quaternion.Euler(73f, 0f, 0f) * Vector3.forward;
        _cam.transform.position = -fwd * d + new Vector3(0f, 0f, -0.4f);
        _cam.transform.rotation = Quaternion.Euler(73f, 0f, 0f);
    }

    // ?oiyotest=1&oiyostage=N opens a stage and logs the state; &oiyoauto=1 builds the roads the careful way
    // (shortest legal route per house, sharing what is already built; expressways in the last chapter).
    int _auto = -1; bool _testLog; float _autoCd;
    void TestTick(float dt)
    {
        if (_auto < 0)
        {
            string url = Application.absoluteURL ?? "";
            _testLog = url.Contains("oiyotest=1");
            _auto = !_testLog ? 0 : url.Contains("oiyoauto=1") ? 1 : 0;
            int ts = OiyoField.TestStage(StageCount);
            if (_testLog && ts >= 0) LoadStage(ts, false);
        }
        if (_auto == 1 && !_gameOver && !_ready && (_autoCd -= dt) <= 0f) { _autoCd = 0.4f; AutoBuild(); }
        if (_testLog)
        {
            string st = _ready ? "Ready" : _gameOver ? (_victory ? "Victory" : "GameOver") : "Playing";
            Debug.Log($"OIYOTEST {{\"s\":\"{st}\",\"stage\":{_stage + 1},\"trips\":{_trips},\"goal\":{_goalTrips},\"t\":{_timeLeft:F1},\"roads\":{_roadTiles},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
        }
    }

    void AutoBuild()
    {
        foreach (var hcell in _houses)
        {
            Cell mall = null;
            foreach (var m in _malls) if (m.Group == hcell.Group) mall = m;
            if (mall == null || FindPath(new Vector2Int(hcell.X, hcell.Y), new Vector2Int(mall.X, mall.Y)) != null) continue;
            // cheapest route over buildable ground: existing roads are free, rivers need a bridge
            var route = PlanRoute(new Vector2Int(hcell.X, hcell.Y), new Vector2Int(mall.X, mall.Y));
            int need = 0, needB = 0;
            if (route != null) foreach (var c in route) { var cell = _grid[c.x, c.y]; if (!cell.HasRoad) { if (cell.Kind == CellKind.River) needB++; else need++; } }
            if (route != null && need <= _roadTiles && needB <= _bridges) { foreach (var c in route) TryToggleRoad(c.x, c.y, false); return; }
            if (_motorwayCount > 0)
            {
                // expressway from the house's neighbour to the mall's neighbour
                var a = FreeNeighbour(hcell); var b = FreeNeighbour(mall);
                if (a.HasValue && b.HasValue) { TryToggleRoad(a.Value.x, a.Value.y, false); TryToggleRoad(b.Value.x, b.Value.y, false); BuildMotorway(a.Value, b.Value); return; }
            }
        }
    }

    Vector2Int? FreeNeighbour(Cell c)
    {
        Vector2Int[] dirs = { Vector2Int.right, Vector2Int.left, Vector2Int.up, Vector2Int.down };
        foreach (var d in dirs)
        {
            var p = new Vector2Int(c.X, c.Y) + d;
            if (p.x < 0 || p.y < 0 || p.x >= GridW || p.y >= GridH) continue;
            var n = _grid[p.x, p.y];
            if (n.HasRoad || n.Kind == CellKind.Empty) return p;
        }
        return null;
    }

    List<Vector2Int> PlanRoute(Vector2Int start, Vector2Int goal)
    {
        var dist = new Dictionary<Vector2Int, int>(); var prev = new Dictionary<Vector2Int, Vector2Int>();
        var open = new List<Vector2Int> { start }; dist[start] = 0;
        Vector2Int[] dirs = { Vector2Int.up, Vector2Int.down, Vector2Int.left, Vector2Int.right };
        while (open.Count > 0)
        {
            open.Sort((a, b) => dist[a].CompareTo(dist[b]));
            var cur = open[0]; open.RemoveAt(0);
            if (cur == goal)
            {
                var path = new List<Vector2Int>(); var step = goal;
                while (step != start) { path.Add(step); step = prev[step]; }
                path.Reverse(); return path;
            }
            foreach (var d in dirs)
            {
                var n = cur + d;
                if (n.x < 0 || n.y < 0 || n.x >= GridW || n.y >= GridH) continue;
                var cell = _grid[n.x, n.y];
                if (cell.Kind == CellKind.Rock) continue;
                if ((cell.Kind == CellKind.House || cell.Kind == CellKind.Mall) && n != goal) continue;
                int cost = cell.HasRoad || n == goal ? 0 : cell.Kind == CellKind.River ? 3 : 1;
                int nd = dist[cur] + cost;
                if (!dist.ContainsKey(n) || nd < dist[n]) { dist[n] = nd; prev[n] = cur; if (!open.Contains(n)) open.Add(n); }
            }
        }
        return null;
    }
}
