'use strict';
// Schatzkarte: one inked map of the whole journey, torn into three pieces. Classic script: shares one global scope with the other js/ files; load order is set in index.html.
// =====================================================================
// The land is painted once (cached, about 12 fps for its small animations) and the three pieces are cut out of it with shared
// torn edges, so rivers, coast and trail run across them. While a piece is missing the others lie slightly apart; with all
// three they slide together into one map.
let tmapNew = -1, tmapT = 0;
const TM_INK = '#4a2a0c', TM_TOP = 94, TM_BOT = 478, TM_EDGE = [40, 345, 605, 920], TM_GAP = 9;
const TM_LAND = { x: 28, y: 86, w: 904, h: 400 };
const tmHave = k => !!save.lvDone[[5, 11, 17][k]];
// Where each calendar day lies: three per world, in story order (jungle, beach, canyon, sea, ice, mountains, volcano, winter night).
const TM_DAYS = [[96, 262], [140, 240], [190, 262], [160, 330], [98, 376], [176, 420], [262, 394], [296, 324], [302, 264], [384, 326], [432, 376], [504, 350],
  [565, 266], [466, 238], [540, 180], [645, 204], [690, 254], [755, 224], [712, 308], [642, 358], [780, 402], [840, 376], [886, 308], [838, 252]];
const TM_VIA = { 19: [[708, 338]] }; // extra bends after a day (index): the trail goes round the crater
const TM_BOSS_DAYS = [5, 11, 17]; // day indices with a boss star (day 24 is the X)

// ---------- the pieces ----------
function tmSeam(i) { // one torn line from top to bottom; both neighbouring pieces use exactly these points
  const pts = [], n = 14, outer = i === 0 || i === 3;
  for (let j = 0; j <= n; j++) pts.push([TM_EDGE[i] + (hash(i * 41 + j) - 0.5) * (outer ? 10 : 18) + (outer ? 0 : j % 2 ? 3 : -3), TM_TOP + (TM_BOT - TM_TOP) * j / n]);
  return pts;
}
function tmPiecePath(k) {
  const left = tmSeam(k), right = tmSeam(k + 1), pts = [];
  const run = (a, b, seed) => { for (let j = 1; j < 8; j++) pts.push([a[0] + (b[0] - a[0]) * j / 8, a[1] + (hash(seed + j) - 0.5) * 6]); };
  pts.push(left[0]); run(left[0], right[0], k * 19 + 3); pts.push(...right); run(right[right.length - 1], left[left.length - 1], k * 23 + 7); pts.push(...left.slice().reverse());
  ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath();
}

// ---------- tapping the map: whatever has a face (or can rumble) answers ----------
// No reading needed: it hops, makes its noise and shouts a word. x, y, w, h = touch area, k = the piece it lies on.
const TM_THINGS = {
  parrot: { k: 0, x: 213, y: 130, w: 52, h: 48, word: 'Hallo!', say: () => SFX.chirp() },
  raptor: { k: 0, x: 90, y: 336, w: 80, h: 66, word: 'Zisch!', say: () => SFX.voice('raptor') },
  bones: { k: 0, x: 258, y: 280, w: 76, h: 48, word: 'Klapper!', say: () => SFX.voice('anky') },
  crab: { k: 0, x: 238, y: 405, w: 68, h: 54, word: 'Schnapp!', say: () => { SFX.crack(); SFX.click(); } },
  mammoth: { k: 1, x: 410, y: 180, w: 92, h: 60, word: 'Törööö!', say: () => SFX.voice('mammoth') },
  ship: { k: 1, x: 466, y: 413, w: 48, h: 50, word: 'Ahoi!', say: () => SFX.whoosh() },
  boat: { k: 1, x: 384, y: 384, w: 48, h: 48, word: 'Ahoi!', say: () => SFX.bubble() },
  kraken: { k: 1, x: 546, y: 416, w: 80, h: 66, word: 'Blubb!', say: () => SFX.voice('mosa') },
  queen: { k: 2, x: 766, y: 126, w: 68, h: 48, word: 'Kraaah!', say: () => SFX.voice('quetz') },
  king: { k: 2, x: 792, y: 258, w: 92, h: 58, word: 'Grrr!', say: () => SFX.voice('spino') },
  volcano: { k: 2, x: 704, y: 418, w: 130, h: 92, word: 'Rumms!', say: () => SFX.gateRumble() },
};
const TM_EGG = { k: 2, x: 852, y: 180, w: 56, h: 62, word: 'Pling!', say: () => SFX.sparkle() };
const TM_SLOT = [['crab', 'Schnapp!'], ['kraken', 'Blubb!'], ['queen', 'Kraaah!']]; // a missing piece answers with its boss
const TM_POKE_S = 1.1;
let tmPoke = null; // { id, t0, word, x, y } while something is answering
const tmPoked = id => { const u = tmPoke && tmPoke.id === id ? (T - tmPoke.t0) / TM_POKE_S : -1; return u >= 0 && u < 1 ? u : -1; };
const tmPokeState = () => tmPoke ? tmPoke.id + Math.floor((T - tmPoke.t0) * 12) : ''; // cached layers repaint in these steps
function tmLively(id, x, y, draw, size = 1) { // a tapped thing hops, wobbles and swells around its foot (x, y)
  const u = tmPoked(id);
  if (u < 0) return draw();
  const hop = Math.abs(Math.sin(u * Math.PI * 3)) * 10 * (1 - u) * size, k = 1 + 0.2 * size * Math.sin(u * Math.PI);
  ctx.save(); ctx.translate(x, y - hop); ctx.rotate(Math.sin(u * Math.PI * 6) * 0.09 * (1 - u) * size); ctx.scale(k, k); ctx.translate(-x, -y); draw(); ctx.restore();
}
function tmTap(id, thing, dx) {
  if (tmPoked(id) >= 0 && tmPoked(id) < 0.5) return; // little fingers drum: let it finish its shout first
  tmPoke = { id, t0: T, word: thing.word, x: thing.x + dx, y: thing.y - thing.h / 2 };
  thing.say();
  if (id === 'volcano') burst(thing.x + dx, 372, 34, ['#ffb030', '#ff6a1a', '#ffe27a', '#8a5a4a'], 260, 520, 6, 1);
}
function tmSpot(id, thing, place) { // an invisible button over a thing, once its piece (or empty slot) is in place
  const q = place[thing.k];
  if (!q.landed) return;
  buttons.push({ x: thing.x - thing.w / 2 + q.dx, y: thing.y - thing.h / 2, w: thing.w, h: thing.h, silent: true, label: 'tm:' + id, cb: () => tmTap(id, thing, q.dx) });
}
function tmSpots(place, all, day) {
  for (const [id, thing] of Object.entries(TM_THINGS)) if (tmHave(thing.k)) tmSpot(id, thing, place);
  if (all) tmSpot('egg', TM_EGG, place);
  TM_SLOT.forEach(([boss, word], k) => { if (!tmHave(k)) tmSpot('slot' + k, { k, x: (TM_EDGE[k] + TM_EDGE[k + 1]) / 2, y: 230, w: TM_EDGE[k + 1] - TM_EDGE[k] - 40, h: 190, word, say: TM_THINGS[boss].say }, place); });
  // Rex and the boys answer with the big roar; added last so they win where they stand on something
  const won = !!save.lvDone[23];
  if (won || day >= 0) {
    const [x, y] = won ? TM_WON : [TM_DAYS[day][0] + tmPerch(day)[0], TM_DAYS[day][1] + tmPerch(day)[1]];
    tmSpot('rex', { k: won ? 2 : tmPieceOf(day), x, y: y - 34, w: 96, h: 70, word: 'BRÜLL!', say: () => SFX.roar() }, place);
  }
}
function tmShout() { // the word floats up over whatever was tapped
  if (!tmPoke) return;
  const u = (T - tmPoke.t0) / TM_POKE_S;
  if (u >= 1 || u < 0) { tmPoke = null; return; }
  ctx.globalAlpha = Math.min(1, (1 - u) * 3); otxt(tmPoke.word, clamp(tmPoke.x, 60, W - 60), Math.max(100, tmPoke.y - 4 - u * 22), 22 + 4 * Math.sin(Math.min(1, u * 3) * Math.PI), '#ffe08a', '#3b1d00', 6); ctx.globalAlpha = 1;
}

