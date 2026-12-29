import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Crosshair, Maximize2, Pause, Play, RotateCcw, Volume2, VolumeX } from "lucide-react";
import type { Locale } from "../../lib/i18n";
import { normalizeGameLocale } from "../../lib/games/game-text";
import { useArcadePortal } from "../../lib/games/arcade-portal";
import { createHaptics, readHapticsEnabled } from "../../lib/games/haptics";
import { createShake } from "../../lib/games/juice";
import { readUrbanStrikeBest, saveUrbanStrikeResult } from "../../lib/games/urban-strike-result";
import { loadClearedStages, markStageCleared, nextOpenStage } from "../../lib/games/stage-progress";
import { formatMatchTime, URBAN_STRIKE_OPS } from "../../lib/games/urban-strike";
import { createUrbanStrikeSfx, type UrbanStrikeSfx } from "../../lib/games/urban-strike-sfx";
import StageBar from "./StageBar";
import { COPY } from "./urban-strike/copy";
import { loadUrbanCore, readUrbanHud, URBAN_EVENTS as EV, type UrbanCore } from "./urban-strike/core";
import type { Bridge } from "./biathlon/core";

const Fallback = lazy(() => import("./UrbanStrike"));
const SLUG = "urban-strike";
const button = "pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl border border-border bg-card/85 px-3 py-2 text-xs font-bold text-foreground backdrop-blur transition-transform active:scale-95";
const EXTRA: Record<Locale, { pause: string; resume: string; next: string; stage: string; swap: string; jump: string; crouch: string; aim: string; fire: string; reload: string }> = {
  ko: { pause: "잠깐 멈춤", resume: "계속하기", next: "다음 작전", stage: "작전", swap: "무기", jump: "점프", crouch: "앉기", aim: "조준", fire: "사격", reload: "재장전" },
  en: { pause: "Pause", resume: "Resume", next: "Next operation", stage: "Operation", swap: "Swap", jump: "Jump", crouch: "Crouch", aim: "Aim", fire: "Fire", reload: "Reload" },
  ja: { pause: "一時停止", resume: "続ける", next: "次の作戦", stage: "作戦", swap: "武器", jump: "ジャンプ", crouch: "しゃがむ", aim: "照準", fire: "射撃", reload: "リロード" },
  zh: { pause: "暂停", resume: "继续", next: "下一次行动", stage: "行动", swap: "武器", jump: "跳跃", crouch: "蹲下", aim: "瞄准", fire: "射击", reload: "换弹" },
  fr: { pause: "Pause", resume: "Reprendre", next: "Opération suivante", stage: "Opération", swap: "Arme", jump: "Sauter", crouch: "S'accroupir", aim: "Viser", fire: "Tirer", reload: "Recharger" },
  es: { pause: "Pausa", resume: "Continuar", next: "Siguiente operación", stage: "Operación", swap: "Arma", jump: "Saltar", crouch: "Agacharse", aim: "Apuntar", fire: "Disparar", reload: "Recargar" },
};
type Mode = "loading" | "ready" | "play" | "paused" | "over";

