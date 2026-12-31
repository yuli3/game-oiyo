#pragma once
#include "math.h"
struct Weapon {
  int mag, reserve;
  float damage, head, rpm, reload, tactical, hip, ads, fov, speed;
  float recoil[12][2];
};
extern const Weapon weapons[3];
struct Box {
  float x0, z0, x1, z1, height;
};
extern const Box boxes[16];
struct Bot {
  V pos;
  float hp, deadUntil, nextShot, strafe, flip;
};
struct Match {
  V player;
  float yaw, pitch, recoilP, recoilY, jump, vy, stance, hp, armor, respawn, t,
      nextSim, objTick, lastShot, reloadEnd, muzzle, hit, damage;
  int stage, weapon, streak, kills, deaths, blue, red, score, stars, shots,
      hits, shotIndex, status, mag[3], reserve[3];
  bool reloading, ads, crouch, sprint, capturing, contested, fire, touch;
  float mx, my;
  bool jumpPressed;
  Dice dice;
  Bot bots[6];
};
extern Match game;
V forward();
float wallDistance(V origin, V dir, float maxDistance);