// ---------- ink and watercolour helpers ----------
function tmShape(path, fill, lw = 1.6, ink = TM_INK) { ctx.beginPath(); path(); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = ink; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); } }
const tmPoly = pts => () => { pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); };
function tmWash(pts, color) { // a soft watercolour patch through the midpoints of a ring of points
  const n = pts.length, mid = i => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(...mid(0)); for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(...pts[i % n], ...mid(i)); ctx.fill();
}
function tmInk(t, x, y, size = 17, col = '#5a2e0c', maxW = 150) { // hand-lettered place names, slightly tilted, with a pale halo so they stay readable
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.045); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  let s = size; ctx.font = `italic bold ${s}px ${FONT}`; while (s > 10 && ctx.measureText(t).width > maxW) ctx.font = `italic bold ${--s}px ${FONT}`;
  ctx.strokeStyle = col === '#fff3d0' ? 'rgba(20,26,60,.9)' : 'rgba(246,230,188,.92)'; ctx.lineWidth = 4; ctx.strokeText(t, 0, 0); ctx.fillStyle = col; ctx.fillText(t, 0, 0); ctx.restore();
}
function tmWave(x, y, w, n = 2) { ctx.strokeStyle = 'rgba(40,90,130,.7)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round'; for (let i = 0; i < n; i++) { const wx = x + i * w; ctx.beginPath(); ctx.moveTo(wx - w * 0.45, y); ctx.quadraticCurveTo(wx - w * 0.2, y - w * 0.35, wx, y); ctx.quadraticCurveTo(wx + w * 0.2, y - w * 0.35, wx + w * 0.45, y); ctx.stroke(); } }

