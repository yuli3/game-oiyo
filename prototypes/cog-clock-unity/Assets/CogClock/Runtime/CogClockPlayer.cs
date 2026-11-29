using System.Collections;
using System.Collections.Generic;
using UnityEngine;

// Cog Clock 3D: the web Cog Clock (src/components/games/CogClock.tsx, src/lib/games/cog-clock.ts) rebuilt in Unity on
// the web's own 360 × 560 px field (OiyoField). Fit gears on the hexagonal pegs behind a stopped clock: neighbouring
// gears mesh and turn opposite ways, three that all touch jam, and every hand must turn its own way. The 30 boards are
// the web's own (CogClockStages.cs).
public class CogClockPlayer : MonoBehaviour
{
    const string Slug = "cog-clock";
    const int StageCount = 30;
    const int Empty = 0, Blocked = 1, Spring = 2, Hand = 3, Fixed = 4;
    const float Top = 70f, Area = 440f, Row = 0.8660254f;
    static Color C(string hex) { ColorUtility.TryParseHtmlString(hex, out Color c); return c; }

    string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    string F(string en, params object[] a) => string.Format(U(en), a);

    public enum GameState { Menu, Ready, Playing, Paused, Victory, GameOver }
    GameState state = GameState.Menu;

    // ---------------- Rules (a straight port of cog-clock.ts) ----------------
    CogClockStages.Level st;
    int stageIdx, starsWon, w, h, used, taps;
    bool[] placed;
    int[] spin, handAt;
    bool jammed, won;

    List<int> Neighbours(int i)
    {
        int x = i % w, y = i / w;
        bool odd = y % 2 == 1;
        int[,] d = odd ? new int[,] { { 0, -1 }, { 1, -1 }, { -1, 0 }, { 1, 0 }, { 0, 1 }, { 1, 1 } } : new int[,] { { -1, -1 }, { 0, -1 }, { -1, 0 }, { 1, 0 }, { -1, 1 }, { 0, 1 } };
        var o = new List<int>(6);
        for (int k = 0; k < 6; k++)
        {
            int nx = x + d[k, 0], ny = y + d[k, 1];
            if (nx >= 0 && ny >= 0 && nx < w && ny < h) o.Add(ny * w + nx);
        }
        return o;
    }

    bool IsGear(int i) => placed[i] || st.pegs[i] == Spring || st.pegs[i] == Hand || st.pegs[i] == Fixed;

    void Turn()
    {
        for (int i = 0; i < spin.Length; i++) spin[i] = -1;
        int spring = System.Array.IndexOf(st.pegs, Spring);
        spin[spring] = 0;
        var q = new Queue<int>();
        q.Enqueue(spring);
        jammed = false;
        while (q.Count > 0)
        {
            int i = q.Dequeue();
            foreach (int j in Neighbours(i))
            {
                if (!IsGear(j)) continue;
                if (spin[j] < 0) { spin[j] = 1 - spin[i]; q.Enqueue(j); }
                else if (spin[j] == spin[i]) jammed = true;
            }
        }
        if (jammed) for (int i = 0; i < spin.Length; i++) if (spin[i] >= 0) spin[i] = -2;
        won = !jammed;
        for (int k = 0; k < handAt.Length; k++) if (spin[handAt[k]] != st.want[k]) won = false;
    }

    bool Tap(int i)
    {
        if (won || i < 0 || i >= placed.Length) return false;
        if (placed[i]) { placed[i] = false; used--; }
        else
        {
            if (st.pegs[i] != Empty || used >= st.tray) return false;
            placed[i] = true; used++;
        }
        taps++;
        Turn();
        return true;
    }

    int StarsFor()
    {
        if (!won) return 0;
        if (used <= st.plan.Length + 1) return 3;
        if (used <= st.plan.Length + 2) return 2;
        return 1;
    }

    int RightHands() { int n = 0; for (int k = 0; k < handAt.Length; k++) if (spin[handAt[k]] == st.want[k]) n++; return n; }

