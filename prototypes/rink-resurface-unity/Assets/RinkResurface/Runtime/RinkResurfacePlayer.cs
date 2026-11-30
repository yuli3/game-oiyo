using System.Collections;
using System.Collections.Generic;
using UnityEngine;

// Rink Resurface 3D: the web Rink Resurface (src/components/games/RinkResurface.tsx, src/lib/games/rink-resurface.ts)
// rebuilt in Unity on the web's own 360 × 560 px field (OiyoField). The rink is a rounded rectangle 300 × 460 px
// (corner 70) around (180, 300), cut into 10 px cells. The machine runs forward at the stage's speed and turns at
// up to its turn rate toward the held finger (steer = angle off × 3, clamped) or by the arrow keys. The blade, 14 px
// behind it and as wide as the stage says, smooths every ice cell under it; a gouge needs two separate passes.
// Touching the boards (16 px in) stalls it 1.2 s and swings it round to face the middle. Smooth the stage's share
// before the clock runs out. The 30 rinks are the web's own (RinkResurfaceStages.cs) and run in five chapters of six,
// each adding a rule: cones (hit one and the machine stalls as at the boards; the ice under them does not count),
// skaters who scuff smoothed ice where they glide and stall the machine if it hits them, a water tank that must be
// refilled at the hose in the corner, and all three together.
public class RinkResurfacePlayer : MonoBehaviour
{
    const string Slug = "rink-resurface";
    const int StageCount = 30;
    const float CX = 180f, CY = 300f, RX = 150f, RY = 230f, Corner = 70f, Cell = 10f, Stall = 1.2f;
    static readonly int Cols = Mathf.CeilToInt(RX * 2f / Cell), Rows = Mathf.CeilToInt(RY * 2f / Cell);
    const int Px = 8; // texture pixels per cell

    string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    string F(string en, params object[] a) => string.Format(U(en), a);

    public enum GameState { Menu, Ready, Playing, Paused, Victory, GameOver }
    GameState state = GameState.Menu;

    // ---------------- Rules (a straight port of rink-resurface.ts) ----------------
    RinkResurfaceStages.Level st;
    int stageIdx, starsWon, done, bumps;
    float t, x, y, heading, stalled, refilled;
    bool over, won;
    byte[] passes;
    readonly HashSet<int> gouges = new HashSet<int>();
    HashSet<int> visited = new HashSet<int>(), before = new HashSet<int>();
    static readonly List<int> Ice = new List<int>();
    static readonly bool[] IsIce;

    static RinkResurfacePlayer()
    {
        IsIce = new bool[Cols * Rows];
        for (int i = 0; i < Cols * Rows; i++) { var c = CellCentre(i); if (OnIce(c.x, c.y)) { Ice.Add(i); IsIce[i] = true; } }
    }

    static bool OnIce(float px, float py, float margin = 0f)
    {
        float dx = Mathf.Abs(px - CX) - (RX - Corner), dy = Mathf.Abs(py - CY) - (RY - Corner), r = Corner - margin;
        if (dx <= 0f && Mathf.Abs(px - CX) <= RX - margin && Mathf.Abs(py - CY) <= RY - margin) return Mathf.Abs(py - CY) <= RY - margin;
        if (dy <= 0f && Mathf.Abs(px - CX) <= RX - margin) return true;
        return dx > 0f && dy > 0f && dx * dx + dy * dy <= r * r;
    }

    static Vector2 CellCentre(int i) => new Vector2(CX - RX + (i % Cols + 0.5f) * Cell, CY - RY + (i / Cols + 0.5f) * Cell);
    int Needed(int i) => gouges.Contains(i) ? 2 : 1;
    float Coverage => done / (float)Mathf.Max(1, Ice.Count - blockedCount);