// ---------- scenery ----------
function tmGrove(x, y, s, seed) { // a clump of trees with one outline round the whole canopy
  const blobs = [[-17, -22, 12], [0, -31, 15], [18, -23, 12], [-4, -19, 13], [10, -18, 11]];
  for (const tx of [-12, 2, 15]) tmShape(tmPoly([[x + (tx - 2.2) * s, y], [x + (tx - 1.4) * s, y - 16 * s], [x + (tx + 1.4) * s, y - 16 * s], [x + (tx + 2.2) * s, y]]), '#9a6c42', 1.3);
  for (const [bx, by, r] of blobs) circle(x + bx * s, y + by * s, r * s + 1.7, TM_INK);
  for (const [bx, by, r] of blobs) circle(x + bx * s, y + by * s, r * s, seed % 2 ? '#7fa458' : '#6d964f');
  ctx.strokeStyle = 'rgba(40,70,20,.55)'; ctx.lineWidth = 1.2; for (const [bx, by] of [[-14, -23], [2, -33], [15, -22]]) { ctx.beginPath(); ctx.arc(x + bx * s, y + by * s, 5 * s, 0.5, 2.3); ctx.stroke(); }
  circle(x - 4 * s, y - 37 * s, 4 * s, 'rgba(255,255,220,.35)');
}
function tmPalm(x, b, h) {
  const tx = x + 4, ty = b - h, sw = Math.sin(T * 1.4 + x) * 1.5;
  tmShape(() => { ctx.moveTo(x - 3, b); ctx.quadraticCurveTo(x + 6, b - h * 0.5, tx - 1.6, ty); ctx.lineTo(tx + 1.8, ty); ctx.quadraticCurveTo(x + 10, b - h * 0.5, x + 3, b); ctx.closePath(); }, '#b0845a', 1.4);
  for (const [dx, dy] of [[-22, 6], [-15, -10], [1, -15], [17, -9], [22, 7]]) tmShape(() => { ctx.moveTo(tx, ty); ctx.quadraticCurveTo(tx + dx * 0.5, ty + dy - 9, tx + dx + sw, ty + dy); ctx.quadraticCurveTo(tx + dx * 0.5, ty + dy + 2, tx, ty); }, '#6d964f', 1.3);
}
function tmCactus(x, b, s) { // upright body, two arms pointing up
  const arm = (sd, y) => { const path = () => { ctx.moveTo(x, b - y * s); ctx.lineTo(x + sd * 10 * s, b - y * s); ctx.lineTo(x + sd * 10 * s, b - (y + 12) * s); }; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.beginPath(); path(); ctx.strokeStyle = TM_INK; ctx.lineWidth = 7 * s + 3; ctx.stroke(); ctx.strokeStyle = '#7d9650'; ctx.lineWidth = 7 * s; ctx.stroke(); };
  arm(-1, 12); arm(1, 18);
  rr(x - 5 * s, b - 36 * s, 10 * s, 36 * s, 5 * s); ctx.fillStyle = '#7d9650'; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = TM_INK; ctx.stroke();
  circle(x, b - 36 * s, 2.6 * s, '#d97a80');
}
function tmMesa(x, b, w, h) {
  tmShape(tmPoly([[x - w / 2 - 5, b], [x - w / 2 + 2, b - h * 0.45], [x - w / 2 + 3, b - h], [x + w / 2 - 3, b - h], [x + w / 2 - 1, b - h * 0.5], [x + w / 2 + 6, b]]), '#cf8a5c');
  ctx.strokeStyle = 'rgba(110,45,15,.55)'; ctx.lineWidth = 1.2; for (let i = 1; i < 4; i++) { const y = b - h * i / 4; ctx.beginPath(); ctx.moveTo(x - w / 2 + 3, y); ctx.lineTo(x + w / 2 - 2, y + 2); ctx.stroke(); }
}
function tmMountain(x, base, w, h) {
  tmShape(tmPoly([[x - w / 2, base], [x - w * 0.05, base - h], [x + w / 2, base]]), '#a9aeb2', 0);
  tmShape(tmPoly([[x - w * 0.05, base - h], [x + w / 2, base], [x + w * 0.1, base]]), 'rgba(70,70,100,.28)', 0);
  tmShape(tmPoly([[x - w * 0.05, base - h], [x - w * 0.19, base - h * 0.7], [x - w * 0.09, base - h * 0.74], [x - w * 0.02, base - h * 0.63], [x + w * 0.08, base - h * 0.74], [x + w * 0.17, base - h * 0.67]]), '#fbf6ea', 1.2);
  tmShape(() => { ctx.moveTo(x - w / 2, base); ctx.lineTo(x - w * 0.05, base - h); ctx.lineTo(x + w / 2, base); }, null);
}
function tmPine(x, b, h) {
  tmShape(tmPoly([[x - 2, b], [x - 2, b - h * 0.2], [x + 2, b - h * 0.2], [x + 2, b]]), '#8a5e3a', 1.1);
  const w = h * 0.34, pts = [[x, b - h], [x + w * 0.55, b - h * 0.68], [x + w * 0.25, b - h * 0.68], [x + w * 0.8, b - h * 0.42], [x + w * 0.45, b - h * 0.42], [x + w, b - h * 0.14], [x - w, b - h * 0.14], [x - w * 0.45, b - h * 0.42], [x - w * 0.8, b - h * 0.42], [x - w * 0.25, b - h * 0.68], [x - w * 0.55, b - h * 0.68]];
  tmShape(tmPoly(pts), '#5f8468', 1.3);
  tmShape(tmPoly([[x, b - h], [x + w * 0.4, b - h * 0.76], [x, b - h * 0.8], [x - w * 0.4, b - h * 0.76]]), '#fbf6ea', 0);
}
function tmVolcano(x, base) { // flat colours and an ink line, like the rest of the map
  const top = base - 92, body = () => { ctx.moveTo(x - 76, base); ctx.quadraticCurveTo(x - 30, base - 40, x - 17, top); ctx.lineTo(x + 17, top); ctx.quadraticCurveTo(x + 30, base - 40, x + 76, base); ctx.closePath(); };
  for (let i = 0; i < 4; i++) { const u = (T * 0.18 + i / 4) % 1; circle(x + 4 + u * 26 + Math.sin(i * 2 + T) * 3, top - 6 - u * 34, 5 + u * 8, `rgba(110,90,80,${0.4 * (1 - u)})`); }
  tmShape(body, '#a96b50', 0); tmShape(() => { ctx.moveTo(x + 4, top); ctx.lineTo(x + 17, top); ctx.quadraticCurveTo(x + 30, base - 40, x + 76, base); ctx.lineTo(x + 24, base); ctx.closePath(); }, 'rgba(80,25,10,.25)', 0);
  for (const [dx, len, bend] of [[-10, 62, -14], [1, 42, 4], [11, 74, 16]]) { const path = () => { ctx.moveTo(x + dx, top + 3); ctx.quadraticCurveTo(x + dx + bend * 0.2, top + len * 0.5, x + dx + bend, top + len); }; tmShape(path, null, 6, '#b8431c'); tmShape(path, null, 3, '#f2a23a'); }
  tmShape(body, null, 1.8);
  tmShape(() => ctx.ellipse(x, top + 1, 17, 5, 0, 0, 7), '#f2a23a', 1.6);
}
function tmCave(x, base) { // the Krallenkönig's lair
  tmShape(() => { ctx.moveTo(x - 52, base); ctx.quadraticCurveTo(x - 46, base - 66, x - 8, base - 76); ctx.quadraticCurveTo(x + 42, base - 74, x + 52, base); ctx.closePath(); }, '#8d8590', 2);
  ctx.strokeStyle = 'rgba(50,35,45,.45)'; ctx.lineWidth = 1.3; for (const [px, py] of [[-36, -30], [-24, -52], [28, -52], [36, -28]]) { ctx.beginPath(); ctx.moveTo(x + px, base + py); ctx.lineTo(x + px + 10, base + py + 6); ctx.stroke(); }
  tmShape(() => { ctx.moveTo(x - 28, base); ctx.quadraticCurveTo(x - 28, base - 50, x, base - 52); ctx.quadraticCurveTo(x + 28, base - 50, x + 28, base); ctx.closePath(); }, '#2a1c18', 2);
  tmShape(() => { ctx.moveTo(x - 20, base - 78 + 8); ctx.quadraticCurveTo(x - 8, base - 68, x + 14, base - 72); }, null, 5, '#fbf6ea');
}
function tmIgloo(x, b) {
  tmShape(() => { ctx.arc(x, b, 19, Math.PI, 0); ctx.closePath(); }, '#fbf6ea');
  ctx.strokeStyle = 'rgba(70,100,140,.55)'; ctx.lineWidth = 1.1; for (const r of [8, 13]) { ctx.beginPath(); ctx.arc(x, b, r + 1, Math.PI, 0); ctx.stroke(); }
  tmShape(() => { ctx.arc(x + 14, b, 8, Math.PI, 0); ctx.closePath(); }, '#e4eef2'); tmShape(() => { ctx.arc(x + 14, b, 4, Math.PI, 0); ctx.closePath(); }, '#44506a', 0);
}
function tmShip(x, y, k) { ctx.save(); ctx.translate(x, y + Math.sin(T * 1.6 + x) * 1.5); ctx.scale(k, k); tmShape(tmPoly([[-18, 0], [18, 0], [12, 9], [-12, 9]]), '#a47a50'); tmShape(() => { ctx.moveTo(0, 0); ctx.lineTo(0, -26); }, null); tmShape(() => { ctx.moveTo(1, -25); ctx.quadraticCurveTo(15, -14, 1, -3); ctx.closePath(); }, '#fbf2dc'); tmShape(() => { ctx.moveTo(-1, -22); ctx.quadraticCurveTo(-11, -13, -1, -5); ctx.closePath(); }, '#e8d8b0'); tmShape(tmPoly([[0, -31], [9, -28], [0, -25]]), '#c0453a', 1); ctx.restore(); }
function tmSkeleton(x, y) { // a fossil dino, lying in the sand
  const bone = (path, w) => { tmShape(path, null, w + 2.4); tmShape(path, null, w, '#fbf2dc'); };
  bone(() => { ctx.moveTo(x - 34, y + 4); ctx.quadraticCurveTo(x - 16, y - 12, x + 6, y - 8); ctx.quadraticCurveTo(x + 14, y - 8, x + 18, y - 14); }, 2.4);
  for (let i = 0; i < 4; i++) bone(() => { ctx.moveTo(x - 12 + i * 6, y - 9); ctx.quadraticCurveTo(x - 16 + i * 6, y + 2, x - 10 + i * 6, y + 6); }, 1.6);
  tmShape(() => { ctx.moveTo(x + 15, y - 20); ctx.quadraticCurveTo(x + 24, y - 25, x + 33, y - 16); ctx.lineTo(x + 22, y - 12); ctx.lineTo(x + 15, y - 13); ctx.closePath(); }, '#fbf2dc', 1.4); circle(x + 21, y - 18, 2, TM_INK);
}
function tmPtero(x, y, s) { // an inked pterosaur silhouette in the sky
  const f = Math.sin(T * 2.4 + x) * 3; ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  tmShape(() => { ctx.moveTo(-26, -6 + f); ctx.quadraticCurveTo(-10, -10 + f * 0.4, 0, -2); ctx.quadraticCurveTo(10, -10 + f * 0.4, 26, -6 + f); ctx.quadraticCurveTo(12, -1, 4, 4); ctx.lineTo(0, 9); ctx.lineTo(-4, 4); ctx.quadraticCurveTo(-12, -1, -26, -6 + f); }, '#8a6440', 1.3);
  tmShape(tmPoly([[-2, -3], [10, -10], [3, 0]]), '#8a6440', 1.1); ctx.restore();
}
function tmCompass(cx, cy, r) {
  ctx.save(); ctx.translate(cx, cy); ctx.strokeStyle = TM_INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.stroke(); ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(0, 0, r * 0.76, 0, 7); ctx.stroke();
  for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); tmShape(tmPoly([[0, -r * 1.12], [r * 0.18, -r * 0.18], [0, 0], [-r * 0.18, -r * 0.18]]), i === 0 ? '#c0453a' : '#7a5230', 0.8); ctx.restore(); }
  ctx.font = `italic bold ${Math.round(r * 0.6)}px ${FONT}`; ctx.fillStyle = '#5a2e0c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('N', 0, -r * 1.45); ctx.restore();
}
function tmPaper() {
  const { x, y, w, h } = TM_LAND;
  ctx.fillStyle = vgrad(TM_TOP, TM_BOT, '#f8e9c0', '#eed6a2', '#ddbd83'); ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 26; i++) { ctx.globalAlpha = 0.05 + 0.05 * hash(i + 5); circle(x + hash(i * 11) * w, y + hash(i * 13 + 3) * h, 14 + hash(i + 40) * 34, '#a86a28'); } ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(140,90,30,.11)'; ctx.lineWidth = 1; for (let i = 0; i < 220; i++) { const fx = x + hash(i * 2) * w, fy = y + hash(i * 3 + 7) * h, fl = 6 + hash(i + 90) * 16, fa = hash(i + 120) * 6.28; ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(fa) * fl, fy + Math.sin(fa) * fl); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(120,70,20,.09)'; ctx.beginPath(); for (let gx = 70; gx < x + w; gx += 56) { ctx.moveTo(gx, y); ctx.lineTo(gx, y + h); } for (let gy = 122; gy < y + h; gy += 56) { ctx.moveTo(x, gy); ctx.lineTo(x + w, gy); } ctx.stroke();
}
function tmWater() { // one coast from the beach, round the sea, to the foot of the volcano: a double ink line
  const coast = () => { ctx.moveTo(20, 458); ctx.bezierCurveTo(80, 434, 130, 462, 200, 450); ctx.bezierCurveTo(260, 440, 300, 462, 340, 420); ctx.bezierCurveTo(362, 360, 352, 304, 396, 298); ctx.bezierCurveTo(436, 292, 446, 322, 486, 316); ctx.bezierCurveTo(548, 306, 566, 340, 582, 384); ctx.bezierCurveTo(600, 436, 590, 460, 628, 466); ctx.bezierCurveTo(650, 470, 660, 482, 664, 500); };
  ctx.lineJoin = ctx.lineCap = 'round'; ctx.beginPath(); coast(); ctx.strokeStyle = '#ecd08c'; ctx.lineWidth = 24; ctx.stroke(); // the sand along the shore
  tmShape(() => { coast(); ctx.lineTo(20, 500); ctx.closePath(); }, '#9dbfc0', 1.8);
  ctx.save(); ctx.beginPath(); coast(); ctx.lineTo(20, 500); ctx.closePath(); ctx.clip(); tmShape(coast, null, 11, 'rgba(225,238,225,.55)'); ctx.translate(0, 8); tmShape(coast, null, 1, 'rgba(60,100,120,.6)'); ctx.restore();
}
function tmScenery() {
  // washes under the drawings
  tmWash([[46, 150], [110, 104], [220, 112], [260, 180], [210, 236], [90, 232]], 'rgba(120,160,80,.34)');
  tmWash([[222, 120], [330, 140], [346, 260], [320, 330], [236, 300], [244, 200]], 'rgba(205,125,70,.24)');
  tmWash([[352, 150], [420, 100], [570, 108], [640, 160], [628, 262], [560, 296], [470, 270], [372, 268]], 'rgba(235,246,250,.92)');
  tmWash([[608, 110], [790, 104], [802, 190], [770, 240], [660, 232], [600, 190]], 'rgba(130,140,150,.2)');
  tmWash([[616, 290], [720, 268], [806, 330], [812, 500], [624, 500]], 'rgba(150,70,40,.2)');
  tmWater();
  // river from the jungle down to the sea
  const river = () => { ctx.moveTo(214, 190); ctx.bezierCurveTo(252, 232, 192, 292, 214, 342); ctx.bezierCurveTo(234, 390, 322, 372, 324, 438); };
  tmShape(river, null, 8.5); tmShape(river, null, 5.5, '#9dbfc0');
  // jungle
  tmGrove(86, 200, 1.05, 0); tmGrove(184, 208, 1.0, 2); tmGrove(138, 188, 1.15, 1); tmInk('Dschungel', 118, 120, 19);
  tmLively('parrot', 214, 136, () => { const px = 214, py = 128 + Math.sin(T * 3) * 2; tmShape(() => { ctx.moveTo(px - 4, py + 2); ctx.lineTo(px - 17, py + 13); ctx.lineTo(px - 8, py + 3); }, '#4f7fb0', 1.2); tmShape(() => ctx.ellipse(px, py, 8, 6, -0.4, 0, 7), '#c9503c', 1.3); tmShape(() => { ctx.moveTo(px - 3, py - 3); ctx.quadraticCurveTo(px - 12, py - 15, px + 3, py - 6); }, '#4f7fb0', 1.2); tmShape(tmPoly([[px + 6, py - 4], [px + 13, py - 2], [px + 6, py + 1]]), '#f2c14e', 1); circle(px + 3, py - 3, 1.3, TM_INK); });
  // the start: station hut and flag
  tmShape(tmPoly([[52, 288], [52, 268], [78, 268], [78, 288]]), '#b08054'); tmShape(tmPoly([[48, 269], [65, 255], [82, 269]]), '#8f4a3a'); tmShape(() => { ctx.moveTo(64, 256); ctx.lineTo(64, 236); }, null); tmShape(tmPoly([[64, 236], [79, 241], [64, 246]]), '#c0453a', 1.2); tmInk('Start', 66, 224, 15, '#5a2e0c', 50);
  // "here be dragons"
  tmLively('raptor', 88, 351, () => { ctx.save(); ctx.globalAlpha = 0.92; drawRaptor(88, 351, 0.22, 1, false, { col: '#b08056', dark: '#5f3c20', belly: '#e8cfa0', fea: '#c0703a' }); ctx.restore(); }, 1.3);
  tmInk('Hier gibt\'s', 90, 306, 12, '#8a2f1c', 74); tmInk('Raptoren!', 94, 321, 13, '#8a2f1c', 84);
  tmLively('bones', 258, 290, () => tmSkeleton(258, 286));
  // beach: palms, umbrella, shells, the label in clear space
  tmPalm(48, 440, 36); tmPalm(112, 446, 30);
  tmShape(() => { ctx.moveTo(138, 438); ctx.lineTo(138, 416); }, null); tmShape(() => { ctx.moveTo(122, 419); ctx.quadraticCurveTo(138, 399, 154, 419); ctx.closePath(); }, '#d0594a'); tmShape(() => { ctx.moveTo(132, 418); ctx.quadraticCurveTo(138, 406, 144, 418); ctx.closePath(); }, '#fbf2dc', 1);
  for (const [sx, sy] of [[74, 434], [206, 434], [300, 446]]) tmShape(() => { ctx.arc(sx, sy, 4.5, Math.PI, 0); ctx.closePath(); }, '#e8a090', 1.1);
  tmInk('Strand', 76, 410, 18, '#5a2e0c', 80); tmWave(70, 466, 20, 3); tmWave(246, 468, 20, 3);
  // canyon
  tmMesa(256, 224, 34, 50); tmMesa(294, 224, 24, 32); tmCactus(326, 292, 1); tmCactus(250, 352, 0.8); tmInk('Canyon', 262, 158, 17, '#5a2e0c', 70);
  tmCompass(311, 134, 15);
  // sea
  tmWave(390, 350, 14); tmWave(460, 326, 14); tmWave(540, 380, 14); tmWave(372, 430, 14, 3); tmWave(474, 466, 14, 3); tmWave(560, 420, 12);
  tmLively('ship', 466, 432, () => tmShip(466, 424, 0.85)); tmLively('boat', 384, 398, () => tmShip(384, 392, 0.6)); tmInk('Meer', 412, 448, 20, '#24506a', 70); tmPtero(450, 282, 0.55);
  // ice age
  tmLively('mammoth', 408, 205, () => drawMammoth(408, 205, 0.5)); tmPine(366, 160, 30); tmPine(500, 146, 28); tmPine(520, 154, 36); tmPine(584, 150, 32); tmPine(590, 232, 26); tmPine(498, 288, 26); tmIgloo(466, 160); tmInk('Eiszeit', 424, 120, 19);
  ctx.strokeStyle = 'rgba(80,120,160,.5)'; ctx.lineWidth = 1.3; for (const [sx, sy] of [[390, 236], [506, 214], [560, 214], [420, 266]]) { ctx.beginPath(); ctx.moveTo(sx - 16, sy); ctx.quadraticCurveTo(sx, sy - 7, sx + 16, sy); ctx.stroke(); }
  // mountains
  tmMountain(648, 188, 78, 56); tmMountain(708, 194, 98, 84); tmMountain(768, 190, 66, 48); tmPine(622, 244, 24); tmPine(642, 270, 20); tmInk('Berge', 646, 114, 19, '#5a2e0c', 70);
  tmLively('volcano', 704, 462, () => tmVolcano(704, 462), 0.4); tmInk('Vulkan', 704, 472, 14, '#5a2e0c', 80);
  // winter night over the last three days and the lair
  tmWash([[806, 70], [960, 70], [960, 510], [806, 510], [790, 430], [818, 340], [786, 250], [802, 160]], 'rgba(32,46,118,.93)');
  for (let i = 0; i < 26; i++) { const sx = 812 + hash(i + 61) * 98, sy = 100 + hash(i + 17) * 372; ctx.globalAlpha = 0.5 + 0.45 * Math.sin(T * 2 + i * 1.7); if (i % 4) circle(sx, sy, 1.6, '#fff6c8'); else drawStar(sx, sy, 4.6, '#ffe9a0'); } ctx.globalAlpha = 1;
  circle(896, 120, 11, '#fbf2cc'); circle(901, 116, 9.5, '#2c3c82');
  tmWash([[788, 440], [840, 420], [900, 438], [950, 424], [950, 500], [788, 500]], 'rgba(235,242,250,.9)');
  tmPine(812, 346, 30); tmPine(900, 372, 36); tmPine(884, 416, 28); tmPine(818, 448, 34); tmPine(906, 262, 28);
  tmCave(852, 208); tmInk('Höhle', 846, 112, 18, '#fff3d0', 80); tmInk('Sternenwald', 856, 462, 15, '#5a2e0c', 110);
  tmCompass(620, 446, 13);
}

