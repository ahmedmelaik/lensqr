const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const BG = [0x28, 0x4a, 0x41];
const CT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(t, d) {
  const l = Buffer.alloc(4); l.writeUInt32BE(d.length);
  const td = Buffer.concat([Buffer.from(t), d]);
  const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
  return Buffer.concat([l, td, c]);
}
function encode(w, h, d) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(d.buffer, d.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1);
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
function decode(file) {
  const b = fs.readFileSync(file); let p = 8, w = 0, h = 0; const idat = [];
  while (p < b.length) {
    const len = b.readUInt32BE(p), t = b.toString("ascii", p + 4, p + 8);
    if (t === "IHDR") { w = b.readUInt32BE(p + 8); h = b.readUInt32BE(p + 12); }
    if (t === "IDAT") idat.push(b.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), d = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) { if (raw[y * (w * 4 + 1)] !== 0) throw new Error("unsupported png filter"); raw.copy(d, y * w * 4, y * (w * 4 + 1) + 1, (y + 1) * (w * 4 + 1)); }
  return { w, h, d };
}
function canvas(W, H, solid) {
  const d = new Uint8Array(W * H * 4);
  if (solid) for (let i = 0; i < W * H; i++) { d[i * 4] = solid[0]; d[i * 4 + 1] = solid[1]; d[i * 4 + 2] = solid[2]; d[i * 4 + 3] = 255; }
  return { W, H, d };
}
function blit(c, img, cx, cy, tw) {
  const th = Math.round((tw * img.h) / img.w), x0 = Math.round(cx - tw / 2), y0 = Math.round(cy - th / 2), k = img.w / tw, n = Math.max(1, Math.min(4, Math.ceil(k)));
  for (let y = 0; y < th; y++) {
    const Y = y0 + y; if (Y < 0 || Y >= c.H) continue;
    for (let x = 0; x < tw; x++) {
      const X = x0 + x; if (X < 0 || X >= c.W) continue;
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const sx = Math.min(img.w - 1, Math.floor((x + (i + 0.5) / n) * k)), sy = Math.min(img.h - 1, Math.floor((y + (j + 0.5) / n) * k)), p = (sy * img.w + sx) * 4, al = img.d[p + 3];
        r += img.d[p] * al; g += img.d[p + 1] * al; b += img.d[p + 2] * al; a += al;
      }
      if (a === 0) continue;
      const A = a / (n * n) / 255, q = (Y * c.W + X) * 4, da = c.d[q + 3] / 255, oa = A + da * (1 - A);
      c.d[q] = (r / a * A + c.d[q] * da * (1 - A)) / oa; c.d[q + 1] = (g / a * A + c.d[q + 1] * da * (1 - A)) / oa; c.d[q + 2] = (b / a * A + c.d[q + 2] * da * (1 - A)) / oa; c.d[q + 3] = oa * 255;
    }
  }
}
function roundMask(c) { const r = c.W / 2; for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) if ((x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 > r * r) c.d[(y * c.W + x) * 4 + 3] = 0; }

module.exports = function (res) {
  const A = path.join(__dirname, "..", "assets"), logo = decode(path.join(A, "logo.png")), art = decode(path.join(A, "splash-art.png"));
  const walk = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
  let n = 0;
  for (const f of walk(res).filter((f) => path.basename(f) === "splash.png")) {
    const b = fs.readFileSync(f), w = b.readUInt32BE(16), h = b.readUInt32BE(20), c = canvas(w, h, BG), u = Math.min(w, h);
    blit(c, art, w / 2, h / 2, Math.round(u * 0.5));
    fs.writeFileSync(f, encode(w, h, c.d)); n++;
  }
  const D = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
  for (const [k, [s, fg]] of Object.entries(D)) {
    const dir = path.join(res, "mipmap-" + k); fs.mkdirSync(dir, { recursive: true });
    const ic = canvas(s, s, BG); blit(ic, logo, s / 2, s / 2, Math.round(s * 0.8));
    fs.writeFileSync(path.join(dir, "ic_launcher.png"), encode(s, s, ic.d));
    const rd = canvas(s, s, BG); blit(rd, logo, s / 2, s / 2, Math.round(s * 0.74)); roundMask(rd);
    fs.writeFileSync(path.join(dir, "ic_launcher_round.png"), encode(s, s, rd.d));
    const f = canvas(fg, fg); blit(f, logo, fg / 2, fg / 2, Math.round(fg * 0.62));
    fs.writeFileSync(path.join(dir, "ic_launcher_foreground.png"), encode(fg, fg, f.d));
  }
  console.log("Splash (" + n + " files) and launcher icons generated");
};