    // ---------------- Chapters ----------------
    static readonly string[] Names =
    {
        "Morning shave", "First gouges", "Faster machine", "Narrow blade", "Deep scratches", "Rink final",
        "Coned off", "Slalom", "Cone corridor", "Cone forest", "Tight cones", "Cone final",
        "One skater", "Early skater", "Two skaters", "Busy ice", "Figure skaters", "Public session",
        "Water tank", "Thirsty machine", "Far from the hose", "Small tank", "Quick refills", "Dry run",
        "Cones and skaters", "Skaters and water", "Cones and water", "Game night", "Rush before the match", "Grand final",
    };
    static string ChName(int c) => c == 0 ? "Smooth ice" : c == 1 ? "Cones" : c == 2 ? "Skaters" : c == 3 ? "Water tank" : "Everything";
    static string ChRule(int c) => c == 0 ? "Lap from the outside in. Gouges need two passes."
        : c == 1 ? "Orange cones block the ice. Hit one and the machine stalls; the ice under them does not count."
        : c == 2 ? "Skaters scuff the ice you already smoothed. Go back over their tracks and do not hit them."
        : c == 3 ? "The blade only smooths while there is water. Drive over the blue hose in the corner to refill."
        : "Cones, skaters and the water tank together.";
    int Ch => Mathf.Min(4, stageIdx / 6);
    int K => stageIdx % 6;
    bool HasCones => Ch == 1 || Ch == 4;
    bool HasSkaters => Ch == 2 || Ch == 4;
    bool HasWater => Ch == 3 || Ch == 4;
    float Need => st.need * (Ch == 2 ? 0.74f : Ch == 4 ? 0.85f : 1f);
    float TimeLimit => st.time * (Ch == 3 ? 1.15f : Ch == 4 ? 1.2f : 1f);
    const float ConeR = 9f, SkaterR = 8f, HoseR = 24f;
    static readonly Vector2 Hose = new Vector2(CX - RX + 40f, CY + RY - 40f);
    readonly List<Vector2> cones = new List<Vector2>();
    bool[] blocked = new bool[Cols * Rows];
    int blockedCount;
    float water, tankSecs;
    struct Skater { public Vector2 c, r; public float w, ph; }
    readonly List<Skater> skaters = new List<Skater>();
    Vector2 SkaterAt(int k, float time) { var q = skaters[k]; return q.c + new Vector2(Mathf.Cos(q.w * time + q.ph) * q.r.x, Mathf.Sin(q.w * time + q.ph) * q.r.y); }

    void PlaceHazards()
    {
        cones.Clear(); skaters.Clear(); blockedCount = 0;
        System.Array.Clear(blocked, 0, blocked.Length);
        var rng = new System.Random(stageIdx * 7919 + 13);
        if (HasCones)
        {
            int n = Ch == 1 ? 3 + K : 4;
            for (int tries = 0; cones.Count < n && tries < 400; tries++)
            {
                var c = new Vector2(CX - RX + 50f + (float)rng.NextDouble() * (RX * 2f - 100f), CY - RY + 70f + (float)rng.NextDouble() * (RY * 2f - 140f));
                bool ok = Vector2.Distance(c, Hose) > 90f && Vector2.Distance(c, new Vector2(CX - RX + 40f, CY + RY - 40f)) > 90f;
                foreach (var o in cones) if (Vector2.Distance(o, c) < 70f) ok = false;
                if (ok) cones.Add(c);
            }
            foreach (int i in Ice)
            {
                var p = CellCentre(i);
                foreach (var c in cones) if (Vector2.Distance(p, c) < ConeR + 4f) { blocked[i] = true; blockedCount++; break; }
            }
        }
        if (HasSkaters)
        {
            int n = Ch == 2 ? (K < 4 ? 1 : 2) : 1;
            for (int k = 0; k < n; k++)
                skaters.Add(new Skater { c = new Vector2(CX + (k == 0 ? -20f : 25f), CY + (k == 0 ? -40f : 60f)), r = new Vector2(70f + 15f * k, 120f - 20f * k), w = (0.45f + 0.05f * K) * (k == 0 ? 1f : -1f), ph = k * 2.1f });
        }
        tankSecs = Ch == 3 ? 15f - K : 16f;
        water = 1f;
    }

    void NewMachine()
    {
        t = 0f; x = CX - RX + 40f; y = CY + RY - 40f; heading = -Mathf.PI / 2f; stalled = 0f;
        passes = new byte[Cols * Rows]; done = 0; bumps = 0; over = false; won = false;
        gouges.Clear(); foreach (int g in st.gouges) gouges.Add(g);
        visited.Clear(); before.Clear();
    }