// ---------- trail, days and bosses ----------
function tmTrail(next) { // dino footprints through all 24 days; golden as far as the boys have come
  const pts = [], dayAt = []; let tot = 0;
  const add = p => { if (pts.length) { const q = pts[pts.length - 1]; tot += Math.hypot(p[0] - q[0], p[1] - q[1]); } pts.push([p[0], p[1], tot]); };
  add([70, 286]); TM_DAYS.forEach((p, i) => { add(p); dayAt.push(tot); for (const v of TM_VIA[i] || []) add(v); });
  const walked = next > 23 ? tot : dayAt[next];
  for (let d = 12, n = 0, i = 1; d < tot; d += 15, n++) {
    while (i < pts.length - 1 && pts[i][2] < d) i++;
    const a = pts[i - 1], b = pts[i], u = clamp((d - a[2]) / (b[2] - a[2] || 1), 0, 1), x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
    if (TM_DAYS.some(p => Math.hypot(p[0] - x, p[1] - y) < 11)) continue;
    const gold = d <= walked;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); ctx.translate(0, n % 2 ? 3.5 : -3.5);
    const foot = c => { ell(0, 0, 3.4, 2.5, 0, c); for (const ty of [-2.5, 0, 2.5]) ell(4.2, ty, 1.5, 1, 0, c); };
    ctx.save(); ctx.translate(0.8, 1); foot(gold ? '#6a3c00' : 'rgba(255,245,215,.8)'); ctx.restore(); foot(gold ? '#f0ac10' : '#7a4a22'); ctx.restore();
  }
}
function tmCross(x, y, r, color) { for (const [w, c] of [[r * 0.62, '#fbf2dc'], [r * 0.38, color]]) tmShape(() => { ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); }, null, w, c); }
function tmDays() {
  TM_DAYS.forEach(([x, y], i) => {
    const ok = !!save.lvDone[i];
    if (i === 23) tmCross(x, y, 10, ok ? '#e0a010' : '#c0302a'); // X marks the spot
    else if (TM_BOSS_DAYS.includes(i)) { drawStar(x, y, 13.5, TM_INK); drawStar(x, y, 11, ok ? '#ffd34d' : '#c0453a'); }
    else { circle(x, y, 6.2, TM_INK); circle(x, y, 4.8, ok ? '#ffd34d' : '#fbf2dc'); }
  });
}
function tmTick(x, y) { // "beaten": a green tick, unlike the treasure's X
  circle(x, y, 11.5, TM_INK); circle(x, y, 10, '#fbf2dc'); circle(x, y, 8, '#3f9a4a');
  tmShape(() => { ctx.moveTo(x - 4.5, y); ctx.lineTo(x - 1.2, y + 3.6); ctx.lineTo(x + 4.8, y - 3.4); }, null, 2.8, '#fff');
}
function tmBossArt(kind, x, y, s, ko, wid) { // the in-game boss art in miniature, standing on (x, y)
  const o = { dmg: ko ? 1 : 0, ko, wid };
  // old wounds, not new ones: skip the pop-in, which starts at size 0 and would stay there on a land painted only once (LOWFX)
  if (ko) WOUNDS[kind].forEach((w, i) => { woundSeen[kind + wid + i] = -1; });
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (kind === 'crab') drawCrabKing(0, 0, 1, T * 2, false, o); else if (kind === 'kraken') drawKraken(0, 0, 1, T * 2, false, o); else if (kind === 'queen') drawQueen(0, 0, 1, T * 2, true, o); else drawRaptor(0, 0, 1.4, T * 2, true, { col: '#8b1a1a', dark: '#4a0a0a', crown: true, dmg: ko ? 1 : 0, ko, wid });
  ctx.restore();
}
const TM_BOSS_AT = { crab: [238, 428, 0.27, 5, 28, -8], kraken: [545, 446, 0.34, 11, 32, -14], queen: [766, 150, 0.27, 17, 32, -12], king: [796, 284, 0.34, 23, -30, -8] }; // x, ground y, scale, day index, where the tick is stamped
function tmBosses() {
  for (const [kind, [x, y, s, li, dx, dy]] of Object.entries(TM_BOSS_AT)) {
    const ko = !!save.lvDone[li];
    ell(x, y + 1, 26, 5, 0, 'rgba(70,40,10,.28)');
    tmLively(kind, x, y, () => tmBossArt(kind, x, y, s, ko, 'tm'));
    if (ko) tmTick(x + dx, y + dy);
  }
}

