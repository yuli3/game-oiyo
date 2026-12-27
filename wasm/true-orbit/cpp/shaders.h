// GLSL ES 3.00. Joined at start-up from the shared blocks below.
#pragma once

static const char HEAD[] = R"(#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
)";

// Air: single scattering along the eye ray, light depth from Schueler's Chapman approximation. Units: body radii.
static const char AIR[] = R"(
uniform vec4 uAir;    // Rayleigh height, haze height, top, haze asymmetry
uniform vec3 uRay;    // Rayleigh scattering per radius
uniform vec3 uHaze;   // haze scattering per radius
uniform vec3 uSun;    // towards the Sun, body axes
uniform float uGain;
float chap(float X, float h, float mu) {
  float c = sqrt(X + h);
  if (mu >= 0.0) return c / (c * mu + 1.0) * exp(-h);
  float x0 = sqrt(max(1.0 - mu * mu, 0.0)) * (X + h);
  float c0 = sqrt(x0);
  return max(2.0 * c0 * exp(min(X - x0, 60.0)) - c / (1.0 - c * mu) * exp(-h), 0.0);
}
// Dust dims every colour alike and throws back its own tint.
vec3 hazeOut() { return vec3(max(uHaze.x, max(uHaze.y, uHaze.z)) * 1.08); }
vec3 depthTo(vec3 p, vec3 dir) {
  float r = length(p);
  float mu = dot(p, dir) / r;
  float a = chap(1.0 / uAir.x, (r - 1.0) / uAir.x, mu) * uAir.x;
  float b = chap(1.0 / uAir.y, (r - 1.0) / uAir.y, mu) * uAir.y;
  return uRay * min(a, 1e4) + hazeOut() * min(b, 1e4);
}
vec2 shell(vec3 o, vec3 d, float R) {
  float b = dot(o, d), c = dot(o, o) - R * R, q = b * b - c;
  if (q < 0.0) return vec2(1.0, -1.0);
  q = sqrt(q);
  return vec2(-b - q, -b + q);
}
vec3 air(vec3 o, vec3 d, float tEnd, float dither, out vec3 through) {
  through = vec3(1.0);
  if (uAir.z <= 0.0) return vec3(0.0);
  vec2 s = shell(o, d, 1.0 + uAir.z);
  float t0 = max(s.x, 0.0), t1 = min(s.y, tEnd);
  if (t1 <= t0) return vec3(0.0);
  const int N = 12;
  float mu = dot(d, uSun);
  float g = uAir.w;
  float pr = 0.0597 * (1.0 + mu * mu);
  float pm = 0.0796 * (1.0 - g * g) / pow(max(1.0 + g * g - 2.0 * g * mu, 1e-3), 1.5);
  vec3 sum = vec3(0.0), od = vec3(0.0);
  float prev = t0;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + 1.0) / float(N);
    // Finer near the eye when it is inside the air.
    f = s.x < 0.0 ? f * f : f;
    float next = mix(t0, t1, f);
    float dt = next - prev;
    vec3 p = o + d * (prev + dt * (0.4 + 0.2 * dither));
    prev = next;
    float h = max(length(p) - 1.0, 0.0);
    float hz = exp(-h / uAir.y);
    vec3 r = uRay * exp(-h / uAir.x), m = uHaze * hz;
    vec3 e = (r + hazeOut() * hz) * dt;
    od += e * 0.5;
    vec3 lit = exp(-min(depthTo(p, uSun), 60.0) - od);
    od += e * 0.5;
    sum += ((r * pr + m * pm) * lit + (r * 0.007 + m * 0.018) * (lit * 0.5 + 0.5 * exp(-od) * max(dot(normalize(p), uSun) + 0.05, 0.0))) * dt;
  }
  through = exp(-od);
  return sum * uGain * 9.0;
}
)";

static const char HASH[] = R"(
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
)";

// Rock and ice: how bare ground throws light back.
static const char ROCK[] = R"(
uniform sampler2D uMap;
uniform sampler2D uRelief;
uniform vec4 uRock;   // relief strength (0 = no map), relief gain, moon-like limb share, brightness
uniform vec3 uShine;  // light from the nearest planet, colour
uniform vec3 uShineDir;
uniform float uPits;  // strength of invented small craters
vec2 mapUv(vec3 p) {
  return vec2(atan(p.y, p.x) * 0.15915494 + 0.5, 0.5 - asin(clamp(p.z, -1.0, 1.0)) * 0.31830989);
}
vec4 mapGrad(vec3 p) {
  vec3 dx = dFdx(p), dy = dFdy(p);
  float q = max(dot(p.xy, p.xy), 1e-5), c = max(sqrt(q), 1e-3);
  vec2 gx = vec2((p.x * dx.y - p.y * dx.x) / q * 0.15915494, -dx.z / c * 0.31830989);
  vec2 gy = vec2((p.x * dy.y - p.y * dy.x) / q * 0.15915494, -dy.z / c * 0.31830989);
  return clamp(vec4(gx, gy), -0.06, 0.06);
}
// Smooth (B-spline) reading of a map seen from closer than it was made for; the plain one otherwise.
vec4 mapAt(sampler2D m, vec2 uv, vec4 g) {
  vec4 plain = textureGrad(m, uv, g.xy, g.zw);
  vec2 size = vec2(textureSize(m, 0));
  float k = smoothstep(0.7, 0.25, max(length(g.xy * size), length(g.zw * size)));
  if (k <= 0.0) return plain;
  vec2 st = uv * size - 0.5, f = fract(st), i = floor(st);
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 p = (i - 0.5 + w1 / a) / size, q = (i + 1.5 + w3 / b) / size;
  vec4 c = (textureLod(m, p, 0.0) * a.x + textureLod(m, vec2(q.x, p.y), 0.0) * b.x) * a.y +
           (textureLod(m, vec2(p.x, q.y), 0.0) * a.x + textureLod(m, q, 0.0) * b.x) * b.y;
  return mix(plain, c, k);
}
vec3 reliefNormal(vec3 n, vec2 uv, vec4 g) {
  if (uRock.x <= 0.0) return n;
  vec2 s = (mapAt(uRelief, uv, g).xy * 255.0 - 128.0) / 127.0 * uRock.x / uRock.y;
  vec3 e = normalize(vec3(-n.y, n.x, 1e-6));
  vec3 u = cross(n, e);
  return normalize(n - e * s.x - u * s.y);
}
// Small craters below the resolution of any map, on the faces of a cube.
vec2 pits(vec2 q, float seed) {
  vec2 c = floor(q), slope = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 k = c + vec2(i, j);
    float h = hash12(k + seed), h2 = hash12(k * 1.7 + seed + 31.0), h3 = hash12(k.yx + seed * 3.0 + 7.0);
    if (h3 > 0.75) continue;
    vec2 d = q - k - 0.1 - 0.8 * vec2(h, h2);
    float size = 0.06 + 0.34 * pow(h3 / 0.75, 4.0), r = length(d) / size;
    if (r > 1.7) continue;
    float s = r < 1.0 ? smoothstep(0.0, 0.8, r) * (1.0 - smoothstep(0.75, 1.0, r)) : -0.30 * smoothstep(1.0, 1.1, r) * (1.7 - r);
    slope += d / max(r * size, 1e-4) * s * (0.25 + 0.75 * h);
  }
  return slope;
}
vec3 pitted(vec3 n, vec3 p, float px, float k) {
  vec3 a = abs(p);
  vec2 q;
  vec3 e, u;
  if (a.x >= a.y && a.x >= a.z) { q = p.yz / a.x; e = vec3(0, 1, 0); u = vec3(0, 0, 1); }
  else if (a.y >= a.z) { q = p.zx / a.y; e = vec3(0, 0, 1); u = vec3(1, 0, 0); }
  else { q = p.xy / a.z; e = vec3(1, 0, 0); u = vec3(0, 1, 0); }
  vec2 s = vec2(0.0);
  float f = 170.0;
  for (int i = 0; i < 4; i++) {
    float w = smoothstep(0.16, 0.04, px * f);
    if (w > 0.0) s += pits(q * f, float(i) * 17.0 + 3.0) * w * 0.36;
    f *= 2.7;
  }
  vec3 g = e * s.x + u * s.y;
  g -= n * dot(g, n);
  return normalize(n - g * k);
}
float rockLight(vec3 n, vec3 v, vec3 l, float g) {
  float m0 = max(dot(n, l), 0.0), m = max(dot(n, v), 0.02);
  float lommel = 2.0 * m0 / (m0 + m);
  float cosg = dot(v, l);
  float share = uRock.z * g;
  // Brighter with the Sun behind the eye.
  float surge = 1.0 + 0.35 * uRock.z * exp((cosg - 1.0) * 14.0);
  return mix(m0, lommel * smoothstep(0.0, 0.05, m0), share) * surge;
}
)";