    readonly List<int> smoothedNow = new List<int>();
    void Shave()
    {
        float half = st.blade / 2f;
        float bx = x - Mathf.Cos(heading) * 14f, by = y - Mathf.Sin(heading) * 14f;
        int c0 = Mathf.FloorToInt((bx - half - (CX - RX)) / Cell), c1 = Mathf.FloorToInt((bx + half - (CX - RX)) / Cell);
        int r0 = Mathf.FloorToInt((by - half - (CY - RY)) / Cell), r1 = Mathf.FloorToInt((by + half - (CY - RY)) / Cell);
        for (int r = Mathf.Max(0, r0); r <= Mathf.Min(Rows - 1, r1); r++)
            for (int c = Mathf.Max(0, c0); c <= Mathf.Min(Cols - 1, c1); c++)
            {
                int i = r * Cols + c;
                if (visited.Contains(i) || blocked[i]) continue;
                var p = CellCentre(i);
                float across = Mathf.Abs(-(p.x - bx) * Mathf.Sin(heading) + (p.y - by) * Mathf.Cos(heading));
                float along = Mathf.Abs((p.x - bx) * Mathf.Cos(heading) + (p.y - by) * Mathf.Sin(heading));
                if (across > half || along > Cell || !OnIce(p.x, p.y)) continue;
                visited.Add(i);
                if (before.Contains(i)) continue; // still under the blade from the last step: the same pass
                int need = Needed(i);
                if (HasWater && water <= 0f) continue;
                if (passes[i] < need)
                {
                    passes[i]++;
                    if (passes[i] == need) done++;
                    smoothedNow.Add(i);
                }
            }
    }

    // returns whether the machine bumped the boards this step
    bool Step(float steer, float dt)
    {
        if (over) return false;
        bool bump = false;
        t += dt;
        if (stalled > 0f) stalled = Mathf.Max(0f, stalled - dt);
        else
        {
            heading += Mathf.Clamp(steer, -1f, 1f) * st.turn * dt;
            float nx = x + Mathf.Cos(heading) * st.speed * dt, ny = y + Mathf.Sin(heading) * st.speed * dt;
            bool hit = false;
            foreach (var c in cones) if (Vector2.Distance(new Vector2(nx, ny), c) < ConeR + 13f) hit = true;
            for (int k = 0; k < skaters.Count; k++) if (Vector2.Distance(new Vector2(nx, ny), SkaterAt(k, t)) < SkaterR + 14f) hit = true;
            if (hit)
            {
                bumps++;
                stalled = Stall;
                heading += Mathf.PI * 0.6f;
                bump = true;
            }
            else if (!OnIce(nx, ny, 16f))
            {
                bumps++;
                stalled = Stall;
                heading = Mathf.Atan2(CY - y, CX - x);
                bump = true;
            }
            else
            {
                x = nx; y = ny;
                var tmp = before; before = visited; visited = tmp;
                visited.Clear();
                Shave();
                if (HasWater) water = Mathf.Max(0f, water - dt / tankSecs);
            }
        }
        if (HasWater && Vector2.Distance(new Vector2(x, y), Hose) < HoseR) { if (water < 0.99f) refilled = 0.6f; water = 1f; }
        // skaters scuff smoothed ice under their blades
        for (int k = 0; k < skaters.Count; k++)
        {
            var q = SkaterAt(k, t);
            int c = Mathf.FloorToInt((q.x - (CX - RX)) / Cell), r = Mathf.FloorToInt((q.y - (CY - RY)) / Cell);
            for (int rr = r - 1; rr <= r + 1; rr++)
                for (int cc = c - 1; cc <= c + 1; cc++)
                {
                    if (rr < 0 || cc < 0 || rr >= Rows || cc >= Cols) continue;
                    int i = rr * Cols + cc;
                    if (!IsIce[i] || blocked[i] || passes[i] == 0) continue;
                    if (passes[i] >= Needed(i)) done--;
                    passes[i] = 0;
                    smoothedNow.Add(i);
                }
        }
        if (Coverage >= Need) { over = true; won = true; }
        else if (t >= TimeLimit) over = true;
        return bump;
    }

    int StarsFor()
    {
        if (!won) return 0;
        if (bumps == 0 && t <= st.par * 1.2f) return 3;
        if (bumps <= 1) return 2;
        return 1;
    }

