import { describe, expect, it } from "vitest";
import { invertMat4 } from "./engine/pbr-3d";
import {
  buildCityCameraMatrices,
  buildCityMeshLibrary,
  computeCityLighting,
  gridToWorld,
  screenToCityCell,
  type CityCameraState,
} from "./isometric-city-renderer";

describe("isometric city custom WebGL2 renderer math", () => {
  it("builds valid finite 3D architectural primitive meshes", () => {
    const lib = buildCityMeshLibrary();
    for (const [name, mesh] of Object.entries(lib)) {
      expect(mesh.positions.length, name).toBeGreaterThan(0);
      expect(mesh.positions.length % 3, name).toBe(0);
      expect(mesh.normals.length, name).toBe(mesh.positions.length);
      expect(mesh.indices.length % 3, name).toBe(0);
      const vertCount = mesh.positions.length / 3;
      for (const idx of mesh.indices) {
        expect(idx, name).toBeLessThan(vertCount);
      }
      for (const v of mesh.positions) {
        expect(Number.isFinite(v), name).toBe(true);
      }
    }
  });

  it("picks the exact grid cell at the camera center and off-center coordinates", () => {
    const cam: CityCameraState = { yaw: Math.PI * 0.25, pitch: 0.62, zoom: 17.5, panX: 0, panZ: 0 };
    const { viewProj } = buildCityCameraMatrices(cam, 16 / 9);
    const inv = invertMat4(viewProj);
    expect(inv).not.toBeNull();

    // Project a known grid cell into NDC and verify screenToCityCell recovers it exactly.
    for (const target of [
      { x: 0, z: 0 },
      { x: 8, z: 8 },
      { x: 17, z: 17 },
      { x: 3, z: 14 },
    ]) {
      const world = gridToWorld(target.x, target.z);
      const y = 0.08;
      const cx = viewProj[0] * world.x + viewProj[4] * y + viewProj[8] * world.z + viewProj[12];
      const cy = viewProj[1] * world.x + viewProj[5] * y + viewProj[9] * world.z + viewProj[13];
      const cw = viewProj[3] * world.x + viewProj[7] * y + viewProj[11] * world.z + viewProj[15];
      const picked = screenToCityCell(cx / cw, cy / cw, inv!, y);
      expect(picked).toEqual(target);
    }
  });

  it("adjusts sun, night factor, wetness, and fog across time of day and weather", () => {
    const noon = computeCityLighting(12 * 60, "clear");
    const dusk = computeCityLighting(18 * 60 + 15, "clear");
    const night = computeCityLighting(23 * 60, "clear");
    const rain = computeCityLighting(12 * 60, "rain");
    const fog = computeCityLighting(12 * 60, "fog");

    expect(noon.nightFactor).toBe(0);
    expect(night.nightFactor).toBeGreaterThan(0.8);
    expect(dusk.sunColor[0]).toBeGreaterThan(dusk.sunColor[2]); // warm golden hour
    expect(rain.wetness).toBeGreaterThan(0.5);
    expect(fog.fogDensity).toBeGreaterThan(noon.fogDensity);
  });
});