static const char SKY_VS[] = R"(
uniform vec3 uX, uY, uZ;
uniform vec2 uTan;
uniform vec3 uC, uU, uV; // centre and spread of the quad, view axes
uniform float uFull;
out vec2 vP;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  if (uFull > 0.5) {
    vP = q * uTan;
    gl_Position = vec4(q, 0.0, 1.0);
  } else {
    vec3 d = uC + uU * q.x + uV * q.y;
    float w = max(-d.z, 1e-4);
    vP = d.xy / w;
    gl_Position = vec4(vP / uTan, 0.0, 1.0);
  }
}
)";

// Any world as a perfect ellipsoid: no facets at the limb from any height. #defines pick the kind.
static const char BODY_FS[] = R"(
uniform vec3 uX, uY, uZ;  // eye axes in body axes
uniform vec3 uO;          // eye, body axes, radii, z stretched to make a sphere
uniform float uC2;        // |uO|^2 - 1, from f64
uniform float uFlat;      // z stretch
uniform float uPixel;
uniform float uTime;
uniform vec4 uMoons[5];   // shadow casters: place (radii), radius
uniform float uSunSize;
uniform float uBare;      // 1 = only the air: the ground is drawn as terrain
in vec2 vP;
out vec4 outColor;
#ifdef EARTH
uniform sampler2D uMap, uNight, uCloud;
vec2 mapUv(vec3 p) { return vec2(atan(p.y, p.x) * 0.15915494 + 0.5, 0.5 - asin(clamp(p.z, -1.0, 1.0)) * 0.31830989); }
vec4 mapGrad(vec3 p) {
  vec3 dx = dFdx(p), dy = dFdy(p);
  float q = max(dot(p.xy, p.xy), 1e-5), c = max(sqrt(q), 1e-3);
  return clamp(vec4((p.x * dx.y - p.y * dx.x) / q * 0.15915494, -dx.z / c * 0.31830989, (p.x * dy.y - p.y * dy.x) / q * 0.15915494, -dy.z / c * 0.31830989), -0.06, 0.06);
}
#endif
#ifdef GAS
uniform sampler2D uMap;
uniform sampler2D uRing;
uniform vec4 uGas;       // 0 map 1 bands, seed, band count, brightness
uniform vec3 uBand0, uBand1, uBand2;
uniform vec2 uRingSpan;  // inner and outer edge, radii (0 = none)
// w: how many radii one pixel spans here, for the blur level and a soft outer edge.
vec4 ringAt(float r, float w) {
  float span = uRingSpan.y - uRingSpan.x;
  float u = clamp((r - uRingSpan.x) / span, 0.001, 0.999);
  return textureLod(uRing, vec2(u, 0.5), clamp(log2(max(w / span * 2048.0, 1e-4)), 0.0, 8.0));
}
float ringCover(float r, float w) {
  w = max(w, 1e-4);
  return clamp((r - uRingSpan.x) / w + 0.5, 0.0, 1.0) * clamp((uRingSpan.y - r) / w + 0.5, 0.0, 1.0);
}
#endif
float eclipse(vec3 p) {
  float k = 1.0;
  for (int i = 0; i < 5; i++) {
    if (uMoons[i].w <= 0.0) continue;
    vec3 q = uMoons[i].xyz - p;
    float along = dot(q, uSun);
    if (along <= 0.0) continue;
    float off = length(q - uSun * along), pen = along * uSunSize, R = uMoons[i].w;
    float deep = clamp(R / max(pen, 1e-6), 0.0, 1.0);
    k *= 1.0 - smoothstep(R + pen, abs(R - pen), off) * deep * deep;
  }
  return k;
}
void main() {
  vec3 d = normalize(uX * vP.x + uY * vP.y - uZ);
  vec3 ds = d * vec3(1.0, 1.0, uFlat);
  float A = dot(ds, ds), B = dot(uO, ds);
  float q = B * B - A * uC2;
  float tc = max(-B / A, 0.0);
  float near = sqrt(max(uC2 + 1.0 - B * B / A, 0.0));
  float px = uPixel * max(tc, 1e-6) * 1.2;
  float cover = B < 0.0 && uBare < 0.5 ? clamp(0.5 + (1.0 - near) / px, 0.0, 1.0) : 0.0;
  float dither = hash12(gl_FragCoord.xy + fract(uTime) * 61.0);
  vec3 col = vec3(0.0), through = vec3(1.0);
  float tHit = 1e9;
  vec3 ground = vec3(0.0);
  if (cover > 0.0) {
    tHit = (-B - sqrt(max(q, 0.0))) / A;
    vec3 p = normalize(uO + ds * tHit);
    vec3 n = normalize(p * vec3(1.0, 1.0, uFlat));
    vec3 v = -d;
    float sunUp = dot(n, uSun);
    float shade = eclipse(p);
#ifdef ROCKY
    vec2 uv = mapUv(p);
    vec4 g = mapGrad(p);
    vec3 tex = mapAt(uMap, uv, g).rgb;
    vec3 rn = reliefNormal(n, uv, g);
    float grain = uPixel * tHit;
    if (uPits > 0.0 && grain < 0.0009) rn = pitted(rn, p, grain, uPits);
    float lit = rockLight(rn, v, uSun, 1.0) * smoothstep(-0.02, 0.10, sunUp);
    vec3 sunTint = uAir.z > 0.0 ? exp(-depthTo(p * 1.0001, uSun)) : vec3(1.0);
    vec3 sky = uAir.z > 0.0 ? uHaze * uAir.y * 0.5 * max(sunUp + 0.1, 0.0) : vec3(0.0);
    ground = tex * (lit * shade * sunTint + sky + uShine * max(dot(rn, uShineDir), 0.0) + 0.0012) * uRock.w * uGain;
#endif
#ifdef EARTH
    vec2 uv = mapUv(p);
    vec4 g = mapGrad(p);
    vec3 day = textureGrad(uMap, uv, g.xy, g.zw).rgb;
    float water = smoothstep(0.004, 0.03, day.b - day.r) * smoothstep(0.30, 0.10, day.r);
    vec2 drift = vec2(uTime * 1e-6, 0.0);
    float cl = textureGrad(uCloud, uv + drift, g.xy, g.zw).r;
    // Break the clouds up below the map's own detail.
    float close = clamp(1.0 - length(g.xy + g.zw) * 900.0, 0.0, 1.0);
    if (close > 0.0) {
      float f = 0.0, w = 0.5;
      vec3 cp = p * 220.0;
      for (int i = 0; i < 5; i++) {
        vec3 c0 = floor(cp), c1 = fract(cp);
        c1 = c1 * c1 * (3.0 - 2.0 * c1);
        vec2 b0 = c0.xy + c0.z * 37.0, b1 = b0 + 37.0;
        float z0 = mix(mix(hash12(b0), hash12(b0 + vec2(1, 0)), c1.x), mix(hash12(b0 + vec2(0, 1)), hash12(b0 + vec2(1, 1)), c1.x), c1.y);
        float z1 = mix(mix(hash12(b1), hash12(b1 + vec2(1, 0)), c1.x), mix(hash12(b1 + vec2(0, 1)), hash12(b1 + vec2(1, 1)), c1.x), c1.y);
        f += w * mix(z0, z1, c1.z);
        w *= 0.55;
        cp = cp * 2.13 + 17.0;
      }
      cl = mix(cl, clamp(cl + (f - 0.52) * 1.5 * smoothstep(0.02, 0.45, cl) , 0.0, 1.0), close);
    }
    vec3 e = normalize(vec3(-n.y, n.x, 1e-6)), u = cross(n, e);
    vec2 shadowAt = vec2(dot(uSun, e) / max(length(p.xy), 0.1) * 0.159, -dot(uSun, u) * 0.318) * 0.0016 / max(sunUp, 0.12);
    float under = textureGrad(uCloud, uv + drift + shadowAt, g.xy, g.zw).r;
    vec3 sunTint = exp(-depthTo(p * 1.0002, uSun));
    float lit = max(sunUp, 0.0);
    vec3 skyLight = vec3(0.05, 0.09, 0.16) * smoothstep(-0.12, 0.35, sunUp);
    vec3 base = mix(day * 1.05, vec3(0.004, 0.017, 0.045) + day * 0.35, water);
    vec3 surf = base * (lit * sunTint * (1.0 - 0.62 * under) + skyLight);
    vec3 hv = normalize(v + uSun);
    float fres = 0.02 + 0.98 * pow(1.0 - max(dot(v, hv), 0.0), 5.0);
    float gl = pow(max(dot(n, hv), 0.0), 260.0) * 3.2 + pow(max(dot(n, hv), 0.0), 30.0) * 0.12;
    surf += water * sunTint * gl * (fres * 6.0 + 0.10) * step(0.0, sunUp) * (1.0 - under);
    float wrap = clamp(sunUp * 1.15 + 0.03, 0.0, 1.0);
    float thick = smoothstep(0.06, 0.95, cl);
    vec3 cloud = vec3(1.0) * (wrap * sunTint * (0.95 + 0.12 * thick) + skyLight * 0.8);
    ground = mix(surf, cloud, thick * 0.96) * shade;
    vec3 night = textureGrad(uNight, uv, g.xy, g.zw).rgb;
    float city = smoothstep(0.03, 0.55, max(night.r - night.b * 0.25, 0.0));
    ground += vec3(1.0, 0.70, 0.36) * city * 1.5 * smoothstep(0.06, -0.14, sunUp) * (1.0 - thick * 0.75);
    ground += (day + thick * 0.4) * vec3(0.0010, 0.0014, 0.0022);
    ground *= uGain;
#endif
#ifdef GAS
    vec3 tex;
    float lat = asin(clamp(p.z, -1.0, 1.0));
    if (uGas.x < 0.5) {
      vec2 uv = vec2(atan(p.y, p.x) * 0.15915494 + 0.5, 0.5 - lat * 0.31830989);
      vec3 dx = dFdx(p), dy = dFdy(p);
      float qq = max(dot(p.xy, p.xy), 1e-5), c = max(sqrt(qq), 1e-3);
      vec4 g = clamp(vec4((p.x * dx.y - p.y * dx.x) / qq * 0.159, -dx.z / c * 0.318, (p.x * dy.y - p.y * dy.x) / qq * 0.159, -dy.z / c * 0.318), -0.06, 0.06);
      tex = textureGrad(uMap, uv, g.xy, g.zw).rgb;
      tex = mix(tex, vec3(0.42, 0.40, 0.38), smoothstep(1.25, 1.45, abs(lat)));
      // The stitched photo runs cool: bring back the warm cream of the real disc.
      tex = pow(tex, vec3(1.08, 1.12, 1.28)) * vec3(1.12, 1.0, 0.84);
    } else {
      float s = p.z;
      float b = 0.0, w = 0.5, f = uGas.z;
      for (int i = 0; i < 5; i++) {
        b += w * sin(s * f + uGas.y * float(i + 1) + 0.12 * sin(atan(p.y, p.x) * float(2 + i) + uGas.y * 3.0) * w);
        w *= 0.62;
        f *= 1.93;
      }
      float k = clamp(0.5 + 0.42 * b, 0.0, 1.0);
      tex = mix(mix(uBand0, uBand1, smoothstep(0.0, 0.55, k)), uBand2, smoothstep(0.55, 1.0, k));
      tex *= mix(1.0, 0.86, smoothstep(0.7, 1.0, abs(s)));
    }
    float m0 = max(sunUp, 0.0), m = max(dot(n, v), 0.0);
    // Cloud decks darken towards the edge.
    float lit = m0 * pow(max(m0 * m, 1e-4), -0.12) * smoothstep(-0.01, 0.12, sunUp) * (0.55 + 0.45 * pow(m, 0.35));
    if (uRingSpan.y > 0.0) {
      vec3 pr = p / vec3(1.0, 1.0, uFlat);
      float t = -pr.z / (abs(uSun.z) < 1e-4 ? 1e-4 : uSun.z);
      float r = length((pr + uSun * t).xy), w = clamp(fwidth(r), 1e-4, 0.05);
      float through = exp(-ringAt(r, w).a * 2.1 / max(abs(uSun.z), 0.12));
      if (t > 0.0) shade *= mix(1.0, through, ringCover(r, w));
    }
    vec3 limb = mix(vec3(1.0), vec3(1.0, 0.82, 0.66), smoothstep(0.35, 0.0, sunUp));
    ground = tex * limb * (lit * shade + 0.0008) * uGas.w * uGain;
#endif
  }
  vec3 o = uO / vec3(1.0, 1.0, uFlat);
  // Air over the ground, and the bright rim beside it.
  vec3 rim = vec3(0.0), rimT = vec3(1.0);
  if (uAir.z > 0.0) rim = air(uO, normalize(ds), cover > 0.0 ? tHit * sqrt(A) : 1e9, dither, rimT);
  col = ground * cover * rimT + rim;
  float a = max(cover, 1.0 - dot(rimT, vec3(0.3333)));
#ifdef GAS
  float t = -o.z / (abs(d.z) < 1e-6 ? 1e-6 : d.z);
  vec3 rp = o + d * t;
  float r = length(rp.xy), w = clamp(fwidth(r), 1e-4, 0.12), whole = ringCover(r, w);
  if (uRingSpan.y > 0.0) {
    if (t > 0.0 && whole > 0.0) {
      vec4 ring = ringAt(r, w);
      float tau = ring.a * 2.1, mv = abs(d.z), ms = max(abs(uSun.z), 0.03);
      float seen = (1.0 - exp(-tau / max(mv, 0.03))) * whole;
      float sameSide = step(0.0, -d.z * uSun.z);
      // Lit face: light thrown back. Dark face: light that leaks through.
      float back = (1.0 - exp(-tau * (1.0 / mv + 1.0 / ms))) * ms / (ms + mv) * 1.55;
      float leak = abs(exp(-tau / ms) - exp(-tau / mv)) * ms / max(abs(ms - mv), 0.02) * 0.65;
      float fwd = 1.0 + 2.2 * pow(max(dot(d, uSun), 0.0), 6.0);
      vec3 rs = rp * vec3(1.0, 1.0, uFlat);
      float bs = dot(rs, normalize(uSun * vec3(1.0, 1.0, uFlat)));
      float gap = sqrt(max(dot(rs, rs) - bs * bs, 0.0));
      float dark = bs < 0.0 ? smoothstep(0.985, 1.012, gap) : 1.0;
      vec3 rc = ring.rgb * mix(leak * fwd, back, sameSide) * (dark * 0.985 + 0.015) * 1.35 * uGain * whole;
      float front = (cover > 0.0 && t > tHit) ? 1.0 - cover : 1.0;
      col = mix(col, col * (1.0 - seen) + rc, front);
      a = mix(a, 1.0 - (1.0 - a) * (1.0 - seen), front);
    }
  }
#endif
  outColor = vec4(col, a);
}
)";

