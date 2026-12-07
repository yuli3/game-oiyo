import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { usePlayFrameloop } from "../../lib/games/play-frameloop";
import { Billboard, Html } from "@react-three/drei";
import { useEffect, useRef } from "react";
import type { Group, Mesh } from "three";
import { PLANETARIUM, SPATIAL_BEACON_COLORS, spatialBeaconState, type MarkerPosition, type SpatialBeaconState } from "../../lib/games/spatial-memory";
import PixelSkyBackground from "./PixelSkyBackground";
import PixelMaterials, { PIXEL_SCENE_DPR } from "./PixelMaterials";
import { SCENE_SKIES } from "../../lib/games/pixel-sprites";

/**
 * The WebGL presentation layer. This module — and only this module — pulls in
 * three.js, and it is loaded lazily from `SpatialMemory.tsx`, so no other page
 * in the arcade pays for it. Nothing here decides rules: it renders the state it
 * is handed and reports selections back.
 *
 * Art direction "a night planetarium: ink-blue glass and brass" (PLANETARIUM in
 * lib/games/spatial-memory.ts): an ink-blue dome sky, faceted glass beacons that
 * sit in thin brass rims, and a brass ring that marks the beacon holding the
 * keyboard focus. The HUD and result panels in SpatialMemory.tsx use the same
 * palette.
 *
 * Pointer targets are transparent DOM buttons anchored to the 3D positions (not
 * raycast meshes). They are hidden from the keyboard and screen readers, which
 * use the hidden role="grid" in SpatialMemory.tsx instead; `focused` tells the
 * scene which beacon that grid has focused, so sighted keyboard players see it.
 */

/** The dome behind the beacons, from the shared starfield with the planetarium palette. */
const PLANETARIUM_SKY = { ...SCENE_SKIES.spatialMemory, sky: PLANETARIUM.dome, starColor: PLANETARIUM.star };

export interface SceneProps {
  markers: MarkerPosition[];
  /** Index currently lit during playback, or null. */
  lit: number | null;
  /** Indices already entered this round, shown as confirmed. */
  entered: number[];
  interactive: boolean;
  reducedMotion: boolean;
  /** Yaw in radians. Snap steps when reduced motion is on. */
  yaw: number;
  label: (index: number) => string;
  onSelect: (index: number) => void;
  /** After a miss: the beacon picked by mistake, and the one that was due. */
  wrong: number | null;
  expected: number | null;
  /** The beacon just confirmed; `key` changes on every pick so the same beacon can pop twice. */
  pop: { index: number; key: number } | null;
  /** performance.now() until which the scene holds still (hit-stop on a miss). */
  frozenUntil: number;
  /** The beacon the keyboard grid has focused, or null: drawn with a brass ring. */
  focused: number | null;
}

const POP_MS = 220;

function Rig({ yaw, reducedMotion, frozenUntil, children }: { yaw: number; reducedMotion: boolean; frozenUntil: number; children: React.ReactNode }) {
  const group = useRef<Group>(null);
  useFrame((_, delta) => {
    const target = group.current;
    if (!target) return;
    if (performance.now() < frozenUntil) return;
    if (reducedMotion) {
      // Snap: no easing, so there is no drifting motion to track.
      target.rotation.y = yaw;
      return;
    }
    // Frame-rate independent easing toward the requested yaw.
    const t = 1 - Math.pow(0.001, Math.min(delta, 0.1));
    target.rotation.y += (yaw - target.rotation.y) * t;
  });
  return <group ref={group}>{children}</group>;
}

const BEACON_SCALE: Record<SpatialBeaconState, number> = { idle: 1, lit: 1.55, entered: 1.2, wrong: 1.45, expected: 1.45 };
const BEACON_GLOW: Record<SpatialBeaconState, number> = { idle: 0.12, lit: 1.4, entered: 0.5, wrong: 1.2, expected: 1.1 };

