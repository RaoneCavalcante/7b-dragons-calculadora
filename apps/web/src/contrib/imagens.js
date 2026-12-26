// Imagens das contribuições, no navegador: hash (detecção de repetidas) e redução antes do envio.
// - sha256Hex: dos bytes ORIGINAIS do arquivo (o mesmo print colado duas vezes tem o mesmo hash; o servidor confere de novo).
// - reduzir: ≤ ladoMax px no lado maior e ≤ maxBytes, em WEBP (JPEG se o navegador não gerar WEBP).
// - miniatura: data URL pequeno para a lista "Meus envios" e para o modo demonstração.

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");

/** SHA-256 em hexadecimal. Usa crypto.subtle (https/localhost); fora de contexto seguro, cai na implementação em JS. */
export async function sha256Hex(dados) {
  const buf = dados instanceof ArrayBuffer ? dados : await new Response(dados).arrayBuffer();
  if (globalThis.crypto?.subtle) { try { return hex(await crypto.subtle.digest("SHA-256", buf)); } catch { /* cai no JS */ } }
  return sha256Js(new Uint8Array(buf));
}

// SHA-256 em JS puro (FIPS 180-4), só para file:// e navegadores sem crypto.subtle.
function sha256Js(m) {
  const K = new Uint32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
  const H = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const n = m.length, tot = Math.ceil((n + 9) / 64) * 64, p = new Uint8Array(tot); p.set(m); p[n] = 0x80;
  const dv = new DataView(p.buffer); dv.setUint32(tot - 8, Math.floor(n / 0x20000000)); dv.setUint32(tot - 4, (n * 8) >>> 0);
  const w = new Uint32Array(64), r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < tot; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map(x => x.toString(16).padStart(8, "0")).join("");
}

function carregar(blob) {
  return new Promise((ok, falha) => { const u = URL.createObjectURL(blob), i = new Image();
    i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => { URL.revokeObjectURL(u); falha(new Error("imagem ilegível")); }; i.src = u; });
}
const paraBlob = (c, tipo, q) => new Promise(res => c.toBlob(res, tipo, q));

/** Reduz para ≤ ladoMax px e ≤ maxBytes. Retorna { blob, w, h, tipo } ou { erro: "naoImg" | "grande" }. */
export async function reduzir(file, { ladoMax = 1600, maxBytes = 2 * 1024 * 1024 } = {}) {
  const img = await carregar(file).catch(() => null); if (!img || !img.naturalWidth) return { erro: "naoImg" };
  let k = Math.min(1, ladoMax / Math.max(img.naturalWidth, img.naturalHeight)), q = 0.9, tipo = "image/webp";
  for (let tent = 0; tent < 10; tent++) {
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    let b = await paraBlob(c, tipo, q);
    if (b && b.type !== tipo) { tipo = "image/jpeg"; b = await paraBlob(c, tipo, q); }   // navegador sem WEBP no canvas
    if (b && b.size <= maxBytes) return { blob: b, w: c.width, h: c.height, tipo: b.type };
    if (q > 0.62) q -= 0.1; else k *= 0.8;
  }
  return { erro: "grande" };
}

/** Miniatura (data URL WEBP/JPEG) com o lado maior = lado. */
export async function miniatura(blob, lado = 240, q = 0.72) {
  const img = await carregar(blob).catch(() => null); if (!img) return "";
  const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const u = c.toDataURL("image/webp", q); return u.startsWith("data:image/webp") ? u : c.toDataURL("image/jpeg", q);
}