static const char SUN_FS[] = R"(
uniform vec3 uX, uY, uZ, uO;
uniform float uC2, uPixel, uTime, uFade;
in vec2 vP;
out vec4 outColor;
float n3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 b = i.xy + i.z * 37.0, c = b + 37.0;
  return mix(mix(mix(hash12(b), hash12(b + vec2(1, 0)), f.x), mix(hash12(b + vec2(0, 1)), hash12(b + vec2(1, 1)), f.x), f.y),
             mix(mix(hash12(c), hash12(c + vec2(1, 0)), f.x), mix(hash12(c + vec2(0, 1)), hash12(c + vec2(1, 1)), f.x), f.y), f.z);
}
void main() {
  vec3 d = normalize(uX * vP.x + uY * vP.y - uZ);
  float B = dot(uO, d), near = sqrt(max(uC2 + 1.0 - B * B, 0.0)), tc = -B;
  if (tc < 0.0) discard;
  float px = uPixel * tc * 1.2;
  float cover = clamp(0.5 + (1.0 - near) / px, 0.0, 1.0);
  vec3 col = vec3(0.0);
  if (cover > 0.0) {
    float t = -B - sqrt(max(B * B - uC2, 0.0));
    vec3 p = normalize(uO + d * t);
    float mu = max(dot(p, -d), 0.0);
    // Measured limb darkening, stronger in blue.
    vec3 limb = 1.0 - vec3(0.52, 0.62, 0.76) * (1.0 - mu);
    float close = smoothstep(0.02, 0.0008, px);
    float g = n3(p * 60.0 + uTime * 0.02) * 0.5 + n3(p * 170.0 - uTime * 0.03) * 0.3 + n3(p * 480.0 + uTime * 0.05) * 0.2;
    float spot = smoothstep(0.80, 0.90, n3(p * 7.0 + 3.0)) * smoothstep(0.62, 0.35, abs(p.z)) * smoothstep(0.05, 0.15, abs(p.z));
    float web = abs(n3(p * 22.0 + 9.0) - 0.5);
    col = vec3(1.0, 0.86, 0.66) * limb * (1.0 + close * ((g - 0.5) * 0.85 + smoothstep(0.06, 0.0, web) * 0.22 * (1.2 - mu)));
    col *= 1.0 - spot * 0.75 * close;
    col *= mix(9.0, 1.15, close);
  }
  float r = max(near - 1.0, 0.0);
  vec3 q = normalize(uO + d * tc);
  float ray = 0.55 + 0.9 * n3(q * 5.0 + 2.0) * n3(q * 13.0);
  float halo = exp(-r * 5.0) * 0.42 * ray + 0.05 / (1.0 + r * r * 5.0);
  halo *= smoothstep(6.5, 2.0, near);
  col = col * cover + vec3(1.0, 0.80, 0.55) * halo * (1.0 - cover) * uFade;
  outColor = vec4(col, cover);
}
)";

