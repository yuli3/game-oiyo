using System.Collections;
using System.Collections.Generic;
using UnityEngine;

// Fair Slice 3D: the web Fair Slice (src/components/games/FairSlice.tsx, src/lib/games/fair-slice.ts) rebuilt in Unity
// on the web's own 360 × 560 px field (OiyoField). Swipe one straight cut across each food so its smaller side is the
// asked share (half, a third, a quarter), missing the cherries. The area sums are the web's own, in doubles, over the
// web's 30 stages (FairSliceStages.cs).
public class FairSlicePlayer : MonoBehaviour
{
    const string Slug = "fair-slice";
    const int StageCount = 30, Hearts = 3;
    const double CX = 180, CY = 300;
    static readonly string[][] FoodCol =
    {
        new[] { "#f4c27a", "#b5651d" }, new[] { "#ffd43b", "#d9480f" }, new[] { "#ffe066", "#f59f00" }, new[] { "#fff3bf", "#e67700" },
        new[] { "#e8b36a", "#a0522d" }, new[] { "#ffc9c9", "#e64980" }, new[] { "#ff6b6b", "#2f9e44" }, new[] { "#f2a65a", "#8d5a3b" },
        new[] { "#f1d6a0", "#a16207" }, new[] { "#ffd8a8", "#d9480f" }, new[] { "#b197fc", "#7048e8" }, new[] { "#f6c177", "#b45309" },
    };
    static Color C(string hex) { ColorUtility.TryParseHtmlString(hex, out Color c); return c; }

    string U(string en) => OiyoI18n.Ui(en, OiyoArcade.Lang);
    string F(string en, params object[] a) => string.Format(U(en), a);

    public enum GameState { Menu, Ready, Playing, Paused, Victory, GameOver }
    GameState state = GameState.Menu;

    // ---------------- Rules (a straight port of fair-slice.ts) ----------------
    FairSliceStages.Level st;
    int stageIdx, starsWon, rounds, round, hearts, misses, cuts;
    bool won, over;
    string last = "";
    double lastShare;
    int[] shapeAt, topAt;

    List<Vector2d> Shape(int r)
    {
        var o = new List<Vector2d>();
        for (int i = 0; i < st.shapeLen[r]; i += 2) o.Add(new Vector2d(st.shapes[shapeAt[r] + i], st.shapes[shapeAt[r] + i + 1]));
        return o;
    }

    public struct Vector2d { public double x, y; public Vector2d(double x, double y) { this.x = x; this.y = y; } }

    static double Area(List<Vector2d> p)
    {
        double a = 0;
        for (int i = 0; i < p.Count; i++) { var q = p[i]; var r = p[(i + 1) % p.Count]; a += q.x * r.y - r.x * q.y; }
        return System.Math.Abs(a) / 2;
    }

    static List<Vector2d> ClipLeft(List<Vector2d> poly, Vector2d a, Vector2d b)
    {
        var o = new List<Vector2d>();
        System.Func<Vector2d, double> side = p => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
        for (int i = 0; i < poly.Count; i++)
        {
            var p = poly[i]; var q = poly[(i + 1) % poly.Count];
            double sp = side(p), sq = side(q);
            if (sp >= 0) o.Add(p);
            if ((sp >= 0) != (sq >= 0)) { double t = sp / (sp - sq); o.Add(new Vector2d(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t)); }
        }
        return o;
    }

