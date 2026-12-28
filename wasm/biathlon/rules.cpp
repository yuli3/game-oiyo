// The rules of Biathlon, taken over from the Unity build (prototypes/biathlon-unity, BiathlonPlayer.cs).
//
// Holding pushes and lifts the heart rate; letting go glides and lets it ease. At the range the sight sways with the
// breath and trembles with the heart. Five chapters of six stages each add one thing: lying down, a steady crosswind,
// gusts that change with every shot, standing up, and a target that slides from side to side.
// The noise is seeded, so a run can be repeated exactly. The rival is a real run of the autopilot, not a number.
#include "core.h"

namespace {
constexpr double REST = 70, MAX_HR = 195, PUSH = 3, DRAG = 0.25, GLIDE = 0.4, HR_UP = 8, HR_EASE = 0.18, HR_EASE_RANGE = 0.3;
constexpr double PENALTY = 10, SWAY_W = 2.2, BREATH_W = 1.3, TREMOR_TAU = 0.25, AIM_TIME = 0.6, TICK = 1.0 / 240;

double sway_for(double hr) { return 2 + 0.2 * (hr - REST); }
double tremor_for(double hr) { return 0.35 * tmax(0.0, hr - REST) + 0.6 * tmax(0.0, hr - 120); }
} // namespace

Racer me;

double Racer::rand() {
  rng += 0x6d2b79f5U;
  uint32_t q = rng;
  q = (q ^ (q >> 15)) * (q | 1U);
  q ^= q + (q ^ (q >> 7)) * (q | 61U);
  return (q ^ (q >> 14)) / 4294967296.0;
}
double Racer::gauss() {
  double u = tmax(1e-9, rand()), w = rand();
  return dsqrt(-2 * js_log(u)) * dcos(2 * PI * w);
}
void Racer::new_wind() {
  if (st.chapter == WIND) wind = (st.k % 2 == 0 ? 1 : -1) * (3 + st.k * 0.9);
  else if (st.index == 27) wind = -2;
  else if (st.chapter == GUSTS) wind = (rand() * 2 - 1) * (4 + st.k * 1.1);
  else wind = 0;
  // The Unity build let gusts push the sight so far that a calm shooter could never hit. Keep the target in reach.
  double most = radius() * 0.35 + 2;
  wind = clampt(wind, -most, most);
}
void Racer::start(const Stage &s, uint32_t seed) {
  *this = {};
  st = s;
  hr = REST + 20;
  rng = seed;
}
double Racer::radius() const { return st.radius * (st.chapter == STANDING ? 0.88 : st.index >= 27 ? 0.8 : 1); }
double Racer::plate() const {
  if (st.chapter != MOVING) return 0;
  // Slower than the breath: at the same pace the two lock together and the sight never meets the target.
  return (7 + st.k * 1.4) * dsin((0.7 + st.k * 0.06) * range_t);
}
double Racer::sight_x() const { return sway_for(hr) * dsin(SWAY_W * range_t) + tx + wind; }
double Racer::sight_y() const { return (st.chapter == STANDING ? 6.5 : 4) * dsin(BREATH_W * range_t + 0.7) + ty; }
double Racer::off() const {
  double x = sight_x() - plate(), y = sight_y();
  return dsqrt(x * x + y * y);
}

int Racer::fire() {
  if (phase != RANGE || range_t < AIM_TIME) return 0;
  bool hit = off() <= radius();
  marks[shot] = {(float)(sight_x() - plate()), (float)sight_y(), hit};
  new_wind();
  shot++;
  if (hit) hits++;
  else {
    misses++;
    penalty += PENALTY;
  }
  int ev = hit ? EV_HIT : EV_MISS;
  if (shot >= SHOTS) {
    phase = SKI;
    leg++;
    d = 0;
    ev |= EV_LEAVE;
  }
  return ev;
}

int Racer::step(double dt) {
  if (phase == DONE) return 0;
  int n = tmax(1, (int)__builtin_ceil(dt / TICK - 1e-9));
  double h = dt / n, rh = dsqrt(h);
  double ease = js_exp(-HR_EASE * h), ease_range = js_exp(-HR_EASE_RANGE * h);
  int ev = 0;
  for (int k = 0; k < n; k++) {
    t += h;
    if (phase == RANGE) {
      range_t += h;
      hr = REST + (hr - REST) * ease_range;
      double sig = tremor_for(hr);
      tx += -tx / TREMOR_TAU * h + sig * rh * gauss();
      ty += -ty / TREMOR_TAU * h + sig * 0.6 * rh * gauss();
      continue;
    }
    if (pushing) {
      v += (PUSH - DRAG * v) * h;
      hr = tmin(MAX_HR, hr + HR_UP * h);
    } else {
      v = tmax(0.0, v - (GLIDE + DRAG * v) * h);
      hr = REST + (hr - REST) * ease;
    }
    trail += v * h;
    if (penalty > 0) {
      penalty = tmax(0.0, penalty - h);
      continue;
    }
    d += v * h;
    if (d < st.leg) continue;
    d = st.leg;
    if (leg >= st.legs - 1) {
      phase = DONE;
      won = t <= st.goal;
      return ev | EV_FINISH;
    }
    phase = RANGE;
    pushing = false;
    v = range_t = tx = ty = 0;
    shot = 0;
    new_wind();
    ev |= EV_RANGE;
  }
  return ev;
}