    // ---------------- Scene ----------------
    OiyoField field;
    Camera cam;
    Transform root, machine, ring, hoseObj;
    readonly List<Transform> skaterObj = new List<Transform>();
    Texture2D iceTex;
    Color32[] icePx;
    Material machineMat, boardMat, stripeMat, iceMat;
    Bursts spray;
    Synth synth;
    bool showStages, iceDirty;

    void Awake()
    {
        Application.targetFrameRate = 60;
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        field = new OiyoField(360f, 560f, new Color(0.2f, 0.23f, 0.25f));
        cam = field.Cam;
        OiyoField.Lights(new Color(0.8f, 0.82f, 0.85f), 0.5f, 30f, -20f);
        spray = new Bursts(transform, 0.5f);
        synth = new Synth(gameObject);
        machineMat = OiyoField.Sprite("RR/machine");
        boardMat = OiyoArcade.Lit(new Color(0.95f, 0.95f, 0.96f), 0.3f);
        stripeMat = OiyoArcade.Lit(new Color(0.79f, 0.16f, 0.16f), 0.3f);
        iceTex = new Texture2D(Cols * Px, Rows * Px, TextureFormat.RGBA32, false) { filterMode = FilterMode.Point, wrapMode = TextureWrapMode.Clamp };
        icePx = new Color32[Cols * Px * Rows * Px];
        iceMat = OiyoArcade.Textured(iceTex);
        stageIdx = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        if (OiyoField.TestStage(StageCount) >= 0) stageIdx = OiyoField.TestStage(StageCount);
        LoadStage(stageIdx, false);
    }

    void LoadStage(int i, bool ready = true)
    {
        stageIdx = Mathf.Clamp(i, 0, StageCount - 1);
        StopAllCoroutines();
        st = RinkResurfaceStages.All[stageIdx];
        PlaceHazards();
        if (root != null) Destroy(root.gameObject);
        root = new GameObject("Rink").transform;
        NewMachine();
        starsWon = 0;
        showStages = false;
        pressId = int.MinValue;
        BuildScene();
        state = ready ? GameState.Ready : GameState.Menu;
        Animate(0f);
    }

    static uint Hash(int a, int b) { uint h = (uint)(a * 374761393 + b * 668265263); h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }

    // the ice, cell by cell: scratched grey-blue with bright score lines, shining white once smoothed, deep gouges dark
    Color32 IcePixel(int cell, int px, int py)
    {
        int gx = (cell % Cols) * Px + px, gy = (cell / Cols) * Px + py;
        uint h = Hash(gx, gy);
        if (!IsIce[cell]) return new Color32(241, 243, 245, 255);
        int need = Needed(cell), p = passes[cell];
        if (p >= need)
        {
            bool glint = (gx + gy) % 23 == 0 || (h & 63) == 0;
            return glint ? new Color32(255, 255, 255, 255) : new Color32((byte)(222 + (h & 7)), (byte)(238 + (h & 3)), 252, 255);
        }
        if (need == 2) return p == 0 ? new Color32((byte)(108 + (h & 15)), (byte)(122 + (h & 15)), (byte)(134 + (h & 15)), 255) : new Color32(160, 176, 192, 255);
        bool score = (gx * 3 + gy * 7) % 29 == 0 || (gx * 5 - gy * 2 + 400) % 37 == 0;
        if (score) return new Color32(236, 242, 247, 255);
        byte v = (byte)(h & 15);
        return new Color32((byte)(186 + v), (byte)(200 + v), (byte)(212 + v), 255);
    }

    void PaintCell(int cell)
    {
        int w = Cols * Px;
        for (int py = 0; py < Px; py++)
            for (int px = 0; px < Px; px++)
            {
                // texture rows run bottom-up, field rows top-down
                int tx = (cell % Cols) * Px + px, ty = (Rows - 1 - cell / Cols) * Px + (Px - 1 - py);
                icePx[ty * w + tx] = IcePixel(cell, px, py);
            }
        iceDirty = true;
    }

