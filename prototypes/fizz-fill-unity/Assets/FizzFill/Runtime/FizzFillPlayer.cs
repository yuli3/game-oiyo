using System.Collections;
using UnityEngine;

// Fizz Fill 3D: the web Fizz Fill (src/components/games/FizzFill.tsx, src/lib/games/fizz-fill.ts) rebuilt in Unity on
// the web's own 360 × 560 px field (OiyoField). Hold to pour, let go to stop: foam settles back into the drink and the
// tap drips on a moment, so stop early, and settle every glass inside the line's band. The rules run on the web's own
// fixed 1/120 s ticks, in doubles like the web's numbers, over the web's 30 stages (FizzFillStages.cs).
public class FizzFillPlayer : MonoBehaviour
{
    const string Slug = "fizz-fill";
    const int StageCount = 30, Hearts = 3, Slide = 60, Serve = 48;
    const double DT = 1.0 / 120.0, FoamX = 2.2, Conv = 0.35, Settled = 0.004;
    const float GX = 112f, GW = 136f, GTop = 190f, GBot = 470f, GH = GBot - GTop;
    static readonly string[] Liquid = { "#ffe066", "#8a4b2a", "#69db7c", "#9c36b5", "#ffa8a8", "#e64980" };
    static readonly string[] FoamCol = { "#fff9db", "#f1e3d3", "#ebfbee", "#f3d9fa", "#fff5f5", "#ffdeeb" };
    static Color C(string hex) { ColorUtility.TryParseHtmlString(hex, out Color c); return c; }

    string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    string F(string en, params object[] a) => string.Format(U(en), a);

    public enum GameState { Menu, Ready, Playing, Paused, Victory, GameOver }
    GameState state = GameState.Menu;

    // ---------------- Rules (a straight port of fizz-fill.ts) ----------------
    enum Phase { Slide, Ready, Serve, Done }
    FizzFillStages.Level st;
    int stageIdx, starsWon, cups, cup, tick, drip, hearts, spills;
    Phase phase;
    double liquid, foam;
    bool holding, won, over;
    string last = "";

    double Cup(int k, int f) => st.cups[k * 7 + f];
    int Lag => (int)Cup(cup, 6);
    bool Flowing => holding || drip > 0;

    void Press(bool down)
    {
        if (over || phase != Phase.Ready) { holding = false; return; }
        if (holding && !down) drip = Lag;
        if (down) drip = 0;
        holding = down;
    }

    void Fail(string why)
    {
        hearts--; spills++; last = why; holding = false; drip = 0;
        if (hearts <= 0) { over = true; phase = Phase.Done; return; }
        liquid = 0; foam = 0; phase = Phase.Slide; tick = 0;
    }

    void Step()
    {
        if (over) return;
        tick++;
        if (phase == Phase.Slide)
        {
            if (tick >= Slide) { phase = Phase.Ready; tick = 0; }
            return;
        }
        if (phase == Phase.Serve)
        {
            if (tick >= Serve)
            {
                cup++; liquid = 0; foam = 0;
                if (cup >= cups) { won = true; over = true; phase = Phase.Done; }
                else { phase = Phase.Slide; tick = 0; }
            }
            return;
        }
        double line = Cup(cup, 1), tol = Cup(cup, 2), rate = Cup(cup, 3), foamy = Cup(cup, 4), settle = Cup(cup, 5);
        if (Flowing)
        {
            liquid += rate * (1 - foamy) * DT;
            foam += rate * foamy * FoamX * DT;
            if (!holding) drip--;
        }
        double d = foam * settle * DT;
        foam -= d;
        liquid += d * Conv;
        if (liquid + foam > 1) { Fail("spill"); return; }
        if (liquid > line + tol) { Fail("over"); return; }
        if (!Flowing && foam < Settled && liquid >= line - tol)
        {
            last = "good"; phase = Phase.Serve; tick = 0; holding = false;
        }
    }

