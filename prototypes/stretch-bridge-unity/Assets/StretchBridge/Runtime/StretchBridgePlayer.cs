using System.Collections;
using UnityEngine;

// Stretch Bridge 3D: the web Stretch Bridge (src/components/games/StretchBridge.tsx, src/lib/games/stretch-bridge.ts)
// rebuilt in Unity on the web's own 360 × 560 px field (OiyoField). Hold to grow the breadstick, let go to tip it onto
// the next biscuit tower. The rules run on the web's own fixed 1/120 s ticks, in doubles like the web's numbers, over
// the web's 30 stages (StretchBridgeStages.cs).
public class StretchBridgePlayer : MonoBehaviour
{
    const string Slug = "stretch-bridge";
    const int StageCount = 30, Hearts = 3, Fall = 36, Walk = 60;
    const double DT = 1.0 / 120.0, Perfect = 4, Edge = 90;
    const float Ground = 400f, HomeW = 60f;
    static Color C(string hex) { ColorUtility.TryParseHtmlString(hex, out Color c); return c; }

    string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    string F(string en, params object[] a) => string.Format(U(en), a);

    public enum GameState { Menu, Ready, Playing, Paused, Victory, GameOver }
    GameState state = GameState.Menu;

    // ---------------- Rules (a straight port of stretch-bridge.ts) ----------------
    enum Phase { Ready, Grow, Fall, Walk, Tumble, Done }
    StretchBridgeStages.Level st;
    int stageIdx, starsWon, gaps, gap, tick, readyTick, hearts, falls, perfects;
    Phase phase;
    double stick;
    bool won, over;
    string last = "";

    double Dist(int g) => st.gaps[g * 4];
    double Width(int g) => st.gaps[g * 4 + 1];
    double Sway(int g) => st.gaps[g * 4 + 2];
    double Speed(int g) => st.gaps[g * 4 + 3];
    double TowerLeft(int g, int t) => Dist(g) + (Sway(g) != 0 ? System.Math.Sin(t * Speed(g)) * Sway(g) : 0);

    void Press(bool down)
    {
        if (over) return;
        if (down && phase == Phase.Ready) { phase = Phase.Grow; tick = 0; }
        else if (!down && phase == Phase.Grow) { phase = Phase.Fall; tick = 0; }
    }

    void Step()
    {
        if (over) return;
        tick++;
        if (phase == Phase.Ready || phase == Phase.Grow || phase == Phase.Fall) readyTick++;
        if (phase == Phase.Grow) stick = System.Math.Min(400, stick + st.grow);
        else if (phase == Phase.Fall && tick >= Fall)
        {
            double left = TowerLeft(gap, readyTick), tip = stick, w = Width(gap);
            if (tip < left) last = "short";
            else if (tip > left + w) last = "long";
            else last = System.Math.Abs(tip - (left + w / 2)) <= Perfect ? "perfect" : "good";
            if (last == "perfect") perfects++;
            phase = last == "short" || last == "long" ? Phase.Tumble : Phase.Walk;
            tick = 0;
        }
        else if (phase == Phase.Walk && tick >= Walk)
        {
            gap++;
            if (gap >= gaps) { won = true; over = true; phase = Phase.Done; return; }
            phase = Phase.Ready; tick = 0; readyTick = 0; stick = 0;
        }
        else if (phase == Phase.Tumble && tick >= Walk)
        {
            hearts--; falls++;
            if (hearts <= 0) { over = true; phase = Phase.Done; return; }
            phase = Phase.Ready; tick = 0; readyTick = 0; stick = 0;
        }
    }

    int StarsFor() => !won ? 0 : falls == 0 ? 3 : falls == 1 ? 2 : 1;

    // ---------------- Scene ----------------
    OiyoField field;
    Camera cam;
    Transform root, home, next, strip, stickPivot, stickBar, hamster;
    Material biscuitTop, biscuitSide;
    Bursts burst;
    Synth synth;
    bool showStages;
    int downId = -1;
    double acc;