static const char STAR_VS[] = R"(
layout(location = 0) in vec4 aStar; // direction, brightness
layout(location = 1) in vec3 aTint;
uniform mat4 uView;
uniform vec2 uSize; // pixels per unit, exposure
out vec4 vC;
void main() {
  gl_Position = uView * vec4(aStar.xyz, 0.0);
  gl_Position.z = 0.0;
  float b = aStar.w * uSize.y;
  float s = clamp(1.25 + sqrt(b) * 1.15, 1.3, 7.0);
  gl_PointSize = s * uSize.x;
  vC = vec4(aTint, min(b, 9.0) * 1.9 / (s * s) * 1.8);
}
)";
static const char STAR_FS[] = R"(
in vec4 vC;
out vec4 outColor;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = dot(q, q);
  outColor = vec4(vC.rgb * vC.a * max(exp(-r * 3.6) - 0.027, 0.0) * 1.6, 0.0);
}
)";

static const char MILKY_FS[] = R"(
uniform vec3 uX, uY, uZ; // eye axes in equatorial axes
uniform sampler2D uMap;
uniform float uBright;
in vec2 vP;
out vec4 outColor;
void main() {
  vec3 d = normalize(uX * vP.x + uY * vP.y - uZ);
  vec2 uv = vec2(0.5 - atan(d.y, d.x) * 0.15915494, 0.5 - asin(clamp(d.z, -1.0, 1.0)) * 0.31830989);
  vec3 c = textureLod(uMap, uv, 0.0).rgb;
  outColor = vec4(max(c - 0.004, 0.0) * uBright, 1.0);
}
)";