    // ---------------- Scene ----------------
    OiyoField field;
    Camera cam;
    Transform root, cursorObj;
    Transform[] gear;
    Renderer[] gearRen;
    Material brass, jamMat;
    float angle;
    Bursts burst;
    Synth synth;
    bool showStages, keyed;
    int curI;
    float cell, ox, oy;

    Vector2 Centre(int i) { int x = i % w, y = i / w; return new Vector2(ox + (x + (y % 2 == 1 ? 0.5f : 0f) + 0.5f) * cell, oy + (y * Row + 0.5f) * cell); }

    void Awake()
    {
        Application.targetFrameRate = 60;
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        field = new OiyoField(360f, 560f, C("#7c4a2d"));
        cam = field.Cam;
        OiyoField.Lights(new Color(0.72f, 0.68f, 0.64f), 0.85f, 45f, -30f);
        burst = new Bursts(transform, 0.5f);
        synth = new Synth(gameObject);
        brass = OiyoArcade.Lit(C("#f59f00"), 0.55f, null, 0.4f);
        jamMat = OiyoArcade.Lit(C("#495057"), 0.3f);
        stageIdx = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        if (OiyoField.TestStage(StageCount) >= 0) stageIdx = OiyoField.TestStage(StageCount);
        LoadStage(stageIdx, false);
    }

    void LoadStage(int idx, bool ready = true)
    {
        stageIdx = Mathf.Clamp(idx, 0, StageCount - 1);
        StopAllCoroutines();
        st = CogClockStages.All[stageIdx];
        w = st.w; h = st.h;
        placed = new bool[w * h];
        spin = new int[w * h];
        var hs = new List<int>();
        for (int i = 0; i < w * h; i++) if (st.pegs[i] == Hand) hs.Add(i);
        handAt = hs.ToArray();
        used = 0; taps = 0; starsWon = 0; keyed = false; curI = 0;
        Turn();
        cell = Mathf.Floor(Mathf.Min(340f / (w + 0.5f), Area / ((h - 1) * Row + 1f)));
        float bw = (w + 0.5f) * cell, bh = ((h - 1) * Row + 1f) * cell;
        ox = Mathf.Round((360f - bw) / 2f);
        oy = Mathf.Round(Top + (Area - bh) / 2f);
        if (root != null) Destroy(root.gameObject);
        root = new GameObject("Clock").transform;
        showStages = false;
        BuildScene();
        state = ready ? GameState.Ready : GameState.Menu;
        Animate();
    }

    Transform Box(string name, Material m, float x, float y, float bw, float bh, float z, float d, Transform parent = null)
    {
        var o = OiyoArcade.Prim(PrimitiveType.Cube, name, m, parent ?? root).transform;
        o.localScale = new Vector3(OiyoField.U(bw), OiyoField.U(bh), d);
        o.position = field.W(x, y, z);
        return o;
    }

    // a gear: a flat cylinder with ten teeth, spinning about the view axis
    Transform MakeGear(Material m, Vector2 c, float r)
    {
        var g = new GameObject("Gear").transform;
        g.SetParent(root, false);
        g.position = field.W(c.x, c.y, -0.25f);
        var body = OiyoArcade.Prim(PrimitiveType.Cylinder, "Body", m, g).transform;
        body.localRotation = Quaternion.Euler(90f, 0f, 0f);
        body.localScale = new Vector3(OiyoField.U(r * 1.6f), 0.12f, OiyoField.U(r * 1.6f));
        for (int k = 0; k < 10; k++)
        {
            var t = OiyoArcade.Prim(PrimitiveType.Cube, "Tooth", m, g).transform;
            float a = k * Mathf.PI * 2f / 10f;
            t.localPosition = new Vector3(Mathf.Cos(a), Mathf.Sin(a), 0f) * OiyoField.U(r * 0.86f);
            t.localRotation = Quaternion.Euler(0f, 0f, a * Mathf.Rad2Deg);
            t.localScale = new Vector3(OiyoField.U(r * 0.34f), OiyoField.U(r * 0.26f), 0.22f);
        }
        var hub = OiyoArcade.Prim(PrimitiveType.Cylinder, "Hub", OiyoArcade.Lit(C("#3b2414"), 0.2f), g).transform;
        hub.localRotation = Quaternion.Euler(90f, 0f, 0f);
        hub.localScale = new Vector3(OiyoField.U(r * 0.5f), 0.14f, OiyoField.U(r * 0.5f));
        hub.localPosition = new Vector3(0f, 0f, -0.04f);
        return g;
    }

