using System;
using System.Collections.Generic;
using UnityEngine;

public class ChaosKitchenPlayer : MonoBehaviour
{
    // Page language for English UI text (scripts/unity/oiyo-i18n).
    static string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    static string F(string en, params object[] args) => string.Format(U(en), args);
    // 2026-11-30 rework: ten shifts that only raised the score target became 20 shifts in four
    // chapters, each with a new rule: salads only (1-5), burgers on the stove (6-10), fire - a cooked
    // patty left on the stove burns, sets the stove alight and spreads unless you bring the
    // extinguisher (11-15) - and rush hour, when tickets come twice as fast and expire sooner (16-20).
    // The kitchen fits the screen in portrait, and the HUD uses the shared OiyoArcade toolkit.
    const string Slug = "chaos-kitchen";
    enum Chapter { Salads, Burgers, Fire, Rush }
    static Chapter Ch(int shift) => (Chapter)Mathf.Min(3, (shift - 1) / 5);
    static readonly string[] ShiftNames =
    {
        "First Salads", "Chop Chop", "Two Boards", "Salad Bar", "Salad Exam",
        "First Burger", "Grill and Chop", "Burger Lunch", "Two Stoves", "Burger Exam",
        "Hot Stove", "Smoke Alarm", "Two Fires", "Keep It Cool", "Fire Exam",
        "First Rush", "Lunch Rush", "Rush and Fire", "Dinner Rush", "Chaos Exam",
    };
    static string ChName(Chapter c) => c == Chapter.Salads ? "Salads" : c == Chapter.Burgers ? "Burgers" : c == Chapter.Fire ? "Fire" : "Rush hour";
    static string ChRule(Chapter c) => c == Chapter.Salads ? "Tomato to the board, chop it, add a plate, serve on the belt."
        : c == Chapter.Burgers ? "Raw patty on the stove; when it is cooked, plate it and serve."
        : c == Chapter.Fire ? "A cooked patty left on the stove burns and catches fire. Grab the extinguisher before it spreads."
        : "Tickets come twice as fast and expire sooner.";
    enum Mode { Title, Playing, GameOver }
    enum ItemKind { None, Tomato, ChoppedTomato, RawPatty, CookedPatty, BurntPatty, Bun, Plate, SaladDish, BurgerDish, Extinguisher }
    enum StationKind { CrateTomato, CratePatty, CrateBun, CratePlate, ChoppingBoard, Stove, ServeBelt, Trash, CrateExtinguisher }

    class Station
    {
        public StationKind kind;
        public Vector2 pos;
        public ItemKind heldItem;
        public float progress;
        public bool onFire;
        public float fireTimer;
        public GameObject go;
        public SpriteRenderer itemSr;
        public SpriteRenderer barFillSr;
        public GameObject barRoot;
    }

    class OrderTicket
    {
        public string label;
        public ItemKind targetDish;
        public float timeLeft;
        public float maxTime;
        public int reward;
    }

    class ThrownItem
    {
        public ItemKind kind;
        public Vector2 pos;
        public Vector2 vel;
        public float life;
        public GameObject go;
    }

    class FxDot
    {
        public Vector2 pos;
        public Vector2 vel;
        public float life;
        public float maxLife;
        public float size;
        public GameObject go;
    }

    Mode _mode = Mode.Title;
    Camera _cam;
    GameObject _world;
    GameObject _chefGo;
    SpriteRenderer _chefItemSr;
    Vector2 _chefPos;
    Vector2 _chefFacing = Vector2.down;
    ItemKind _chefHand = ItemKind.None;
    float _dashCd;
    float _dashTime;
    float _shakeTrauma;

    float _roundTime = 90f;
    const int FinalShift = 20;
    int _shift = 1;
    bool _shiftCleared;
    bool _victory;
    int ShiftTarget => new[] { 900, 1050, 1200, 1350, 1500, 1200, 1400, 1600, 1800, 2000, 1400, 1600, 1800, 2000, 2200, 2000, 2250, 2500, 2750, 3000 }[_shift - 1];
    float ShiftPace => Mathf.Max(0.7f, 1f - ((_shift - 1) % 5) * 0.05f) * (Ch(_shift) == Chapter.Rush ? 0.8f : 1f);
    int _starsWon;
    bool _showStages, _paused;
    int _score;
    int _combo;
    int _servedCount;
    float _orderSpawnCd = 1f;

    readonly List<Station> _stations = new List<Station>();
    readonly List<OrderTicket> _orders = new List<OrderTicket>();
    readonly List<ThrownItem> _thrown = new List<ThrownItem>();
    readonly List<FxDot> _fx = new List<FxDot>();

    Sprite _sqSprite;
    Sprite _circleSprite;

    // ---- Painted art (scripts/make_art.py -> Resources/CK/Art) ----
    readonly Dictionary<string, Sprite> _art = new Dictionary<string, Sprite>();

    // A sprite one world unit wide (keeps the old 1x1 square sizing).
    Sprite Art(string name)
    {
        if (!_art.TryGetValue(name, out var sp))
        {
            var t = Resources.Load<Texture2D>("CK/Art/" + name);
            if (t != null)
            {
                t.wrapMode = TextureWrapMode.Clamp;
                sp = Sprite.Create(t, new Rect(0, 0, t.width, t.height), new Vector2(0.5f, 0.5f), t.width);
            }
            _art[name] = sp;
        }
        return sp;
    }

    Sprite ItemSprite(ItemKind k)
    {
        string n = k switch
        {
            ItemKind.Tomato => "item_tomato",
            ItemKind.ChoppedTomato => "item_chopped",
            ItemKind.RawPatty => "item_raw",
            ItemKind.CookedPatty => "item_cooked",
            ItemKind.BurntPatty => "item_burnt",
            ItemKind.Bun => "item_bun",
            ItemKind.Plate => "item_plate",
            ItemKind.SaladDish => "item_salad",
            ItemKind.BurgerDish => "item_burger",
            ItemKind.Extinguisher => "item_extinguisher",
            _ => null
        };
        return (n != null ? Art(n) : null) ?? _circleSprite;
    }

    void ShowItem(SpriteRenderer sr, ItemKind k)
    {
        sr.sprite = ItemSprite(k);
        sr.color = Color.white;
    }