// ---------- caches ----------
// Painting is expensive (paper fibres, scenery, boss art, shadows), so it goes into offscreen canvases that are blitted.
// A frame is one blit of the board (table and pieces) plus the few live figures on it.
const tmCache = {};
function tmCached(key, r, every, draw, state = '') {
  const m = ctx.getTransform(), k = Math.min(2, Math.hypot(m.a, m.b) || 1), cw = Math.ceil(r.w * k), ch = Math.ceil(r.h * k);
  let c = tmCache[key]; if (!c) c = tmCache[key] = { cv: document.createElement('canvas'), next: -1, sig: '' };
  const sig = save.lvDone.map(v => v ? 1 : 0).join('') + state;
  if (c.cv.width !== cw || c.cv.height !== ch) { c.cv.width = cw; c.cv.height = ch; c.next = -1; }
  if (c.next < 0 || c.sig !== sig || (every && Math.abs(T - c.next) > every)) {
    const old = ctx, cc = c.cv.getContext('2d'); cc.setTransform(1, 0, 0, 1, 0, 0); cc.clearRect(0, 0, cw, ch); ctx = cc; ctx.setTransform(k, 0, 0, k, -r.x * k, -r.y * k);
    try { draw(); } finally { ctx = old; }
    c.next = T; c.sig = sig;
  }
  return c.cv;
}
function tmRelease() { for (const key of Object.keys(tmCache)) { tmCache[key].cv.width = tmCache[key].cv.height = 0; delete tmCache[key]; } } // full-screen canvases: give the memory back when leaving
function tmBlit(cv, r) { ctx.drawImage(cv, r.x, r.y, r.w, r.h); }
const tmPieceOf = day => day < 9 ? 0 : day < 15 ? 1 : 2;
function tmHereDay() { // the next day to play; while its piece is missing, the end of the piece before; -1 = nowhere to stand
  let day = Math.min(tmNextDay(), 23); const k = tmPieceOf(day);
  if (!tmHave(k) && k > 0 && tmHave(k - 1)) day = [8, 14][k - 1];
  return tmHave(tmPieceOf(day)) ? day : -1;
}
const tmNextDay = () => { const i = TM_DAYS.findIndex((p, k) => !save.lvDone[k]); return i < 0 ? 24 : i; };
function tmLand() {
  return tmCached('land', TM_LAND, LOWFX ? 0 : 1 / 12, () => {
    tmPaper(); tmScenery(); tmTrail(tmNextDay()); tmDays(); tmBosses();
    const vg = ctx.createRadialGradient(W / 2, 286, 200, W / 2, 286, 520); vg.addColorStop(0, 'rgba(120,60,10,0)'); vg.addColorStop(1, 'rgba(110,55,10,.34)'); ctx.fillStyle = vg; ctx.fillRect(TM_LAND.x, TM_LAND.y, TM_LAND.w, TM_LAND.h);
  }, tmPokeState());
}
function tmTable() {
  ctx.fillStyle = vgrad(0, H, '#5a3a22', '#35200f'); ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 54) { ctx.fillStyle = (y / 54) % 2 ? 'rgba(255,220,160,.05)' : 'rgba(0,0,0,.08)'; ctx.fillRect(0, y, W, 54); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); for (let i = 0; i < 10; i++) { ctx.strokeStyle = 'rgba(0,0,0,.09)'; ctx.lineWidth = 1; const gy = y + 6 + hash(i + y) * 42; ctx.beginPath(); ctx.moveTo(hash(i * 3 + y) * W, gy); ctx.bezierCurveTo(hash(i + 5) * W, gy - 4, hash(i + 8) * W, gy + 4, hash(i * 3 + y) * W + 140, gy); ctx.stroke(); } }
  const dg = ctx.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 620); dg.addColorStop(0, 'rgba(255,200,120,.10)'); dg.addColorStop(1, 'rgba(0,0,0,.45)'); ctx.fillStyle = dg; ctx.fillRect(0, 0, W, H);
}
function tmInPiece(q, fn) { // draw in the coordinates of one piece, wherever it currently lies
  const cx = (TM_EDGE[q.k] + TM_EDGE[q.k + 1]) / 2, cy = (TM_TOP + TM_BOT) / 2; ctx.save(); ctx.translate(cx + q.dx, cy + q.dy); ctx.rotate(q.rot); ctx.translate(-cx, -cy); fn(); ctx.restore();
}
function tmBoard(place, join, got) { // the table with the empty slots and the pieces found so far
  const all = { x: 0, y: 0, w: W, h: H };
  return tmCached('board', all, got && !LOWFX ? 1 / 12 : 0, () => {
    tmBlit(tmCached('table', all, 0, tmTable), all);
    // a slot stays dashed until its piece has landed in it
    for (const q of place) if (!tmHave(q.k)) tmInPiece(q, () => tmEmptySlot(q.k)); else if (!q.landed) tmInPiece({ k: q.k, dx: (q.k - 1) * TM_GAP, dy: 0, rot: (q.k - 1) * 0.012 }, () => { tmPiecePath(q.k); ctx.fillStyle = 'rgba(15,8,2,.5)'; ctx.fill(); });
    // shadows first, so a joined map has none between its pieces
    for (const q of place) if (tmHave(q.k)) tmInPiece(q, () => tmBlit(tmCached('shadow' + q.k, TM_LAND, 0, () => { tmPiecePath(q.k); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6; ctx.fillStyle = '#e9d09a'; ctx.fill(); }), TM_LAND));
    const land = got ? tmLand() : null;
    for (const q of place) if (tmHave(q.k)) tmInPiece(q, () => {
      ctx.save(); tmPiecePath(q.k); ctx.clip(); tmBlit(land, TM_LAND);
      tmPiecePath(q.k); ctx.lineWidth = 9; ctx.strokeStyle = `rgba(90,40,5,${0.26 - 0.18 * join})`; ctx.stroke(); ctx.restore();
      tmPiecePath(q.k); ctx.lineWidth = 2.5 - join; ctx.strokeStyle = '#6a3c14'; ctx.stroke();
    });
  }, place.map(q => [q.dx, q.dy, q.rot].map(v => v.toFixed(3)).join()).join('|') + tmPokeState());
}
const TM_SIL_EYES = { crab: [[106, 74, 5], [144, 74, 5]], kraken: [[110, 116, 8], [140, 116, 8]], queen: [[93, 87, 4.5]] }; // in the silhouette's own box
function tmEmptySlot(k) { // a missing piece shows who holds it: a pale silhouette of that boss, readable without words
  const kind = ['crab', 'kraken', 'queen'][k], cx = (TM_EDGE[k] + TM_EDGE[k + 1]) / 2, wid = TM_EDGE[k + 1] - TM_EDGE[k] - 30;
  tmPiecePath(k); ctx.fillStyle = 'rgba(15,8,2,.5)'; ctx.fill(); ctx.setLineDash([10, 8]); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,211,77,.7)'; ctx.stroke(); ctx.setLineDash([]);
  const r = { x: 0, y: 0, w: 250, h: 190 };
  const sil = tmCached('boss' + k, r, 0, () => {
    tmBossArt(kind, kind === 'queen' ? 135 : 125, 180, { crab: 0.8, kraken: 0.6, queen: 0.75 }[kind], false, 'tmslot');
    ctx.globalCompositeOperation = 'source-in'; ctx.fillStyle = '#e8c884'; ctx.fillRect(0, 0, r.w, r.h); ctx.globalCompositeOperation = 'source-over';
    for (const [ex, ey, er] of TM_SIL_EYES[kind]) circle(ex, ey, er, '#2b1a0c');
  });
  ctx.globalAlpha = 0.5; tmLively('slot' + k, cx, 300, () => ctx.drawImage(sil, cx - 125, 130, r.w, r.h)); ctx.globalAlpha = 1;
  otxt('?', cx, 130, 46, 'rgba(255,225,150,.9)', '#3b1d00', 8);
  txtFit(`Kartenstück ${k + 1}`, cx, 356, 22, '#f2dfb0', wid);
  txtFit(['Krabbenkönig · Tür 6', 'Seeungeheuer · Tür 12', 'Adlerkönigin · Tür 18'][k], cx, 386, 17, '#d9bb80', wid, 'center', 'normal');
}