    int StarsFor() => !won ? 0 : spills == 0 ? 3 : spills == 1 ? 2 : 1;

    // ---------------- Scene ----------------
    OiyoField field;
    Camera cam;
    Transform root, glass, drink, head, band, mark, stream, straw;
    Renderer drinkRen, headRen, streamRen;
    Material[] drinkMat, foamMat;
    Bursts burst;
    Synth synth;
    bool showStages;
    int downId = -1;
    double acc;

    void Awake()
    {
        Application.targetFrameRate = 60;
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        field = new OiyoField(360f, 560f, C("#fff4e6"));
        cam = field.Cam;
        OiyoField.Lights(new Color(0.8f, 0.78f, 0.74f), 0.7f, 45f, -20f);
        burst = new Bursts(transform, 0.5f);
        synth = new Synth(gameObject);
        drinkMat = new Material[Liquid.Length];
        foamMat = new Material[Liquid.Length];
        for (int k = 0; k < Liquid.Length; k++) { drinkMat[k] = OiyoArcade.Lit(C(Liquid[k]), 0.5f); foamMat[k] = OiyoArcade.Lit(C(FoamCol[k]), 0.2f); }
        stageIdx = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        if (OiyoField.TestStage(StageCount) >= 0) stageIdx = OiyoField.TestStage(StageCount);
        LoadStage(stageIdx, false);
    }

    void LoadStage(int idx, bool ready = true)
    {
        stageIdx = Mathf.Clamp(idx, 0, StageCount - 1);
        StopAllCoroutines();
        st = FizzFillStages.All[stageIdx];
        cups = st.cups.Length / 7;
        cup = 0; tick = 0; drip = 0; hearts = Hearts; spills = 0; phase = Phase.Slide;
        liquid = 0; foam = 0; holding = false; won = false; over = false; last = ""; starsWon = 0; acc = 0; downId = -1;
        actAt = 0; actCup = -1;
        if (root != null) Destroy(root.gameObject);
        root = new GameObject("Bar").transform;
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

    void BuildScene()
    {
        Box("Wall", OiyoArcade.Glow(C("#fff4e6")), 180f, 240f, 1200f, 560f, 0.8f, 0.2f);
        var tileMat = OiyoArcade.Glow(C("#ffe8cc"));
        for (int y = 0; y < 20; y++) for (int x = -6; x < 22; x++) if ((x + y) % 2 == 0) Box("Tile", tileMat, x * 24f + 12f, y * 24f + 12f, 24f, 24f, 0.7f, 0.02f);
        Box("Counter", OiyoArcade.Lit(C("#c08457"), 0.2f), 180f, GBot + 60f, 1200f, 120f, 0f, 1.5f);
        Box("Edge", OiyoArcade.Lit(C("#a9673f"), 0.2f), 180f, GBot + 4f, 1200f, 8f, -0.76f, 0.05f);
        OiyoField.Quad("Tap", OiyoField.Sprite("FZ/tap"), root, 84f, 92f).position = field.W(180f, 116f, -0.4f);
        stream = Box("Stream", drinkMat[0], 180f, 300f, 8f, 100f, -0.3f, 0.1f);
        streamRen = stream.GetComponent<Renderer>();
        // the glass: a pale back pane and side walls, the drink and its head of foam, the line and its band
        glass = new GameObject("Glass").transform;
        glass.SetParent(root, false);
        var pane = OiyoArcade.Transparent(OiyoArcade.Solid(new Color(0.9f, 0.96f, 1f, 0.55f)), Color.white);
        Box("Pane", pane, GX + GW / 2f, GTop + GH / 2f, GW, GH, 0.2f, 0.02f, glass);
        var rim = OiyoArcade.Lit(C("#adb5bd"), 0.6f);
        Box("WallL", rim, GX + 2f, GTop + GH / 2f, 4f, GH, -0.2f, 0.5f, glass);
        Box("WallR", rim, GX + GW - 2f, GTop + GH / 2f, 4f, GH, -0.2f, 0.5f, glass);
        Box("Base", rim, GX + GW / 2f, GBot - 2f, GW, 6f, -0.2f, 0.5f, glass);
        drink = Box("Drink", drinkMat[0], GX + GW / 2f, GBot, GW - 12f, 1f, -0.1f, 0.4f, glass);
        drinkRen = drink.GetComponent<Renderer>();
        head = Box("Foam", foamMat[0], GX + GW / 2f, GBot, GW - 12f, 1f, -0.1f, 0.4f, glass);
        headRen = head.GetComponent<Renderer>();
        band = Box("Band", OiyoArcade.Transparent(OiyoArcade.Solid(new Color(1f, 0.83f, 0.23f, 0.35f)), Color.white), GX + GW / 2f, GBot, GW + 20f, 1f, -0.45f, 0.01f, glass);
        mark = Box("Line", OiyoArcade.Glow(C("#e8590c")), GX + GW / 2f, GBot, GW + 28f, 4f, -0.46f, 0.01f, glass);
        straw = OiyoField.Quad("Straw", OiyoField.Sprite("FZ/straw"), glass, 10f, 60f);
        straw.position = field.W(GX + GW - 24f, GTop - 6f, -0.3f);
    }

    // ---------------- Loop ----------------
    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("fizz-fill", state, starsWon);
        TestTick();
        ReadInput();
        if (state == GameState.Playing && !over)
        {
            acc += Mathf.Min(Time.deltaTime, 0.05f);
            while (acc >= DT && !over)
            {
                // the play check holds the bar at each planned press and let-go until the bot has made it
                if (testLog && Due()) { acc = System.Math.Min(acc, DT); break; }
                acc -= DT;
                int c0 = cup, s0 = spills;
                Phase p0 = phase;
                Step();
                if (testLog) AdvanceActs();
                if (spills != s0) { synth.Tone(196f, 0.25f, Wave.Square, 0.1f, 110f); downId = -1; }
                else if (p0 == Phase.Ready && phase == Phase.Serve)
                {
                    synth.Tone(880f, 0.12f, Wave.Triangle, 0.15f);
                    burst.Emit(glass.TransformPoint(field.W(GX + GW / 2f, GTop + 10f, -0.6f)), C(Liquid[(int)Cup(c0, 0)]), 16, 2.5f, 0.06f, 0.5f);
                }
            }
            if (over) End();
        }
        Animate();
    }