static const char GROUND_VS[] = R"(
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aLit;
uniform vec3 uCenter;
uniform vec4 uDetail;
uniform mat4 uProj;
uniform mat4 uLight;
out vec3 vRel, vNor, vDet, vShadow;
out vec2 vLit;
void main() {
  vRel = uCenter + aPos;
  vNor = aNor;
  vDet = uDetail.xyz + aPos;
  vLit = aLit;
  vShadow = (uLight * vec4(vRel, 1.0)).xyz;
  gl_Position = uProj * vec4(vRel, 1.0);
}
)";
static const char GROUND_FS[] = R"(
in vec3 vRel, vNor, vDet, vShadow;
in vec2 vLit;
uniform vec3 uCam;        // eye, body axes, radii
uniform float uMetre;     // metres in a radius
uniform float uPixel;
uniform vec4 uDetail;
uniform sampler2D uNoise;
uniform sampler2DShadow uShadowMap;
uniform float uHasShadow;
uniform vec4 uSite;       // place from the eye (m), radius; 0 = none
uniform vec4 uBlast;      // place under the engine, strength
uniform vec3 uTintA, uTintB;
uniform float uTime;
uniform float uMars;
uniform vec3 uSkyTint;
uniform vec4 uFlame;      // light of the flame: place, strength
out vec4 outColor;
vec4 tri(vec3 w, float size) {
  vec3 p = vDet / size;
  return texture(uNoise, p.yz) * w.x + texture(uNoise, p.zx) * w.y + texture(uNoise, p.xy) * w.z;
}
vec3 bump(vec3 n, vec3 w, float size, float k) {
  vec3 p = vDet / size;
  vec2 a = texture(uNoise, p.yz).yz - 0.5, b = texture(uNoise, p.zx).yz - 0.5, c = texture(uNoise, p.xy).yz - 0.5;
  vec3 g = vec3(0.0, a.x, a.y) * w.x + vec3(b.y, 0.0, b.x) * w.y + vec3(c.x, c.y, 0.0) * w.z;
  g -= n * dot(g, n);
  return n - g * k;
}
// Craters too small for the mesh at this range, on a lattice in metres that repeats with the wrapped place.
vec2 bowls(vec2 p, float cell, float seed) {
  vec2 q = p / cell, c = floor(q), slope = vec2(0.0);
  float n = 4096.0 / cell;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 k = c + vec2(i, j), m = mod(k, n);
    float h = hash12(m + seed), h2 = hash12(m * 1.7 + seed + 31.0), h3 = hash12(m.yx + seed * 3.0 + 7.0);
    vec2 d = q - k - 0.1 - 0.8 * vec2(h, h2);
    float size = 0.05 + 0.30 * h3 * h3 * h3, r = length(d) / size;
    if (r > 1.8) continue;
    float s = r < 1.0 ? smoothstep(0.0, 0.7, r) * (1.0 - smoothstep(0.84, 1.0, r)) : -0.35 * smoothstep(1.0, 1.08, r) * (1.8 - r);
    slope += d / max(r * size, 1e-4) * s * (0.15 + 0.85 * h * h);
  }
  return slope;
}
vec3 cratered(vec3 n, vec3 up, float dist, float k) {
  vec3 a = abs(up), e, u;
  vec2 q;
  if (a.x >= a.y && a.x >= a.z) { q = vDet.yz; e = vec3(0, 1, 0); u = vec3(0, 0, 1); }
  else if (a.y >= a.z) { q = vDet.zx; e = vec3(0, 0, 1); u = vec3(1, 0, 0); }
  else { q = vDet.xy; e = vec3(1, 0, 0); u = vec3(0, 1, 0); }
  vec2 s = vec2(0.0);
  float px = dist * uPixel, cell = 256.0;
  for (int i = 0; i < 5; i++) {
    float w = smoothstep(0.10, 0.03, px / cell) * smoothstep(0.8, 3.5, dist / cell);
    if (w > 0.0) s += bowls(q, cell, float(i) * 13.0 + 5.0) * w;
    cell *= 0.25;
  }
  vec3 g = e * s.x + u * s.y;
  g -= n * dot(g, n);
  return normalize(n - g * k * 0.62);
}
void main() {
  float dist = length(vRel);
  vec3 v = -vRel / dist;
  vec3 dir = normalize(uCam + vRel / uMetre);
  vec2 uv = mapUv(dir);
  vec4 g = mapGrad(dir);
  vec3 n = normalize(vNor);
  // Coarse ground takes its slopes from the finer relief map.
  float coarse = smoothstep(900.0, 4000.0, uDetail.w);
  vec3 up = dir;
  vec3 far = reliefNormal(up, uv, g);
  float grain = dist / uMetre * uPixel;
  n = normalize(mix(n, far, coarse));
  float rough = smoothstep(80.0, 500.0, uDetail.w);
  if (rough > 0.0 && uPits > 0.0) n = pitted(n, dir, grain, uPits * rough);
  vec3 w = pow(abs(up), vec3(4.0));
  w /= w.x + w.y + w.z;
  vec3 tex = mapAt(uMap, uv, g).rgb;
  float f1 = smoothstep(26000.0, 5000.0, dist), f2 = smoothstep(3200.0, 500.0, dist), f3 = smoothstep(260.0, 30.0, dist), f4 = smoothstep(42.0, 6.0, dist);
  float d0 = tri(w, 4096.0).x - 0.5;
  float d1 = (tri(w, 1024.0).x - 0.5) * mix(1.0, 0.35, smoothstep(1500.0, 7000.0, dist)) + d0 * 0.5, d2 = tri(w, 128.0).x - 0.5, d3 = tri(w, 16.0).x - 0.5;
  float tone = 1.0 + d1 * mix(0.20, 0.16, uMars) * f1 + d2 * 0.34 * f2 + d3 * 0.36 * f3;
  float bumpK = mix(1.0, 0.85, uMars);
  float mid = smoothstep(6000.0, 1200.0, dist);
  if (f1 > 0.0) n = bump(n, w, 2048.0, mix(0.16, 0.34, uMars) * f1);
  if (mid > 0.0) n = bump(n, w, 512.0, mix(0.20, 0.42, uMars) * mid);
  if (f2 > 0.0) n = bump(n, w, 64.0, 0.75 * f2 * bumpK);
  if (f3 > 0.0) n = bump(n, w, 8.0, 0.85 * f3 * bumpK);
  if (f4 > 0.0) n = bump(n, w, 1.0, 0.75 * f4);
  n = normalize(n);
  float bed = 0.0;
  if (uMars > 0.5) {
    // Pale bedrock with hard edges where the sand is thin, and wind ripples where it is deep.
    float d2b = tri(w, 256.0).x - 0.5, px = dist * uPixel;
    bed = smoothstep(0.02, 0.02 + clamp(px * 0.012, 0.035, 0.2), d1 * 0.8 + d2b * 0.55 + d2 * 0.30) * f1;
    vec3 e1 = normalize(cross(up, vec3(0.35, 0.2, 0.9))), e2 = cross(up, e1);
    float x = dot(vDet, e1) + (d2b * 60.0 + d2 * 26.0);
    float w1 = smoothstep(0.30, 0.08, px / 30.0), w2 = smoothstep(0.30, 0.08, px / 7.0) * f2;
    float slope = cos(x * 0.2094) * 0.20 * w1 + cos(x * 0.8976 + d3 * 3.0) * 0.16 * w2;
    n = normalize(n - e1 * slope * (1.0 - bed) * smoothstep(-0.30, 0.10, d2b + 0.05));
    // Cracks and ledges in the rock.
    n = bump(n, w, 24.0, 0.9 * bed * f2);
    n = normalize(n);
  }
  if (uPits > 0.0) n = cratered(n, up, dist, uPits * mix(1.0, 1.9, uMars));
  // Steep faces shed dust and show brighter rock.
  float steep = 1.0 - max(dot(normalize(vNor), up), 0.0);
  // Seen from close by, dust is browner than from orbit.
  tex = mix(tex, dot(tex, vec3(0.4, 0.45, 0.15)) * vec3(1.30, 0.98, 0.70), uMars * 0.55);
  tex *= tone * mix(uTintA, uTintB, clamp(d1 * 1.6 + 0.5, 0.0, 1.0)) * (1.0 + smoothstep(0.02, 0.25, steep) * 0.35);
  tex *= 1.0 - 0.22 * clamp(vLit.y, 0.0, 1.0);
  tex = mix(tex, tex * vec3(1.22, 1.30, 1.42), bed * 0.75);
  float shade = vLit.x;
  if (uHasShadow > 0.5 && all(greaterThan(vShadow, vec3(0.0))) && all(lessThan(vShadow.xy, vec2(1.0)))) {
    float s = 0.0;
    float z = vShadow.z > 1.0 ? 1.0 : vShadow.z;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += texture(uShadowMap, vec3(vShadow.xy + vec2(i, j) / 1024.0, z - 0.0004));
    shade *= s / 9.0;
  }
  float lit = rockLight(n, v, uSun, 0.75) * shade;
  vec3 sunTint = uAir.z > 0.0 ? exp(-depthTo(dir, uSun)) : vec3(1.0);
  float open = 0.5 + 0.5 * dot(n, up);
  vec3 sky = uSkyTint * open * (1.0 - 0.45 * max(vLit.y, 0.0)) * smoothstep(-0.15, 0.25, dot(up, uSun));
  // Light bounced between slopes keeps shadows from going dead black.
  vec3 bounce = tex * 0.055 * max(dot(up, uSun), 0.0) * (1.0 - open * 0.55) + 0.006 * max(dot(up, uSun) + 0.1, 0.0);
  vec3 lamp = vec3(0.0);
  if (uFlame.w > 0.0) {
    vec3 l = uFlame.xyz - vRel;
    float q = dot(l, l);
    lamp = vec3(1.0, 0.62, 0.34) * uFlame.w * max(dot(n, l) / sqrt(q), 0.0) * 60.0 / (q + 25.0);
  }
  vec3 col = tex * (lit * sunTint + sky + bounce + lamp + uShine * max(dot(n, uShineDir), 0.0) + 0.0015) * uRock.w * uGain;
  // Slopes that face a low Sun must not burn out when the exposure is set for flat ground.
  float glare = max(col.r, max(col.g, col.b));
  col *= min(1.0, (0.42 + (1.0 - exp(-max(glare - 0.42, 0.0) * 1.6)) * 0.42) / max(glare, 1e-4));
  if (uBlast.w > 0.0) {
    vec3 q = vRel - uBlast.xyz;
    float r = length(q);
    vec3 e1 = normalize(cross(up, vec3(0.3, 0.9, 0.2))), e2 = cross(up, e1);
    float ang = atan(dot(q, e2), dot(q, e1));
    float streak = texture(uNoise, vec2(ang * 1.2732, r * 0.012 - uTime * 0.9)).x * 0.7 + texture(uNoise, vec2(ang * 3.8197, r * 0.02 - uTime * 1.7)).x * 0.5;
    float sheet = smoothstep(1.5, 7.0, r) * exp(-r / 24.0) * uBlast.w * smoothstep(0.35, 0.95, streak);
    vec3 dust = mix(uTintA, uTintB, 0.5) * mix(vec3(0.34, 0.33, 0.31), vec3(0.50, 0.29, 0.17), uMars) * uGain * (0.35 + max(dot(up, uSun), 0.12) * 1.5) * sunTint;
    col = mix(col, dust, clamp(sheet, 0.0, 0.9));
  }
  if (uSite.w > 0.0) {
    vec3 q = vRel - uSite.xyz;
    q -= up * dot(q, up);
    float r = length(q), fw = max(fwidth(r), 0.02);
    float line = 0.0;
    line += smoothstep(fw * 1.5 + 0.35, 0.0, abs(r - uSite.w));
    float beat = fract(uTime * 0.35);
    line += smoothstep(fw * 1.5 + 0.5, 0.0, abs(r - uSite.w * (1.0 + beat * 1.6))) * (1.0 - beat) * 0.6;
    vec3 e1 = normalize(cross(up, vec3(0.0, 0.0, 1.0) + up.zxy * 0.01)), e2 = cross(up, e1);
    float cx = abs(dot(q, e1)), cy = abs(dot(q, e2));
    line += (smoothstep(fw + 0.2, 0.0, cx) * step(cy, uSite.w * 0.3) + smoothstep(fw + 0.2, 0.0, cy) * step(cx, uSite.w * 0.3));
    line *= clamp(uSite.w / (fw * 4.0), 0.0, 1.0) * step(r, uSite.w * 3.0);
    col = mix(col, vec3(0.25, 1.35, 1.05), clamp(line, 0.0, 1.0) * 0.8);
  }
  vec3 through;
  vec3 haze = air(uCam, -v, dist / uMetre, 0.5, through);
  outColor = vec4(col * through + haze, 1.0);
}
)";