export default function UrbanStrikeWasm({ locale: pageLocale }: { locale?: string }) {
  const locale = normalizeGameLocale(pageLocale) as Locale;
  const c = COPY[locale], x = EXTRA[locale];
  const { containerRef, togglePortal, isImmersive } = useArcadePortal({ locale });
  const canvas = useRef<HTMLCanvasElement>(null);
  const engine = useRef<{ core: UrbanCore; bridge: Bridge } | null>(null);
  const audio = useRef<UrbanStrikeSfx | null>(null);
  const mode = useRef<Mode>("loading");
  const [view, setView] = useState<Mode>("loading");
  const [fallback, setFallback] = useState(false);
  const [hud, setHud] = useState<number[]>([]);
  const [stage, setStage] = useState(0);
  const stageRef = useRef(0);
  const [cleared, setCleared] = useState<number[]>([]);
  const [best, setBest] = useState(0);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const input = useRef({ keys: new Set<string>(), fire: false, ads: false, crouch: false, mx: 0, my: 0, touch: false });
  const pointers = useRef(new Map<number, { role: "move" | "look" | "fire"; x: number; y: number; startX: number; startY: number }>());
  const [aim, setAim] = useState(false);
  const [crouch, setCrouch] = useState(false);
  const changeMode = useCallback((next: Mode) => { mode.current = next; setView(next); }, []);
  const clearInput = useCallback(() => {
    input.current.keys.clear(); input.current.fire = false; input.current.mx = input.current.my = 0;
    pointers.current.clear();
  }, []);
  const wake = useCallback(() => {
    if (!audio.current) { audio.current = createUrbanStrikeSfx(); audio.current.setMuted(mutedRef.current); }
    if (mode.current === "ready") changeMode("play");
  }, [changeMode]);
  const pause = useCallback(() => {
    if (mode.current !== "play" && mode.current !== "ready") return;
    clearInput(); changeMode("paused");
    if (document.pointerLockElement) void document.exitPointerLock();
  }, [changeMode, clearInput]);
  const open = useCallback((index: number) => {
    if (!engine.current) return;
    stageRef.current = index; setStage(index); clearInput();
    input.current.ads = input.current.crouch = false; setAim(false); setCrouch(false);
    engine.current.core.stage_open(index, crypto.getRandomValues(new Uint32Array(1))[0]);
    setHud(Array.from(readUrbanHud(engine.current.core))); changeMode("ready");
  }, [changeMode, clearInput]);
  useEffect(() => {
    if (fallback) return;
    const target = canvas.current!;
    let stopped = false, frame = 0, previous = 0, accumulator = 0, nextHud = 0;
    const haptics = createHaptics({ enabled: readHapticsEnabled() });
    const shake = createShake({ reducedMotion: () => matchMedia("(prefers-reduced-motion: reduce)").matches });
    const saved = loadClearedStages(SLUG, URBAN_STRIKE_OPS);
    setCleared(saved); setBest(readUrbanStrikeBest());
    try { mutedRef.current = localStorage.getItem("urban_strike_muted") === "true"; setMuted(mutedRef.current); } catch { /* Storage can be blocked. */ }
    const run = (now: number) => {
      if (stopped || !engine.current) return;
      const { core } = engine.current;
      const dt = previous ? Math.min((now - previous) / 1000, 0.1) : 0; previous = now;
      let events = 0;
      if (mode.current === "play") {
        accumulator += dt;
        while (accumulator >= 1 / 60) {
          const i = input.current, k = i.keys;
          const mx = i.mx + Number(k.has("KeyD")) - Number(k.has("KeyA"));
          const my = i.my + Number(k.has("KeyW")) - Number(k.has("KeyS"));
          const firing = i.fire || k.has("KeyF") || k.has("KeyJ");
          core.controls(mx, my, +firing, +i.ads, +(k.has("ShiftLeft") || (i.touch && my > .95 && !i.ads)), +i.crouch, +i.touch);
          core.look((Number(k.has("ArrowRight")) - Number(k.has("ArrowLeft"))) * 2, (Number(k.has("ArrowUp")) - Number(k.has("ArrowDown"))) * 70 / 60);
          const ev = core.tick(1 / 60); events |= ev; accumulator -= 1 / 60;
          if (ev & EV.finish) break;
        }
      } else accumulator = 0;
      if (events & EV.shot) audio.current?.shot();
      if (events & EV.hit) audio.current?.hit();
      if (events & EV.kill) { audio.current?.kill(); haptics.fire("success"); }
      if (events & EV.hurt) { audio.current?.hurt(); haptics.fire("fail"); shake.kick(); }
      if (events & EV.reload) audio.current?.reload();
      if (events & EV.capture) audio.current?.capture();
      const h = readUrbanHud(core);
      if (events & EV.finish) {
        changeMode("over"); clearInput(); if (document.pointerLockElement) void document.exitPointerLock();
        setBest(saveUrbanStrikeResult(h[12] === 1, h[7]));
        if (h[12] === 1) setCleared(markStageCleared(SLUG, stageRef.current, URBAN_STRIKE_OPS));
        audio.current?.finish(h[12] === 1);
      }
      if (now >= nextHud || events & EV.finish) { setHud(Array.from(h)); nextHud = now + 100; }
      const rect = target.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.round(rect.width * dpr), height = Math.round(rect.height * dpr);
      if (target.width !== w || target.height !== height) { target.width = w; target.height = height; }
      const offset = shake.sample(dt * 1000); target.style.transform = `translate(${offset.x}px, ${offset.y}px)`;
      core.render(w, height); frame = requestAnimationFrame(run);
    };
    void loadUrbanCore(target).then((loaded) => {
      if (stopped) { loaded.bridge.dispose(); return; }
      engine.current = loaded; open(nextOpenStage(saved, URBAN_STRIKE_OPS)); frame = requestAnimationFrame(run);
    }).catch(() => { if (!stopped) setFallback(true); });
    const lost = (event: Event) => { event.preventDefault(); clearInput(); setFallback(true); };
    target.addEventListener("webglcontextlost", lost);
    return () => { stopped = true; cancelAnimationFrame(frame); clearInput(); target.removeEventListener("webglcontextlost", lost); engine.current?.bridge.dispose(); engine.current = null; audio.current?.close(); audio.current = null; };
  }, [fallback, open, changeMode, clearInput]);
  useEffect(() => {
    const keyDown = (event: KeyboardEvent) => {
      if (!(event.target instanceof Node) || !containerRef.current?.contains(document.activeElement)) return;
      if (event.code === "KeyP" || event.code === "Escape") { pause(); return; }
      if (!["ready", "play"].includes(mode.current)) return;
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
      wake(); input.current.keys.add(event.code); if (event.repeat) return;
      const core = engine.current?.core;
      if (event.code === "KeyR") core?.reload();
      if (event.code === "Space") core?.jump();
      if (event.code === "KeyC") { input.current.crouch = !input.current.crouch; setCrouch(input.current.crouch); }
      if (/^Digit[123]$/.test(event.code)) core?.swap(Number(event.code.slice(-1)) - 1);
    };
    const keyUp = (event: KeyboardEvent) => input.current.keys.delete(event.code);
    const mouse = (event: MouseEvent) => {
      if (document.pointerLockElement !== canvas.current || mode.current !== "play") return;
      engine.current?.core.look(event.movementX * (input.current.ads ? .07 : .13), -event.movementY * (input.current.ads ? .07 : .13));
    };
    const visibility = () => { if (document.hidden) pause(); };
    const released = () => { if (!document.pointerLockElement && !input.current.touch) pause(); };
    window.addEventListener("keydown", keyDown); window.addEventListener("keyup", keyUp); window.addEventListener("blur", pause);
    document.addEventListener("mousemove", mouse); document.addEventListener("visibilitychange", visibility); document.addEventListener("pointerlockchange", released);
    return () => { window.removeEventListener("keydown", keyDown); window.removeEventListener("keyup", keyUp); window.removeEventListener("blur", pause); document.removeEventListener("mousemove", mouse); document.removeEventListener("visibilitychange", visibility); document.removeEventListener("pointerlockchange", released); };
  }, [pause, wake, containerRef]);

  const beginPointer = (event: React.PointerEvent<HTMLElement>, role?: "fire") => {
    if (!["ready", "play"].includes(mode.current)) return;
    event.preventDefault(); wake(); containerRef.current?.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType === "mouse" && !role) {
      if (event.button === 2) { input.current.ads = true; setAim(true); }
      else { input.current.fire = true; void canvas.current?.requestPointerLock()?.catch(() => {}); }
      return;
    }
    input.current.touch = event.pointerType !== "mouse";
    const rect = canvas.current!.getBoundingClientRect();
    const kind = role ?? (event.clientX - rect.left < rect.width * .45 ? "move" : "look");
    pointers.current.set(event.pointerId, { role: kind, x: event.clientX, y: event.clientY, startX: event.clientX, startY: event.clientY });
    if (kind === "fire") input.current.fire = true;
  };
  const movePointer = (event: React.PointerEvent<HTMLElement>) => {
    const p = pointers.current.get(event.pointerId); if (!p) return;
    if (p.role === "move") { const dx = event.clientX - p.startX, dy = p.startY - event.clientY, length = Math.max(46, Math.hypot(dx, dy)); input.current.mx = dx / length; input.current.my = dy / length; }
    else { const scale = input.current.ads ? .12 : .22; engine.current?.core.look((event.clientX - p.x) * scale, -(event.clientY - p.y) * scale); }
    p.x = event.clientX; p.y = event.clientY;
  };
  const endPointer = (event: React.PointerEvent<HTMLElement>) => {
    const p = pointers.current.get(event.pointerId); pointers.current.delete(event.pointerId);
    if (p?.role === "move") input.current.mx = input.current.my = 0;
    if (p?.role === "fire" || event.pointerType === "mouse") input.current.fire = false;
    if (event.pointerType === "mouse" && event.button === 2) { input.current.ads = false; setAim(false); }
  };
  if (fallback) return <Suspense fallback={<p>{c.loading}</p>}><Fallback locale={locale} /></Suspense>;
  const action = (fn: (core: UrbanCore) => void) => { wake(); if (engine.current) fn(engine.current.core); containerRef.current?.focus({ preventScroll: true }); };
  return (
    <section ref={containerRef} tabIndex={0} data-game={SLUG} data-engine="wasm" data-state={view} className={`relative touch-none overflow-hidden rounded-2xl border border-border bg-background text-foreground outline-none ${isImmersive ? "h-dvh" : "h-160 max-h-dvh min-h-120"}`} aria-label={c.title}>
      <canvas ref={canvas} className="absolute inset-0 size-full touch-none" aria-label={c.title} onPointerDown={beginPointer} onPointerMove={movePointer} onPointerUp={endPointer} onPointerCancel={endPointer} onLostPointerCapture={endPointer} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2">
        <div className="flex items-start justify-between gap-1">
          <div className="rounded-xl bg-card/85 px-2 py-1 text-xs text-foreground backdrop-blur"><b>{x.stage} {stage + 1}</b><br />{c.best}: {best}<br />{c.scene.objective}</div>
          <div className="rounded-xl bg-card/85 px-3 py-1 text-center text-foreground backdrop-blur"><b>{hud[5] ?? 0} : {hud[6] ?? 0}</b><div className="text-xs">{formatMatchTime(120 - (hud[0] ?? 0))}</div><div className="text-xs">{hud[24] ? c.scene.capture : hud[25] ? c.scene.contested : "40"}</div></div>
          <div className="flex flex-col gap-1">
            <button type="button" className={button} aria-label={x.pause} onClick={pause}><Pause className="size-4" /></button>
            <button type="button" className={button} aria-label={c.scene.sound} aria-pressed={muted} onClick={() => { const next = !muted; setMuted(next); mutedRef.current = next; audio.current?.setMuted(next); try { localStorage.setItem("urban_strike_muted", String(next)); } catch { /* Storage can be blocked. */ } }}>{muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button>
            <button type="button" className={button} aria-label={c.controls} aria-pressed={isImmersive} onClick={togglePortal}><Maximize2 className="size-4" /></button>
          </div>
        </div>
        <Crosshair className={`absolute left-1/2 top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 ${hud[22] ? "text-destructive" : "text-primary-foreground"}`} aria-hidden="true" />
        <div className="space-y-2">
          <div className="inline-block rounded-xl bg-card/85 px-3 py-2 text-xs text-foreground backdrop-blur" role="status">{c.scene.health} {Math.ceil(hud[1] ?? 100)} · {c.scene.armor} {Math.ceil(hud[2] ?? 50)}<br />{[c.scene.m4, c.scene.ak, c.scene.mp5][hud[20] ?? 0]} · {hud[19] ? c.scene.reload : `${hud[3] ?? 30} / ${hud[4] ?? 120}`}<br />{c.kills} {hud[8] ?? 0} · {c.deaths} {hud[9] ?? 0}</div>
          <div className="flex items-end justify-between gap-1">
            <div className="grid grid-cols-2 gap-1">
              <button className={button} type="button" onClick={() => action((core) => core.jump())}>{x.jump}</button>
              <button className={button} type="button" aria-pressed={crouch} onClick={() => { wake(); input.current.crouch = !input.current.crouch; setCrouch(input.current.crouch); }}>{x.crouch}</button>
              <button className={button} type="button" onClick={() => action((core) => core.reload())}>{x.reload}</button>
              <button className={button} type="button" onClick={() => action((core) => core.swap(((hud[20] ?? 0) + 1) % 3))}>{x.swap}</button>
            </div>
            <div className="flex flex-col items-end gap-2">
              <button className={button} type="button" aria-pressed={aim} onClick={() => { wake(); input.current.ads = !input.current.ads; setAim(input.current.ads); }}>{x.aim}</button>
              <button className={`${button} size-20 touch-none bg-primary text-primary-foreground`} type="button" data-control="fire" onPointerDown={(e) => beginPointer(e, "fire")} onPointerMove={movePointer} onPointerUp={endPointer} onPointerCancel={endPointer} onLostPointerCapture={endPointer}>{x.fire}</button>
            </div>
          </div>
        </div>
      </div>
      {(view === "loading" || view === "ready") && <div className="pointer-events-none absolute inset-x-4 top-1/3 rounded-xl bg-card/85 p-3 text-center text-sm text-foreground backdrop-blur"><p>{view === "loading" ? c.loading : c.start}</p><p className="mt-1 text-xs">{c.mobileControls}</p><p className="mt-1 hidden text-xs sm:block">{c.desktopControls}</p></div>}
      {(view === "paused" || view === "over") && <div className="absolute inset-0 overflow-y-auto bg-background/95 p-4 text-center text-foreground">
        <h2 className="mt-4 text-2xl font-bold">{view === "paused" ? x.pause : hud[12] === 1 ? c.victory : c.defeat}</h2>
        {view === "over" && <p className="my-3">{c.score}: {hud[7]} · {c.kills}: {hud[8]} · {c.deaths}: {hud[9]}<br />{c.accuracy}: {hud[10] ? Math.round(hud[11] * 100 / hud[10]) : 0}% · {hud[13]}/3</p>}
        <div className="my-4 flex flex-wrap justify-center gap-2">
          {view === "paused" && <button className={button} type="button" onClick={() => { clearInput(); changeMode("ready"); }}><Play className="size-4" />{x.resume}</button>}
          <button className={button} type="button" onClick={() => open(stage)}><RotateCcw className="size-4" />{c.again}</button>
          {view === "over" && hud[12] === 1 && stage < 19 && <button className={button} type="button" onClick={() => open(stage + 1)}>{x.next}</button>}
        </div>
        <StageBar count={20} current={stage} cleared={cleared} locale={locale} onSelect={open} />
      </div>}
    </section>
  );
}
