using UnityEngine;

// WebGL has no system fonts, so IMGUI's built-in font draws Hangul, kana and hanzi as blanks.
// Aim Trainer keeps three subsets in Resources/AT/Fonts (scripts/build-fonts.py): Korean (with
// Latin), Japanese and Simplified Chinese. OiyoArcade.Begin() calls Apply() every OnGUI.
public static class OiyoUiFont
{
    static Font kr, jp, sc;
    static bool loaded;

    public static void Apply()
    {
        if (!loaded)
        {
            loaded = true;
            kr = Resources.Load<Font>("AT/Fonts/AtKR");
            jp = Resources.Load<Font>("AT/Fonts/AtJP") ?? kr;
            sc = Resources.Load<Font>("AT/Fonts/AtSC") ?? jp;
        }
        string l = OiyoArcade.Lang;
        var f = l == "ja" ? jp : l == "zh" ? sc : kr;
        if (f != null) GUI.skin.font = f;
    }
}
