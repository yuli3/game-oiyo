using System.Collections;
using System.Collections.Generic;
using UnityEngine;

// Candy Mobile 3D: the web Candy Mobile (src/components/games/CandyMobile.tsx, src/lib/games/candy-mobile.ts) rebuilt
// in Unity on the web's own 360 × 560 px field (OiyoField). Pick a candy from the tray and hang it on a hook; every
// stick must hang level (weight × distance the same on both sides, a hanging stick counting as all below it). The
// 30 mobiles are the web's own (CandyMobileStages.cs).
public class CandyMobilePlayer : MonoBehaviour
{
    const string Slug = "candy-mobile";
    const int StageCount = 30;
    const float MainY = 140f, SubDrop = 130f, CandyDrop = 46f, TrayY = 500f;
    static Color C(string hex) { ColorUtility.TryParseHtmlString(hex, out Color c); return c; }

    string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    string F(string en, params object[] a) => string.Format(U(en), a);

    public enum GameState { Menu, Ready, Playing, Paused, Victory, GameOver }
    GameState state = GameState.Menu;

    // ---------------- Rules (a straight port of candy-mobile.ts) ----------------
    CandyMobileStages.Level st;
    int stageIdx, starsWon, sticks, held = -1, moves;
    int[] hookStick, hookD, hookChild, on, from;
    bool[] used, isFixed;
    bool won;

    int WeightBelow(int k)
    {
        int w = 0;
        for (int i = 0; i < hookStick.Length; i++) if (hookStick[i] == k) w += hookChild[i] >= 0 ? WeightBelow(hookChild[i]) : on[i];
        return w;
    }

    int Torque(int k)
    {
        int t = 0;
        for (int i = 0; i < hookStick.Length; i++) if (hookStick[i] == k) t += hookD[i] * (hookChild[i] >= 0 ? WeightBelow(hookChild[i]) : on[i]);
        return t;
    }

    void Check()
    {
        won = true;
        foreach (bool u in used) if (!u) won = false;
        for (int k = 0; k < sticks; k++) if (Torque(k) != 0) won = false;
    }

    bool Pick(int slot)
    {
        if (won || slot < 0 || slot >= used.Length || used[slot]) return false;
        held = held == slot ? -1 : slot;
        return true;
    }

    bool Hang(int h)
    {
        if (won || h < 0 || h >= on.Length || hookChild[h] >= 0 || isFixed[h]) return false;
        if (on[h] > 0 && held < 0)
        {
            used[from[h]] = false; on[h] = 0; from[h] = -1; moves++;
            Check();
            return true;
        }
        if (held < 0) return false;
        if (on[h] > 0) used[from[h]] = false;
        on[h] = st.tray[held]; from[h] = held; used[held] = true; held = -1; moves++;
        Check();
        return true;
    }

    int StarsFor()
    {
        if (!won) return 0;
        int n = st.tray.Length;
        if (moves <= n + 2) return 3;
        if (moves <= n + 5) return 2;
        return 1;
    }

    // ---------------- Scene ----------------
    OiyoField field;
    Camera cam;
    Transform root, cursorObj, heldMark;
    Transform[] stickBar, hookDot, hookString, hookCandy, slotCandy, subString;
    float[] tilt;
    Vector2[] pivot, hookAt, slotAt;
    float[] unit;
    Material[] candyMat;
    Bursts burst;
    Synth synth;
    bool showStages, keyed;
    int curI;

    void Awake()
    {
        Application.targetFrameRate = 60;
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        field = new OiyoField(360f, 560f, C("#e7f5ff"));
        cam = field.Cam;
        OiyoField.Lights(new Color(0.8f, 0.8f, 0.82f), 0.7f, 45f, -25f);
        burst = new Bursts(transform, 0.5f);
        synth = new Synth(gameObject);
        candyMat = new Material[6];
        for (int w = 1; w <= 5; w++) candyMat[w] = OiyoField.Sprite("CM/candy" + w);
        stageIdx = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        if (OiyoField.TestStage(StageCount) >= 0) stageIdx = OiyoField.TestStage(StageCount);
        LoadStage(stageIdx, false);
    }