static const char CRAFT_VS[] = R"(
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNor;
layout(location = 2) in vec2 aMat;
uniform vec3 uAt, uA, uB, uUp; // place and axes, view-independent (m)
uniform mat4 uProj;
uniform mat4 uLight;
out vec3 vRel, vNor, vLoc, vShadow;
flat out float vMat;
out float vAo;
void main() {
  vec3 p = uA * aPos.x + uB * aPos.y + uUp * aPos.z;
  vRel = uAt + p;
  vNor = uA * aNor.x + uB * aNor.y + uUp * aNor.z;
  vLoc = aPos;
  vMat = aMat.x;
  vAo = aMat.y;
  vShadow = (uLight * vec4(vRel, 1.0)).xyz;
  gl_Position = uProj * vec4(vRel, 1.0);
}
)";
static const char CRAFT_FS[] = R"(
in vec3 vRel, vNor, vLoc, vShadow;
flat in float vMat;
in float vAo;
uniform vec3 uSunDir;
uniform vec3 uSunTint;
uniform vec3 uDown;       // towards the nearest world
uniform vec3 uBounce;     // light coming from it
uniform vec3 uSkyLight;
uniform sampler2D uNoise;
uniform sampler2DShadow uShadowMap;
uniform float uGlow;      // engine
out vec4 outColor;
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (3.1416 * d * d); }
void main() {
  vec3 n = normalize(vNor), v = normalize(-vRel);
  if (dot(n, v) < 0.0) n = -n;
  vec3 base = vec3(0.8);
  float metal = 0.0, rough = 0.6;
  int m = int(vMat + 0.5);
  vec3 tn = texture(uNoise, vLoc.xy * 0.42 + vLoc.z * 0.31).xyz - 0.5;
  vec3 tm = texture(uNoise, vLoc.yz * 1.35 + vLoc.x * 0.77).xyz - 0.5;
  if (m == 0) { // gold foil
    base = vec3(1.0, 0.66, 0.28); metal = 1.0; rough = 0.30;
    n = normalize(n + (tn * 1.9 + tm * 1.1));
  } else if (m == 1) { // white paint and blankets
    base = vec3(0.80, 0.80, 0.78) * (0.92 + tm.x * 0.35); rough = 0.65;
    n = normalize(n + tm * 0.28);
  } else if (m == 2) { // dark metal
    base = vec3(0.16, 0.17, 0.19) * (1.0 + tm.x * 0.6); metal = 0.6; rough = 0.48;
  } else if (m == 3) { // solar cells
    vec2 q = fract(vLoc.xy * vec2(2.0, 2.0));
    float line = step(0.05, q.x) * step(0.05, q.y);
    base = mix(vec3(0.55, 0.56, 0.58), vec3(0.03, 0.045, 0.14) * (1.0 + tn.x), line); metal = 0.4; rough = 0.22;
  } else if (m == 4) { // aluminium
    base = vec3(0.74, 0.75, 0.77) * (1.0 + tm.x * 0.25); metal = 0.9; rough = 0.38;
    n = normalize(n + tm * 0.12);
  } else if (m == 5) { // nozzle
    base = vec3(0.10, 0.09, 0.085); metal = 0.7; rough = 0.4;
  } else if (m == 6) { // black thermal foil
    base = vec3(0.045, 0.043, 0.042); rough = 0.4; metal = 0.3;
    n = normalize(n + (tn + tm) * 0.8);
  } else if (m == 7) { // window
    base = vec3(0.02, 0.025, 0.03); rough = 0.08;
  } else { // red marking
    base = vec3(0.62, 0.10, 0.06); rough = 0.6;
  }
  float s = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) s += texture(uShadowMap, vec3(vShadow.xy + vec2(i, j) * 1.3 / 1024.0, vShadow.z - 0.0016));
  s /= 9.0;
  float nl = max(dot(n, uSunDir), 0.0), nv = max(dot(n, v), 0.03);
  vec3 h = normalize(uSunDir + v);
  vec3 f0 = mix(vec3(0.04), base, metal);
  vec3 F = f0 + (1.0 - f0) * pow(1.0 - max(dot(h, v), 0.0), 5.0);
  float a = rough * rough;
  float k = (rough + 1.0) * (rough + 1.0) / 8.0;
  float G = 1.0 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k) * 4.0);
  vec3 spec = min(F * ggx(max(dot(n, h), 0.0), a) * G, vec3(14.0));
  vec3 col = (base * (1.0 - metal) * 0.75 + spec * 0.75) * nl * s * uSunTint * 1.5;
  // What the metal mirrors: bright ground below, black or dusty sky above.
  vec3 r = reflect(-v, n);
  float low = smoothstep(-0.25, 0.35, dot(r, uDown)), face = 0.5 + 0.5 * dot(n, uDown);
  vec3 env = mix(uSkyLight, uBounce, low);
  vec3 amb = mix(uSkyLight, uBounce, face);
  col += (base * (1.0 - metal) * amb + (f0 + (1.0 - f0) * pow(1.0 - nv, 5.0) * (1.0 - rough)) * env) * vAo;
  col += vec3(1.0, 0.45, 0.16) * uGlow * smoothstep(0.0, 1.0, -n.z * 0.0 + (m == 5 ? 1.0 : 0.0)) * 0.9;
  outColor = vec4(col, 1.0);
}
)";
static const char DEPTH_VS[] = R"(
layout(location = 0) in vec3 aPos;
uniform vec3 uAt, uA, uB, uUp;
uniform mat4 uLight;
void main() {
  vec3 p = uAt + uA * aPos.x + uB * aPos.y + uUp * aPos.z;
  gl_Position = vec4((uLight * vec4(p, 1.0)).xyz * 2.0 - 1.0, 1.0);
}
)";
static const char DEPTH_FS[] = R"(
out vec4 outColor;
void main() { outColor = vec4(1.0); }
)";