    double SplitShare(int r, Vector2d a, Vector2d b)
    {
        var poly = Shape(r);
        double all = Area(poly);
        if (System.Math.Sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)) < 1e-6) return 0;
        var left = ClipLeft(poly, a, b);
        double l = left.Count >= 3 ? Area(left) : 0;
        return System.Math.Min(l, all - l) / all;
    }

    bool HitsTopping(int r, Vector2d a, Vector2d b)
    {
        double len = System.Math.Sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y));
        if (len < 1e-6) return false;
        for (int i = 0; i < st.topLen[r]; i += 3)
        {
            double tx = st.toppings[topAt[r] + i], ty = st.toppings[topAt[r] + i + 1], tr = st.toppings[topAt[r] + i + 2];
            double d = System.Math.Abs((b.x - a.x) * (a.y - ty) - (a.x - tx) * (b.y - a.y)) / len;
            if (d < tr) return true;
        }
        return false;
    }

    bool Cut(Vector2d a, Vector2d b)
    {
        if (over) return false;
        double share = SplitShare(round, a, b);
        if (share < 0.01) return false;
        lastShare = share;
        cuts++;
        double err = System.Math.Abs(share - st.share[round]);
        bool cherry = HitsTopping(round, a, b);
        if (!cherry && err <= st.tol)
        {
            last = "good"; round++;
            if (round >= rounds) { won = true; over = true; }
            return true;
        }
        last = cherry ? "cherry" : "off";
        hearts--; misses++;
        if (hearts <= 0) over = true;
        return true;
    }

    int StarsFor() => !won ? 0 : misses == 0 ? 3 : misses == 1 ? 2 : 1;

    // ---------------- Scene ----------------
    OiyoField field;
    Camera cam;
    Transform root, food, pieceA, pieceB, cutLine, guideLine;
    readonly List<Transform> cherries = new List<Transform>();
    Material cherryMat;
    Bursts burst;
    Synth synth;
    bool showStages;
    int dragId = -1;
    Vector2 dragFrom, dragTo;
    float shownT = 9f;
    int shownRound;
    Vector2d shownA, shownB;
    bool guideOn;
    double guideOff, guideTh = System.Math.PI / 2;

    void Awake()
    {
        Application.targetFrameRate = 60;
        testLog = Application.absoluteURL.Contains("oiyotest=1");
        field = new OiyoField(360f, 560f, C("#fff5f5"));
        cam = field.Cam;
        OiyoField.Lights(new Color(0.8f, 0.78f, 0.76f), 0.7f, 45f, -25f);
        burst = new Bursts(transform, 0.5f);
        synth = new Synth(gameObject);
        cherryMat = OiyoField.Sprite("FS/cherry");
        stageIdx = Mathf.Clamp(OiyoArcade.Unlocked(Slug) - 1, 0, StageCount - 1);
        if (OiyoField.TestStage(StageCount) >= 0) stageIdx = OiyoField.TestStage(StageCount);
        LoadStage(stageIdx, false);
    }

    void LoadStage(int idx, bool ready = true)
    {
        stageIdx = Mathf.Clamp(idx, 0, StageCount - 1);
        StopAllCoroutines();
        st = FairSliceStages.All[stageIdx];
        rounds = st.shapeLen.Length;
        shapeAt = new int[rounds]; topAt = new int[rounds];
        for (int r = 1; r < rounds; r++) { shapeAt[r] = shapeAt[r - 1] + st.shapeLen[r - 1]; topAt[r] = topAt[r - 1] + st.topLen[r - 1]; }
        round = 0; hearts = Hearts; misses = 0; cuts = 0; won = false; over = false; last = ""; starsWon = 0;
        dragId = -1; shownT = 9f; guideOn = false; guideOff = 0; guideTh = System.Math.PI / 2;
        if (root != null) Destroy(root.gameObject);
        root = new GameObject("Board").transform;
        showStages = false;
        BuildScene();
        ShowRound();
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

    // a flat mesh of a (possibly concave) outline, by ear clipping, with a darker rim pushed a little behind it
    Transform Slab(string name, List<Vector2d> pts, Color fill, Color rim)
    {
        var go = new GameObject(name);
        go.transform.SetParent(root, false);
        if (pts.Count < 3) return go.transform;
        var face = MakeMesh(pts, 0f);
        var a = new GameObject("Face");
        a.transform.SetParent(go.transform, false);
        a.AddComponent<MeshFilter>().sharedMesh = face;
        a.AddComponent<MeshRenderer>().sharedMaterial = OiyoArcade.Glow(fill);
        // the rim: the same outline grown 3 px, behind
        var grown = new List<Vector2d>(); // 3 px out from the middle
        double cx = 0, cy = 0;
        foreach (var p in pts) { cx += p.x; cy += p.y; }
        cx /= pts.Count; cy /= pts.Count;
        foreach (var p in pts)
        {
            double dx = p.x - cx, dy = p.y - cy, d = System.Math.Max(1e-6, System.Math.Sqrt(dx * dx + dy * dy));
            grown.Add(new Vector2d(p.x + dx / d * 3, p.y + dy / d * 3));
        }
        var b = new GameObject("Rim");
        b.transform.SetParent(go.transform, false);
        b.AddComponent<MeshFilter>().sharedMesh = MakeMesh(grown, 0.05f);
        b.AddComponent<MeshRenderer>().sharedMaterial = OiyoArcade.Glow(rim);
        return go.transform;
    }

    Mesh MakeMesh(List<Vector2d> pts, float z)
    {
        var verts = new List<Vector3>();
        foreach (var p in pts) verts.Add(field.W((float)p.x, (float)p.y, z));
        var idx = new List<int>();
        var rest = new List<int>();
        for (int i = 0; i < pts.Count; i++) rest.Add(i);
        // winding: signed area in field coords
        double s = 0;
        for (int i = 0; i < pts.Count; i++) { var q = pts[i]; var r = pts[(i + 1) % pts.Count]; s += q.x * r.y - r.x * q.y; }
        bool ccw = s > 0;
        int guard = 0;
        while (rest.Count > 3 && guard++ < 4000)
        {
            bool clipped = false;
            for (int k = 0; k < rest.Count; k++)
            {
                int i0 = rest[(k + rest.Count - 1) % rest.Count], i1 = rest[k], i2 = rest[(k + 1) % rest.Count];
                var a = pts[i0]; var b = pts[i1]; var c = pts[i2];
                double cr = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
                if (ccw ? cr <= 0 : cr >= 0) continue;
                bool inside = false;
                foreach (int j in rest)
                {
                    if (j == i0 || j == i1 || j == i2) continue;
                    if (InTri(pts[j], a, b, c)) { inside = true; break; }
                }
                if (inside) continue;
                idx.Add(i0); idx.Add(i1); idx.Add(i2);
                rest.RemoveAt(k);
                clipped = true;
                break;
            }
            if (!clipped) break;
        }
        if (rest.Count == 3) { idx.Add(rest[0]); idx.Add(rest[1]); idx.Add(rest[2]); }
        // face the camera (−z): flip each triangle that points away
        for (int t = 0; t < idx.Count; t += 3)
        {
            var n = Vector3.Cross(verts[idx[t + 1]] - verts[idx[t]], verts[idx[t + 2]] - verts[idx[t]]);
            if (n.z > 0) { int tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; }
        }
        var m = new Mesh();
        m.SetVertices(verts);
        m.SetTriangles(idx, 0);
        m.RecalculateNormals();
        return m;
    }

    static bool InTri(Vector2d p, Vector2d a, Vector2d b, Vector2d c)
    {
        double d1 = (p.x - b.x) * (a.y - b.y) - (a.x - b.x) * (p.y - b.y);
        double d2 = (p.x - c.x) * (b.y - c.y) - (b.x - c.x) * (p.y - c.y);
        double d3 = (p.x - a.x) * (c.y - a.y) - (c.x - a.x) * (p.y - a.y);
        bool neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
        return !(neg && pos);
    }

    void BuildScene()
    {
        Box("Cloth", OiyoArcade.Glow(C("#fff5f5")), 180f, 280f, 1200f, 1600f, 0.8f, 0.2f);
        var check = OiyoArcade.Glow(C("#ffe3e3"));
        for (int y = 0; y < 20; y++) for (int x = -6; x < 18; x++) if ((x + y) % 2 == 0) Box("Check", check, x * 30f + 15f, y * 30f + 15f, 30f, 30f, 0.7f, 0.02f);
        Box("Board", OiyoArcade.Lit(C("#d9a35a"), 0.2f), 180f, 300f, 304f, 320f, 0.4f, 0.3f);
        var grain = OiyoArcade.Glow(C("#c98b3e"));
        for (int y = 150; y < 460; y += 22) Box("Grain", grain, 180f, y, 304f, 3f, 0.24f, 0.01f);
        cutLine = Box("Cut", OiyoArcade.Glow(C("#212529")), 0f, 0f, 1f, 3f, -0.6f, 0.02f);
        guideLine = Box("Guide", OiyoArcade.Glow(C("#1c7ed6")), 0f, 0f, 1f, 3f, -0.6f, 0.02f);
        OiyoField.Quad("Knife", OiyoField.Sprite("FS/knife"), root, 36f, 40f).position = field.W(318f, 110f, -0.3f);
    }

    void ShowRound()
    {
        if (food != null) Destroy(food.gameObject);
        if (pieceA != null) Destroy(pieceA.gameObject);
        if (pieceB != null) Destroy(pieceB.gameObject);
        foreach (var c in cherries) Destroy(c.gameObject);
        cherries.Clear();
        if (round >= rounds) return;
        var col = FoodCol[st.food[round] % FoodCol.Length];
        food = Slab("Food", Shape(round), C(col[0]), C(col[1]));
        for (int i = 0; i < st.topLen[round]; i += 3)
        {
            var q = OiyoField.Quad("Cherry", cherryMat, root, 20f, 20f);
            q.position = field.W((float)st.toppings[topAt[round] + i], (float)st.toppings[topAt[round] + i + 1], -0.5f);
            cherries.Add(q);
        }
    }

    // ---------------- Loop ----------------
    void Update()
    {
        // Run result for the embedding OIYO page (scripts/unity/oiyo-result).
        OiyoResult.Track("fair-slice", state, starsWon);
        TestTick();
        ReadInput();
        float before = shownT;
        shownT += Time.deltaTime;
        if (before < 0.9f && shownT >= 0.9f)
        {
            if (pieceA != null) Destroy(pieceA.gameObject);
            if (pieceB != null) Destroy(pieceB.gameObject);
            pieceA = pieceB = null;
            if (over) End(); else ShowRound();
        }
        Animate();
    }

    void DoCut(Vector2d a, Vector2d b)
    {
        if (state != GameState.Playing || over || shownT < 0.9f) return;
        int r = round;
        if (!Cut(a, b)) return;
        // show the two pieces drifting apart, then the next food
        shownRound = r; shownA = a; shownB = b; shownT = 0f;
        if (food != null) { Destroy(food.gameObject); food = null; }
        var col = FoodCol[st.food[r] % FoodCol.Length];
        var poly = Shape(r);
        pieceA = Slab("PieceA", ClipLeft(poly, a, b), C(col[0]), C(col[1]));
        pieceB = Slab("PieceB", ClipLeft(poly, b, a), C(col[0]), C(col[1]));
        if (last == "good")
        {
            synth.Tone(880f, 0.1f, Wave.Triangle, 0.14f);
            burst.Emit(field.W(180f, 300f, -1f), C("#ffd43b"), 14, 2.5f, 0.06f, 0.5f);
        }
        else synth.Tone(196f, 0.25f, Wave.Square, 0.1f, 110f);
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
                        dragId = b.id; dragFrom = f; dragTo = f; guideOn = false;
                    }
                    if (dragId >= 0)
                    {
                        foreach (var h in OiyoArcade.Held()) if (h.id == dragId && field.ToField(h.pos, out Vector2 f)) dragTo = f;
                        foreach (var e in OiyoArcade.Ended())
                        {
                            if (e.id != dragId) continue;
                            dragId = -1;
                            if (field.ToField(e.pos, out Vector2 f)) dragTo = f;
                            if ((dragTo - dragFrom).magnitude >= 30f) DoCut(new Vector2d(dragFrom.x, dragFrom.y), new Vector2d(dragTo.x, dragTo.y));
                        }
                    }
                    bool any = Input.GetKeyDown(KeyCode.LeftArrow) || Input.GetKeyDown(KeyCode.RightArrow) || Input.GetKeyDown(KeyCode.UpArrow) || Input.GetKeyDown(KeyCode.DownArrow);
                    if (any)
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        if (!guideOn) guideOn = true;
                        else
                        {
                            if (Input.GetKeyDown(KeyCode.LeftArrow)) guideOff -= 3;
                            if (Input.GetKeyDown(KeyCode.RightArrow)) guideOff += 3;
                            if (Input.GetKeyDown(KeyCode.UpArrow)) guideTh -= System.Math.PI / 60;
                            if (Input.GetKeyDown(KeyCode.DownArrow)) guideTh += System.Math.PI / 60;
                        }
                    }
                    if (Input.GetKeyDown(KeyCode.Space) || confirm)
                    {
                        if (state == GameState.Ready) state = GameState.Playing;
                        else if (!guideOn) guideOn = true;
                        else
                        {
                            double px = CX - System.Math.Sin(guideTh) * guideOff, py = CY + System.Math.Cos(guideTh) * guideOff;
                            DoCut(new Vector2d(px, py), new Vector2d(px + System.Math.Cos(guideTh), py + System.Math.Sin(guideTh)));
                        }
                    }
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
            OiyoArcade.Record(Slug, stageIdx, starsWon, (Hearts - misses) * 100, StageCount);
            burst.Emit(field.W(180f, 280f, -1f), C("#ffd43b"), 40, 4f, 0.1f, 1f);
            StartCoroutine(Arp(new[] { 523f, 659f, 784f, 1047f }, 0.1f));
        }
    }

    IEnumerator Arp(float[] fs, float gap)
    {
        foreach (var f in fs) { synth.Tone(f, 0.18f, Wave.Triangle, 0.22f, 0f, 6f); yield return new WaitForSeconds(gap); }
    }

    void Line(Transform t, Vector2 a, Vector2 b)
    {
        var d = b - a;
        t.position = field.W((a.x + b.x) / 2f, (a.y + b.y) / 2f, -0.6f);
        t.localScale = new Vector3(OiyoField.U(d.magnitude), OiyoField.U(3f), 0.02f);
        t.localRotation = Quaternion.Euler(0f, 0f, -Mathf.Atan2(d.y, d.x) * Mathf.Rad2Deg);
    }

    void Animate()
    {
        if (root == null) return;
        field.Fit(56f, 120f, 0f, 90f, 470f);
        if (pieceA != null && pieceB != null)
        {
            double len = System.Math.Max(1e-6, System.Math.Sqrt((shownB.x - shownA.x) * (shownB.x - shownA.x) + (shownB.y - shownA.y) * (shownB.y - shownA.y)));
            float nx = (float)(-(shownB.y - shownA.y) / len), ny = (float)((shownB.x - shownA.x) / len);
            float s = Mathf.Min(1f, shownT * 4f) * 10f;
            pieceA.position = field.W(nx * s, ny * s) - field.W(0f, 0f);
            pieceB.position = field.W(-nx * s, -ny * s) - field.W(0f, 0f);
        }
        cutLine.gameObject.SetActive(dragId >= 0);
        if (dragId >= 0) Line(cutLine, dragFrom, dragTo);
        guideLine.gameObject.SetActive(guideOn && !over);
        if (guideOn)
        {
            float px = (float)(CX - System.Math.Sin(guideTh) * guideOff), py = (float)(CY + System.Math.Cos(guideTh) * guideOff);
            var dir = new Vector2((float)System.Math.Cos(guideTh), (float)System.Math.Sin(guideTh)) * 220f;
            Line(guideLine, new Vector2(px, py) - dir, new Vector2(px, py) + dir);
        }
    }

    // ?oiyotest=1 prints the state to the browser console every frame for the automated play check: the screen points
    // of the round's planned cut, from one end to the other.
    bool testLog;
    void TestTick()
    {
        if (!testLog) return;
        string nx = "null";
        if (state == GameState.Playing && !over && shownT >= 0.9f && dragId < 0)
        {
            int p = round * 4;
            var a = cam.WorldToScreenPoint(field.W((float)st.plan[p], (float)st.plan[p + 1], 0f));
            var b = cam.WorldToScreenPoint(field.W((float)st.plan[p + 2], (float)st.plan[p + 3], 0f));
            nx = $"[{a.x:F2},{Screen.height - a.y:F2},{b.x:F2},{Screen.height - b.y:F2}]";
        }
        Debug.Log($"OIYOTEST {{\"s\":\"{state}\",\"stage\":{stageIdx + 1},\"round\":{round},\"cuts\":{cuts},\"misses\":{misses},\"share\":{lastShare:F4},\"next\":{nx},\"sw\":{Screen.width},\"sh\":{Screen.height}}}");
    }

    // ---------------- GUI ----------------
    static readonly Color Accent = new Color(0.88f, 0.19f, 0.19f, 0.97f);
    static readonly Color Dark = new Color(0.25f, 0.08f, 0.08f, 0.9f);

    static string ShareLabel(double s) => s > 0.45 ? "1 : 1" : s > 0.3 ? "1 : 2" : "1 : 3";
    string StageTitle(int i) => F("Stage {0}", i + 1) + " · " + F("{0} foods", FairSliceStages.All[i].shapeLen.Length);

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
            int m = OiyoScreens.Menu(gw, gh, Dark, Accent, new Color(1f, 0.94f, 0.94f), U("Fair Slice"),
                U("Swipe one straight cut across each food so it splits in the share shown, and don't cut through the cherries."),
                StageTitle(stageIdx), F("Play stage {0}", stageIdx + 1), U("All 30 stages") + $"  ★ {OiyoArcade.TotalStars(Slug, StageCount)}");
            if (m == 1) LoadStage(stageIdx); else if (m == 2) showStages = true;
            return;
        }
        var bar = new Rect(8f, 8f, gw - 16f, 44f);
        OiyoArcade.Panel(bar, Dark);
        string hs = new string('♥', Mathf.Max(0, hearts)) + new string('♡', Mathf.Max(0, Hearts - hearts));
        OiyoArcade.Text(new Rect(20f, 18f, gw - 90f, 22f), "<b>" + F("Stage {0}", stageIdx + 1) + "</b>  " + F("{0} of {1}", Mathf.Min(round + 1, rounds), rounds) + "  <color=#ff8787>" + hs + "</color>", 15, new Color(1f, 0.94f, 0.94f));
        if (OiyoArcade.Button(new Rect(gw - 56f, 12f, 40f, 36f), "<b>II</b>", OiyoScreens.Slate, 16))
        {
            if (state == GameState.Playing) state = GameState.Paused;
            else if (state == GameState.Ready) state = GameState.Menu;
        }
        if ((state == GameState.Playing || state == GameState.Ready) && !over)
        {
            int r = shownT < 0.9f ? shownRound : round;
            OiyoArcade.Shadowed(new Rect(0f, 60f, gw, 40f), ShareLabel(st.share[Mathf.Min(r, rounds - 1)]), 28, Color.white, TextAnchor.MiddleCenter);
        }
        if (state == GameState.Playing && shownT < 0.9f)
        {
            string note = last == "cherry" ? U("You cut a cherry!") : last == "good" ? F("{0}% · just right!", (lastShare * 100).ToString("F1")) : F("{0}% · so close!", (lastShare * 100).ToString("F1"));
            OiyoArcade.Shadowed(new Rect(0f, 100f, gw, 30f), note, 18, last == "good" ? new Color(0.6f, 1f, 0.6f) : new Color(1f, 0.6f, 0.5f), TextAnchor.MiddleCenter);
        }
        if (state == GameState.Ready)
            OiyoScreens.Hint(gw, gh, Dark, U("Tap to start"), U("One swipe, straight through!"), 110f, 100f);
        if (state == GameState.Paused)
        {
            int p = OiyoScreens.Pause(gw, gh, Dark, Accent, U("Paused"), U("Resume"), U("Restart"), U("Stage list"));
            if (p == 1) state = GameState.Playing; else if (p == 2) LoadStage(stageIdx); else if (p == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
        if (state == GameState.Victory || state == GameState.GameOver)
        {
            bool v = state == GameState.Victory;
            string detail = v ? $"<size=30>{OiyoArcade.StarString(starsWon)}</size>" : "";
            string body = v ? $"<size=14>{F("{0} misses", misses)}</size>" : $"<size=14>{U("Out of hearts")}</size>";
            int r = OiyoScreens.Result(gw, gh, Dark, Accent, v, ResultLive, v ? U("Every piece cut fair!") : U("Out of hearts"), detail, body,
                v && stageIdx < StageCount - 1 ? U("Next stage") : null, v && stageIdx == StageCount - 1 ? U("You cleared all 30 stages!") : null, U("Retry"), U("Stage list"));
            if (r == 1) LoadStage(stageIdx + 1); else if (r == 2) LoadStage(stageIdx); else if (r == 3) { LoadStage(stageIdx, false); showStages = true; }
        }
    }
}