    void LoadStage(int idx, bool ready = true)
    {
        stageIdx = Mathf.Clamp(idx, 0, StageCount - 1);
        StopAllCoroutines();
        st = CandyMobileStages.All[stageIdx];
        sticks = st.stickLen.Length;
        int n = 0;
        foreach (int l in st.stickLen) n += l;
        hookStick = new int[n]; hookD = new int[n]; hookChild = new int[n];
        int at = 0;
        for (int k = 0; k < sticks; k++)
            for (int j = 0; j < st.stickLen[k]; j++, at++)
            {
                hookStick[at] = k; hookD[at] = st.hooks[at];
                hookChild[at] = -1;
                for (int c = 0; c < sticks; c++) if (st.parent[c] == k && st.at[c] == st.hooks[at]) hookChild[at] = c;
            }
        on = new int[n]; from = new int[n]; isFixed = new bool[n];
        for (int i = 0; i < n; i++) from[i] = -1;
        for (int f = 0; f < st.fixedHooks.Length; f += 2) { on[st.fixedHooks[f]] = st.fixedHooks[f + 1]; isFixed[st.fixedHooks[f]] = true; }
        used = new bool[st.tray.Length];
        held = -1; moves = 0; won = false; starsWon = 0; keyed = false; curI = 0;
        tilt = new float[sticks];
        pivot = new Vector2[sticks]; hookAt = new Vector2[n]; slotAt = new Vector2[st.tray.Length];
        int reach = 0;
        for (int j = 0; j < st.stickLen[0]; j++) reach = Mathf.Max(reach, Mathf.Abs(st.hooks[j]));
        unit = new float[sticks];
        for (int k = 0; k < sticks; k++) unit[k] = k == 0 ? Mathf.Min(40f, 150f / reach) : 24f;
        float gap = Mathf.Min(40f, 340f / Mathf.Max(1, st.tray.Length));
        for (int i = 0; i < st.tray.Length; i++) slotAt[i] = new Vector2(180f + (i - (st.tray.Length - 1) / 2f) * gap, TrayY);
        Layout();
        if (root != null) Destroy(root.gameObject);
        root = new GameObject("Mobile").transform;
        showStages = false;
        BuildScene();
        state = ready ? GameState.Ready : GameState.Menu;
        Animate();
    }

    void Place(int k, float px, float py)
    {
        pivot[k] = new Vector2(px, py);
        for (int i = 0; i < hookStick.Length; i++)
        {
            if (hookStick[i] != k) continue;
            float dx = hookD[i] * unit[k];
            hookAt[i] = new Vector2(px + Mathf.Cos(tilt[k]) * dx, py + Mathf.Sin(tilt[k]) * dx);
            if (hookChild[i] >= 0) Place(hookChild[i], hookAt[i].x, hookAt[i].y + SubDrop);
        }
    }
    void Layout() => Place(0, 180f, MainY);

    Transform Box(string name, Material m, float x, float y, float bw, float bh, float z, float d)
    {
        var o = OiyoArcade.Prim(PrimitiveType.Cube, name, m, root).transform;
        o.localScale = new Vector3(OiyoField.U(bw), OiyoField.U(bh), d);
        o.position = field.W(x, y, z);
        return o;
    }

