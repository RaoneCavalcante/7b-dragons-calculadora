// Recorte da miniatura (ícone do item no tooltip) → webp 64×64, nome = sha256 dos bytes (16 hex), como em packages/data/thumbs.
// Usa `sharp` se estiver instalado no projeto; senão Python + Pillow (lib/thumb.py), que o CI e o ambiente agendado já têm.
import { spawnSync } from "node:child_process"; import path from "node:path";
import { sha256, PIPELINE } from "./comum.mjs";

let sharp = null;
async function carregarSharp() { if (sharp === null) { try { sharp = (await import("sharp")).default; } catch { sharp = false; } } return sharp; }

/** box = { x, y, w, h } em pixels do print original. Retorna { buf, nome } ou null se não der para recortar. */
export async function gerarThumb(imagem, box, { lado = 64, qualidade = 90, forcarPython = false } = {}) {
  if (!box || !(box.w > 4 && box.h > 4)) return null;
  const s = forcarPython ? false : await carregarSharp();
  let buf;
  if (s) {
    const meta = await s(imagem).metadata();
    const x = Math.max(0, Math.round(box.x)), y = Math.max(0, Math.round(box.y));
    const w = Math.min(Math.round(box.w), meta.width - x), h = Math.min(Math.round(box.h), meta.height - y);
    if (w < 4 || h < 4) return null;
    buf = await s(imagem).extract({ left: x, top: y, width: w, height: h }).resize(lado, lado, { fit: "cover", kernel: "lanczos3" }).webp({ quality: qualidade, effort: 6 }).toBuffer();
  } else {
    const r = spawnSync("python3", ["-I", path.join(PIPELINE, "lib/thumb.py"), String(box.x), String(box.y), String(box.w), String(box.h), String(lado), String(qualidade)], { input: imagem, maxBuffer: 1 << 24 });
    if (r.status === 3) return null;
    if (r.status !== 0) throw new Error("miniatura: nem sharp nem Python/Pillow disponíveis — " + String(r.stderr).slice(0, 200));
    buf = r.stdout;
  }
  return { buf, nome: `thumbs/${sha256(buf).slice(0, 16)}.webp` };
}
