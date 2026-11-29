using System.Collections;
using System.Collections.Generic;
using UnityEngine;

// Lawn Glide 3D: the web Lawn Glide (src/components/games/LawnGlide.tsx, src/lib/games/lawn-glide.ts) rebuilt in
// Unity on the web's own 360 × 560 px field (OiyoField). Swipe and the robot mower glides until a hedge or a flower
// bed stops it, mowing every square it crosses; mow the whole lawn before the battery runs out. The 30 lawns are the
// web's own (LawnGlideStages.cs).
public class LawnGlidePlayer : MonoBehaviour
{
    const string Slug = "lawn-glide";
    const int StageCount = 30;
    const float Top = 70f, Area = 440f, Speed = 18f;
    static readonly int[] DX = { 0, 1, 0, -1 }, DY = { -1, 0, 1, 0 };
    static Color C(string hex) { ColorUtility.TryParseHtmlString(hex, out Color c); return c; }

    string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    string F(string en, params object[] a) => string.Format(U(en), a);

    public enum GameState { Menu, Ready, Playing, Paused, Victory, GameOver }
    GameState state = GameState.Menu;

    // ---------------- Rules (a straight port of lawn-glide.ts) ----------------
    LawnGlideStages.Level st;
    int stageIdx, starsWon, w, h, at, left, moves, battery;
    bool[] mowed;
    bool won, over;

    List<int> GlidePath(int from, int d)
    {
        var o = new List<int>();
        int x = from % w, y = from / w;
        for (;;)
        {
            int nx = x + DX[d], ny = y + DY[d];
            if (nx < 0 || ny < 0 || nx >= w || ny >= h || st.walls[ny * w + nx] == 1) break;
            x = nx; y = ny;
            o.Add(y * w + x);
        }
        return o;
    }

    // returns the squares newly mowed, or −1 when the mower can't move that way (not a glide)
    int Glide(int d, out List<int> path)
    {
        path = GlidePath(at, d);
        if (over || path.Count == 0) return -1;
        int fresh = 0;
        foreach (int i in path) if (!mowed[i]) { mowed[i] = true; fresh++; }
        left -= fresh;
        at = path[path.Count - 1];
        moves++;
        if (left == 0) { won = true; over = true; }
        else if (moves >= battery) over = true;
        return fresh;
    }

    int StarsFor()
    {
        if (!won) return 0;
        if (moves <= st.par + 2) return 3;
        if (moves <= st.par + 5) return 2;
        return 1;
    }

    // ---------------- Scene ----------------
    OiyoField field;
    Camera cam;
    Transform root, mower;
    Renderer[] tile;
    Material tallA, tallB, cutA, cutB;
    Bursts burst;
    Synth synth;
    bool showStages;
    float cell, ox, oy;
    // the mower as drawn: it slides along its last glide's squares, mowing them as it passes
    List<int> drawPath = new List<int>();
    int drawFrom;
    float drawT;
    int swipeId = -1;
    Vector2 swipeFrom;

    Vector2 Centre(int i) => new Vector2(ox + (i % w + 0.5f) * cell, oy + (i / w + 0.5f) * cell);

    void Awake()
    {
        Application.targetFrameRate = 60;
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        field = new OiyoField(360f, 560f, C("#2b8a3e"));
        cam = field.Cam;
        OiyoField.Lights(new Color(0.75f, 0.78f, 0.74f), 0.75f, 50f, -25f);
        burst = new Bursts(transform, 0.5f);
        synth = new Synth(gameObject);
        tallA = OiyoArcade.Glow(C("#69db7c"));
        tallB = OiyoArcade.Glow(C("#51cf66"));
        cutA = OiyoArcade.Glow(C("#b2f2bb"));
        cutB = OiyoArcade.Glow(C("#d3f9d8"));
        stageIdx = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        if (OiyoField.TestStage(StageCount) >= 0) stageIdx = OiyoField.TestStage(StageCount);
        LoadStage(stageIdx, false);
    }

    void LoadStage(int idx, bool ready = true)
    {
        stageIdx = Mathf.Clamp(idx, 0, StageCount - 1);
        StopAllCoroutines();
        st = LawnGlideStages.All[stageIdx];
        w = st.w; h = st.h;
        mowed = new bool[w * h];
        left = 0;
        for (int i = 0; i < w * h; i++) { mowed[i] = st.walls[i] == 1; if (!mowed[i]) left++; }
        mowed[st.start] = true; left--;
        at = st.start; moves = 0; won = false; over = false; starsWon = 0;
        battery = st.par + Mathf.CeilToInt(st.par / 2f) + 3;
        drawPath = new List<int>(); drawFrom = at; drawT = 0f; swipeId = -1;
        cell = Mathf.Floor(Mathf.Min(340f / w, Area / h));
        ox = Mathf.Round((360f - w * cell) / 2f);
        oy = Mathf.Round(Top + (Area - h * cell) / 2f);
        if (root != null) Destroy(root.gameObject);
        root = new GameObject("Lawn").transform;
        showStages = false;
        BuildScene();
        state = ready ? GameState.Ready : GameState.Menu;
        Animate();
    }

