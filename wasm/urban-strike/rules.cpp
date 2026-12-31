#include "core.h"
const Weapon weapons[3] = {
    {30,
     120,
     29,
     2.25,
     760,
     2.32,
     1.92,
     0.021,
     0.0032,
     54,
     6.6,
     {{0.70, 0.02},
      {0.82, -0.08},
      {0.91, 0.10},
      {1.05, -0.16},
      {1.11, -0.08},
      {1.18, 0.18},
      {1.20, 0.25},
      {1.16, 0.18},
      {1.10, -0.12},
      {1.04, -0.24},
      {1.00, -0.28},
      {0.96, 0.14}}},
    {30,
     90,
     36,
     2.1,
     610,
     2.72,
     2.28,
     0.026,
     0.0042,
     51,
     6.15,
     {{1.05, 0.04},
      {1.24, -0.18},
      {1.38, 0.22},
      {1.48, 0.30},
      {1.52, -0.28},
      {1.55, -0.38},
      {1.48, 0.34},
      {1.40, 0.45},
      {1.34, 0.22},
      {1.28, -0.42},
      {1.22, -0.36},
      {1.18, 0.28}}},
    {30,
     150,
     23,
     2,
     860,
     2.1,
     1.68,
     0.018,
     0.0048,
     57,
     7.2,
     {{0.48, -0.03},
      {0.54, 0.06},
      {0.61, -0.08},
      {0.66, 0.10},
      {0.69, 0.13},
      {0.72, -0.16},
      {0.71, -0.20},
      {0.68, 0.18},
      {0.64, 0.14},
      {0.61, -0.12},
      {0.58, -0.08},
      {0.55, 0.10}}},
};
// Building/crate movement bounds are the web/Unity map; low barriers block
// shots only.
const Box boxes[16] = {{-35, -35, -13, -18, 18},
                       {-8, -35, 7, -22, 27},
                       {14, -35, 35, -14, 22},
                       {-35, -11, -22, 7, 14},
                       {21, -8, 35, 11, 20},
                       {-35, 16, -17, 35, 25},
                       {-10, 23, 8, 35, 16},
                       {16, 17, 35, 35, 30},
                       {-8, -8, -3, -1, 2.2},
                       {4, 5, 9, 10, 2.2},
                       {-11.8, -4.3, -8.2, -3.7, 1.1},
                       {-6.8, -4.3, -3.2, -3.7, 1.1},
                       {6.7, 10.2, 7.3, 13.8, 1.1},
                       {10.7, 10.2, 11.3, 13.8, 1.1},
                       {-17.8, 11.7, -14.2, 12.3, 1.1},
                       {15.2, -11.3, 18.8, -10.7, 1.1}};
static const V enemySpawns[6] = {{-18, 0, -23}, {2, 0, -29}, {21, 0, -19},
                                 {-24, 0, -2},  {25, 0, 7},  {10, 0, -16}};