    AudioSource _sfx;
    AudioClip _clipPick;
    AudioClip _clipChop;
    AudioClip _clipSizzle;
    AudioClip _clipServe;
    AudioClip _clipThrow;
    AudioClip _clipAlarm;
    float _chopSfxCd;

    GUIStyle _hudStyle;
    GUIStyle _titleStyle;
    GUIStyle _subStyle;
    GUIStyle _btnStyle;
    GUIStyle _ticketStyle;

    void Start()
    {
        Application.targetFrameRate = 60;
        _cam = Camera.main;
        if (_cam == null)
        {
            var c = new GameObject("Main Camera");
            _cam = c.AddComponent<Camera>();
            c.tag = "MainCamera";
        }
        _cam.orthographic = true;
        _cam.orthographicSize = 5.6f;
        _cam.backgroundColor = new Color(0.11f, 0.09f, 0.08f, 1f);
        _cam.transform.position = new Vector3(0, 0, -10f);

        _sfx = gameObject.AddComponent<AudioSource>();
        _sfx.playOnAwake = false;

        BuildSprites();
        BuildAudio();
        BuildKitchenWorld();
        _shift = Mathf.Clamp(OiyoArcade.Unlocked(Slug), 1, FinalShift);
        ResetMatch(Mode.Title);
    }

    void BuildSprites()
    {
        var sq = new Texture2D(32, 32, TextureFormat.RGBA32, false);
        sq.filterMode = FilterMode.Point;
        for (int y = 0; y < 32; y++)
        for (int x = 0; x < 32; x++)
        {
            bool edge = x == 0 || y == 0 || x == 31 || y == 31;
            float s = edge ? 0.68f : 1f;
            sq.SetPixel(x, y, new Color(s, s, s, 1f));
        }
        sq.Apply();
        _sqSprite = Sprite.Create(sq, new Rect(0, 0, 32, 32), new Vector2(0.5f, 0.5f), 32f);

        var cir = new Texture2D(32, 32, TextureFormat.RGBA32, false);
        for (int y = 0; y < 32; y++)
        for (int x = 0; x < 32; x++)
        {
            float dx = (x - 15.5f) / 14.5f;
            float dy = (y - 15.5f) / 14.5f;
            float d = Mathf.Sqrt(dx * dx + dy * dy);
            float a = Mathf.Clamp01((1f - d) * 6f);
            cir.SetPixel(x, y, new Color(1f, 1f, 1f, a));
        }
        cir.Apply();
        _circleSprite = Sprite.Create(cir, new Rect(0, 0, 32, 32), new Vector2(0.5f, 0.5f), 32f);
    }

    AudioClip Tone(float f1, float f2, float dur, float amp, bool noise = false)
    {
        int sr = 22050;
        int len = Mathf.Max(1, Mathf.RoundToInt(sr * dur));
        var d = new float[len];
        float ph = 0f;
        var rng = new System.Random(Mathf.RoundToInt(f1 * 17 + dur * 500));
        for (int i = 0; i < len; i++)
        {
            float t = (float)i / len;
            ph += 2f * Mathf.PI * Mathf.Lerp(f1, f2, t) / sr;
            float s = noise ? ((float)rng.NextDouble() * 2f - 1f) * 0.5f + Mathf.Sin(ph) * 0.5f : Mathf.Sin(ph);
            d[i] = s * (1f - t) * amp;
        }
        var c = AudioClip.Create("k_sfx", len, 1, sr, false);
        c.SetData(d, 0);
        return c;
    }

    void BuildAudio()
    {
        _clipPick = Tone(420f, 640f, 0.08f, 0.22f);
        _clipChop = Tone(240f, 110f, 0.07f, 0.28f, true);
        _clipSizzle = Tone(320f, 190f, 0.14f, 0.18f, true);
        _clipServe = Tone(523f, 1046f, 0.24f, 0.30f);
        _clipThrow = Tone(340f, 520f, 0.10f, 0.22f);
        _clipAlarm = Tone(780f, 520f, 0.18f, 0.26f);
    }

    void BuildKitchenWorld()
    {
        _world = new GameObject("KitchenWorld");

        // Checkered floor tiles
        for (int gx = -7; gx <= 7; gx++)
        {
            for (int gy = -4; gy <= 4; gy++)
            {
                var fl = new GameObject($"Tile_{gx}_{gy}");
                fl.transform.SetParent(_world.transform);
                fl.transform.position = new Vector3(gx * 1.15f, gy * 1.15f, 0);
                fl.transform.localScale = new Vector3(1.13f, 1.13f, 1f);
                var sr = fl.AddComponent<SpriteRenderer>();
                sr.sprite = Art(((gx + gy) & 1) == 0 ? "floor_a" : "floor_b") ?? _sqSprite;
                sr.color = new Color(0.5f, 0.48f, 0.47f, 1f); // dimmed so stations and food stand out
                sr.sortingOrder = -10;
            }
        }

        // Top crates
        AddStation(StationKind.CrateTomato, new Vector2(-4.5f, 2.8f), ItemKind.None);
        AddStation(StationKind.CratePatty, new Vector2(-2.2f, 2.8f), ItemKind.None);
        AddStation(StationKind.CrateBun, new Vector2(0.1f, 2.8f), ItemKind.None);
        AddStation(StationKind.CratePlate, new Vector2(2.4f, 2.8f), ItemKind.None);
        AddStation(StationKind.Trash, new Vector2(4.7f, 2.8f), ItemKind.None);

        // Center work island
        AddStation(StationKind.ChoppingBoard, new Vector2(-3.2f, 0.2f), ItemKind.None);
        AddStation(StationKind.ChoppingBoard, new Vector2(-1.4f, 0.2f), ItemKind.None);
        AddStation(StationKind.Stove, new Vector2(1.4f, 0.2f), ItemKind.None);
        AddStation(StationKind.Stove, new Vector2(3.2f, 0.2f), ItemKind.None);
        AddStation(StationKind.CrateExtinguisher, new Vector2(5.2f, 0.2f), ItemKind.None);

        // Bottom serving belt
        AddStation(StationKind.ServeBelt, new Vector2(0f, -2.9f), ItemKind.None);

        // Chef character
        _chefGo = new GameObject("Chef");
        _chefGo.transform.SetParent(_world.transform);
        var chefSr = _chefGo.AddComponent<SpriteRenderer>();
        chefSr.sprite = Art("chef") ?? _circleSprite;
        chefSr.color = Color.white;
        chefSr.sortingOrder = 10;
        _chefGo.transform.localScale = new Vector3(1.05f, 1.05f, 1f);

        var held = new GameObject("ChefHeld");
        held.transform.SetParent(_chefGo.transform);
        held.transform.localPosition = new Vector3(0.55f, 0, 0);
        held.transform.localScale = new Vector3(0.55f, 0.55f, 1f);
        _chefItemSr = held.AddComponent<SpriteRenderer>();
        _chefItemSr.sprite = _circleSprite;
        _chefItemSr.sortingOrder = 12;
        held.transform.localPosition = new Vector3(0f, 0.5f, 0);
        _chefItemSr.enabled = false;
    }