    Transform Box(string name, Material m, float x, float y, float bw, float bh, float z, float d)
    {
        var o = OiyoArcade.Prim(PrimitiveType.Cube, name, m, root).transform;
        o.localScale = new Vector3(OiyoField.U(bw), OiyoField.U(bh), d);
        o.position = field.W(x, y, z);
        return o;
    }

    void BuildScene()
    {
        Box("Back", OiyoArcade.Glow(C("#2b8a3e")), 180f, 280f, 1200f, 1600f, 0.8f, 0.2f);
        var hedge = OiyoArcade.Lit(C("#2f9e44"), 0.2f);
        var hedgeTop = OiyoArcade.Lit(C("#37b24d"), 0.2f);
        var soil = OiyoArcade.Lit(C("#8d5a3b"), 0.1f);
        var bloom = new[] { OiyoArcade.Lit(C("#f783ac"), 0.3f), OiyoArcade.Lit(C("#ffd43b"), 0.3f), OiyoArcade.Lit(C("#ffffff"), 0.3f) };
        tile = new Renderer[w * h];
        for (int i = 0; i < w * h; i++)
        {
            var c = Centre(i);
            if (st.walls[i] == 1)
            {
                if (i * 7 % 5 == 0)
                {
                    // a flower bed: a soil box with a few blooms on top
                    Box("Bed", soil, c.x, c.y, cell - 2f, cell - 2f, -0.1f, OiyoField.U(cell * 0.4f));
                    for (int k = 0; k < 3; k++)
                    {
                        var b = OiyoArcade.Prim(PrimitiveType.Sphere, "Bloom", bloom[(i + k) % 3], root).transform;
                        b.localScale = Vector3.one * OiyoField.U(cell * 0.24f);
                        b.position = field.W(c.x + (k - 1) * cell * 0.26f, c.y + ((k % 2) - 0.5f) * cell * 0.2f, -OiyoField.U(cell * 0.3f));
                    }
                }
                else
                {
                    Box("Hedge", hedge, c.x, c.y, cell - 2f, cell - 2f, -OiyoField.U(cell * 0.3f), OiyoField.U(cell * 0.8f));
                    Box("HedgeTop", hedgeTop, c.x, c.y, cell * 0.7f, cell * 0.7f, -OiyoField.U(cell * 0.72f), OiyoField.U(cell * 0.2f));
                }
                continue;
            }
            tile[i] = Box("Grass", tallA, c.x, c.y, cell, cell, 0.3f, 0.06f).GetComponent<Renderer>();
        }
        mower = OiyoField.Quad("Mower", OiyoField.Sprite("LG/mower"), root, cell * 0.95f, cell * 0.95f);
    }

