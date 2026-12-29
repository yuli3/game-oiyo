import { Html } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { sampleTerrainHeight, type PlayerPose } from "../../lib/games/mallow-isle";
import { MALLOW_ART } from "../../lib/games/mallow-isle-art";
import { buildGood } from "../../lib/games/mallow-isle-goods-models";
import {
  GOODS,
  ISLAND_NEIGHBOURS,
  LIGHTHOUSE_SPOT,
  QUEST_COUNT,
  cycleSeconds,
  harvestPieces,
  islandFactor,
  lighthouseLit,
  openCost,
  shortNumber,
  type IdleSave,
  type NeighbourId,
} from "../../lib/games/mallow-isle-idle";
import { buildAnimal, buildBed, buildBoat, buildJetty, buildLighthouse, buildSprout, type AnimalKind } from "../../lib/games/mallow-isle-place-models";
import { isleTheme } from "../../lib/games/mallow-isle-themes";
import { NEIGHBOUR_HOME, islePathX } from "../../lib/games/mallow-isle-wishes";
import { BlobShadow } from "./MallowIsleNature";

/** What the idle game adds to an island: growing beds, the lighthouse, the boat, sparkles and the neighbours. */

const C = MALLOW_ART.palette;
export type Spots = readonly (readonly [number, number])[];
/** A press, not the end of a drag that turned the camera. */
const pressed = (event: ThreeEvent<MouseEvent>, then: () => void): void => {
  if (event.delta > 8) return;
  event.stopPropagation();
  then();
};

// ─── Neighbours ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function AnimalModel({ kind, soft, scale }: { kind: AnimalKind; soft: THREE.Material; scale: number }) {
  const model = useMemo(() => buildAnimal(kind), [kind]);
  useEffect(() => () => model.dispose(), [model]);
  return <mesh castShadow geometry={model} material={soft} scale={scale} />;
}

/** The islander, one visitor from the island before, and one from Mallow Isle, so no island is empty. */
function crew(island: number, ended: boolean): { kind: AnimalKind; home: readonly [number, number] }[] {
  if (island === 0) {
    const list: { kind: AnimalKind; home: readonly [number, number] }[] = (["fox", "bear", "cat"] as const).map((kind) => ({ kind, home: NEIGHBOUR_HOME[kind] }));
    return ended ? [...list, { kind: "grandma", home: [0.4, 1.4] }] : list;
  }
  const visitor = ISLAND_NEIGHBOURS[0][island % 3];
  const near = ISLAND_NEIGHBOURS[island - 1][0];
  const list: { kind: AnimalKind; home: readonly [number, number] }[] = [
    { kind: ISLAND_NEIGHBOURS[island][0], home: [-1.3, 1.2] },
    { kind: visitor, home: [5.6, 1.6] },
  ];
  return near === visitor || island === 1 ? list : [...list, { kind: near, home: [-6.4, -0.8] }];
}