static const V playerSpawns[3] = {{0, 1.72, 18}, {-8, 1.72, 20}, {9, 1.72, 18}};
Match game;
static int events;
static constexpr float DEG = PI / 180;
enum {
  SHOT = 1,
  HIT = 2,
  KILL = 4,
  HURT = 8,
  RELOAD = 16,
  CAPTURE = 32,
  FINISH = 64,
  SWAP = 128,
  ENEMY_SHOT = 256,
  JUMP = 512
};
static float approach(float x, float amount) {
  return x > 0 ? tmax(0.f, x - amount) : tmin(0.f, x + amount);
}
static bool collides(float x, float z, float r) {
  for (int i = 0; i < 10; i++) {
    const auto &b = boxes[i];
    if (x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1)
      return true;
  }
  return false;
}
static void move(V &p, float dx, float dz, float r) {
  float nx = clampt(p.x + dx, -43.f, 43.f);
  if (!collides(nx, p.z, r))
    p.x = nx;
  float nz = clampt(p.z + dz, -43.f, 43.f);
  if (!collides(p.x, nz, r))
    p.z = nz;
}
V forward() {
  float y = (game.yaw + game.recoilY) * DEG,
        p = (game.pitch + game.recoilP) * DEG;
  return {fsin(y) * fcos(p), fsin(p), fcos(y) * fcos(p)};
}
float wallDistance(V o, V d, float maximum) {
  for (const auto &b : boxes) {
    float near = 0, far = maximum;
    float origins[3] = {o.x, o.y, o.z}, dirs[3] = {d.x, d.y, d.z},
          low[3] = {b.x0, 0, b.z0}, high[3] = {b.x1, b.height, b.z1};
    bool miss = false;
    for (int k = 0; k < 3; k++) {
      if (fabs1(dirs[k]) < 1e-7f) {
        if (origins[k] < low[k] || origins[k] > high[k])
          miss = true;
      } else {
        float a = (low[k] - origins[k]) / dirs[k],
              c = (high[k] - origins[k]) / dirs[k];
        near = tmax(near, tmin(a, c));
        far = tmin(far, tmax(a, c));
      }
    }
    if (!miss && near <= far && far > 0)
      maximum = tmin(maximum, near);
  }
  if (d.y < 0)
    maximum = tmin(maximum, -o.y / d.y);
  return maximum;
}
static float sphere(V o, V d, V c, float r) {
  V off = o - c;
  float b = dot(off, d), disc = b * b - dot(off, off) + r * r;
  if (disc < 0)
    return -1;
  float n = -b - fsqrt(disc), f = -b + fsqrt(disc);
  return n >= 0 ? n : f >= 0 ? f : -1;
}
EXPORT void stage_open(int stage, unsigned seed) {
  game = Match{};
  auto &g = game;
  g.stage = clampt(stage, 0, 19);
  g.dice.s = seed;
  g.player = playerSpawns[0];
  g.yaw = 180;
  g.stance = 1.72;
  g.hp = 100;
  g.armor = 50;
  g.respawn = -1;
  g.nextSim = 4;
  g.lastShot = -9;
  for (int i = 0; i < 3; i++) {
    g.mag[i] = weapons[i].mag;
    g.reserve[i] = weapons[i].reserve;
  }
  for (int i = 0; i < 6; i++)
    g.bots[i] = {enemySpawns[i],     100, 0, 1.8f + i * .35f,
                 i % 2 ? 1.f : -1.f, 0};
  events = 0;
}
EXPORT void controls(float x, float y, int fire, int ads, int sprint,
                     int crouch, int touch) {
  auto &g = game;
  g.mx = clampt(x, -1.f, 1.f);
  g.my = clampt(y, -1.f, 1.f);
  g.fire = fire;
  g.ads = ads;
  g.sprint = sprint && y > .3 && !fire;
  g.crouch = crouch;
  g.touch = touch;
}
EXPORT void look(float yaw, float pitch) {
  game.yaw += yaw;
  game.pitch = clampt(game.pitch + pitch, -70.f, 70.f);
}
EXPORT void reload() {
  auto &g = game;
  const auto &w = weapons[g.weapon];
  if (g.status || g.reloading || g.mag[g.weapon] >= w.mag ||
      g.reserve[g.weapon] <= 0 || g.respawn > g.t)
    return;
  g.reloading = true;
  g.reloadEnd = g.t + (g.mag[g.weapon] > 0 ? w.tactical : w.reload);
  events |= RELOAD;
}
EXPORT void swap(int i) {
  auto &g = game;
  if (i < 0 || i > 2 || i == g.weapon || g.status)
    return;
  g.weapon = i;
  g.reloading = false;
  g.shotIndex = 0;
  g.recoilP = g.recoilY = 0;
  events |= SWAP;
}
EXPORT void jump() { game.jumpPressed = true; }
static void fire() {
  auto &g = game;
  const auto &w = weapons[g.weapon];
  if (g.reloading || g.sprint || g.t - g.lastShot < 60 / w.rpm)
    return;
  if (g.mag[g.weapon] <= 0) {
    reload();
    return;
  }
  g.lastShot = g.t;
  g.mag[g.weapon]--;
  g.shots++;
  events |= SHOT;
  g.muzzle = .05;
  int k = g.shotIndex++, cycle = k / 12;
  float rp = w.recoil[k % 12][0] * (1 + tmin(cycle, 2) * .08f),
        ry = w.recoil[k % 12][1] * (1 + tmin(cycle, 2) * .12f);
  g.recoilP += rp * .55f;
  g.recoilY += ry * .55f;
  g.pitch = clampt(g.pitch + rp * .18f, -70.f, 70.f);
  g.yaw += ry * .18f;
  float spread = (g.ads ? w.ads : w.hip) *
                 (g.mx * g.mx + g.my * g.my > .01 ? 1.55f : 1) *
                 (g.crouch ? .72f : 1);
  float a = g.dice.next() * 2 * PI, rad = fsqrt(g.dice.next()) * spread;
  V f = forward(),
    r = {fcos((g.yaw + g.recoilY) * DEG), 0, -fsin((g.yaw + g.recoilY) * DEG)},
    up = cross(f, r);
  V d = unit(f + r * (fcos(a) * rad) + up * (fsin(a) * rad));
  float best = wallDistance(g.player, d, 105);
  int target = -1;
  bool head = false;
  for (int i = 0; i < 6; i++) {
    auto &b = g.bots[i];
    if (b.deadUntil > g.t || b.hp <= 0)
      continue;
    float dh = sphere(g.player, d, b.pos + V{0, 1.69, 0}, .21),
          db = sphere(g.player, d, b.pos + V{0, 1.03, 0}, .43);
    if (dh >= 0 && dh < best) {
      best = dh;
      target = i;
      head = true;
    }
    if (db >= 0 && db < best) {
      best = db;
      target = i;
      head = false;
    }
  }
  if (target < 0)
    return;
  g.hits++;
  g.hit = .13;
  events |= HIT;
  float start = g.weapon == 2 ? 22 : 34, end = g.weapon == 2 ? 58 : 86;
  float falloff =
      best <= start ? 1 : tmax(.62f, 1 - (best - start) / (end - start) * .38f);
  auto &b = g.bots[target];
  b.hp -= ffloor(w.damage * (head ? w.head : 1) * falloff + .5f);
  if (b.hp > 0)
    return;
  b.hp = 0;
  b.deadUntil = g.t + 2.7f;
  g.kills++;
  g.streak++;
  g.blue++;
  g.score += 100 + (head ? 50 : 0) + tmin(g.streak, 5) * 10;
  events |= KILL;
}
static void assist(float dt) {
  auto &g = game;
  V f = forward(), best{};
  float closest = fcos(4 * DEG);
  bool found = false;
  for (const auto &b : g.bots) {
    if (b.hp <= 0 || b.deadUntil > g.t)
      continue;
    V d = unit(b.pos + V{0, 1.2, 0} - g.player);
    float a = dot(f, d);
    if (a > closest) {
      closest = a;
      best = d;
      found = true;
    }
  }
  // A small cross-product correction keeps touch aim within the original
  // four-degree cone.
  if (found) {
    V r = {fcos(g.yaw * DEG), 0, -fsin(g.yaw * DEG)};
    g.yaw += dot(best, r) / DEG * dt * 2.2f;
    g.pitch += (best.y - f.y) / DEG * dt * 2.2f;
  }
}
EXPORT int tick(float dt) {
  auto &g = game;
  if (g.status)
    return 0;
  if (!(dt > 0))
    return 0;
  dt = tmin(dt, .05f);
  g.t += dt;
  g.muzzle = tmax(0.f, g.muzzle - dt);
  g.hit = tmax(0.f, g.hit - dt);
  g.damage = tmax(0.f, g.damage - dt);
  bool dead = g.respawn > g.t;
  if (g.respawn > 0 && !dead) {
    g.respawn = -1;
    g.player = playerSpawns[g.deaths % 3];
    g.yaw = 180;
    g.pitch = 0;
    g.hp = 100;
    g.armor = 50;
    for (int i = 0; i < 3; i++) {
      g.mag[i] = weapons[i].mag;
      g.reserve[i] = tmax(g.reserve[i], weapons[i].reserve / 2);
    }
  }
  if (!dead) {
    const auto &w = weapons[g.weapon];
    if (g.reloading && g.t >= g.reloadEnd) {
      int load = tmin(w.mag - g.mag[g.weapon], g.reserve[g.weapon]);
      g.mag[g.weapon] += load;
      g.reserve[g.weapon] -= load;
      g.reloading = false;
    }
    float speed = w.speed * (g.sprint   ? 1.52f
                             : g.crouch ? .55f
                             : g.ads    ? .72f
                                        : 1);
    float yr = g.yaw * DEG;
    V mv = {fsin(yr) * g.my + fcos(yr) * g.mx, 0,
            fcos(yr) * g.my - fsin(yr) * g.mx};
    if (len(mv) > 1)
      mv = unit(mv);
    move(g.player, mv.x * speed * dt, mv.z * speed * dt, .34);
    if (g.jumpPressed && g.jump <= .001 && !g.crouch) {
      g.vy = 4.8;
      events |= JUMP;
    }
    g.vy -= 13 * dt;
    g.jump = tmax(0.f, g.jump + g.vy * dt);
    if (g.jump <= 0)
      g.vy = 0;
    g.stance = mixf(g.stance, g.crouch ? 1.12f : 1.72f, tmin(1.f, dt * 15));
    g.player.y = g.stance + g.jump;
    if (g.fire)
      fire();
    else
      g.shotIndex = 0;
    if (g.touch && g.fire)
      assist(dt);
  }
  g.jumpPressed = false;
  g.recoilP = approach(g.recoilP, dt * 9);
  g.recoilY = approach(g.recoilY, dt * 6);
  float tier = g.stage / 19.f;
  int objective = 0;
  for (int i = 0; i < 6; i++) {
    auto &b = g.bots[i];
    if (b.deadUntil > g.t)
      continue;
    if (b.hp <= 0) {
      b.pos = enemySpawns[(i + (int)g.t) % 6];
      b.hp = 100;
    }
    V delta = {g.player.x - b.pos.x, 0, g.player.z - b.pos.z};
    float dist = len(delta);
    V f = unit(delta), r = {f.z, 0, -f.x};
    float amount = dist > 10 + i * 1.5 ? 1
                   : dist < 5          ? -.6
                                       : 0,
          bs = (1.45f + i % 3 * .15f) * (1 + .35f * tier);
    b.flip -= dt;
    if (b.flip <= 0) {
      b.flip = 2.5f + i * .4f;
      b.strafe = -b.strafe;
    }
    V mv = (f * amount + r * (b.strafe * .36f)) * (bs * dt);
    move(b.pos, mv.x, mv.z, .36);
    if (len(b.pos) < 5.2)
      objective++;
    if (dist < 43 && g.t >= b.nextShot && !dead) {
      float phase = i * .17f + g.t * .13f;
      b.nextShot =
          g.t + (.52f + phase - ffloor(phase / .5f) * .5f) * (1 - .35f * tier);
      V o = b.pos + V{0, 1.6, 0}, d = g.player - o;
      float distance = len(d);
      if (wallDistance(o, unit(d), distance) < distance - .01)
        continue;
      events |= ENEMY_SHOT;
      float chance = tmax(.12f, .40f - dist * .0075f - (g.sprint ? .1f : 0)) *
                     (1 + .6f * tier);
      if ((fsin(g.t * 17.73f + i * 8.12f) + 1) / 2 < chance) {
        float dmg = 5 + i % 3 + ffloor(4 * tier + .5f),
              absorb = tmin(g.armor, __builtin_ceilf(dmg * .58f));
        g.armor -= absorb;
        g.hp -= dmg - absorb;
        g.damage = .22;
        events |= HURT;
        if (g.hp <= 0) {
          g.deaths++;
          g.red++;
          g.streak = 0;
          g.hp = 0;
          g.respawn = g.t + 2.2f;
          g.reloading = false;
        }
      }
    }
  }
  bool on =
      fsqrt(g.player.x * g.player.x + g.player.z * g.player.z) < 5.2 && !dead;
  g.contested = on && objective > 0;
  g.capturing = on && objective == 0;
  if (g.capturing) {
    g.objTick += dt;
    if (g.objTick >= 4) {
      g.objTick = 0;
      g.blue++;
      g.score += 75;
      events |= CAPTURE;
    }
  } else
    g.objTick = tmax(0.f, g.objTick - dt * .5f);
  if (g.t >= g.nextSim) {
    if (fsin(g.t * 2.17f) > -.12f)
      g.blue++;
    else
      g.red++;
    g.nextSim += 3.2f + (fsin(g.t) + 1) * .9f;
  }
  if (g.t >= 120 || g.blue >= 40 || g.red >= 40) {
    g.status = g.blue > g.red ? 1 : 2;
    if (g.status == 1) {
      g.stars = 1 + (g.blue - g.red >= 8) + (g.deaths <= 2);
      g.score += g.stars * 100;
    }
    events |= FINISH;
  }
  int ev = events;
  events = 0;
  return ev;
}
static float hud[26], botData[30];
EXPORT float *hud_ptr() {
  auto &g = game;
  float data[] = {g.t,
                  g.hp,
                  g.armor,
                  (float)g.mag[g.weapon],
                  (float)g.reserve[g.weapon],
                  (float)g.blue,
                  (float)g.red,
                  (float)g.score,
                  (float)g.kills,
                  (float)g.deaths,
                  (float)g.shots,
                  (float)g.hits,
                  (float)g.status,
                  (float)g.stars,
                  g.player.x,
                  g.player.y,
                  g.player.z,
                  g.yaw,
                  g.pitch,
                  (float)g.reloading,
                  (float)g.weapon,
                  g.respawn,
                  g.hit,
                  g.damage,
                  (float)g.capturing,
                  (float)g.contested};
  for (int i = 0; i < 26; i++)
    hud[i] = data[i];
  return hud;
}
EXPORT float *bots_ptr() {
  for (int i = 0; i < 6; i++) {
    auto &b = game.bots[i];
    botData[i * 5] = b.pos.x;
    botData[i * 5 + 1] = b.pos.y;
    botData[i * 5 + 2] = b.pos.z;
    botData[i * 5 + 3] = b.hp;
    botData[i * 5 + 4] = b.deadUntil;
  }
  return botData;
}
// Read-only visibility for replay tools; uses the same occluders as live
// hit-scan.
EXPORT int visible(int index) {
  if (index < 0 || index >= 6)
    return 0;
  const auto &b = game.bots[index];
  if (b.hp <= 0 || b.deadUntil > game.t)
    return 0;
  V d = b.pos + V{0, 1.2, 0} - game.player;
  float distance = len(d);
  return wallDistance(game.player, unit(d), distance) >= distance - .01f;
}