    void AddStation(StationKind kind, Vector2 pos, ItemKind startItem)
    {
        var go = new GameObject(kind.ToString());
        go.transform.SetParent(_world.transform);
        go.transform.position = pos;
        // the belt sprite is 512x150 (1 x 0.293 units), so its y scale makes it 1.05 tall
        go.transform.localScale = kind == StationKind.ServeBelt ? new Vector3(3.6f, 1.05f / 0.293f, 1f) : new Vector3(1.15f, 1.15f, 1f);
        var sr = go.AddComponent<SpriteRenderer>();
        string stArt = kind switch
        {
            StationKind.CrateTomato => "st_crate_tomato",
            StationKind.CratePatty => "st_crate_patty",
            StationKind.CrateBun => "st_crate_bun",
            StationKind.CratePlate => "st_crate_plate",
            StationKind.ChoppingBoard => "st_board",
            StationKind.Stove => "st_stove",
            StationKind.ServeBelt => "st_belt",
            StationKind.CrateExtinguisher => "st_crate_plate",
            _ => "st_trash"
        };
        sr.sprite = Art(stArt) ?? _sqSprite;
        if (kind == StationKind.CrateExtinguisher)
        {
            // a plain crate with the extinguisher painted on top of it
            var ex = new GameObject("ExtIcon").AddComponent<SpriteRenderer>();
            ex.transform.SetParent(go.transform, false);
            ex.transform.localScale = Vector3.one * 0.62f;
            ex.sprite = Art("item_extinguisher") ?? _circleSprite;
            ex.sortingOrder = 4;
            sr.color = new Color(1f, 0.55f, 0.5f);
        }
        sr.sortingOrder = 1;
        sr.color = Color.white;

        var itemGo = new GameObject("HeldItem");
        itemGo.transform.SetParent(go.transform);
        itemGo.transform.localPosition = new Vector3(0, 0.08f, 0);
        itemGo.transform.localScale = kind == StationKind.ServeBelt ? new Vector3(0.55f / 3.6f, 0.55f * 0.293f / 1.05f, 1f) : new Vector3(0.62f, 0.62f, 1f);
        var itemSr = itemGo.AddComponent<SpriteRenderer>();
        itemSr.sprite = _circleSprite;
        itemSr.sortingOrder = 5;
        itemSr.enabled = false;

        var barRoot = new GameObject("Bar");
        barRoot.transform.SetParent(_world.transform);
        barRoot.transform.position = pos + new Vector2(0, 0.72f);
        var bg = barRoot.AddComponent<SpriteRenderer>();
        bg.sprite = _sqSprite;
        bg.color = new Color(0, 0, 0, 0.75f);
        bg.sortingOrder = 8;
        barRoot.transform.localScale = new Vector3(0.95f, 0.16f, 1f);

        var fillGo = new GameObject("Fill");
        fillGo.transform.SetParent(barRoot.transform);
        fillGo.transform.localPosition = Vector3.zero;
        fillGo.transform.localScale = new Vector3(0.9f, 0.7f, 1f);
        var fillSr = fillGo.AddComponent<SpriteRenderer>();
        fillSr.sprite = _sqSprite;
        fillSr.color = Color.green;
        fillSr.sortingOrder = 9;
        barRoot.SetActive(false);

        _stations.Add(new Station
        {
            kind = kind,
            pos = pos,
            heldItem = startItem,
            go = go,
            itemSr = itemSr,
            barRoot = barRoot,
            barFillSr = fillSr
        });
    }

    Color ItemColor(ItemKind k) => k switch
    {
        ItemKind.Tomato => new Color(0.96f, 0.24f, 0.22f, 1f),
        ItemKind.ChoppedTomato => new Color(1f, 0.45f, 0.35f, 1f),
        ItemKind.RawPatty => new Color(0.75f, 0.28f, 0.32f, 1f),
        ItemKind.CookedPatty => new Color(0.48f, 0.25f, 0.14f, 1f),
        ItemKind.BurntPatty => new Color(0.14f, 0.14f, 0.15f, 1f),
        ItemKind.Bun => new Color(0.95f, 0.75f, 0.38f, 1f),
        ItemKind.Plate => Color.white,
        ItemKind.SaladDish => new Color(0.32f, 0.92f, 0.42f, 1f),
        ItemKind.BurgerDish => new Color(0.98f, 0.68f, 0.22f, 1f),
        _ => Color.gray
    };

    void ResetMatch(Mode startMode)
    {
        foreach (var t in _thrown) if (t.go != null) Destroy(t.go);
        foreach (var f in _fx) if (f.go != null) Destroy(f.go);
        _thrown.Clear();
        _fx.Clear();
        _orders.Clear();

        foreach (var st in _stations)
        {
            st.heldItem = ItemKind.None;
            st.progress = 0f;
            st.onFire = false;
            st.fireTimer = 0f;
            st.itemSr.enabled = false;
            st.barRoot.SetActive(false);
        }

        foreach (var st in _stations) if (st.kind == StationKind.CrateExtinguisher) st.go.SetActive(Ch(_shift) >= Chapter.Fire);
        _mode = startMode;
        _paused = false; _starsWon = 0;
        _chefPos = new Vector2(0, -1.2f);
        _chefHand = ItemKind.None;
        _chefItemSr.enabled = false;
        _roundTime = 90f;
        _score = 0;
        _combo = 0;
        _servedCount = 0;
        _orderSpawnCd = 0.5f;
        SpawnOrder();
        SpawnOrder();
    }