function Neighbour({ kind, home, heights, soft, phase, coarse, still, calling, happyAt, player, onPress }: {
  kind: AnimalKind; home: readonly [number, number]; heights: number[]; soft: THREE.Material; phase: number; coarse: boolean; still: boolean;
  /** Shows a mark over the neighbour whose request can be finished. */
  calling: boolean;
  happyAt: number; player: RefObject<PlayerPose>; onPress: () => void;
}) {
  const group = useRef<THREE.Group>(null);
  useFrame((state, delta) => {
    if (!group.current) return;
    const happy = happyAt > 0 && performance.now() - happyAt < 2_600;
    const time = state.clock.elapsedTime * 0.25 + phase;
    const roam = still ? 0 : 1;
    const x = home[0] + Math.sin(time) * 0.75 * roam;
    const z = home[1] + Math.cos(time * 0.8) * 0.55 * roam;
    const hop = still ? 0 : happy || calling ? Math.abs(Math.sin(state.clock.elapsedTime * (happy ? 9 : 5))) * (happy ? 0.42 : 0.16) : Math.abs(Math.sin(time * 8)) * 0.025;
    group.current.position.set(x, sampleTerrainHeight(heights, x, z) + hop, z);
    const near = Math.hypot(player.current.x - x, player.current.z - z) < 3.2;
    const facing = calling || happy || near
      ? Math.atan2(player.current.x - x, player.current.z - z)
      : Math.atan2(Math.cos(time) * 0.75, -Math.sin(time * 0.8) * 0.44);
    const turn = Math.atan2(Math.sin(facing - group.current.rotation.y), Math.cos(facing - group.current.rotation.y));
    group.current.rotation.y += turn * (still ? 1 : Math.min(1, delta * 5));
  });
  return (
    <group ref={group} onClick={(event) => pressed(event, onPress)}>
      <AnimalModel kind={kind} soft={soft} scale={0.72} />
      {coarse && <BlobShadow size={1.5} />}
      {calling && (
        <mesh position-y={2.05} rotation-y={Math.PI / 4}>
          <octahedronGeometry args={[0.2, 0]} />
          <meshBasicMaterial color={C.focus} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

// ─── Growing beds ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Where the plants stand in a bed: more of them as the level goes up. */
const PLOTS: readonly (readonly [number, number])[] = [[-0.26, 0.36], [0.62, -0.34], [-0.78, -0.34], [0.26, 0.38], [0.14, -0.36], [-0.78, 0.38], [0.8, 0.36], [-0.34, -0.38]];
const BIG_PLOTS: readonly (readonly [number, number])[] = [[-0.5, 0.05], [0.55, 0.2], [0.04, -0.36], [0.02, 0.42]];
const UP = new THREE.Vector3(0, 1, 0);

function Bed({ spot, at, heights, soft, latest, comfort, coarse, still, locale, onPress }: {
  spot: number; at: readonly [number, number]; heights: number[]; soft: THREE.Material; latest: RefObject<IdleSave>; comfort: number; coarse: boolean; still: boolean; locale: string; onPress: () => void;
}) {
  const island = Math.floor(spot / 3);
  const level = latest.current.levels[spot];
  const big = spot % 3 === 2 && GOODS[spot] !== "salt";
  const plots = big ? BIG_PLOTS : PLOTS;
  const shown = level ? Math.min(plots.length, 1 + Math.floor(level / (big ? 5 : 2))) : 0;
  const models = useMemo(() => ({ bed: buildBed(island), crop: buildGood(spot), sprout: buildSprout(island) }), [island, spot]);
  useEffect(() => () => { models.bed.dispose(); models.crop.dispose(); models.sprout.dispose(); }, [models]);
  const size = useMemo(() => {
    models.crop.computeBoundingBox();
    const box = models.crop.boundingBox!.getSize(new THREE.Vector3());
    return (big ? 1.02 : 0.72) / Math.max(box.x * 1.15, box.y, box.z * 1.15);
  }, [models, big]);
  // The bed lies along the slope it stands on.
  const seat = useMemo(() => {
    const h = (dx: number, dz: number) => sampleTerrainHeight(heights, at[0] + dx, at[1] + dz);
    const normal = new THREE.Vector3((h(-1, 0) - h(1, 0)) / 2, 1, (h(0, -0.8) - h(0, 0.8)) / 1.6).normalize();
    return { y: Math.max(0.3, (h(0, 0) + h(-1, 0) + h(1, 0) + h(0, 0.8) + h(0, -0.8)) / 5) + 0.02, tilt: new THREE.Quaternion().setFromUnitVectors(UP, normal) };
  }, [at, heights]);
  const plants = useRef<(THREE.Group | null)[]>([]);
  const drops = useRef<THREE.Group>(null);
  const cycle = useRef({ growth: latest.current.growth[spot], id: 0 });
  const [gain, setGain] = useState<{ id: number; pieces: number } | null>(null);

  useFrame((state) => {
    const save = latest.current;
    if (!save.levels[spot]) return;
    const now = Date.now();
    const wet = save.wateredUntil[spot] > now;
    const growth = (save.growth[spot] + ((Math.max(0, now - save.lastSeen) / 1000) * (wet ? 2 : 1)) / cycleSeconds(spot)) % 1;
    if (growth < cycle.current.growth - 0.4) {
      cycle.current.id += 1;
      setGain({ id: cycle.current.id, pieces: Math.max(1, Math.round(harvestPieces(spot, save.levels[spot]) * islandFactor(save, island, comfort))) });
    }
    cycle.current.growth = growth;
    const t = state.clock.elapsedTime;
    plants.current.forEach((plant, i) => {
      if (!plant) return;
      // Each plant is a little ahead of or behind its neighbours, but all are ripe at the harvest.
      const g = THREE.MathUtils.clamp(growth * (1.16 + (i % 3) * 0.05), 0, 1);
      const [sprout, crop] = plant.children;
      sprout.visible = g < 0.3;
      crop.visible = g >= 0.2;
      sprout.scale.setScalar(0.8 + g * 2.6);
      const swell = 0.3 + 0.7 * THREE.MathUtils.smoothstep(g, 0.2, 1);
      const pop = g >= 1 && !still ? 1 + Math.sin(t * 7 + i) * 0.035 : 1;
      crop.scale.setScalar(size * swell * pop);
      if (!still) plant.rotation.z = Math.sin(t * 1.7 + i * 1.3) * 0.035;
    });
    if (drops.current) {
      drops.current.visible = wet;
      if (wet && !still) drops.current.children.forEach((drop, i) => { drop.position.y = 1.7 - ((t * 1.5 + i * 0.37) % 1.5); });
    }
  });

  return (
    <group position={[at[0], seat.y, at[1]]}>
      <group quaternion={seat.tilt} onClick={(event) => pressed(event, onPress)}>
        <mesh castShadow receiveShadow geometry={models.bed} material={soft} />
        {plots.slice(0, shown).map(([x, z], i) => (
          <group key={i} position={[x, 0.22, z]} rotation-y={(i * 1.7) % 0.9 - 0.45} ref={(node) => { plants.current[i] = node; }}>
            <mesh castShadow geometry={models.sprout} material={soft} />
            <mesh castShadow geometry={models.crop} material={soft} visible={false} />
          </group>
        ))}
        <group ref={drops} visible={false}>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} position={[((i * 0.618) % 1) * 2 - 1, 1, ((i * 0.37) % 1) * 1.3 - 0.65]} scale={[1, 1.7, 1]}>
              <sphereGeometry args={[0.032, 7, 5]} />
              <meshBasicMaterial color={C.water} transparent opacity={0.85} toneMapped={false} />
            </mesh>
          ))}
        </group>
      </group>
      {coarse && <BlobShadow size={3.1} />}
      {gain && !still && (
        <Html key={gain.id} center position={[0, 1.35, 0]} zIndexRange={[8, 0]} pointerEvents="none">
          <span className="mallow-gain block text-base font-black whitespace-nowrap text-white drop-shadow-md" aria-hidden="true">+{shortNumber(gain.pieces, locale)}</span>
        </Html>
      )}
      {!level && (
        <Html center position={[0, 1.05, 0]} zIndexRange={[8, 0]} pointerEvents="none">
          <span className="block rounded-full bg-(--mi-cream)/90 px-2.5 py-1 text-xs font-black whitespace-nowrap text-(--mi-ink) shadow-md" aria-hidden="true">{shortNumber(openCost(spot), locale)}</span>
        </Html>
      )}
    </group>
  );
}