static const char FLAME_VS[] = R"(
uniform vec3 uAt, uUp, uSide;
uniform vec3 uSize; // length, mouth, spread
uniform mat4 uProj;
out vec2 vQ;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  float w = mix(uSize.y, uSize.z, q.y);
  vec3 p = uAt - uUp * q.y * uSize.x + uSide * (q.x * 2.0 - 1.0) * w;
  vQ = vec2(q.x * 2.0 - 1.0, q.y);
  gl_Position = uProj * vec4(p, 1.0);
}
)";
static const char FLAME_FS[] = R"(
in vec2 vQ;
uniform float uPower, uTime, uAiry;
uniform sampler2D uNoise;
out vec4 outColor;
void main() {
  float y = vQ.y, x = abs(vQ.x);
  float n = texture(uNoise, vec2(vQ.x * 0.35, y * 0.5 - uTime * 2.6)).x;
  float body = pow(max(1.0 - x, 0.0), mix(1.4, 2.2, y)) * exp(-y * mix(4.2, 3.0, uAiry));
  float core = exp(-x * x * 40.0) * exp(-y * 9.0);
  vec3 c = mix(vec3(0.75, 0.52, 0.40), vec3(1.0, 0.62, 0.30), uAiry) * body * (0.65 + 0.7 * n) + vec3(1.0, 0.86, 0.72) * core * 2.4;
  outColor = vec4(c * uPower * 1.25 * smoothstep(1.0, 0.75, y), 0.0);
}
)";

