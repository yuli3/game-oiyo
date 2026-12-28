// Shapes and pictures, all made in code when the page opens: nothing to download.
#pragma once
#include "core.h"

struct Mesh {
  int vao = 0, count = 0;
};
// Prop: position 3, normal 3, colour 3. Tree: position 3, normal 3, uv 2, shade 1.
extern Mesh ski_mesh, pole_mesh, rifle_mesh, board_mesh, lamp_mesh, arch_mesh, shelter_mesh, mat_mesh, flag_mesh, flagpole_mesh, frame_mesh, marker_mesh;
extern Mesh tree_mesh[2];
extern int tree_instances; // buffer: position 3, then scale, cos, sin, tint, variant
extern Mesh person_mesh;

constexpr int BONES = 13;
enum Mat { SUIT, ACCENT, LEGS, HAT, SKIN, GLOVE, BOOT, BIB, MATS };
struct Pose {
  V pelvis;
  float lean, bend, roll, twist, look; // radians
  V foot[2], hand[2], pole[2];        // right, left; feet are ankles, poles are directions from the hand to the tip
  float foot_yaw[2], foot_pitch[2];
  V elbow; // which way the elbows point, for the right side; mirrored on the left
};
struct Skeleton {
  M4 bone[BONES];
  float rows[BONES * 12];
  M4 ski[2], pole[2], rifle;
};
void solve(const Pose &p, const M4 &root, Skeleton &out);

constexpr float TREE_H = 9, TREE_R = 2.3f;
constexpr int BRANCH_SLOT = 1, PORTRAIT_SLOT = 2, SHADOW_SLOT = 3;
void models_init();