int Racer::stars() const {
  if (phase != DONE || !won) return 0;
  return t <= st.goal * 0.95 ? 3 : t <= st.goal * 0.975 ? 2 : 1;
}

// ---- The autopilot: sets the rival's time, skis as the rival, and proves in the tests that a stage can be won ----
namespace {
struct Pilot {
  double cap = 160, calm = 92, aim = 0.55;
  int lag = 6; // frames from seeing the sight on the target to the shot; 6 is a tenth of a second
  bool spray = false;
};
constexpr int TRACE = 2400; // tenths of a second
struct Trace {
  float course[TRACE];
  uint8_t doing[TRACE];
  int n;
  double time;
};
Trace shown;

Racer run_pilot(const Stage &st, uint32_t seed, const Pilot &p, Trace *trace) {
  Racer r;
  r.start(st, seed);
  int pending = -1, frame = 0;
  bool go = true;
  if (trace) trace->n = 0;
  while (r.phase != DONE && r.t < 235) {
    if (trace && frame % 6 == 0 && trace->n < TRACE) {
      trace->course[trace->n] = (float)(r.leg * st.leg + r.d);
      trace->doing[trace->n++] = r.phase == RANGE ? 1 : r.penalty > 0 ? 2 : 0;
    }
    frame++;
    if (r.phase == SKI) {
      if (r.hr >= p.cap) go = false;
      else if (r.hr <= p.cap - 12) go = true;
      r.push(go);
    } else if (pending > 0) {
      if (--pending == 0) {
        r.fire();
        pending = -1;
      }
    } else if (r.range_t >= AIM_TIME) {
      if (p.spray || (r.hr <= p.calm && r.off() <= r.radius() * p.aim)) {
        if (p.lag <= 0) r.fire();
        else pending = p.lag;
      }
    }
    r.step(1.0 / 60);
  }
  if (trace) trace->time = r.t;
  return r;
}

Stage base_stage(int i, uint32_t seed) {
  Stage s = {};
  s.index = i;
  s.k = i % 6;
  s.chapter = (Chapter)(i / 6);
  s.legs = i < 15 ? 2 : 3;
  s.leg = 130 + (i % 15) * 5;
  s.radius = tmax(6.0, 10 - i * 0.14);
  s.seed = seed;
  return s;
}

double out[4];
} // namespace

Rival rival_at(double t) {
  // The rival comes in exactly at the time to beat, so whoever is ahead on the snow really is ahead.
  double u = tmax(0.0, t) * shown.time / me.st.goal * 10;
  int i = (int)u;
  if (i >= shown.n - 1) return {me.st.legs * me.st.leg + (u - (shown.n - 1)) * 0.3, 0};
  double f = u - i, a = shown.course[i], b = shown.course[i + 1];
  // A new leg starts its count again only in the rules; on the course it never goes back.
  return {a + (b - a) * f, shown.doing[i]};
}

/** Set up a stage. The time to beat: the middle one of six steady human runs, 3% more, and room for one penalty loop. */
EXPORT double stage_open(int i, uint32_t seed) {
  Stage s = base_stage(clampt(i, 0, STAGES - 1), seed);
  const uint32_t runs[6] = {11, 23, 37, 41, 53, 67};
  double times[6];
  for (int k = 0; k < 6; k++) times[k] = run_pilot(s, runs[k], {}, nullptr).t;
  int order[6] = {0, 1, 2, 3, 4, 5};
  for (int a = 1; a < 6; a++)
    for (int b = a; b > 0 && times[order[b]] < times[order[b - 1]]; b--) {
      int o = order[b];
      order[b] = order[b - 1];
      order[b - 1] = o;
    }
  s.goal = __builtin_floor((times[order[2]] + times[order[3]]) / 2 * 1.03 * 10 + PENALTY * 10 + 0.5) / 10;
  // Any of the middle runs may be the rival, so the race ahead of you is not always the same one.
  run_pilot(s, runs[order[1 + seed % 4]], {}, &shown);
  me.start(s, seed);
  return s.goal;
}

/** For the tests: one run of the autopilot on the open stage. Gives time, won, stars and misses at `out`. */
EXPORT double *stage_try(uint32_t seed, double cap, double calm, double aim, int lag, int spray) {
  Racer r = run_pilot(me.st, seed, {cap, calm, aim, lag, spray != 0}, nullptr);
  out[0] = r.t;
  out[1] = r.won;
  out[2] = r.stars();
  out[3] = r.misses;
  return out;
}
