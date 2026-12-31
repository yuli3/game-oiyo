import { bbReadBoard, bbSubmit } from "../../src/lib/games/blocky-blasty-board";
import { bbDay } from "../../src/lib/games/blocky-blasty";
import type { BoardKv } from "../../src/lib/games/long-short-board";
import {
  forbiddenOrigin,
  isSameOriginWrite,
} from "../../src/lib/cloud-state/same-origin";

type Context = { request: Request; env: { SHARE_KV?: BoardKv } };
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
export async function onRequestGet({ request, env }: Context) {
  const day = new URL(request.url).searchParams.get("day") ?? bbDay(new Date());
  const result = await bbReadBoard(env.SHARE_KV, day);
  return json(result, result.ok ? 200 : result.error === "day" ? 400 : 503);
}
export async function onRequestPost({ request, env }: Context) {
  if (!isSameOriginWrite(request)) return forbiddenOrigin();
  // Bound streamed bodies too: Content-Length may be absent or forged.
  const reader = request.body?.getReader();
  if (!reader) return json({ ok: false, error: "payload" }, 400);
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 12000) {
        await reader.cancel();
        return json({ ok: false, error: "size" }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const c of chunks) {
      bytes.set(c, offset);
      offset += c.length;
    }
    const input: unknown = JSON.parse(new TextDecoder().decode(bytes));
    const result = await bbSubmit(env.SHARE_KV, input, new Date());
    return json(
      result,
      result.ok
        ? 200
        : result.error === "unavailable"
          ? 503
          : result.error === "budget"
            ? 429
            : 400,
    );
  } catch {
    return json({ ok: false, error: "payload" }, 400);
  }
}