    void BuildScene()
    {
        Box("Back", OiyoArcade.Lit(C("#7c4a2d"), 0.1f), 180f, 280f, 1200f, 1600f, 0.8f, 0.2f);
        var plank = OiyoArcade.Glow(C("#8d5a3b"));
        for (int y = -20; y < 60; y++) Box("Plank", plank, 180f, y * 16f, 1200f, 6f, 0.68f, 0.02f);
        var peg = OiyoArcade.Lit(C("#3b2414"), 0.3f);
        var springM = OiyoArcade.Lit(C("#e03131"), 0.5f, null, 0.3f);
        var handM = OiyoArcade.Lit(C("#1c7ed6"), 0.5f, null, 0.3f);
        var fixedM = OiyoArcade.Lit(C("#868e96"), 0.5f, null, 0.5f);
        float r = cell * 0.52f;
        gear = new Transform[w * h];
        gearRen = new Renderer[w * h];
        for (int i = 0; i < w * h; i++)
        {
            if (st.pegs[i] == Blocked) continue;
            var c = Centre(i);
            var p = OiyoArcade.Prim(PrimitiveType.Cylinder, "Peg", peg, root).transform;
            p.localRotation = Quaternion.Euler(90f, 0f, 0f);
            p.localScale = new Vector3(OiyoField.U(cell * 0.2f), 0.2f, OiyoField.U(cell * 0.2f));
            p.position = field.W(c.x, c.y, 0f);
            var m = st.pegs[i] == Spring ? springM : st.pegs[i] == Hand ? handM : st.pegs[i] == Fixed ? fixedM : brass;
            gear[i] = MakeGear(m, c, r);
            gearRen[i] = gear[i].GetChild(0).GetComponent<Renderer>();
            float s = Mathf.Max(18f, cell * 0.55f);
            if (st.pegs[i] == Spring) OiyoField.Quad("Key", OiyoField.Sprite("CG/key"), gear[i], s, s).localPosition = new Vector3(0f, 0f, -0.2f);
            if (st.pegs[i] == Fixed) OiyoField.Quad("Bolt", OiyoField.Sprite("CG/bolt"), gear[i], s * 0.7f, s * 0.7f).localPosition = new Vector3(0f, 0f, -0.2f);
            if (st.pegs[i] == Hand)
            {
                OiyoField.Quad("Hand", OiyoField.Sprite("CG/hand"), gear[i], s * 0.7f, s).localPosition = new Vector3(0f, 0f, -0.2f);
                int k = System.Array.IndexOf(handAt, i);
                // the way it must turn, on a badge beside the gear
                var badge = OiyoField.Quad("Want", OiyoField.Sprite(st.want[k] == 0 ? "CG/cw" : "CG/ccw"), root, s * 0.7f, s * 0.7f);
                badge.position = field.W(c.x + r * 0.9f, c.y - r * 0.9f, -0.6f);
            }
        }
        cursorObj = OiyoField.Quad("Cursor", OiyoField.Sprite("CG/ring"), root, cell * 1.05f, cell * 1.05f);
    }