    void StartNextShift()
    {
        if (_victory) { _shift = 1; _victory = false; }
        else if (_shiftCleared) _shift++;
        _shiftCleared = false;
        ResetMatch(Mode.Playing);
    }

    void StartShift(int shift)
    {
        _shift = Mathf.Clamp(shift, 1, FinalShift);
        _victory = false; _shiftCleared = false; _showStages = false;
        ResetMatch(Mode.Playing);
    }

    void SpawnOrder()
    {
        if (_orders.Count >= (Ch(_shift) == Chapter.Rush ? 5 : 4)) return;
        bool burger = Ch(_shift) != Chapter.Salads && UnityEngine.Random.value < 0.55f;
        _orders.Add(new OrderTicket
        {
            label = burger ? U("BURGER (Patty->Stove + Bun + Plate)") : U("SALAD (Tomato->Chop + Plate)"),
            targetDish = burger ? ItemKind.BurgerDish : ItemKind.SaladDish,
            timeLeft = (burger ? 38f : 28f) * ShiftPace,
            maxTime = (burger ? 38f : 28f) * ShiftPace,
            reward = burger ? 140 : 90
        });
    }

    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("chaos-kitchen", _mode, _score);
        float dt = Mathf.Min(0.05f, Time.deltaTime);
        UpdateFx(dt);