function Marker({
  position,
  look,
  interactive,
  reducedMotion,
  label,
  onSelect,
  popKey,
  frozenUntil,
  focused,
}: {
  position: MarkerPosition;
  look: SpatialBeaconState;
  interactive: boolean;
  reducedMotion: boolean;
  label: string;
  onSelect: () => void;
  popKey: number;
  frozenUntil: number;
  focused: boolean;
}) {
  const mesh = useRef<Mesh>(null);
  const popAt = useRef(-Infinity);
  useEffect(() => {
    if (popKey > 0) popAt.current = performance.now();
  }, [popKey]);
  useFrame((state) => {
    const target = mesh.current;
    if (!target) return;
    const base = BEACON_SCALE[look];
    if (reducedMotion) {
      target.scale.setScalar(base);
      return;
    }
    const now = performance.now();
    if (now < frozenUntil) return;
    const pulse = look === "lit" || look === "expected" ? 1 + Math.sin(state.clock.elapsedTime * 8) * 0.08 : 1;
    // The pop on a right pick: a quick swell that settles back within POP_MS.
    const since = now - popAt.current;
    const pop = since < POP_MS ? 1 + 0.45 * (1 - since / POP_MS) : 1;
    target.scale.setScalar(base * pulse * pop);
  });

  const color = SPATIAL_BEACON_COLORS[look];

  return (
    <group position={[position.x, position.y, position.z]}>
      <mesh ref={mesh}>
        <octahedronGeometry args={[0.62, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={BEACON_GLOW[look]}
          roughness={PLANETARIUM.material.glassRoughness}
          metalness={PLANETARIUM.material.glassMetalness}
          transparent
          opacity={look === "idle" ? 0.82 : 1}
          flatShading
        />
      </mesh>
      <Billboard>
        {/* The brass rim every beacon sits in; it widens into the focus ring for the keyboard. */}
        <mesh>
          <torusGeometry args={focused ? [1.18, 0.11, 8, 32] : [0.86, 0.035, 6, 24]} />
          <meshStandardMaterial
            color={PLANETARIUM.brass}
            emissive={PLANETARIUM.brass}
            emissiveIntensity={focused ? 1.1 : 0.15}
            roughness={PLANETARIUM.material.brassRoughness}
            metalness={PLANETARIUM.material.brassMetalness}
          />
        </mesh>
      </Billboard>
      <Html center distanceFactor={9} zIndexRange={[10, 0]}>
        <button
          type="button"
          disabled={!interactive}
          tabIndex={-1}
          aria-hidden="true"
          data-label={label}
          onClick={onSelect}
          className="h-11 w-11 rounded-full border-2 border-transparent bg-transparent focus-visible:outline-none disabled:cursor-default"
        />
      </Html>
    </group>
  );
}

export default function SpatialMemoryScene(props: SceneProps) {
  const { markers, lit, entered, interactive, reducedMotion, yaw, label, onSelect, wrong, expected, pop, frozenUntil, focused } = props;
  const frameloop = usePlayFrameloop(true);
  return (
    <Canvas
      shadows
      frameloop={frameloop}
      camera={{ position: [0, 0, 12], fov: 55 }}
      // Capped for phones: an uncapped pixel ratio is the usual cause of a
      // handset heating up on a 3D page.
      dpr={PIXEL_SCENE_DPR}
      className="pixelated"
      gl={{ antialias: false, powerPreference: "low-power" , toneMapping: THREE.ACESFilmicToneMapping }}
      style={{ width: "100%", height: "100%" }}
    >
      <PixelSkyBackground spec={PLANETARIUM_SKY} />
      <PixelMaterials />
      <ambientLight intensity={0.45} />
      <pointLight position={[6, 8, 10]} intensity={90} color={PLANETARIUM.star} />
      <Rig yaw={yaw} reducedMotion={reducedMotion} frozenUntil={frozenUntil}>
        {markers.map((position, index) => (
          <Marker
            key={index}
            position={position}
            look={spatialBeaconState(index, { lit, entered, wrong, expected })}
            popKey={pop?.index === index ? pop.key : 0}
            frozenUntil={frozenUntil}
            focused={focused === index}
            interactive={interactive}
            reducedMotion={reducedMotion}
            label={label(index)}
            onSelect={() => onSelect(index)}
          />
        ))}
      </Rig>
    </Canvas>
  );
}