    // ---------------- Loop ----------------
    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("cog-clock", state, starsWon);
        TestTick();
        ReadInput();
        angle += Time.deltaTime * 92f;
        Animate();
    }

    int PegAt(Vector2 f)
    {
        int best = -1;
        float bd = cell * 0.55f;
        for (int i = 0; i < w * h; i++)
        {
            float d = (Centre(i) - f).magnitude;
            if (d < bd) { bd = d; best = i; }
        }
        return best;
    }

    void Act(int i)
    {
        if (state != GameState.Playing || won) return;
        bool wasJam = jammed;
        if (!Tap(i)) { synth.Tone(150f, 0.06f, Wave.Square, 0.05f); return; }
        if (jammed && !wasJam) synth.Tone(120f, 0.2f, Wave.Square, 0.1f, 80f);
        else synth.Tone(placed[i] ? 660f : 440f, 0.05f, Wave.Triangle, 0.08f);
        if (won) End();
    }

    void ReadInput()
    {
        bool confirm = Input.GetKeyDown(KeyCode.Return);
        switch (state)
        {
            case GameState.Ready:
            case GameState.Playing:
                {
                    if (state == GameState.Playing && (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P))) { state = GameState.Paused; return; }
                    foreach (var b in OiyoArcade.Began())
                    {
                        if (state == GameState.Ready) { state = GameState.Playing; continue; }
                        if (OiyoArcade.OverUi(b.pos) || !field.ToField(b.pos, out Vector2 f)) continue;
                        keyed = false;
                        int i = PegAt(f);
                        if (i >= 0) Act(i);
                    }
                    int dxk = Input.GetKeyDown(KeyCode.LeftArrow) ? -1 : Input.GetKeyDown(KeyCode.RightArrow) ? 1 : 0;
                    int dyk = Input.GetKeyDown(KeyCode.UpArrow) ? -1 : Input.GetKeyDown(KeyCode.DownArrow) ? 1 : 0;
                    if (dxk != 0 || dyk != 0)
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        if (!keyed) keyed = true;
                        else curI = Mathf.Clamp(curI / w + dyk, 0, h - 1) * w + Mathf.Clamp(curI % w + dxk, 0, w - 1);
                    }
                    if (Input.GetKeyDown(KeyCode.Space) || confirm)
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        else if (!keyed) keyed = true;
                        else Act(curI);
                    }
                    return;
                }
            case GameState.Paused:
                if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) state = GameState.Playing;
                return;
            case GameState.Victory:
            case GameState.GameOver:
                if (confirm && ResultLive) LoadStage(Mathf.Min(stageIdx + 1, StageCount - 1));
                return;
            case GameState.Menu:
                if (!showStages && confirm) LoadStage(stageIdx);
                return;
        }
    }

    float endTime;
    bool ResultLive => Time.unscaledTime - endTime > 0.45f;

    void End()
    {
        if (state != GameState.Playing) return;
        endTime = Time.unscaledTime;
        starsWon = StarsFor();
        state = GameState.Victory;
        OiyoArcade.Record(Slug, stageIdx, starsWon, Mathf.Max(0, (st.tray - used) * 10), StageCount);
        burst.Emit(field.W(180f, 280f, -1f), C("#ffd43b"), 40, 4f, 0.1f, 1f);
        StartCoroutine(Arp(new[] { 523f, 659f, 784f, 1047f }, 0.1f));
    }

    IEnumerator Arp(float[] fs, float gap)
    {
        foreach (var f in fs) { synth.Tone(f, 0.18f, Wave.Triangle, 0.22f, 0f, 6f); yield return new WaitForSeconds(gap); }
    }

    void Animate()
    {
        if (root == null) return;
        float bh = ((h - 1) * Row + 1f) * cell;
        field.Fit(56f, 120f, 0f, oy - 16f, oy + bh + 16f);
        for (int i = 0; i < w * h; i++)
        {
            if (gear[i] == null) continue;
            bool on = placed[i] || st.pegs[i] != Empty;
            gear[i].gameObject.SetActive(on);
            if (!on) continue;
            int s = spin[i];
            float a = s == 0 ? -angle : s == 1 ? angle + 18f : s == -2 ? Mathf.Sin(Time.time * 25f) * 3f : 0f;
            gear[i].localRotation = Quaternion.Euler(0f, 0f, a + i * 13f);
            if (st.pegs[i] == Empty)
            {
                var m = s == -2 ? jamMat : brass;
                foreach (Transform t in gear[i]) if (t.name != "Hub") t.GetComponent<Renderer>().sharedMaterial = m;
            }
        }
        cursorObj.gameObject.SetActive(keyed);
        if (keyed) { var c = Centre(curI); cursorObj.position = field.W(c.x, c.y, -0.7f); }
    }

    // ?oiyotest=1 prints the state to the browser console every frame for the automated play check: the screen point
    // of the board's next planned peg.
    bool testLog;
    void TestTick()
    {
        if (!testLog) return;
        string nx = "null";
        if (state == GameState.Playing && !won)
        {
            foreach (int i in st.plan)
            {
                if (placed[i]) continue;
                var c = Centre(i);
                var sp = cam.WorldToScreenPoint(field.W(c.x, c.y, 0f));
                nx = $"[{sp.x:F1},{Screen.height - sp.y:F1}]";
                break;
            }
        }
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{stageIdx + 1},\"taps\":{taps},\"used\":{used},\"jammed\":{(jammed ? 1 : 0)},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.96f, 0.62f, 0f, 0.97f);
    static readonly Color Dark = new Color(0.2f, 0.12f, 0.06f, 0.9f);

    string StageTitle(int i)
    {
        int n = 0;
        foreach (int p in CogClockStages.All[i].pegs) if (p == Hand) n++;
        return F("Stage {0}", i + 1) + " · " + F("Hands {0}", n);
    }

    void OnGUI()
    {
        OiyoArcade.Begin();
        float gw = OiyoArcade.W, gh = OiyoArcade.H;
        if (state == GameState.Menu)
        {
            if (showStages)
            {
                int pick = OiyoScreens.Stages(gw, gh, Dark, Accent, Slug, StageCount, U("Choose a stage"), U("Back"), U("Stage"));
                if (pick == -2) showStages = false; else if (pick >= 0) LoadStage(pick);
                return;
            }
            int m = OiyoScreens.Menu(gw, gh, Dark, Accent, new Color(1f, 0.94f, 0.82f), U("Cog Clock"),
                U("Fit gears on empty pegs. Meshed gears turn opposite ways, and three that all touch jam. Turn every hand the way its arrow shows."),
                StageTitle(stageIdx), F("Play stage {0}", stageIdx + 1), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) LoadStage(stageIdx); else if (m == 2) showStages = true;
            return;
        }
        var bar = new Rect(8f, 8f, gw - 16f, 44f);
        OiyoArcade.Panel(bar, Dark);
        OiyoArcade.Text(new Rect(20f, 18f, gw - 90f, 22f), "<b>" + F("Stage {0}", stageIdx + 1) + "</b>  " + F("Hands {0}/{1}", RightHands(), handAt.Length) + "  " + F("{0} gears left", st.tray - used), 15, new Color(1f, 0.94f, 0.82f));
        if (OiyoArcade.Button(new Rect(gw - 56f, 12f, 40f, 36f), "<b>II</b>", OiyoScreens.Slate, 16))
        {
            if (state == GameState.Playing) state = GameState.Paused;
            else if (state == GameState.Ready) state = GameState.Menu;
        }
        if (state == GameState.Playing && jammed)
            OiyoArcade.Shadowed(new Rect(0f, 64f, gw, 30f), U("Three gears touching: jammed!"), 18, new Color(1f, 0.6f, 0.5f), TextAnchor.MiddleCenter);
        if (state == GameState.Ready)
            OiyoScreens.Hint(gw, gh, Dark, U("Tap to start"), U("Tap an empty peg to fit a gear!"), 110f, 100f);
        if (state == GameState.Paused)
        {
            int p = OiyoScreens.Pause(gw, gh, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) state = GameState.Playing; else if (p == 2) LoadStage(stageIdx); else if (p == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
        if (state == GameState.Victory)
        {
            string detail = $"<size=30>{OiyoArcade.StarString(starsWon)}</size>";
            string body = $"<size=14>{F("Turned with {0} gears", used)}</size>";
            int r = OiyoScreens.Result(gw, gh, Dark, Accent, true, ResultLive, U("The clock's ticking again!"), detail, body,
                stageIdx < StageCount - 1 ? U("Next stage") : null, stageIdx == StageCount - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(stageIdx + 1); else if (r == 2) LoadStage(stageIdx); else if (r == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
    }
}