    // ---------------- Loop ----------------
    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("lawn-glide", state, starsWon);
        TestTick();
        ReadInput();
        drawT = Mathf.Min(drawPath.Count, drawT + Time.deltaTime * Speed);
        Animate();
    }

    void Go(int d)
    {
        if (state != GameState.Playing || over) return;
        int from = at;
        int fresh = Glide(d, out List<int> path);
        if (fresh < 0) { synth.Tone(150f, 0.06f, Wave.Square, 0.05f); return; }
        drawPath = path; drawFrom = from; drawT = 0f;
        synth.Tone(fresh > 0 ? 330f : 220f, 0.08f, Wave.Triangle, 0.08f, fresh > 0 ? 520f : 0f);
        if (over) End();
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
                    // a swipe: where the finger went down, and where it lifted
                    foreach (var b in OiyoArcade.Began())
                    {
                        if (state == GameState.Ready) { state = GameState.Playing; continue; }
                        if (OiyoArcade.OverUi(b.pos) || !field.ToField(b.pos, out Vector2 f)) continue;
                        swipeId = b.id; swipeFrom = f;
                    }
                    foreach (var e in OiyoArcade.Ended())
                    {
                        if (e.id != swipeId) continue;
                        swipeId = -1;
                        if (!field.ToField(e.pos, out Vector2 f)) continue;
                        var dv = f - swipeFrom;
                        if (dv.magnitude < 18f) continue;
                        Go(Mathf.Abs(dv.x) > Mathf.Abs(dv.y) ? (dv.x > 0 ? 1 : 3) : (dv.y > 0 ? 2 : 0));
                    }
                    int key = Input.GetKeyDown(KeyCode.UpArrow) ? 0 : Input.GetKeyDown(KeyCode.RightArrow) ? 1 : Input.GetKeyDown(KeyCode.DownArrow) ? 2 : Input.GetKeyDown(KeyCode.LeftArrow) ? 3 : -1;
                    if (key >= 0)
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        Go(key);
                    }
                    if ((confirm || Input.GetKeyDown(KeyCode.Space)) && state == GameState.Ready) state = GameState.Playing;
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
            OiyoArcade.Record(Slug, stageIdx, starsWon, Mathf.Max(0, (battery - moves) * 10), StageCount);
            burst.Emit(field.W(180f, 280f, -1f), C("#ffd43b"), 40, 4f, 0.1f, 1f);
            StartCoroutine(Arp(new[] { 523f, 659f, 784f, 1047f }, 0.1f));
        }
        else synth.Tone(196f, 0.3f, Wave.Square, 0.1f, 110f);
    }

    IEnumerator Arp(float[] fs, float gap)
    {
        foreach (var f in fs) { synth.Tone(f, 0.18f, Wave.Triangle, 0.22f, 0f, 6f); yield return new WaitForSeconds(gap); }
    }

    void Animate()
    {
        if (root == null) return;
        field.Fit(56f, 120f, 0f, oy - 16f, oy + h * cell + 16f);
        // the squares the drawn mower hasn't reached yet still look tall
        int k = Mathf.FloorToInt(drawT);
        var ahead = new HashSet<int>();
        for (int j = k; j < drawPath.Count; j++) ahead.Add(drawPath[j]);
        for (int i = 0; i < w * h; i++)
        {
            if (tile[i] == null) continue;
            bool cut = mowed[i] && !ahead.Contains(i);
            tile[i].sharedMaterial = cut ? (i / w % 2 == 1 ? cutA : cutB) : ((i + i / w) % 2 == 1 ? tallA : tallB);
        }
        int a = k == 0 ? drawFrom : drawPath[k - 1];
        int b = k < drawPath.Count ? drawPath[k] : a;
        float f = drawT - k;
        var pa = Centre(a);
        var pb = Centre(b);
        var p = Vector2.Lerp(pa, pb, f);
        mower.position = field.W(p.x, p.y, -0.5f);
    }

    // ?oiyotest=1 prints the state to the browser console every frame for the automated play check: the screen points
    // of a swipe for the lawn's next planned glide, from the mower outward.
    bool testLog;
    void TestTick()
    {
        if (!testLog) return;
        string nx = "null";
        if (state == GameState.Playing && !over && moves < st.plan.Length && drawT >= drawPath.Count)
        {
            int d = st.plan[moves];
            var c = Centre(at);
            var s0 = cam.WorldToScreenPoint(field.W(c.x, c.y, 0f));
            var s1 = cam.WorldToScreenPoint(field.W(c.x + DX[d] * 60f, c.y + DY[d] * 60f, 0f));
            nx = $"[{s0.x:F1},{Screen.height - s0.y:F1},{s1.x:F1},{Screen.height - s1.y:F1}]";
        }
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{stageIdx + 1},\"moves\":{moves},\"left\":{left},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.32f, 0.81f, 0.4f, 0.97f);
    static readonly Color Dark = new Color(0.06f, 0.2f, 0.1f, 0.9f);

    string StageTitle(int i) => F("Stage {0}", i + 1) + " · " + F("{0} × {1} lawn", LawnGlideStages.All[i].w, LawnGlideStages.All[i].h);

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
            int m = OiyoScreens.Menu(gw, gh, Dark, Accent, new Color(0.9f, 1f, 0.92f), U("Lawn Glide"),
                U("Swipe and the mower glides until a hedge stops it, mowing every square it crosses. Mow the whole lawn before the battery runs out."),
                StageTitle(stageIdx), F("Play stage {0}", stageIdx + 1), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) LoadStage(stageIdx); else if (m == 2) showStages = true;
            return;
        }
        var bar = new Rect(8f, 8f, gw - 16f, 44f);
        OiyoArcade.Panel(bar, Dark);
        OiyoArcade.Text(new Rect(20f, 18f, gw - 90f, 22f), "<b>" + F("Stage {0}", stageIdx + 1) + "</b>  " + F("Glides {0} · par {1}", moves, st.par) + "  " + F("Battery {0}", battery - moves), 15, new Color(0.9f, 1f, 0.92f));
        if (OiyoArcade.Button(new Rect(gw - 56f, 12f, 40f, 36f), "<b>II</b>", OiyoScreens.Slate, 16))
        {
            if (state == GameState.Playing) state = GameState.Paused;
            else if (state == GameState.Ready) state = GameState.Menu;
        }
        if (state == GameState.Ready)
            OiyoScreens.Hint(gw, gh, Dark, U("Tap to start"), U("Swipe to send the mower off!"), 110f, 100f);
        if (state == GameState.Paused)
        {
            int p = OiyoScreens.Pause(gw, gh, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) state = GameState.Playing; else if (p == 2) LoadStage(stageIdx); else if (p == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
        if (state == GameState.Victory || state == GameState.GameOver)
        {
            bool v = state == GameState.Victory;
            string detail = v ? $"<size=30>{OiyoArcade.StarString(starsWon)}</size>" : "";
            string body = v ? $"<size=14>{F("Mowed it all in {0} glides", moves)}</size>" : $"<size=14>{U("The battery ran out")}</size>";
            int r = OiyoScreens.Result(gw, gh, Dark, Accent, v, ResultLive, v ? U("The whole lawn is mowed!") : U("The battery ran out"), detail, body,
                v && stageIdx < StageCount - 1 ? U("Next stage") : null, v && stageIdx == StageCount - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(stageIdx + 1); else if (r == 2) LoadStage(stageIdx); else if (r == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
    }
}