    void Awake()
    {
        Application.targetFrameRate = 60;
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        field = new OiyoField(360f, 560f, C("#ffd8a8"));
        cam = field.Cam;
        OiyoField.Lights(new Color(0.82f, 0.76f, 0.72f), 0.75f, 40f, -25f);
        burst = new Bursts(transform, 0.5f);
        synth = new Synth(gameObject);
        biscuitTop = OiyoArcade.Lit(C("#e8b36a"), 0.3f);
        biscuitSide = OiyoArcade.Lit(C("#c98b3e"), 0.2f);
        stageIdx = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        if (OiyoField.TestStage(StageCount) >= 0) stageIdx = OiyoField.TestStage(StageCount);
        LoadStage(stageIdx, false);
    }

    void LoadStage(int idx, bool ready = true)
    {
        stageIdx = Mathf.Clamp(idx, 0, StageCount - 1);
        StopAllCoroutines();
        st = StretchBridgeStages.All[stageIdx];
        gaps = st.gaps.Length / 4;
        gap = 0; tick = 0; readyTick = 0; hearts = Hearts; falls = 0; perfects = 0; phase = Phase.Ready;
        stick = 0; won = false; over = false; last = ""; starsWon = 0; acc = 0; downId = -1; actAt = 0; actKey = -1;
        if (root != null) Destroy(root.gameObject);
        root = new GameObject("Bridge").transform;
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

    Transform Tower(string name)
    {
        var t = new GameObject(name).transform;
        t.SetParent(root, false);
        Box("Body", biscuitSide, 0f, Ground + 100f, 1f, 200f, 0f, 1.2f, t);
        for (int k = 0; k < 7; k++) Box("Layer", biscuitTop, 0f, Ground + 9f + k * 26f, 1.02f, 18f, -0.01f, 1.22f, t);
        return t;
    }

    void BuildScene()
    {
        Box("Sky", OiyoArcade.Glow(C("#ffd8a8")), 180f, 280f, 1200f, 1600f, 1.5f, 0.2f);
        var cloud = OiyoArcade.Glow(C("#fff4e6"));
        Box("Cloud", cloud, 95f, 117f, 70f, 14f, 1.2f, 0.02f);
        Box("Cloud", cloud, 275f, 87f, 70f, 14f, 1.2f, 0.02f);
        Box("Cloud", cloud, 335f, 177f, 70f, 14f, 1.2f, 0.02f);
        home = Tower("Home");
        next = Tower("Next");
        strip = Box("Perfect", OiyoArcade.Glow(C("#e03131")), 0f, Ground - 0.5f, Mathf.Max(2f, (float)Perfect * 2f), 5f, -0.62f, 0.04f);
        stickPivot = new GameObject("StickPivot").transform;
        stickPivot.SetParent(root, false);
        stickPivot.position = field.W((float)Edge, Ground, -0.3f);
        stickBar = OiyoArcade.Prim(PrimitiveType.Cube, "Stick", OiyoArcade.Lit(C("#d9a35a"), 0.4f), stickPivot).transform;
        hamster = OiyoField.Quad("Hamster", OiyoField.Sprite("SB/hamster"), root, 30f, 26f);
    }

    void SetTower(Transform t, float left, float w)
    {
        foreach (Transform c in t)
        {
            c.localScale = new Vector3(OiyoField.U(w), c.localScale.y, c.localScale.z);
            var p = c.position;
            c.position = new Vector3(field.W(left + w / 2f, 0f).x, p.y, p.z);
        }
    }

    // ---------------- Loop ----------------
    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("stretch-bridge", state, starsWon);
        TestTick();
        ReadInput();
        if (state == GameState.Playing && !over)
        {
            acc += Mathf.Min(Time.deltaTime, 0.05f);
            while (acc >= DT && !over)
            {
                // the play check holds the run at each planned press and let-go until the bot has made it
                if (testLog && Due()) { acc = System.Math.Min(acc, DT); break; }
                acc -= DT;
                Phase p0 = phase;
                Step();
                if (testLog) AdvanceActs();
                if (p0 == Phase.Fall && phase != Phase.Fall)
                {
                    if (phase == Phase.Tumble) synth.Tone(196f, 0.25f, Wave.Square, 0.1f, 110f);
                    else
                    {
                        synth.Tone(last == "perfect" ? 1047f : 784f, 0.1f, Wave.Triangle, 0.14f);
                        if (last == "perfect") burst.Emit(field.W((float)(Edge + stick), Ground - 6f, -0.8f), C("#ffd43b"), 14, 2.5f, 0.06f, 0.5f);
                    }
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
                    if (state == GameState.Playing && (Input.GetKeyDown(KeyCode.Escape) || Input.GetKeyDown(KeyCode.P))) { state = GameState.Paused; return; }
                    foreach (var b in OiyoArcade.Began())
                    {
                        if (state == GameState.Ready) { state = GameState.Playing; continue; }
                        if (OiyoArcade.OverUi(b.pos)) continue;
                        downId = b.id;
                        bool was = phase == Phase.Ready;
                        Press(true);
                        if (was && phase == Phase.Grow) synth.Tone(440f, 0.05f, Wave.Triangle, 0.05f);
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
            OiyoArcade.Record(Slug, stageIdx, starsWon, (Hearts - falls) * 100 + perfects * 10, StageCount);
            burst.Emit(field.W(180f, 280f, -1f), C("#ffd43b"), 40, 4f, 0.1f, 1f);
            StartCoroutine(Arp(new[] { 523f, 659f, 784f, 1047f }, 0.1f));
        }
    }

    IEnumerator Arp(float[] fs, float gap2)
    {
        foreach (var f in fs) { synth.Tone(f, 0.18f, Wave.Triangle, 0.22f, 0f, 6f); yield return new WaitForSeconds(gap2); }
    }

    void Animate()
    {
        if (root == null) return;
        field.Fit(56f, 120f, 0f, 60f, 520f);
        int g = Mathf.Min(gap, gaps - 1);
        SetTower(home, (float)Edge - HomeW, HomeW);
        next.gameObject.SetActive(!won);
        strip.gameObject.SetActive(!won);
        if (!won)
        {
            float left = (float)(Edge + TowerLeft(g, readyTick)), w = (float)Width(g);
            SetTower(next, left, w);
            strip.position = field.W(left + w / 2f, Ground - 0.5f, -0.62f);
        }
        float ang = 0f;
        if (phase == Phase.Fall) ang = Mathf.Min(1f, tick / (float)Fall) * 90f;
        else if (phase == Phase.Walk || phase == Phase.Tumble) ang = 90f;
        if (phase == Phase.Tumble) ang = 90f + Mathf.Min(1f, tick / 20f) * 90f;
        bool showStick = stick > 0 && phase != Phase.Ready && phase != Phase.Done;
        stickBar.gameObject.SetActive(showStick);
        if (showStick)
        {
            float len = (float)stick;
            stickBar.localScale = new Vector3(OiyoField.U(6f), OiyoField.U(len), 0.12f);
            stickBar.localPosition = new Vector3(0f, OiyoField.U(len / 2f), 0f);
            stickPivot.localRotation = Quaternion.Euler(0f, 0f, -ang);
        }
        float hx = (float)Edge - 14f, hy = Ground - 12f;
        if (phase == Phase.Walk) hx = (float)Edge - 14f + Mathf.Min(1f, tick / (Walk * 0.8f)) * (float)stick;
        if (phase == Phase.Tumble)
        {
            float k = Mathf.Min(1f, tick / (float)Walk);
            hx = (float)Edge - 14f + Mathf.Min(1f, k * 3f) * (float)stick;
            hy = Ground - 12f + Mathf.Max(0f, k * 3f - 1f) * 120f;
        }
        hamster.position = field.W(hx, hy, -0.7f);
    }

    // ?oiyotest=1 prints the state to the browser console every frame for the automated play check. When the gap's own
    // plan says to press (or let go), "next" says "down" (or "up") and the run waits for the bot.
    bool testLog; int actAt, actKey;
    bool PlanDown(int a) => a == 0;
    int PlanTick(int a) => st.plan[gap * 2 + a];
    void SyncActs() { int key = gap * 10 + falls; if (key != actKey) { actKey = key; actAt = 0; } }
    bool Due()
    {
        if (falls > 0 || (phase != Phase.Ready && phase != Phase.Grow)) return false;
        SyncActs();
        bool holding = phase == Phase.Grow;
        return actAt < 2 && readyTick >= PlanTick(actAt) && holding != PlanDown(actAt);
    }
    void AdvanceActs()
    {
        if (phase != Phase.Ready && phase != Phase.Grow && phase != Phase.Fall) return;
        SyncActs();
        bool holding = phase == Phase.Grow;
        while (actAt < 2 && readyTick >= PlanTick(actAt) && (actAt == 0 ? phase != Phase.Ready : phase != Phase.Grow)) actAt++;
    }

    void TestTick()
    {
        if (!testLog) return;
        if (state == GameState.Playing && !over) AdvanceActs();
        string nx = "null";
        if (state == GameState.Playing && !over && Due()) nx = PlanDown(actAt) ? "\"down\"" : "\"up\"";
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{stageIdx + 1},\"gap\":{gap},\"t\":{readyTick},\"falls\":{falls},\"perfects\":{perfects},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.94f, 0.55f, 0f, 0.97f);
    static readonly Color Dark = new Color(0.3f, 0.15f, 0.05f, 0.9f);

    string StageTitle(int i) => F("Stage {0}", i + 1) + " · " + F("{0} bridges", StretchBridgeStages.All[i].gaps.Length / 4);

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
            int m = OiyoScreens.Menu(gw, gh, Dark, Accent, new Color(1f, 0.95f, 0.88f), U("Stretch Bridge"),
                U("Hold and the breadstick grows; let go and it tips over. Land its tip on the next tower so the hamster can cross."),
                StageTitle(stageIdx), F("Play stage {0}", stageIdx + 1), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) LoadStage(stageIdx); else if (m == 2) showStages = true;
            return;
        }
        var bar = new Rect(8f, 8f, gw - 16f, 44f);
        OiyoArcade.Panel(bar, Dark);
        string hs = new string('♥', Mathf.Max(0, hearts)) + new string('♡', Mathf.Max(0, Hearts - hearts));
        OiyoArcade.Text(new Rect(20f, 18f, gw - 90f, 22f), "<b>" + F("Stage {0}", stageIdx + 1) + "</b>  " + F("Bridge {0}/{1}", Mathf.Min(gap + 1, gaps), gaps) + "  <color=#ff8787>" + hs + "</color>", 15, new Color(1f, 0.95f, 0.88f));
        if (OiyoArcade.Button(new Rect(gw - 56f, 12f, 40f, 36f), "<b>II</b>", OiyoScreens.Slate, 16))
        {
            if (state == GameState.Playing) { Press(false); state = GameState.Paused; }
            else if (state == GameState.Ready) state = GameState.Menu;
        }
        if (state == GameState.Playing && (phase == Phase.Walk || phase == Phase.Tumble) && last != "good")
        {
            string note = last == "short" ? U("Too short!") : last == "long" ? U("Too long!") : U("Perfect!");
            OiyoArcade.Shadowed(new Rect(0f, 64f, gw, 30f), note, 20, last == "perfect" ? new Color(1f, 0.85f, 0.3f) : new Color(1f, 0.55f, 0.45f), TextAnchor.MiddleCenter);
        }
        if (state == GameState.Ready)
            OiyoScreens.Hint(gw, gh, Dark, U("Tap to start"), U("Hold and the stick grows!"), 110f, 100f);
        if (state == GameState.Paused)
        {
            int p = OiyoScreens.Pause(gw, gh, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) state = GameState.Playing; else if (p == 2) LoadStage(stageIdx); else if (p == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
        if (state == GameState.Victory || state == GameState.GameOver)
        {
            bool v = state == GameState.Victory;
            string detail = v ? $"<size=30>{OiyoArcade.StarString(starsWon)}</size>" : "";
            string body = v ? $"<size=14>{F("{0} falls", falls)}</size>" : $"<size=14>{U("Out of hearts")}</size>";
            int r = OiyoScreens.Result(gw, gh, Dark, Accent, v, ResultLive, v ? U("The hamster crossed every tower!") : U("Out of hearts"), detail, body,
                v && stageIdx < StageCount - 1 ? U("Next stage") : null, v && stageIdx == StageCount - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(stageIdx + 1); else if (r == 2) LoadStage(stageIdx); else if (r == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
    }
}