    void ReadInput()
    {
        bool confirm = Input.GetKeyDown(KeyCode.Return);
        switch (state)
        {
            case GameState.Ready:
            case GameState.Playing:
                {
                    if (state == GameState.Playing && (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P))) { Press(false); downId = -1; state = GameState.Paused; return; }
                    // input is read once per frame: a held finger pours, lifting stops
                    foreach (var b in OiyoArcade.Began())
                    {
                        if (state == GameState.Ready) { state = GameState.Playing; continue; }
                        if (OiyoArcade.OverUi(b.pos)) continue;
                        downId = b.id;
                        bool was = holding;
                        Press(true);
                        if (holding && !was) synth.Tone(440f, 0.05f, Wave.Triangle, 0.05f);
                    }
                    foreach (var e in OiyoArcade.Ended()) if (e.id == downId) { downId = -1; Press(false); }
                    if (Input.GetKeyDown(KeyCode.Space))
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        else Press(true);
                    }
                    if (Input.GetKeyUp(KeyCode.Space) && state == GameState.Playing) Press(false);
                    if (confirm && state == GameState.Ready) state = GameState.Playing;
                    return;
                }
            case GameState.Paused:
                if (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P)) state = GameState.Playing;
                return;
            case GameState.Victory:
            case GameState.GameOver:
                if (confirm && ResultLive) LoadStage(state == GameState.Victory ? Mathf.Min(stageIdx + 1, StageCount - 1) : stageIdx);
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
        state = won ? GameState.Victory : GameState.GameOver;
        if (won)
        {
            OiyoArcade.Record(Slug, stageIdx, starsWon, (Hearts - spills) * 100, StageCount);
            burst.Emit(field.W(180f, 280f, -1f), C("#ffd43b"), 40, 4f, 0.1f, 1f);
            StartCoroutine(Arp(new[] { 523f, 659f, 784f, 1047f }, 0.1f));
        }
    }

    IEnumerator Arp(float[] fs, float gap)
    {
        foreach (var f in fs) { synth.Tone(f, 0.18f, Wave.Triangle, 0.22f, 0f, 6f); yield return new WaitForSeconds(gap); }
    }

    void Animate()
    {
        if (root == null) return;
        field.Fit(56f, 120f, 0f, 80f, GBot + 30f);
        int k = Mathf.Min(cup, cups - 1);
        int dk = (int)Cup(k, 0);
        float off = phase == Phase.Slide ? (1f - tick / (float)Slide) * 260f : phase == Phase.Serve ? -(tick / (float)Serve) * 260f : 0f;
        glass.position = field.W(180f + off, 280f, 0f) - field.W(180f, 280f, 0f);
        glass.gameObject.SetActive(phase != Phase.Done);
        float lv = Mathf.Min(1f, (float)liquid), fv = Mathf.Min(1f - lv, (float)foam);
        drinkRen.sharedMaterial = drinkMat[dk];
        headRen.sharedMaterial = foamMat[dk];
        drink.gameObject.SetActive(lv > 0.002f);
        head.gameObject.SetActive(fv > 0.002f);
        drink.localScale = new Vector3(drink.localScale.x, OiyoField.U(lv * GH), drink.localScale.z);
        drink.localPosition = field.W(GX + GW / 2f, GBot - lv * GH / 2f, -0.1f);
        head.localScale = new Vector3(head.localScale.x, OiyoField.U(fv * GH), head.localScale.z);
        head.localPosition = field.W(GX + GW / 2f, GBot - lv * GH - fv * GH / 2f, -0.1f);
        float line = (float)Cup(k, 1), tol = (float)Cup(k, 2);
        band.localScale = new Vector3(band.localScale.x, OiyoField.U(tol * 2f * GH), band.localScale.z);
        band.localPosition = field.W(GX + GW / 2f, GBot - line * GH, -0.45f);
        mark.localPosition = field.W(GX + GW / 2f, GBot - line * GH, -0.46f);
        straw.gameObject.SetActive(phase == Phase.Serve);
        bool pour = Flowing && phase == Phase.Ready;
        stream.gameObject.SetActive(pour);
        if (pour)
        {
            float top = 150f, bottom = GBot - lv * GH;
            streamRen.sharedMaterial = drinkMat[dk];
            stream.localScale = new Vector3(OiyoField.U(8f), OiyoField.U(Mathf.Max(1f, bottom - top)), 0.1f);
            stream.position = field.W(180f, (top + bottom) / 2f, -0.3f);
        }
    }

    // ?oiyotest=1 prints the state to the browser console every frame for the automated play check. When the glass's
    // own plan says to press (or let go), "next" says "down" (or "up") and the bar waits for the bot.
    bool testLog; int actAt, actCup;
    int Acts => phase == Phase.Ready ? 2 * st.planLen[cup] : 0;
    int PlanStart(int c) { int s = 0; for (int j = 0; j < c; j++) s += st.planLen[j]; return s; }
    int ActTick(int a) => st.plan[2 * PlanStart(cup) + a];
    bool ActDown(int a) => a % 2 == 0;
    bool Due()
    {
        if (phase != Phase.Ready || spills > 0) return false;
        if (actCup != cup) { actCup = cup; actAt = 0; }
        return actAt < Acts && tick >= ActTick(actAt) && holding != ActDown(actAt);
    }
    void AdvanceActs()
    {
        if (phase != Phase.Ready) return;
        if (actCup != cup) { actCup = cup; actAt = 0; }
        while (actAt < Acts && tick >= ActTick(actAt) && holding == ActDown(actAt)) actAt++;
    }

    void TestTick()
    {
        if (!testLog) return;
        if (state == GameState.Playing && !over) AdvanceActs();
        string nx = "null";
        if (state == GameState.Playing && !over && Due()) nx = ActDown(actAt) ? "\"down\"" : "\"up\"";
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{stageIdx + 1},\"cup\":{cup},\"tick\":{tick},\"spills\":{spills},\"level\":{liquid:F4},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.98f, 0.45f, 0.2f, 0.97f);
    static readonly Color Dark = new Color(0.25f, 0.12f, 0.05f, 0.9f);

    string StageTitle(int i) => F("Stage {0}", i + 1) + " · " + F("{0} glasses", FizzFillStages.All[i].cups.Length / 7);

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
            int m = OiyoScreens.Menu(gw, gh, Dark, Accent, new Color(1f, 0.95f, 0.88f), U("Fizz Fill"),
                U("Hold to pour, let go to stop. Foam settles back into the drink and the tap drips on, so stop a little early. Settle every glass inside the line's band."),
                StageTitle(stageIdx), F("Play stage {0}", stageIdx + 1), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) LoadStage(stageIdx); else if (m == 2) showStages = true;
            return;
        }
        var bar = new Rect(8f, 8f, gw - 16f, 44f);
        OiyoArcade.Panel(bar, Dark);
        string hs = new string('♥', Mathf.Max(0, hearts)) + new string('♡', Mathf.Max(0, Hearts - hearts));
        OiyoArcade.Text(new Rect(20f, 18f, gw - 90f, 22f), "<b>" + F("Stage {0}", stageIdx + 1) + "</b>  " + F("Glass {0}/{1}", Mathf.Min(cup + 1, cups), cups) + "  <color=#ff8787>" + hs + "</color>", 15, new Color(1f, 0.95f, 0.88f));
        if (OiyoArcade.Button(new Rect(gw - 56f, 12f, 40f, 36f), "<b>II</b>", OiyoScreens.Slate, 16))
        {
            if (state == GameState.Playing) { Press(false); state = GameState.Paused; }
            else if (state == GameState.Ready) state = GameState.Menu;
        }
        if (state == GameState.Playing && last != "" && last != "good" && phase == Phase.Slide)
            OiyoArcade.Shadowed(new Rect(0f, 64f, gw, 30f), last == "spill" ? U("The foam spilled over!") : U("Over the line!"), 18, new Color(1f, 0.55f, 0.45f), TextAnchor.MiddleCenter);
        if (state == GameState.Ready)
            OiyoScreens.Hint(gw, gh, Dark, U("Tap to start"), U("Hold to pour, let go to stop!"), 110f, 100f);
        if (state == GameState.Paused)
        {
            int p = OiyoScreens.Pause(gw, gh, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) state = GameState.Playing; else if (p == 2) LoadStage(stageIdx); else if (p == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
        if (state == GameState.Victory || state == GameState.GameOver)
        {
            bool v = state == GameState.Victory;
            string detail = v ? $"<size=30>{OiyoArcade.StarString(starsWon)}</size>" : "";
            string body = v ? $"<size=14>{F("{0} spills", spills)}</size>" : $"<size=14>{U("Out of hearts")}</size>";
            int r = OiyoScreens.Result(gw, gh, Dark, Accent, v, ResultLive, v ? U("Every glass right on the line!") : U("Out of hearts"), detail, body,
                v && stageIdx < StageCount - 1 ? U("Next stage") : null, v && stageIdx == StageCount - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(stageIdx + 1); else if (r == 2) LoadStage(stageIdx); else if (r == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
    }
}
