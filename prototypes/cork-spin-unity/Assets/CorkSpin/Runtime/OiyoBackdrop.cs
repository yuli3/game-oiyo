using UnityEngine;

// A pixel-art backdrop that hangs behind everything else, parented to the camera so it never scrolls or tilts with the
// scene. It is scaled each frame to cover the view (keeping the picture's aspect) and drawn unlit with point filtering.
public class OiyoBackdrop : MonoBehaviour
{
    Camera cam;
    float dist, aspect;

    public static OiyoBackdrop Add(Camera cam, string artPath, float dist = 150f)
    {
        var tex = OiyoArcade.Art(artPath);
        if (tex == null) return null;
        tex.filterMode = FilterMode.Point;
        var go = GameObject.CreatePrimitive(PrimitiveType.Quad);
        go.name = "Backdrop";
        Destroy(go.GetComponent<Collider>());
        var r = go.GetComponent<Renderer>();
        r.sharedMaterial = OiyoArcade.Textured(tex);
        r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        r.receiveShadows = false;
        go.transform.SetParent(cam.transform, false);
        var b = go.AddComponent<OiyoBackdrop>();
        b.cam = cam; b.dist = Mathf.Min(dist, cam.farClipPlane * 0.9f); b.aspect = tex.width / (float)tex.height;
        b.LateUpdate();
        return b;
    }

    void LateUpdate()
    {
        float h = cam.orthographic ? cam.orthographicSize * 2f : 2f * dist * Mathf.Tan(cam.fieldOfView * 0.5f * Mathf.Deg2Rad);
        float w = h * cam.aspect;
        if (w / h > aspect) h = w / aspect; else w = h * aspect;
        transform.localPosition = new Vector3(0f, 0f, dist);
        transform.localRotation = Quaternion.identity;
        transform.localScale = new Vector3(w, h, 1f);
    }
}