// ---------- you are here / the egg ----------
const TM_PERCH = { 23: [20, 88] }; // day index -> where Rex's feet are relative to the spot, when "just above" would hide something
const tmPerch = day => TM_PERCH[day] || [-2, -11];
const TM_WON = [730, 240]; // where Rex celebrates after day 24: beside the egg, below the eagle's peak
function tmHere(day) { // the boys on Rex, hopping by the next day's spot
  const [x, y] = TM_DAYS[day], [px, py] = tmPerch(day), pulse = (T * 0.9) % 1, hop = Math.abs(Math.sin(T * 3.2)) * 9, sk = rexLook(LEVELS[day].wi);
  ctx.strokeStyle = `rgba(255,255,255,${1 - pulse})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 9 + pulse * 18, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#e53935'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 10 + Math.sin(T * 6) * 1.5, 0, 7); ctx.stroke();
  ell(x + px + 2, y + py + 3, 22 - hop * 0.6, 4.5, 0, 'rgba(50,25,0,.35)');
  glow(x + px + 2, y + py - 31 - hop, 48, '255,236,170', 0.5);
  const roar = tmPoked('rex') >= 0;
  tmLively('rex', x + px, y + py, () => drawRex(x + px, y + py - hop, 0.38, T * 4, roar ? 0.75 : 0.12, Object.assign(sk, { rider: true, air: hop > 3 })));
}
function tmEgg(won) { // in the lair; after day 24 it is the big prize with rays, Rex and confetti
  const x = 852, y = won ? 170 : 184 + 3 * Math.sin(T * 3);
  glow(x, y, won ? 90 : 48, '255,222,110', won ? 1 : 0.8);
  if (!won) { tmLively('egg', x, y + 15, () => drawEgg(x, y, 15, '#ffd700', '#fff3b0', 0.6, Math.sin(T * 5) * 0.08)); return; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(T * 0.5); ctx.fillStyle = 'rgba(255,232,130,.55)'; for (let i = 0; i < 10; i++) { ctx.rotate(Math.PI / 5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(50 + 6 * Math.sin(T * 4 + i), -6); ctx.lineTo(50 + 6 * Math.sin(T * 4 + i), 6); ctx.closePath(); ctx.fill(); } ctx.restore();
  tmLively('egg', x, y + 27, () => drawEgg(x, y, 27 + Math.sin(T * 4), '#ffd700', '#fff3b0', 0.9, Math.sin(T * 3) * 0.07));
  for (let i = 0; i < 4; i++) { const a = T * 1.6 + i * 1.57; drawStar(x + Math.cos(a) * 38, y + Math.sin(a) * 30, 5 + 2 * Math.sin(T * 7 + i), '#fff6b0'); }
  const hop = Math.abs(Math.sin(T * 4)) * 12;
  const [rx, ry] = TM_WON;
  ell(rx, ry + 2, 30, 5, 0, 'rgba(50,25,0,.3)');
  tmLively('rex', rx, ry, () => drawRex(rx, ry - hop, 0.46, T * 6, tmPoked('rex') >= 0 ? 0.8 : 0.35 + 0.25 * Math.sin(T * 8), Object.assign(rexLook(LEVELS[23].wi), { rider: true, joy: true, air: hop > 3 })));
}
function tmConfetti() { const cols = ['#ff5a5a', '#ffd34d', '#5ad07a', '#5ab4ff', '#d98ae8']; for (let i = 0; i < 60; i++) { const u = (T * (0.09 + 0.07 * hash(i + 2)) + hash(i + 31)) % 1, x = 50 + hash(i + 77) * 860 + Math.sin(T * 2 + i) * 14; ctx.save(); ctx.translate(x, 90 + u * 380); ctx.rotate(T * 3 + i); ctx.globalAlpha = Math.min(1, (1 - u) * 3); ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(-4, -2, 8, 4 * Math.abs(Math.sin(T * 5 + i)) + 1); ctx.restore(); } }

function drawTMap() {
  const before = tmapT; tmapT += DT;
  const passed = t => tmapNew >= 0 && before < t && tmapT >= t;
  const got = [0, 1, 2].filter(tmHave).length, all = got === 3, won = !!save.lvDone[23];
  // how far the pieces have slid together: 0 = apart, 1 = one map (animated when the last piece arrives)
  const join = !all ? 0 : tmapNew >= 0 ? clamp((tmapT - 1.15) / 0.35, 0, 1) : 1;
  const place = [0, 1, 2].map(k => {
    const isNew = k === tmapNew, fly = isNew ? clamp(tmapT / 1.1, 0, 1) : 1, e = 1 + 2.70158 * Math.pow(fly - 1, 3) + 1.70158 * Math.pow(fly - 1, 2);
    return { k, dx: (k - 1) * TM_GAP * (1 - join), dy: isNew ? -(1 - e) * 480 : 0, rot: (k - 1) * 0.012 * (1 - join) + (isNew ? (1 - e) * 0.7 : 0), landed: fly >= 1 };
  });
  tmBlit(tmBoard(place, join, got), { x: 0, y: 0, w: W, h: H });
  rr(W / 2 - 200, 12, 400, 50, 14); ctx.fillStyle = vgrad(12, 62, '#8a5a2e', '#5a3818'); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#2b1a0c'; ctx.stroke(); rr(W / 2 - 192, 18, 384, 38, 10); ctx.lineWidth = 2; ctx.strokeStyle = '#d4a017'; ctx.stroke(); for (const sx of [W / 2 - 184, W / 2 + 184]) { circle(sx, 37, 4, '#d4a017'); circle(sx - 1, 36, 1.4, '#fff3c0'); }
  otxt('Die Schatzkarte', W / 2, 38, 32, '#ffe08a', '#2b1a0c', 8);
  if (tmapNew >= 0 && tmapT > 1.1) { ctx.globalAlpha = 0.75 + 0.25 * Math.sin(T * 6); otxt('Neues Kartenstück!', W / 2, 76, 23, '#ffd34d', '#3b1d00', 6); ctx.globalAlpha = 1; }
  else txt(won ? 'Das goldene Ei ist wieder da!' : all ? 'Der Weg zum goldenen Ei ist frei!' : `${got} von 3 Kartenstücken gefunden`, W / 2, 76, 18, '#f2dfb0', 'center', 'normal');
  // live figures on top: the egg in the lair and "you are here"
  if (all && place[2].landed) tmInPiece(place[2], () => tmEgg(won));
  const day = won ? -1 : tmHereDay();
  if (day >= 0 && place[tmPieceOf(day)].landed) tmInPiece(place[tmPieceOf(day)], () => tmHere(day));
  if (won) tmConfetti();
  tmSpots(place, all, day);
  if (tmapNew >= 0) {
    if (passed(1.0)) { SFX.right(); burst((TM_EDGE[tmapNew] + TM_EDGE[tmapNew + 1]) / 2, 270, 46, ['#ffd740', '#fff', '#f2dfb0', '#ff8a9a'], 420, 500, 7, 1.2); }
    if (all && passed(1.5)) { SFX.stamp(); for (const x of [TM_EDGE[1], TM_EDGE[2]]) for (const y of [150, 286, 420]) burst(x, y, 12, ['#ffd740', '#fff', '#fff3a0'], 220, 300, 5, 0.9); }
  }
  drawParts(0);
  tmShout();
  button(tmapNew >= 0 ? 'Weiter' : 'Zurück', W / 2 - 90, H - 50, 180, 42, () => { tmapNew = -1; go('map'); }, { size: 22, icon: icon(tmapNew >= 0 ? 'play' : 'back') });
}
