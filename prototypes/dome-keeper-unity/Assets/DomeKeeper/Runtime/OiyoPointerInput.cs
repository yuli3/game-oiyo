using UnityEngine;

/// <summary>
/// Drop-in for Input.GetMouseButton*/mousePosition/touchCount on the OIYO Unity builds.
/// 2026-11-30: reads the per-frame pointer lists of OiyoArcade instead of draining
/// OiyoPointer.jslib itself. Both used to drain the same browser event queue, so whichever ran
/// first in a frame took every press and the other (the game or its OiyoArcade buttons) saw none.
/// </summary>
public static class OiyoPointerInput
{
    public static bool GetMouseButtonDown(int button)
    {
        if (button != 0) return Input.GetMouseButtonDown(button);
        return OiyoArcade.Began().Count > 0;
    }

    public static bool GetMouseButtonUp(int button)
    {
        if (button != 0) return Input.GetMouseButtonUp(button);
        return OiyoArcade.Ended().Count > 0 && OiyoArcade.Held().Count == 0;
    }

    public static bool GetMouseButton(int button)
    {
        if (button != 0) return Input.GetMouseButton(button);
        return OiyoArcade.Held().Count > 0 || OiyoArcade.Began().Count > 0;
    }

    /// <summary>The pressed pointer's position while one is down, else the mouse (hover) position.</summary>
    public static Vector3 mousePosition
    {
        get
        {
            var held = OiyoArcade.Held();
            if (held.Count > 0) return held[0].pos;
            var ended = OiyoArcade.Ended();
            if (ended.Count > 0 && ended[0].pos.x >= 0f) return ended[0].pos;
            return Input.mousePosition;
        }
    }

    /// <summary>Touches are read through OiyoArcade's pointer lists.</summary>
    public static int touchCount => 0;
}