    void BuildScene()
    {
        var board = OiyoArcade.Prim(PrimitiveType.Cube, "Boards", stripeMat, root);
        board.transform.position = field.W(CX, CY, 0.3f);
        board.transform.localScale = new Vector3(OiyoField.U(RX * 2f + 16f), OiyoField.U(RY * 2f + 16f), 0.4f);
        var dasher = OiyoArcade.Prim(PrimitiveType.Cube, "Dasher", boardMat, root);
        dasher.transform.position = field.W(CX, CY, 0.2f);
        dasher.transform.localScale = new Vector3(OiyoField.U(RX * 2f + 8f), OiyoField.U(RY * 2f + 8f), 0.4f);
        for (int i = 0; i < Cols * Rows; i++) PaintCell(i);
        var ice = OiyoField.Quad("Ice", iceMat, root, Cols * Cell, Rows * Cell);
        ice.position = field.W(CX - RX + Cols * Cell / 2f, CY - RY + Rows * Cell / 2f, 0f);
        // the centre line and the face-off circle under the ice
        var line = OiyoField.Quad("Centre line", OiyoArcade.Transparent(OiyoArcade.Solid(Color.white), new Color(0.79f, 0.16f, 0.16f, 0.45f)), root, RX * 2f, 3f);
        line.position = field.W(CX, CY, -0.01f);
        for (int k = 0; k < 24; k++)
        {
            float a = k * Mathf.PI * 2f / 24f;
            var dot = OiyoField.Quad("Circle", OiyoArcade.Transparent(OiyoArcade.Solid(Color.white), new Color(0.1f, 0.44f, 0.76f, 0.45f)), root, 4f, 4f);
            dot.position = field.W(CX + Mathf.Cos(a) * 34f, CY + Mathf.Sin(a) * 34f, -0.01f);
        }
        var coneMat = OiyoArcade.Lit(new Color(1f, 0.5f, 0.1f), 0.4f);
        foreach (var c in cones)
        {
            var cone = OiyoArcade.Prim(PrimitiveType.Cylinder, "Cone", coneMat, root).transform;
            cone.rotation = Quaternion.Euler(-90f, 0f, 0f);
            cone.position = field.W(c.x, c.y, -0.2f);
            cone.localScale = new Vector3(OiyoField.U(ConeR * 2f), 0.2f, OiyoField.U(ConeR * 2f));
        }
        skaterObj.Clear();
        var skMat = OiyoArcade.Lit(new Color(0.85f, 0.2f, 0.45f), 0.4f);
        for (int k = 0; k < skaters.Count; k++)
        {
            var sk = OiyoArcade.Prim(PrimitiveType.Sphere, "Skater", skMat, root).transform;
            sk.localScale = Vector3.one * OiyoField.U(SkaterR * 2f);
            skaterObj.Add(sk);
        }
        hoseObj = null;
        if (HasWater)
        {
            hoseObj = OiyoArcade.GlowQuad("Hose", new Color(0.2f, 0.55f, 1f, 0.55f), OiyoField.U(HoseR * 2f), root).transform;
            hoseObj.position = field.W(Hose.x, Hose.y, -0.05f);
        }
        machine = OiyoField.Quad("Resurfacer", machineMat, root, 44f, 26f);
        ring = OiyoArcade.GlowQuad("Finger", new Color(0.3f, 0.6f, 1f, 0.7f), OiyoField.U(30f), root).transform;
        iceTex.SetPixels32(icePx);
        iceTex.Apply();
        iceDirty = false;
    }