// ─── Lighthouse, boat, sparkles ─────────────────────────────────────────────────────────────────────────────────────

function Lighthouse({ island, heights, soft, lit, ready, night, still, onPress }: { island: number; heights: number[]; soft: THREE.Material; lit: boolean; ready: boolean; night: boolean; still: boolean; onPress: () => void }) {
  const model = useMemo(() => buildLighthouse(island), [island]);
  useEffect(() => () => { model.solid.dispose(); model.glow?.dispose(); }, [model]);
  const beam = useRef<THREE.Group>(null);
  const cone = useMemo(() => {
    const shape = new THREE.CylinderGeometry(0.14, 1.15, 15, 22, 8, true).translate(0, -7.5, 0).rotateX(-Math.PI / 2);
    const position = shape.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 1) colors.fill((1 - Math.min(1, Math.abs(position.getZ(i)) / 15)) ** 1.6, i * 3, i * 3 + 3);
    return shape.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }, []);
  useEffect(() => () => cone.dispose(), [cone]);
  useFrame((_, delta) => {
    if (beam.current && !still) beam.current.rotation.y += delta * 0.45;
  });
  const [x, z] = LIGHTHOUSE_SPOT;
  return (
    <group position={[x, sampleTerrainHeight(heights, x, z) - 0.12, z]} scale={1.12} onClick={(event) => pressed(event, onPress)}>
      <group rotation-y={0.75}>
        <mesh castShadow receiveShadow geometry={model.solid} material={soft} />
        <mesh geometry={model.glow!}>
          <meshStandardMaterial color={lit ? "#fff0b8" : "#7f8c93"} emissive={lit ? C.focus : "#000000"} emissiveIntensity={lit ? 1.6 : 0} roughness={0.35} />
        </mesh>
      </group>
      {lit && (
        <group ref={beam} position-y={3.96} rotation-y={0.9}>
          {[0, Math.PI].map((turn) => (
            <mesh key={turn} geometry={cone} rotation-y={turn} renderOrder={4}>
              <meshBasicMaterial color={C.windowGlow} vertexColors transparent opacity={night ? 0.34 : 0.2} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} fog={false} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}
      {ready && (
        <mesh position-y={5.6} rotation-y={Math.PI / 4}>
          <octahedronGeometry args={[0.28, 0]} />
          <meshBasicMaterial color={C.focus} toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function Harbour({ soft, away, back, still, onPress }: { soft: THREE.Material; away: boolean; back: boolean; still: boolean; onPress: () => void }) {
  const models = useMemo(() => ({ jetty: buildJetty(), boat: buildBoat() }), []);
  useEffect(() => () => { models.jetty.dispose(); models.boat.dispose(); }, [models]);
  const boat = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!boat.current || still) return;
    const t = state.clock.elapsedTime;
    boat.current.position.y = -0.12 + Math.sin(t * 1.1) * 0.05;
    boat.current.rotation.z = Math.sin(t * 0.9) * 0.045;
  });
  return (
    <group position={[islePathX(9), 0, 11.3]} onClick={(event) => pressed(event, onPress)}>
      <mesh castShadow receiveShadow geometry={models.jetty} material={soft} />
      {!away && (
        <group ref={boat} position={[-1.55, -0.12, 2.5]} rotation-y={0.28}>
          <mesh castShadow geometry={models.boat} material={soft} />
          {back && (
            <mesh position-y={3.2} rotation-y={Math.PI / 4}>
              <octahedronGeometry args={[0.24, 0]} />
              <meshBasicMaterial color={C.focus} toneMapped={false} />
            </mesh>
          )}
        </group>
      )}
    </group>
  );
}

const SPARKLE_SPOTS: readonly (readonly [number, number])[] = [[1.7, 6.6], [-1.6, 6.4], [2.2, 2.7], [-1.9, 3.6], [5.9, 0.4], [-5.8, 3.4], [0.6, 3.1], [-2.4, 8.3], [3.2, 6.9], [-0.7, -1.8], [6.4, 3.6]];
/** A spot that stays the same until it is picked up: `order` counts every find so far. */
const sparkleAt = (island: number, order: number): readonly [number, number] => SPARKLE_SPOTS[(order * 7 + island * 3) % SPARKLE_SPOTS.length];

function Sparkle({ at, heights, still, player, onPick }: { at: readonly [number, number]; heights: number[]; still: boolean; player: RefObject<PlayerPose>; onPick: () => void }) {
  const star = useRef<THREE.Group>(null);
  const taken = useRef(false);
  const glow = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const g = canvas.getContext("2d")!;
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,246,205,0.6)");
    fade.addColorStop(0.35, "rgba(255,224,138,0.22)");
    fade.addColorStop(1, "rgba(255,224,138,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
  }, []);
  useEffect(() => () => glow.dispose(), [glow]);
  const pick = () => {
    if (taken.current) return;
    taken.current = true;
    onPick();
  };
  useFrame((state) => {
    if (star.current && !still) {
      star.current.rotation.y = state.clock.elapsedTime * 1.6;
      star.current.position.y = 0.55 + Math.sin(state.clock.elapsedTime * 2.4) * 0.09;
    }
    // Walking over it picks it up too.
    if (Math.hypot(player.current.x - at[0], player.current.z - at[1]) < 0.85) pick();
  });
  return (
    <group position={[at[0], sampleTerrainHeight(heights, at[0], at[1]), at[1]]} onClick={(event) => pressed(event, pick)}>
      <group ref={star} position-y={0.55}>
        <mesh scale={[0.62, 1, 0.62]}>
          <octahedronGeometry args={[0.24, 0]} />
          <meshBasicMaterial color={C.sparkle} toneMapped={false} />
        </mesh>
      </group>
      <sprite position-y={0.55} scale={1.25}>
        <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <mesh position-y={0.7}>
        <sphereGeometry args={[0.8, 8, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

// ─── Everything together ────────────────────────────────────────────────────────────────────────────────────────────

export interface IdleWorldHandlers {
  onSpot: (spot: number) => void;
  onSparkle: () => void;
  onNeighbour: (who: NeighbourId) => void;
  onLighthouse: () => void;
  onBoat: () => void;
}

export default function MallowIsleIdleWorld({ save, latest, island, spots, heights, soft, comfort, coarse, still, locale, calling, happy, player, handlers }: {
  save: IdleSave; latest: RefObject<IdleSave>; island: number; spots: Spots; heights: number[]; soft: THREE.Material; comfort: number; coarse: boolean; still: boolean; locale: string;
  /** The neighbour whose story request can be finished now, or "light" when the lighthouse can be lit. */
  calling: NeighbourId | "light" | null;
  happy: { who: string; at: number } | null;
  player: RefObject<PlayerPose>; handlers: IdleWorldHandlers;
}) {
  const ended = save.quest >= QUEST_COUNT;
  const folk = useMemo(() => crew(island, ended), [island, ended]);
  const here = save.sparkles.filter((where) => where === island).length;
  const picked = save.finds.reduce((sum, n) => sum + n, 0);
  const tripBack = Boolean(save.trip) && save.trip!.endsAt <= save.lastSeen;
  return (
    <>
      {spots.map((at, i) => (
        <Bed key={island * 3 + i} spot={island * 3 + i} at={at} heights={heights} soft={soft} latest={latest} comfort={comfort} coarse={coarse} still={still} locale={locale} onPress={() => handlers.onSpot(island * 3 + i)} />
      ))}
      <Lighthouse island={island} heights={heights} soft={soft} lit={lighthouseLit(save, island)} ready={calling === "light"} night={isleTheme(island).stars} still={still} onPress={handlers.onLighthouse} />
      <Harbour soft={soft} away={Boolean(save.trip) && !tripBack} back={tripBack} still={still} onPress={handlers.onBoat} />
      {folk.map(({ kind, home }, i) => (
        <Neighbour key={kind} kind={kind} home={home} heights={heights} soft={soft} phase={0.3 + i * 2.1} coarse={coarse} still={still} calling={calling === kind} happyAt={happy?.who === kind ? happy.at : 0} player={player}
          onPress={() => { if (kind !== "grandma" && kind !== "rabbit") handlers.onNeighbour(kind); }} />
      ))}
      {Array.from({ length: Math.min(3, here) }, (_, i) => (
        <Sparkle key={picked + i} at={sparkleAt(island, picked + i)} heights={heights} still={still} player={player} onPick={handlers.onSparkle} />
      ))}
    </>
  );
}