static const char DUST_VS[] = R"(
layout(location = 0) in vec4 aP; // place from the eye (m), alpha
layout(location = 1) in float aS;
uniform mat4 uProj;
uniform float uH;
out float vA;
void main() {
  gl_Position = uProj * vec4(aP.xyz, 1.0);
  gl_PointSize = clamp(aS * uH / max(gl_Position.w, 0.1), 1.0, 160.0);
  vA = aP.w;
}
)";
static const char DUST_FS[] = R"(
in float vA;
uniform vec3 uTint;
uniform float uHard; // 1: a solid scrap, not a puff
out vec4 outColor;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float a = max(1.0 - dot(q, q), 0.0);
  a *= a * vA;
  vec3 c = uTint;
  if (uHard > 0.5) { // a torn plate, tumbling: vA is its angle
    float s = sin(vA), k = cos(vA);
    q = mat2(k, s, -s, k) * q;
    float thin = 0.18 + 0.5 * abs(sin(vA * 1.7));
    a = 1.0 - smoothstep(0.5, 0.62, max(abs(q.x + q.y * 0.35), abs(q.y) / thin * 0.6));
    c *= 0.25 + 0.9 * abs(cos(vA * 1.7));
  }
  outColor = vec4(c * a, a);
}
)";

static const char LINE_VS[] = R"(
layout(location = 0) in vec4 aP; // clip xy, across, along
layout(location = 1) in vec4 aC;
out vec2 vQ;
out vec4 vC;
void main() {
  gl_Position = vec4(aP.xy, 0.0, 1.0);
  vQ = aP.zw;
  vC = aC;
}
)";
static const char LINE_FS[] = R"(
in vec2 vQ;
in vec4 vC;
out vec4 outColor;
void main() {
  float a = smoothstep(1.0, 0.35, abs(vQ.x)) * vC.a;
  outColor = vec4(vC.rgb * a, a * 0.75);
}
)";

// Last pass: bloom in, film curve, a little grain.
static const char POST_FS[] = R"(
uniform sampler2D uHdr, uBloom;
uniform vec4 uGlare;  // sun on screen xy, strength, aspect
uniform float uExposure, uTime;
in vec2 vP;
out vec4 outColor;
vec3 film(vec3 x) {
  // Narkowicz fit, softened so that bright worlds keep their colour.
  x *= 0.72;
  vec3 c = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  return c;
}
void main() {
  vec2 uv = vP * 0.5 + 0.5;
  vec3 c = texture(uHdr, uv).rgb;
  c = c + texture(uBloom, uv).rgb * 0.16;
  if (uGlare.z > 0.0) {
    vec2 q = (vP - uGlare.xy) * vec2(uGlare.w, 1.0);
    float r = length(q), a = atan(q.y, q.x);
    float star = pow(abs(cos(a * 3.0 + 0.4)), 90.0) * exp(-r * 5.0) * 0.55 + pow(abs(cos(a * 3.0 + 0.4 + 0.52)), 160.0) * exp(-r * 8.0) * 0.35;
    float halo = exp(-r * 7.0) * 0.55 + 0.02 / (0.06 + r * r * 6.0) * 0.6;
    c += vec3(1.0, 0.86, 0.68) * (star + halo) * uGlare.z;
  }
  c = film(c * uExposure);
  c = pow(c, vec3(1.0 / 2.2));
  float vig = 1.0 - 0.22 * smoothstep(0.5, 1.6, length(vP));
  c *= vig;
  c += (hash12(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) / 160.0;
  outColor = vec4(c, 1.0);
}
)";
static const char DOWN_FS[] = R"(
uniform sampler2D uHdr;
uniform vec3 uStep; // texel, threshold
in vec2 vP;
out vec4 outColor;
void main() {
  vec2 uv = vP * 0.5 + 0.5, d = uStep.xy;
  vec3 c = texture(uHdr, uv).rgb * 0.25;
  c += (texture(uHdr, uv + d * vec2(1, 1)).rgb + texture(uHdr, uv + d * vec2(-1, 1)).rgb + texture(uHdr, uv + d * vec2(1, -1)).rgb + texture(uHdr, uv + d * vec2(-1, -1)).rgb) * 0.125;
  c += (texture(uHdr, uv + d * vec2(2, 0)).rgb + texture(uHdr, uv - d * vec2(2, 0)).rgb + texture(uHdr, uv + d * vec2(0, 2)).rgb + texture(uHdr, uv - d * vec2(0, 2)).rgb) * 0.0625;
  if (uStep.z > 0.0) {
    c = min(c, vec3(24.0));
    float l = max(c.r, max(c.g, c.b));
    c *= max(l - uStep.z, 0.0) / max(l, 1e-4);
  }
  outColor = vec4(c, 1.0);
}
)";
static const char UP_FS[] = R"(
uniform sampler2D uHdr;
uniform vec3 uStep;
in vec2 vP;
out vec4 outColor;
void main() {
  vec2 uv = vP * 0.5 + 0.5, d = uStep.xy;
  vec3 c = texture(uHdr, uv).rgb * 4.0;
  c += (texture(uHdr, uv + vec2(d.x, 0)).rgb + texture(uHdr, uv - vec2(d.x, 0)).rgb + texture(uHdr, uv + vec2(0, d.y)).rgb + texture(uHdr, uv - vec2(0, d.y)).rgb) * 2.0;
  c += texture(uHdr, uv + d).rgb + texture(uHdr, uv - d).rgb + texture(uHdr, uv + vec2(d.x, -d.y)).rgb + texture(uHdr, uv + vec2(-d.x, d.y)).rgb;
  outColor = vec4(c / 16.0 * uStep.z, 1.0);
}
)";
static const char FULL_VS[] = R"(
out vec2 vP;
void main() {
  vP = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(vP, 0.0, 1.0);
}
)";