        TestTick(dt);
        if (_mode == Mode.Title || _mode == Mode.GameOver || _paused || _showStages)
        {
            if (!_showStages && !_paused && (Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.Return)))
            {
                StartNextShift();
            }
            UpdateCamera(dt);
            return;
        }
        if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) { _paused = true; return; }

        _roundTime -= dt;
        if (_roundTime <= 0f)
        {
            _roundTime = 0f;
            _shiftCleared = _score >= ShiftTarget;
            if (_shiftCleared)
            {
                _starsWon = _score >= ShiftTarget * 1.5f ? 3 : _score >= ShiftTarget * 1.2f ? 2 : 1;
                OiyoArcade.Record(Slug, _shift - 1, _starsWon, _score, FinalShift);
            }
            if (_shiftCleared && _shift >= FinalShift) _victory = true;
            _mode = Mode.GameOver;
            return;
        }

        // Orders countdown
        _orderSpawnCd -= dt;
        if (_orderSpawnCd <= 0f)
        {
            _orderSpawnCd = Mathf.Max(5f, 9.5f - ((_shift - 1) % 5) * 0.6f) * (Ch(_shift) == Chapter.Rush ? 0.5f : 1f);
            SpawnOrder();
        }
        for (int i = _orders.Count - 1; i >= 0; i--)
        {
            _orders[i].timeLeft -= dt;
            if (_orders[i].timeLeft <= 0f)
            {
                _orders.RemoveAt(i);
                _combo = 0;
                _sfx.PlayOneShot(_clipAlarm);
            }
        }

        UpdateChefMovement(dt);
        UpdateStations(dt);
        UpdateThrownItems(dt);

        if (Input.GetKeyDown(KeyCode.Space) || Input.GetKeyDown(KeyCode.E))
        {
            InteractNearestStation();
        }
        if (Input.GetKeyDown(KeyCode.Q) || OiyoPointerInput.GetMouseButtonDown(1))
        {
            ThrowHeldItem();
        }

        UpdateCamera(dt);
    }

    void UpdateChefMovement(float dt)
    {
        float ix = Input.GetAxisRaw("Horizontal");
        float iy = Input.GetAxisRaw("Vertical");

        if (_autoMove.sqrMagnitude > 0f) { ix = _autoMove.x; iy = _autoMove.y; }
        else if (OiyoPointerInput.GetMouseButton(0) && !OiyoArcade.OverUi(OiyoPointerInput.mousePosition))
        {
            Vector3 wp = _cam.ScreenToWorldPoint(OiyoPointerInput.mousePosition);
            Vector2 d = new Vector2(wp.x - _chefPos.x, wp.y - _chefPos.y);
            if (d.magnitude > 0.25f)
            {
                d.Normalize();
                ix = d.x;
                iy = d.y;
            }
        }

        _dashCd -= dt;
        if ((Input.GetKeyDown(KeyCode.LeftShift) || Input.GetKeyDown(KeyCode.RightShift)) && _dashCd <= 0f)
        {
            _dashCd = 0.7f;
            _dashTime = 0.14f;
            for (int k = 0; k < 5; k++) SpawnFx(_chefPos, UnityEngine.Random.insideUnitCircle * 2f, 0.22f, 0.18f, Color.white);
        }

        float spd = _dashTime > 0f ? 12.5f : 5.6f;
        if (_dashTime > 0f) _dashTime -= dt;

        Vector2 dir = new Vector2(ix, iy);
        if (dir.sqrMagnitude > 0.01f)
        {
            dir.Normalize();
            _chefFacing = dir;
            _chefPos += dir * spd * dt;
        }

        _chefPos.x = Mathf.Clamp(_chefPos.x, -6.2f, 6.2f);
        _chefPos.y = Mathf.Clamp(_chefPos.y, -3.9f, 3.9f);
        _chefGo.transform.position = _chefPos;
        // turn the top-down chef toward where they are walking (art faces +y)
        float faceAng = Mathf.Atan2(_chefFacing.y, _chefFacing.x) * Mathf.Rad2Deg - 90f;
        _chefGo.transform.rotation = Quaternion.Slerp(_chefGo.transform.rotation, Quaternion.Euler(0f, 0f, faceAng), Mathf.Min(1f, dt * 14f));

        if (_chefHand != ItemKind.None)
        {
            _chefItemSr.enabled = true;
            ShowItem(_chefItemSr, _chefHand);
            _chefItemSr.transform.localPosition = _chefFacing * 0.55f;
        }
        else
        {
            _chefItemSr.enabled = false;
        }
    }

    Station FindNearestStation(float maxDist)
    {
        Station best = null;
        float bestD = maxDist;
        foreach (var st in _stations)
        {
            float d = Vector2.Distance(_chefPos, st.pos);
            if (d < bestD)
            {
                bestD = d;
                best = st;
            }
        }
        return best;
    }

    void InteractNearestStation()
    {
        var st = FindNearestStation(1.85f);
        if (st == null) return;

        // Crates dispense when hand is empty
        if (_chefHand == ItemKind.None)
        {
            if (st.kind == StationKind.CrateTomato) _chefHand = ItemKind.Tomato;
            else if (st.kind == StationKind.CratePatty) _chefHand = ItemKind.RawPatty;
            else if (st.kind == StationKind.CrateBun) _chefHand = ItemKind.Bun;
            else if (st.kind == StationKind.CratePlate) _chefHand = ItemKind.Plate;
            else if (st.kind == StationKind.CrateExtinguisher) _chefHand = ItemKind.Extinguisher;
            else if (st.heldItem != ItemKind.None && !st.onFire)
            {
                _chefHand = st.heldItem;
                st.heldItem = ItemKind.None;
                st.progress = 0f; st.fireTimer = 0f;
            }
            if (_chefHand != ItemKind.None) _sfx.PlayOneShot(_clipPick);
            return;
        }

        // the extinguisher puts out a burning stove (and stays in your hand)
        if (_chefHand == ItemKind.Extinguisher)
        {
            if (st.kind == StationKind.Stove && st.onFire)
            {
                st.onFire = false; st.fireTimer = 0f; st.heldItem = ItemKind.None; st.progress = 0f;
                for (int k = 0; k < 14; k++) SpawnFx(st.pos, UnityEngine.Random.insideUnitCircle * 2.5f, 0.45f, 0.25f, Color.white);
                _sfx.PlayOneShot(_clipThrow);
                return;
            }
            if (st.kind == StationKind.CrateExtinguisher || st.kind == StationKind.Trash) { _chefHand = ItemKind.None; return; }
            return;
        }
        // a burning stove takes nothing until the fire is out
        if (st.kind == StationKind.Stove && st.onFire) return;
        // Trash discards anything
        if (st.kind == StationKind.Trash)
        {
            _chefHand = ItemKind.None;
            _sfx.PlayOneShot(_clipThrow);
            return;
        }

        // Serving belt submits completed dishes
        if (st.kind == StationKind.ServeBelt)
        {
            if (_chefHand == ItemKind.SaladDish || _chefHand == ItemKind.BurgerDish)
            {
                ServeDish(_chefHand);
                _chefHand = ItemKind.None;
            }
            return;
        }

        // Combine ingredients on station or plate!
        if (st.heldItem == ItemKind.None)
        {
            st.heldItem = _chefHand;
            _chefHand = ItemKind.None;
            st.progress = 0f;
            _sfx.PlayOneShot(_clipPick);
            if (st.kind == StationKind.Stove && st.heldItem == ItemKind.RawPatty)
            {
                _sfx.PlayOneShot(_clipSizzle);
            }
        }
        else
        {
            // Plating recipes
            ItemKind combined = TryCombine(st.heldItem, _chefHand);
            if (combined != ItemKind.None)
            {
                st.heldItem = combined;
                _chefHand = ItemKind.None;
                _sfx.PlayOneShot(_clipPick);
                SpawnFx(st.pos, Vector2.up * 1.5f, 0.25f, 0.2f, Color.yellow);
            }
        }
    }

    ItemKind TryCombine(ItemKind a, ItemKind b)
    {
        if ((a == ItemKind.Plate && b == ItemKind.ChoppedTomato) || (b == ItemKind.Plate && a == ItemKind.ChoppedTomato))
            return ItemKind.SaladDish;
        if ((a == ItemKind.Plate && b == ItemKind.CookedPatty) || (b == ItemKind.Plate && a == ItemKind.CookedPatty))
            return ItemKind.BurgerDish;
        if ((a == ItemKind.Bun && b == ItemKind.CookedPatty) || (b == ItemKind.Bun && a == ItemKind.CookedPatty))
            return ItemKind.BurgerDish;
        return ItemKind.None;
    }

    void ServeDish(ItemKind dish)
    {
        int matchIdx = _orders.FindIndex(o => o.targetDish == dish);
        if (matchIdx >= 0)
        {
            var ticket = _orders[matchIdx];
            _combo++;
            int pts = ticket.reward + _combo * 25;
            _score += pts;
            _servedCount++;
            _orders.RemoveAt(matchIdx);
            _sfx.PlayOneShot(_clipServe);
            _shakeTrauma = 0.2f;
            for (int k = 0; k < 12; k++) SpawnFx(new Vector2(0, -2.5f), UnityEngine.Random.insideUnitCircle * 4f, 0.4f, 0.22f, Color.green);
            SpawnOrder();
        }
        else
        {
            _score += 30;
            _sfx.PlayOneShot(_clipPick);
        }
    }

    void ThrowHeldItem()
    {
        if (_chefHand == ItemKind.None) return;
        var go = new GameObject("Thrown");
        go.transform.SetParent(_world.transform);
        go.transform.position = _chefPos;
        go.transform.localScale = new Vector3(0.45f, 0.45f, 1f);
        var sr = go.AddComponent<SpriteRenderer>();
        ShowItem(sr, _chefHand);
        sr.sortingOrder = 13;
        _thrown.Add(new ThrownItem { kind = _chefHand, pos = _chefPos, vel = _chefFacing * 10.5f, life = 0.35f, go = go });
        _chefHand = ItemKind.None;
        _sfx.PlayOneShot(_clipThrow);
    }

    void UpdateThrownItems(float dt)
    {
        for (int i = _thrown.Count - 1; i >= 0; i--)
        {
            var t = _thrown[i];
            t.life -= dt;
            t.pos += t.vel * dt;
            t.go.transform.position = t.pos;

            foreach (var st in _stations)
            {
                if (Vector2.Distance(t.pos, st.pos) < 0.7f && st.heldItem == ItemKind.None && st.kind != StationKind.ServeBelt)
                {
                    st.heldItem = t.kind;
                    st.progress = 0f;
                    t.life = 0f;
                    _sfx.PlayOneShot(_clipPick);
                    break;
                }
            }

            if (t.life <= 0f)
            {
                Destroy(t.go);
                _thrown.RemoveAt(i);
            }
        }
    }

    void UpdateStations(float dt)
    {
        _chopSfxCd -= dt;
        foreach (var st in _stations)
        {
            // Auto chop when Chef stands close to ChoppingBoard holding nothing or pressing F/Space
            if (st.kind == StationKind.ChoppingBoard && st.heldItem == ItemKind.Tomato)
            {
                if (Vector2.Distance(_chefPos, st.pos) < 1.65f)
                {
                    st.progress += dt * 0.75f;
                    if (_chopSfxCd <= 0f)
                    {
                        _chopSfxCd = 0.22f;
                        _sfx.PlayOneShot(_clipChop);
                        SpawnFx(st.pos, UnityEngine.Random.insideUnitCircle * 1.8f, 0.2f, 0.14f, Color.red);
                    }
                    if (st.progress >= 1f)
                    {
                        st.heldItem = ItemKind.ChoppedTomato;
                        st.progress = 0f;
                    }
                }
            }

            // Stove auto cooks RawPatty -> CookedPatty -> BurntPatty
            if (st.kind == StationKind.Stove && st.heldItem == ItemKind.RawPatty)
            {
                st.progress += dt * 0.32f;
                if (UnityEngine.Random.value < 0.15f) SpawnFx(st.pos, Vector2.up * 1.5f, 0.25f, 0.12f, new Color(1f, 0.75f, 0.3f, 0.8f));
                if (st.progress >= 1f)
                {
                    st.heldItem = ItemKind.CookedPatty;
                    st.progress = 0f;
                    _sfx.PlayOneShot(_clipServe);
                }
            }
            else if (st.kind == StationKind.Stove && st.onFire)
            {
                // an untended fire spreads to the other stove
                st.fireTimer += dt;
                if (UnityEngine.Random.value < 0.3f) SpawnFx(st.pos, Vector2.up * 2f + UnityEngine.Random.insideUnitCircle, 0.35f, 0.22f, new Color(1f, 0.45f, 0.1f, 0.9f));
                if (st.fireTimer >= 8f)
                    foreach (var other in _stations)
                        if (other != st && other.kind == StationKind.Stove && !other.onFire) { other.onFire = true; other.fireTimer = 0f; other.heldItem = ItemKind.BurntPatty; _sfx.PlayOneShot(_clipAlarm); break; }
            }
            else if (st.kind == StationKind.Stove && st.heldItem == ItemKind.CookedPatty && Ch(_shift) >= Chapter.Fire)
            {
                st.fireTimer += dt;
                if (st.fireTimer >= 7.5f)
                {
                    st.heldItem = ItemKind.BurntPatty;
                    st.onFire = true; st.fireTimer = 0f;
                    _sfx.PlayOneShot(_clipAlarm);
                    _shakeTrauma = 0.25f;
                }
            }

            // Visuals
            if (st.heldItem != ItemKind.None)
            {
                st.itemSr.enabled = true;
                ShowItem(st.itemSr, st.heldItem);
            }
            else
            {
                st.itemSr.enabled = false;
            }

            if (st.kind == StationKind.Stove)
            {
                var stoveSr = st.go.GetComponent<SpriteRenderer>();
                var want = Art(st.onFire ? "st_stove_fire" : "st_stove");
                if (want != null && stoveSr.sprite != want) stoveSr.sprite = want;
            }

            if (st.progress > 0.01f)
            {
                st.barRoot.SetActive(true);
                st.barFillSr.transform.localScale = new Vector3(0.9f * Mathf.Clamp01(st.progress), 0.7f, 1f);
                st.barFillSr.color = st.kind == StationKind.Stove ? new Color(1f, 0.6f, 0.2f, 1f) : Color.green;
            }
            else
            {
                st.barRoot.SetActive(false);
            }
        }
    }

    void SpawnFx(Vector2 pos, Vector2 vel, float maxLife, float size, Color c)
    {
        if (_fx.Count > 60) return;
        var go = new GameObject("KFx");
        go.transform.SetParent(_world.transform);
        go.transform.position = pos;
        go.transform.localScale = Vector3.one * size;
        var sr = go.AddComponent<SpriteRenderer>();
        sr.sprite = _circleSprite;
        sr.color = c;
        sr.sortingOrder = 15;
        _fx.Add(new FxDot { pos = pos, vel = vel, life = 0f, maxLife = maxLife, size = size, go = go });
    }

    void UpdateFx(float dt)
    {
        for (int i = _fx.Count - 1; i >= 0; i--)
        {
            var f = _fx[i];
            f.life += dt;
            if (f.life >= f.maxLife)
            {
                Destroy(f.go);
                _fx.RemoveAt(i);
                continue;
            }
            f.pos += f.vel * dt;
            f.go.transform.position = f.pos;
            float s = f.size * (1f - f.life / f.maxLife);
            f.go.transform.localScale = Vector3.one * s;
        }
    }

    void UpdateCamera(float dt)
    {
        // fit the 13.5 x 9 kitchen plus the HUD bands to the screen (portrait phones lost the sides)
        _cam.orthographicSize = Mathf.Max(6.2f, 7.0f / Mathf.Max(0.3f, _cam.aspect));
        _shakeTrauma = Mathf.Max(0f, _shakeTrauma - dt * 2f);
        float sh = _shakeTrauma * _shakeTrauma * 0.25f;
        _cam.transform.position = new Vector3(UnityEngine.Random.Range(-sh, sh), UnityEngine.Random.Range(-sh, sh), -10f);
    }

    // ---------------- GUI (OiyoArcade, 400 x 640 layout) ----------------
    static readonly Color Accent = new Color(0.9f, 0.45f, 0.15f, 0.97f);
    static readonly Color Dark = new Color(0.1f, 0.07f, 0.05f, 0.9f);
    static readonly Color Gold = new Color(1f, 0.8f, 0.3f);
    Rect _interactR, _throwR;

    string ShiftLine(int sh) => F("Shift {0}", sh) + " · " + U(ShiftNames[sh - 1]);

    void OnGUI()
    {
        OiyoArcade.Begin();
        float w = OiyoArcade.W, h = OiyoArcade.H;
        var ch = Ch(_shift);
        if (_showStages)
        {
            int pick = OiyoScreens.Stages(w, h, Dark, Accent, Slug, FinalShift, U("Choose a shift"), U("Back"), U("Shift"));
            if (pick == -2) _showStages = false; else if (pick >= 0) StartShift(pick + 1);
            return;
        }
        if (_mode == Mode.Title)
        {
            int m = OiyoScreens.Menu(w, h, Dark, Accent, Gold, U("Chaos Kitchen"), U(ChName(ch)) + " — " + U(ChRule(ch)),
                ShiftLine(_shift) + " · " + F("Goal {0}", ShiftTarget), F("Play shift {0}", _shift), U("All 20 shifts") + $"  ★ {OiyoArcade.TotalStars(Slug, FinalShift)}");
            if (m == 1) StartShift(_shift); else if (m == 2) _showStages = true;
            return;
        }
        OiyoArcade.Panel(new Rect(8f, 8f, w - 16f, 62f), Dark);
        OiyoArcade.Text(new Rect(20f, 13f, w - 80f, 22f), "<b>" + ShiftLine(_shift) + "</b>", 15, Gold);
        OiyoArcade.Text(new Rect(20f, 37f, w - 80f, 22f), $"{F("Score {0}/{1}", _score, ShiftTarget)}   {F("{0}s", Mathf.CeilToInt(_roundTime))}   {F("Combo {0}", _combo)}", 15, Color.white);
        if (OiyoArcade.Button(new Rect(w - 60f, 14f, 44f, 50f), "<b>II</b>", OiyoScreens.Slate, 16)) _paused = true;
        // tickets
        float tw = Mathf.Min(92f, (w - 16f - 4f * 4f) / 5f);
        for (int i = 0; i < _orders.Count; i++)
        {
            var o = _orders[i];
            var r = new Rect(8f + i * (tw + 4f), 76f, tw, 46f);
            OiyoArcade.Panel(r, new Color(0.96f, 0.93f, 0.85f, 0.95f));
            var tex = ItemSprite(o.targetDish)?.texture;
            if (tex != null) GUI.DrawTexture(new Rect(r.x + 4f, r.y + 4f, 26f, 26f), tex);
            OiyoArcade.Text(new Rect(r.x + 32f, r.y + 6f, r.width - 34f, 22f), "<b>" + (o.targetDish == ItemKind.BurgerDish ? U("Burger") : U("Salad")) + "</b>", 13, new Color(0.2f, 0.12f, 0.08f));
            OiyoArcade.Bar(new Rect(r.x + 6f, r.y + 35f, r.width - 12f, 5f), o.timeLeft / o.maxTime, new Color(0f, 0f, 0f, 0.2f), o.timeLeft < 6f ? new Color(0.9f, 0.25f, 0.2f) : new Color(0.3f, 0.7f, 0.3f));
        }
        // touch buttons
        float bw = (w - 16f - 8f) / 2f;
        _interactR = new Rect(8f, h - 64f, bw * 1.2f, 56f);
        _throwR = new Rect(_interactR.xMax + 8f, h - 64f, w - 16f - _interactR.width - 8f, 56f);
        if (OiyoArcade.Button(_interactR, "<b>" + U("Use") + "</b>  <size=12>(Space)</size>", Accent, 18) && _mode == Mode.Playing && !_paused) InteractNearestStation();
        if (OiyoArcade.Button(_throwR, U("Throw") + "  <size=12>(Q)</size>", OiyoScreens.Slate, 16) && _mode == Mode.Playing && !_paused) ThrowHeldItem();
        if (_paused)
        {
            int p = OiyoScreens.Pause(w, h, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Shift list"));
            if (p == 1) _paused = false; else if (p == 2) StartShift(_shift); else if (p == 3) { _paused = false; _showStages = true; }
        }
        if (_mode == Mode.GameOver)
        {
            bool won = _shiftCleared;
            string detail = won ? $"<size=30>{OiyoArcade.StarString(_starsWon)}</size>" : F("Goal {0}", ShiftTarget);
            string body = $"{F("Score {0}/{1}", _score, ShiftTarget)}\n<size=14>{F("{0} dishes served", _servedCount)}</size>";
            if (won && _shift < FinalShift && Ch(_shift + 1) != ch) body += $"\n<size=14><color=#ffd54a>{F("Next: {0}", U(ChName(Ch(_shift + 1))))}</color></size>";
            int r = OiyoScreens.Result(w, h, Dark, Accent, won, true, won ? U("Shift cleared!") : U("Try again"), detail, body,
                won && _shift < FinalShift ? U("Next shift") : null, _victory ? U("You cleared all 20 shifts!") : null, U("Retry"), U("Shift list"));
            if (r == 1) StartShift(_shift + 1); else if (r == 2) StartShift(_shift); else if (r == 3) _showStages = true;
        }
    }

    // ---------------- automated play check ----------------
    // ?oiyotest=1 logs the state each frame. With &oiyoauto=1 the kitchen plays itself the careful
    // way (one ticket at a time, nearest free station, fires put out first); &oiyoauto=2 wanders at random.
    Vector2 _autoMove;
    int _auto = -1; bool _testLog; float _autoT, _wanderT; Vector2 _wander;
    void TestTick(float dt)
    {
        if (_auto < 0)
        {
            string url = Application.absoluteURL ?? "";
            _testLog = url.Contains("oiyotest=1");
            _auto = !_testLog ? 0 : url.Contains("oiyoauto=2") ? 2 : url.Contains("oiyoauto=1") ? 1 : 0;
            int ts = OiyoField.TestStage(FinalShift);
            if (_testLog && ts >= 0) StartShift(ts + 1);
        }
        _autoMove = Vector2.zero;
        if (_auto > 0 && _mode == Mode.Playing && !_paused) { if (_auto == 1) AutoCook(dt); else AutoWander(dt); }
        if (_testLog)
        {
            string st = _mode == Mode.Title ? "Ready" : _mode == Mode.Playing ? "Playing" : _shiftCleared ? "Victory" : "GameOver";
            Debug.Log($"OIYOTEST {{\"s\":\"{st}\",\"stage\":{_shift},\"score\":{_score},\"goal\":{ShiftTarget},\"served\":{_servedCount},\"t\":{_roundTime:F1},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
        }
    }

    void AutoWander(float dt)
    {
        _wanderT -= dt;
        if (_wanderT <= 0f) { _wanderT = 0.6f; _wander = UnityEngine.Random.insideUnitCircle.normalized; if (UnityEngine.Random.value < 0.5f) InteractNearestStation(); }
        _autoMove = _wander;
    }

    Station Nearest(StationKind k, System.Func<Station, bool> ok = null)
    {
        Station best = null; float bd = 99f;
        foreach (var s in _stations) if (s.kind == k && s.go.activeSelf && (ok == null || ok(s))) { float d = Vector2.Distance(_chefPos, s.pos); if (d < bd) { bd = d; best = s; } }
        return best;
    }

    void GoUse(Station target)
    {
        if (target == null) return;
        var d = target.pos - _chefPos;
        if (d.magnitude > 1.2f) { _autoMove = d.normalized; return; }
        _autoT -= Time.deltaTime;
        if (_autoT > 0f) return;
        _autoT = 0.18f;
        // make sure this station is the nearest one when we press "use"
        if (FindNearestStation(1.85f) == target) InteractNearestStation(); else _autoMove = d.normalized;
    }

    void AutoCook(float dt)
    {
        // 1) fires first
        var burning = Nearest(StationKind.Stove, s => s.onFire);
        if (burning != null)
        {
            if (_chefHand == ItemKind.Extinguisher) { GoUse(burning); return; }
            if (_chefHand != ItemKind.None) { GoUse(Nearest(StationKind.Trash)); return; }
            GoUse(Nearest(StationKind.CrateExtinguisher)); return;
        }
        if (_chefHand == ItemKind.Extinguisher) { GoUse(Nearest(StationKind.CrateExtinguisher)); return; }
        // 2) finished dishes go to the belt; plates/dishes on stations get picked up
        if (_chefHand == ItemKind.SaladDish || _chefHand == ItemKind.BurgerDish) { GoUse(Nearest(StationKind.ServeBelt)); return; }
        foreach (var s in _stations) if ((s.heldItem == ItemKind.SaladDish || s.heldItem == ItemKind.BurgerDish) && _chefHand == ItemKind.None) { GoUse(s); return; }
        // cooked patty waiting on a stove: bring a plate to it
        var cooked = Nearest(StationKind.Stove, s => s.heldItem == ItemKind.CookedPatty);
        var chopped = Nearest(StationKind.ChoppingBoard, s => s.heldItem == ItemKind.ChoppedTomato);
        if (_chefHand == ItemKind.Plate)
        {
            if (cooked != null) { GoUse(cooked); return; }
            if (chopped != null) { GoUse(chopped); return; }
        }
        if (_chefHand == ItemKind.None && (cooked != null || chopped != null)) { GoUse(Nearest(StationKind.CratePlate)); return; }
        // tomato on a board: stand there to chop it
        var chopping = Nearest(StationKind.ChoppingBoard, s => s.heldItem == ItemKind.Tomato);
        if (_chefHand == ItemKind.Tomato) { GoUse(Nearest(StationKind.ChoppingBoard, s => s.heldItem == ItemKind.None)); return; }
        if (_chefHand == ItemKind.RawPatty) { GoUse(Nearest(StationKind.Stove, s => s.heldItem == ItemKind.None && !s.onFire)); return; }
        if (_chefHand != ItemKind.None) { GoUse(Nearest(StationKind.Trash)); return; }
        // 3) start the most urgent ticket that has nothing in progress
        int salads = 0, burgers = 0;
        foreach (var o in _orders) if (o.targetDish == ItemKind.SaladDish) salads++; else burgers++;
        int saladWip = 0, burgerWip = 0;
        foreach (var s in _stations) { if (s.heldItem == ItemKind.Tomato || s.heldItem == ItemKind.ChoppedTomato) saladWip++; if (s.heldItem == ItemKind.RawPatty || s.heldItem == ItemKind.CookedPatty) burgerWip++; }
        if (chopping != null && saladWip >= salads) { _autoMove = (chopping.pos + new Vector2(0f, -0.9f) - _chefPos).magnitude > 0.3f ? (chopping.pos + new Vector2(0f, -0.9f) - _chefPos).normalized : Vector2.zero; return; }
        if (burgers > burgerWip && Nearest(StationKind.Stove, s => s.heldItem == ItemKind.None && !s.onFire) != null) { GoUse(Nearest(StationKind.CratePatty)); return; }
        if (salads > saladWip && Nearest(StationKind.ChoppingBoard, s => s.heldItem == ItemKind.None) != null) { GoUse(Nearest(StationKind.CrateTomato)); return; }
        if (chopping != null) { _autoMove = (chopping.pos + new Vector2(0f, -0.9f) - _chefPos).magnitude > 0.3f ? (chopping.pos + new Vector2(0f, -0.9f) - _chefPos).normalized : Vector2.zero; }
    }

    void EnsureStyles()
    {
        if (_hudStyle != null) return;
        _hudStyle = new GUIStyle(GUI.skin.label) { fontSize = 15, fontStyle = FontStyle.Bold };
        _hudStyle.normal.textColor = Color.white;
        _titleStyle = new GUIStyle(GUI.skin.label) { fontSize = 32, fontStyle = FontStyle.Bold, alignment = TextAnchor.MiddleCenter };
        _titleStyle.normal.textColor = new Color(1f, 0.78f, 0.28f, 1f);
        _subStyle = new GUIStyle(GUI.skin.label) { fontSize = 15, alignment = TextAnchor.MiddleCenter, wordWrap = true };
        _subStyle.normal.textColor = Color.white;
        _btnStyle = new GUIStyle(GUI.skin.button) { fontSize = 14, fontStyle = FontStyle.Bold };
        _ticketStyle = new GUIStyle(GUI.skin.box) { fontSize = 12, fontStyle = FontStyle.Bold, alignment = TextAnchor.MiddleCenter };
    }

}