    // ---------------- Loop ----------------
    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("rink-resurface", state, starsWon);
        float dt = Mathf.Min(Time.deltaTime, 0.05f);
        TestTick(dt);
        float steer = ReadInput();
        if (state == GameState.Playing)
        {
            smoothedNow.Clear();
            if (Step(steer, dt))
            {
                Toast(U("Bump!"), new Color(1f, 0.6f, 0.3f));
                spray.Emit(field.W(x, y, -0.5f), new Color(0.85f, 0.93f, 1f), 10, 2.5f, 0.07f, 0.5f);
                synth.Tone(140f, 0.25f, Wave.Noise, 0.16f, 80f, 6f);
            }
            foreach (int c in smoothedNow) PaintCell(c);
            if (smoothedNow.Count > 0 && Random.value < 0.15f) spray.Emit(field.W(x - Mathf.Cos(heading) * 16f, y - Mathf.Sin(heading) * 16f, -0.4f), new Color(0.9f, 0.96f, 1f), 1, 0.6f, 0.05f, 0.4f);
            if (over) End();
        }
        if (iceDirty) { iceTex.SetPixels32(icePx); iceTex.Apply(); iceDirty = false; }
        msgT = Mathf.Max(0f, msgT - dt);
        Animate(dt);
    }

    string msg = ""; float msgT; Color msgC = Color.white;
    void Toast(string m, Color c) { msg = m; msgT = 0.9f; msgC = c; }

    int pressId = int.MinValue;
    Vector2 finger;
    bool fingerOn;

    // the steer for this frame: toward the held finger, or by the arrow keys
    float ReadInput()
    {
        bool confirm = Input.GetKeyDown(KeyCode.Return);
        switch (state)
        {
            case GameState.Ready:
            case GameState.Playing:
                {
                    if (state == GameState.Playing && (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P))) { state = GameState.Paused; pressId = int.MinValue; fingerOn = false; return 0f; }
                    // the finger is read once per frame
                    foreach (var b in OiyoArcade.Began())
                    {
                        if (OiyoArcade.OverUi(b.pos)) continue;
                        if (state == GameState.Ready) state = GameState.Playing;
                        pressId = b.id;
                    }
                    foreach (var e in OiyoArcade.Ended()) if (e.id == pressId) pressId = int.MinValue;
                    fingerOn = false;
                    foreach (var hp in OiyoArcade.Held())
                        if (hp.id == pressId && field.ToField(hp.pos, out Vector2 f)) { finger = f; fingerOn = true; }
                    if (!fingerOn) pressId = int.MinValue;
                    bool l = Input.GetKey(KeyCode.LeftArrow), r = Input.GetKey(KeyCode.RightArrow);
                    if ((l || r || confirm) && state == GameState.Ready) state = GameState.Playing;
                    if (fingerOn)
                    {
                        float diff = Mathf.Atan2(finger.y - y, finger.x - x) - heading;
                        while (diff > Mathf.PI) diff -= 2f * Mathf.PI;
                        while (diff < -Mathf.PI) diff += 2f * Mathf.PI;
                        return Mathf.Clamp(diff * 3f, -1f, 1f);
                    }
                    return (r ? 1f : 0f) - (l ? 1f : 0f);
                }
            case GameState.Paused:
                if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) state = GameState.Playing;
                return 0f;
            case GameState.Victory:
            case GameState.GameOver:
                if (confirm && ResultLive) LoadStage(state == GameState.Victory ? Mathf.Min(stageIdx + 1, StageCount - 1) : stageIdx);
                return 0f;
            case GameState.Menu:
                if (!showStages && confirm) LoadStage(stageIdx);
                return 0f;
        }
        return 0f;
    }

    float endTime;
    bool ResultLive => Time.unscaledTime - endTime > 0.45f;

    void End()
    {
        if (state != GameState.Playing) return;
        endTime = Time.unscaledTime;
        pressId = int.MinValue;
        fingerOn = false;
        if (won)
        {
            starsWon = StarsFor();
            state = GameState.Victory;
            OiyoArcade.Record(Slug, stageIdx, starsWon, Mathf.RoundToInt(Coverage * 100f), StageCount);
            spray.Emit(field.W(CX, CY, -0.8f), new Color(1f, 0.95f, 0.6f), 30, 4f, 0.1f, 1f);
            StartCoroutine(Arp(new[] { 523f, 659f, 784f, 1047f, 1319f }, 0.09f));
        }
        else
        {
            starsWon = 0;
            state = GameState.GameOver;
            synth.Tone(220f, 0.6f, Wave.Triangle, 0.2f, 110f, 3f);
        }
    }

    IEnumerator Arp(float[] fs, float gap)
    {
        foreach (var f in fs) { synth.Tone(f, 0.18f, Wave.Triangle, 0.22f, 0f, 6f); yield return new WaitForSeconds(gap); }
    }

    void Animate(float dt)
    {
        if (root == null) return;
        field.Fit(80f, 10f, 0f);
        machine.position = field.W(x, y, -0.3f);
        for (int k = 0; k < skaterObj.Count && k < skaters.Count; k++) { var q = SkaterAt(k, t); skaterObj[k].position = field.W(q.x, q.y, -0.35f); }
        refilled = Mathf.Max(0f, refilled - dt);
        float shake = stalled > 0f ? Mathf.Sin(Time.time * 60f) * 3f : 0f;
        machine.rotation = Quaternion.Euler(0f, 0f, -heading * Mathf.Rad2Deg + shake);
        ring.gameObject.SetActive(fingerOn && state == GameState.Playing);
        if (fingerOn) ring.position = field.W(finger.x, finger.y, -0.5f);
    }

    // ?oiyotest=1 prints the state to the browser console for the automated play check: the machine (field px and
    // heading), the stage's speed, turn and blade, coverage against the share needed, the clock, and the screen
    // points (px from the top-left) of the field's corners (0, 0) and (360, 560).
    // the careful driver: the nearest rough cell roughly ahead, the hose when the tank runs low, swerving round cones
    // and skaters in its way
    string BotNext()
    {
        if (state != GameState.Playing && state != GameState.Ready) return "null";
        Vector2 me = new Vector2(x, y), tgt = me;
        if (HasWater && water < 0.2f) tgt = Hose;
        else
        {
            float best = float.MaxValue;
            foreach (int i in Ice)
            {
                if (blocked[i] || passes[i] >= Needed(i)) continue;
                var p = CellCentre(i);
                if (!OnIce(p.x, p.y, 24f)) continue;
                float d = Vector2.Distance(me, p);
                float diff = Mathf.Abs(Mathf.DeltaAngle(heading * Mathf.Rad2Deg, Mathf.Atan2(p.y - y, p.x - x) * Mathf.Rad2Deg));
                float sc = d + diff * 1.2f;
                if (d < 18f) sc += 200f;
                if (sc < best) { best = sc; tgt = p; }
            }
        }
        var hazards = new List<Vector2>(cones);
        for (int k = 0; k < skaters.Count; k++) hazards.Add(SkaterAt(k, t + 0.3f));
        foreach (var hz in hazards)
        {
            var to = hz - me;
            if (to.magnitude > 60f) continue;
            float a = Mathf.DeltaAngle(heading * Mathf.Rad2Deg, Mathf.Atan2(to.y, to.x) * Mathf.Rad2Deg);
            if (Mathf.Abs(a) < 45f)
            {
                float away = heading + (a > 0f ? -1.2f : 1.2f);
                tgt = me + new Vector2(Mathf.Cos(away), Mathf.Sin(away)) * 60f;
                break;
            }
        }
        var sp = Scr(tgt.x, tgt.y);
        return $"[{sp.x:F1},{sp.y:F1}]";
    }

    bool testLog; float testT;
    Vector2 Scr(float fx, float fy) { var sp = cam.WorldToScreenPoint(field.W(fx, fy, 0f)); return new Vector2(sp.x, Screen.height - sp.y); }
    void TestTick(float dt)
    {
        if (!testLog || (testT -= dt) > 0f) return;
        testT = 0.03f;
        var a = Scr(0f, 0f); var b = Scr(360f, 560f);
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{stageIdx + 1},\"t\":{t:F3},\"x\":{x:F2},\"y\":{y:F2},\"h\":{heading:F4},\"stalled\":{stalled:F2},\"speed\":{st.speed:F2},\"turn\":{st.turn:F4},\"blade\":{st.blade:F2},\"cov\":{Coverage:F4},\"need\":{st.need:F3},\"time\":{st.time:F1},\"bumps\":{bumps},\"water\":{water:F2},\"next\":{BotNext()},\"f0\":[{a.x:F1},{a.y:F1}],\"f1\":[{b.x:F1},{b.y:F1}],\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.1f, 0.44f, 0.76f, 0.97f);
    static readonly Color Dark = new Color(0.1f, 0.12f, 0.15f, 0.88f);

    string StageTitle(int i) => F("Stage {0}", i + 1) + " · " + U(Names[i]);

    void OnGUI()
    {
        OiyoArcade.Begin();
        float w = OiyoArcade.W, h = OiyoArcade.H;
        if (state == GameState.Menu)
        {
            if (showStages)
            {
                int pick = OiyoScreens.Stages(w, h, Dark, Accent, Slug, StageCount, U("Choose a stage"), U("Back"), U("Stage"));
                if (pick == -2) showStages = false; else if (pick >= 0) LoadStage(pick);
                return;
            }
            int m = OiyoScreens.Menu(w, h, Dark, Accent, new Color(0.9f, 0.96f, 1f), U("Rink Resurface"),
                U("Hold where you want to go and the machine turns that way. Lap the rink from the outside in and smooth the ice before the skaters come back.") + "\n" + U(ChName(stageIdx / 6)) + " — " + U(ChRule(stageIdx / 6)),
                StageTitle(stageIdx), F("Play stage {0}", stageIdx + 1), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) LoadStage(stageIdx); else if (m == 2) showStages = true;
            return;
        }
        var bar = new Rect(8f, 8f, w - 16f, 64f);
        OiyoArcade.Panel(bar, Dark);
        OiyoArcade.Text(new Rect(20f, 12f, w - 90f, 22f), "<b>" + F("Stage {0}", stageIdx + 1) + "</b>  " + $"{Mathf.RoundToInt(Coverage * 100f)}% / {Mathf.RoundToInt(Need * 100f)}%   " + U(ChName(Ch)), 15, new Color(0.9f, 0.96f, 1f));
        OiyoArcade.Bar(new Rect(20f, 40f, w - 160f, 12f), Mathf.Clamp01(Coverage / Need), new Color(1f, 1f, 1f, 0.2f), Coverage >= Need ? new Color(0.25f, 0.75f, 0.34f) : new Color(0.45f, 0.75f, 0.99f));
        OiyoArcade.Text(new Rect(w - 130f, 34f, 60f, 24f), F("{0}s", Mathf.Max(0, Mathf.CeilToInt(TimeLimit - t))), 15, Color.white, TextAnchor.UpperRight);
        if (HasWater)
        {
            OiyoArcade.Text(new Rect(20f, 78f, 70f, 20f), U("Water"), 13, new Color(0.6f, 0.85f, 1f));
            OiyoArcade.Bar(new Rect(90f, 82f, w - 120f, 12f), water, new Color(1f, 1f, 1f, 0.2f), water < 0.2f ? new Color(1f, 0.45f, 0.3f) : new Color(0.3f, 0.6f, 1f));
            if (water <= 0f) OiyoArcade.Shadowed(new Rect(8f, 100f, w - 16f, 30f), U("Out of water! Refill at the hose"), 16, new Color(1f, 0.6f, 0.4f), TextAnchor.MiddleCenter);
        }
        if (OiyoArcade.Button(new Rect(w - 60f, 14f, 44f, 44f), "<b>II</b>", OiyoScreens.Slate, 18))
        {
            if (state == GameState.Playing) { state = GameState.Paused; pressId = int.MinValue; fingerOn = false; }
            else if (state == GameState.Ready) state = GameState.Menu;
        }
        if (msgT > 0f) OiyoArcade.Shadowed(new Rect(8f, 80f, w - 16f, 36f), msg, 20, msgC, TextAnchor.MiddleCenter);
        if (state == GameState.Ready)
            OiyoScreens.Hint(w, h, Dark, U(ChName(Ch)) + " · " + U("Tap to start"), U(ChRule(Ch)), 200f, 110f);
        if (state == GameState.Paused)
        {
            int p = OiyoScreens.Pause(w, h, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) state = GameState.Playing; else if (p == 2) LoadStage(stageIdx); else if (p == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
        if (state == GameState.Victory || state == GameState.GameOver)
        {
            bool w0 = state == GameState.Victory;
            string detail = w0 ? $"<size=30>{OiyoArcade.StarString(starsWon)}</size>" : "";
            string body = $"<size=14>{F("{0}% resurfaced · {1} bumps", Mathf.RoundToInt(Coverage * 100f), bumps)}</size>";
            int r = OiyoScreens.Result(w, h, Dark, Accent, w0, ResultLive, w0 ? U("Ice like a mirror!") : U("Scratched ice is left"), detail, body,
                w0 && stageIdx < StageCount - 1 ? U("Next stage") : null, w0 && stageIdx == StageCount - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(stageIdx + 1); else if (r == 2) LoadStage(stageIdx); else if (r == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
    }
}