    void BuildScene()
    {
        Box("Wall", OiyoArcade.Glow(C("#e7f5ff")), 180f, 240f, 1200f, 700f, 0.8f, 0.2f);
        var dot = OiyoArcade.Glow(C("#d0ebff"));
        for (int y = 0; y < 17; y++) for (int x = -6; x < 20; x++) if ((x + y) % 2 == 0) Box("Dot", dot, x * 28f + 14f, y * 28f + 14f, 8f, 8f, 0.7f, 0.02f);
        Box("Cot", OiyoArcade.Lit(C("#ffe8cc"), 0.2f), 180f, 511f, 1200f, 98f, 0f, 1.2f);
        Box("Rail", OiyoArcade.Lit(C("#e8b36a"), 0.3f), 180f, 466f, 1200f, 8f, -0.65f, 0.1f);
        var wood = OiyoArcade.Lit(C("#a0662a"), 0.3f);
        var thread = OiyoArcade.Glow(C("#868e96"));
        Box("Top", thread, 180f, 90f, 2f, 100f, 0f, 0.02f);
        OiyoField.Quad("Star", OiyoField.Sprite("CM/star"), root, 26f, 26f).position = field.W(180f, 36f, -0.2f);
        stickBar = new Transform[sticks];
        for (int k = 0; k < sticks; k++)
        {
            int r = 0;
            for (int i = 0; i < hookStick.Length; i++) if (hookStick[i] == k) r = Mathf.Max(r, Mathf.Abs(hookD[i]));
            stickBar[k] = Box("Stick", wood, 0f, 0f, r * unit[k] * 2f + 20f, 6f, 0f, 0.12f);
        }
        int n = hookStick.Length;
        hookDot = new Transform[n]; hookString = new Transform[n]; hookCandy = new Transform[n]; subString = new Transform[n];
        var dotM = OiyoArcade.Glow(C("#495057"));
        for (int i = 0; i < n; i++)
        {
            if (hookChild[i] >= 0) { subString[i] = Box("Thread", thread, 0f, 0f, 1.5f, SubDrop, 0f, 0.02f); continue; }
            hookDot[i] = Box("Hook", dotM, 0f, 0f, 7f, 7f, -0.1f, 0.05f);
            hookString[i] = Box("Thread", thread, 0f, 0f, 1.5f, CandyDrop - 14f, 0f, 0.02f);
            hookCandy[i] = OiyoField.Quad("Candy", candyMat[1], root, 30f, 16f);
        }
        slotCandy = new Transform[st.tray.Length];
        for (int i = 0; i < st.tray.Length; i++)
        {
            int w = st.tray[i];
            float s = 30f + w * 5f;
            slotCandy[i] = OiyoField.Quad("TrayCandy", candyMat[w], root, s, s * 0.55f);
        }
        heldMark = Box("Held", OiyoArcade.Glow(C("#ffd43b")), 0f, 0f, 34f, 34f, -0.05f, 0.02f);
        cursorObj = Box("Cursor", OiyoArcade.Glow(C("#1c7ed6")), 0f, 0f, 36f, 3f, -0.6f, 0.02f);
    }

    // ---------------- Loop ----------------
    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("candy-mobile", state, starsWon);
        TestTick();
        ReadInput();
        float dt = Mathf.Min(Time.deltaTime, 0.05f);
        for (int k = 0; k < sticks; k++)
        {
            float want = Mathf.Clamp(Torque(k) * 0.03f, -0.32f, 0.32f);
            tilt[k] += (want - tilt[k]) * Mathf.Min(1f, dt * 5f);
        }
        Layout();
        Animate();
    }

    // the nearest tray candy or hook (kind 0 / 1) within reach of a field point
    int Nearest(Vector2 f, out int kind)
    {
        int best = -1; kind = 0;
        float bd = 26f;
        for (int i = 0; i < slotAt.Length; i++)
        {
            float d = (slotAt[i] - f).magnitude;
            if (!used[i] && d < bd) { bd = d; best = i; kind = 0; }
        }
        for (int i = 0; i < hookAt.Length; i++)
        {
            if (hookChild[i] >= 0) continue;
            float d = Mathf.Min((hookAt[i] + new Vector2(0f, 4f) - f).magnitude, (hookAt[i] + new Vector2(0f, CandyDrop) - f).magnitude);
            if (d < bd) { bd = d; best = i; kind = 1; }
        }
        return best;
    }

    void TapSlot(int i) { if (Pick(i)) synth.Tone(523f, 0.04f, Wave.Triangle, 0.06f); }
    void TapHook(int i)
    {
        if (Hang(i)) { synth.Tone(660f, 0.06f, Wave.Triangle, 0.08f); if (won) End(); }
        else synth.Tone(150f, 0.06f, Wave.Square, 0.05f);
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
                        int i = Nearest(f, out int kind);
                        if (i < 0) continue;
                        if (kind == 0) TapSlot(i); else TapHook(i);
                    }
                    // keys walk over the tray candies, then the hooks
                    var targets = new List<int>();
                    for (int i = 0; i < st.tray.Length; i++) targets.Add(i);
                    for (int i = 0; i < hookStick.Length; i++) if (hookChild[i] < 0) targets.Add(st.tray.Length + i);
                    int step = Input.GetKeyDown(KeyCode.RightArrow) || Input.GetKeyDown(KeyCode.DownArrow) ? 1 : Input.GetKeyDown(KeyCode.LeftArrow) || Input.GetKeyDown(KeyCode.UpArrow) ? -1 : 0;
                    if (step != 0)
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        if (!keyed) keyed = true;
                        else { int at = Mathf.Max(0, targets.IndexOf(curI)); curI = targets[(at + step + targets.Count) % targets.Count]; }
                    }
                    if (Input.GetKeyDown(KeyCode.Space) || confirm)
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        else if (!keyed) keyed = true;
                        else if (curI < st.tray.Length) TapSlot(curI);
                        else TapHook(curI - st.tray.Length);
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
        OiyoArcade.Record(Slug, stageIdx, starsWon, Mathf.Max(0, (st.tray.Length + 5 - moves) * 10), StageCount);
        burst.Emit(field.W(180f, 200f, -1f), C("#ffd43b"), 40, 4f, 0.1f, 1f);
        StartCoroutine(Arp(new[] { 523f, 659f, 784f, 1047f }, 0.1f));
    }

    IEnumerator Arp(float[] fs, float gap)
    {
        foreach (var f in fs) { synth.Tone(f, 0.18f, Wave.Triangle, 0.22f, 0f, 6f); yield return new WaitForSeconds(gap); }
    }

    void Animate()
    {
        if (root == null) return;
        field.Fit(56f, 120f, 0f, 20f, TrayY + 30f);
        for (int k = 0; k < sticks; k++)
        {
            stickBar[k].position = field.W(pivot[k].x, pivot[k].y, 0f);
            stickBar[k].localRotation = Quaternion.Euler(0f, 0f, -tilt[k] * Mathf.Rad2Deg);
        }
        for (int i = 0; i < hookStick.Length; i++)
        {
            var h = hookAt[i];
            if (hookChild[i] >= 0)
            {
                subString[i].position = field.W(h.x, h.y + SubDrop / 2f, 0.05f);
                continue;
            }
            hookDot[i].position = field.W(h.x, h.y + 4f, -0.1f);
            bool full = on[i] > 0;
            hookString[i].gameObject.SetActive(full);
            hookCandy[i].gameObject.SetActive(full);
            if (full)
            {
                hookString[i].position = field.W(h.x, h.y + 4f + (CandyDrop - 14f) / 2f, 0.05f);
                float s = 30f + on[i] * 5f;
                hookCandy[i].GetComponent<Renderer>().sharedMaterial = candyMat[on[i]];
                hookCandy[i].localScale = new Vector3(OiyoField.U(s), OiyoField.U(s * 0.55f), 1f);
                hookCandy[i].position = field.W(h.x, h.y + CandyDrop, -0.2f);
            }
        }
        for (int i = 0; i < slotCandy.Length; i++)
        {
            slotCandy[i].gameObject.SetActive(!used[i]);
            slotCandy[i].position = field.W(slotAt[i].x, slotAt[i].y - (i == held ? 6f : 0f), -0.8f);
        }
        heldMark.gameObject.SetActive(held >= 0);
        if (held >= 0) heldMark.position = field.W(slotAt[held].x, slotAt[held].y, -0.7f);
        cursorObj.gameObject.SetActive(keyed);
        if (keyed)
        {
            var p = curI < st.tray.Length ? slotAt[curI] + new Vector2(0f, 20f) : hookAt[curI - st.tray.Length] + new Vector2(0f, CandyDrop + 14f);
            cursorObj.position = field.W(p.x, p.y, -0.9f);
        }
    }

    // ?oiyotest=1 prints the state to the browser console every frame for the automated play check: the screen points
    // of the plan's next candy in the tray and the hook it goes on.
    bool testLog;
    void TestTick()
    {
        if (!testLog) return;
        string nx = "null";
        if (state == GameState.Playing && !won && held < 0)
        {
            for (int p = 0; p < st.plan.Length; p += 2)
            {
                int s = st.plan[p], h = st.plan[p + 1];
                if (used[s]) continue;
                var a = cam.WorldToScreenPoint(field.W(slotAt[s].x, slotAt[s].y, 0f));
                var b = cam.WorldToScreenPoint(field.W(hookAt[h].x, hookAt[h].y + 4f, 0f));
                nx = $"[{a.x:F1},{Screen.height - a.y:F1},{b.x:F1},{Screen.height - b.y:F1}]";
                break;
            }
        }
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{stageIdx + 1},\"moves\":{moves},\"held\":{held},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.11f, 0.49f, 0.84f, 0.97f);
    static readonly Color Dark = new Color(0.07f, 0.15f, 0.27f, 0.9f);

    string StageTitle(int i) => F("Stage {0}", i + 1) + " · " + F("{0} candies", CandyMobileStages.All[i].tray.Length);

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
            int m = OiyoScreens.Menu(gw, gh, Dark, Accent, new Color(0.9f, 0.96f, 1f), U("Candy Mobile"),
                U("Tap a candy, then a hook to hang it. Every stick must hang level: weight × distance the same on both sides."),
                StageTitle(stageIdx), F("Play stage {0}", stageIdx + 1), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) LoadStage(stageIdx); else if (m == 2) showStages = true;
            return;
        }
        var bar = new Rect(8f, 8f, gw - 16f, 44f);
        OiyoArcade.Panel(bar, Dark);
        int left = 0;
        foreach (bool u in used) if (!u) left++;
        OiyoArcade.Text(new Rect(20f, 18f, gw - 90f, 22f), "<b>" + F("Stage {0}", stageIdx + 1) + "</b>  " + F("{0} candies left", left) + "  " + F("Moves {0}", moves), 15, new Color(0.9f, 0.96f, 1f));
        if (OiyoArcade.Button(new Rect(gw - 56f, 12f, 40f, 36f), "<b>II</b>", OiyoScreens.Slate, 16))
        {
            if (state == GameState.Playing) state = GameState.Paused;
            else if (state == GameState.Ready) state = GameState.Menu;
        }
        if (state == GameState.Ready)
            OiyoScreens.Hint(gw, gh, Dark, U("Tap to start"), U("Tap a candy, then a hook to hang it!"), 110f, 100f);
        if (state == GameState.Paused)
        {
            int p = OiyoScreens.Pause(gw, gh, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) state = GameState.Playing; else if (p == 2) LoadStage(stageIdx); else if (p == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
        if (state == GameState.Victory)
        {
            string detail = $"<size=30>{OiyoArcade.StarString(starsWon)}</size>";
            string body = $"<size=14>{F("Levelled in {0} moves", moves)}</size>";
            int r = OiyoScreens.Result(gw, gh, Dark, Accent, true, ResultLive, U("The mobile hangs level!"), detail, body,
                stageIdx < StageCount - 1 ? U("Next stage") : null, stageIdx == StageCount - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(stageIdx + 1); else if (r == 2) LoadStage(stageIdx); else if (r == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
    }
}
