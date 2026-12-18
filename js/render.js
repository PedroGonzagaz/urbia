'use strict';
// ---------- Renderização isométrica 2D (losangos, relevo por vértice, rotação de 90°) ----------
// Coordenadas: "mundo" = quadras contínuas (x, y). "Vista" = (u, v) após a rotação.
// Tela (antes da câmera): sx = (u - v) * TW/2, sy = (u + v) * TH/2 - altura.
const TW = 64, TH = 32;
let cv, ctx, dpr = 1, frameT = 0;
const cam = { x: 32, y: 32, z: 0.8, tz: 0.8, ax: -1, ay: -1, vx: 0, vy: 0 };
let VIEW = null, ROT = 0;
const VOPT = Object.assign({ relief: true, edge: false }, (() => { try { return JSON.parse(localStorage.getItem('urbia-view') || '{}'); } catch (e) { return {}; } })());
function saveVOPT() { try { localStorage.setItem('urbia-view', JSON.stringify(VOPT)); } catch (e) { } }
let VH = null, VSX = null, VSY = null, vKey = '';
const KEYS = new Set(), MOUSE = { x: -1, y: -1, in: false };
let LQ = [];   // luzes noturnas a desenhar depois do escurecimento

function initRender() {
  cv = document.getElementById('cv'); ctx = cv.getContext('2d');
  new ResizeObserver(resize).observe(cv); resize();
  buildTerrainColors();
}
function resize() { dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.max(1, cv.clientWidth * dpr); cv.height = Math.max(1, cv.clientHeight * dpr); }

// ----- rotação -----
function rotUV(x, y) { return ROT === 0 ? [x, y] : ROT === 1 ? [W - y, x] : ROT === 2 ? [W - x, H - y] : [y, W - x]; }
function unrotUV(u, v) { return ROT === 0 ? [u, v] : ROT === 1 ? [v, W - u] : ROT === 2 ? [W - u, H - v] : [W - v, u]; }
function unrotCell(tu, tv) { return ROT === 0 ? [tu, tv] : ROT === 1 ? [tv, W - 1 - tu] : ROT === 2 ? [W - 1 - tu, H - 1 - tv] : [W - 1 - tv, tu]; }
function rotVec(du, dv) { return ROT === 0 ? [du, dv] : ROT === 1 ? [dv, -du] : ROT === 2 ? [-du, -dv] : [-dv, du]; }  // vista → mundo
const Q = (u, v, h) => [(u - v) * TW / 2, (u + v) * TH / 2 - h];

// ----- relevo -----
function tileH(i) { return G.t.ter[i] ? 0 : VOPT.relief ? 3 + Math.max(0, G.t.elev[i] - 0.28) * 52 : 3; }
function computeVH() {
  const S1 = W + 1; VH = new Float32Array(S1 * (H + 1));
  for (let vy = 0; vy <= H; vy++) for (let vx = 0; vx <= W; vx++) {
    let s = 0, n = 0, wet = false;
    for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const x = vx + ox, y = vy + oy; if (!inb(x, y)) continue; const i = idx(x, y); if (G.t.ter[i]) wet = true; s += tileH(i); n++; }
    VH[vy * S1 + vx] = wet ? 0 : s / n;
  }
  vKey = '';
}
function hPt(x, y) {
  if (!VH) return 0;
  x = clamp(x, 0, W - 1e-4); y = clamp(y, 0, H - 1e-4);
  const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, S1 = W + 1, k = iy * S1 + ix;
  return (VH[k] * (1 - fx) + VH[k + 1] * fx) * (1 - fy) + (VH[k + S1] * (1 - fx) + VH[k + S1 + 1] * fx) * fy;
}
function P(x, y, dh) { const [u, v] = rotUV(x, y); return [(u - v) * TW / 2, (u + v) * TH / 2 - hPt(x, y) - (dh || 0)]; }
function vertexCache() {
  const key = ROT + ':' + W;
  if (vKey === key && VSX) return;
  const S1 = W + 1; VSX = new Float32Array(S1 * (H + 1)); VSY = new Float32Array(S1 * (H + 1));
  for (let vy = 0; vy <= H; vy++) for (let vx = 0; vx <= W; vx++) { const k = vy * S1 + vx, [u, v] = rotUV(vx, vy); VSX[k] = (u - v) * TW / 2; VSY[k] = (u + v) * TH / 2 - VH[k]; }
  vKey = key;
}

function buildTerrainColors() {
  computeVH();
  R.gcol = new Array(N);
  const S1 = W + 1;
  for (let i = 0; i < N; i++) {
    const x = i % W, y = (i / W) | 0, e = G.t.elev[i], hv = hash(i * 7 + 1) * 4, r = G.t.res[i];
    const k = y * S1 + x, sl = (VH[k] + VH[k + S1]) - (VH[k + 1] + VH[k + S1 + 1]) + (VH[k] + VH[k + 1]) - (VH[k + S1] + VH[k + S1 + 1]);
    let hue = 92 + hv, sat = 34, li = 38 + e * 12 + hv + clamp(sl * 0.6, -9, 9);
    if (r === 1) { hue = 70; sat = 40; li += 4; }
    if (r === 2) { hue = 112; sat = 32; li -= 6; }
    if (r === 3) { sat = 16; li += 3; }
    if (R.dWater && R.dWater[i] === 1 && !G.t.ter[i]) { hue = 50; sat = 30; li += 8; }  // margem de areia
    R.gcol[i] = `hsl(${hue},${sat}%,${li}%)`;
  }
}
const ramp = t => `hsl(${clamp(t, 0, 1) * 120},78%,47%)`;
const heat = t => `hsl(${(1 - clamp(t, 0, 1)) * 230},80%,52%)`;
function nightF() { const h = G.hour + G.min / 60; if (h >= 7 && h <= 17) return 0; if (h > 17 && h < 20) return (h - 17) / 3; if (h > 5 && h < 7) return 1 - (h - 5) / 2; return 1; }

// ----- câmera -----
function camCenter() { return P(cam.x, cam.y); }
function s2wFlat(sx, sy, hh) {
  const [CX, CY] = camCenter();
  const X = (sx - cv.clientWidth / 2) / cam.z + CX, Y = (sy - cv.clientHeight / 2) / cam.z + CY + (hh || 0);
  return unrotUV(X / TW + Y / TH, Y / TH - X / TW);
}
// tela → mundo considerando o relevo (refina a altura algumas vezes)
function s2w(sx, sy) {
  let p = s2wFlat(sx, sy, 0);
  for (let k = 0; k < 4; k++) p = s2wFlat(sx, sy, hPt(p[0], p[1]));
  return p;
}
function screenVecToWorld(dx, dy) { const du = dx / cam.z / TW + dy / cam.z / TH, dv = dy / cam.z / TH - dx / cam.z / TW; return rotVec(du, dv); }
function clampCam() { cam.x = clamp(cam.x, 0, W); cam.y = clamp(cam.y, 0, H); }
function camTo(x, y) { cam.x = x; cam.y = y; clampCam(); }
function zoomAt(sx, sy, f) { cam.tz = clamp(cam.tz * f, 0.22, 3); cam.ax = sx; cam.ay = sy; }
function rotateView(d) { ROT = (ROT + d + 4) % 4; vKey = ''; const el = document.getElementById('compass'); if (el) el.style.transform = `rotate(${-ROT * 90}deg)`; }
function updateCamera(dt) {
  const cw = cv.clientWidth, ch = cv.clientHeight;
  // zoom suave ancorado no cursor
  if (Math.abs(cam.z - cam.tz) > 1e-4) {
    const ax = cam.ax >= 0 ? cam.ax : cw / 2, ay = cam.ax >= 0 ? cam.ay : ch / 2;
    const w0 = s2wFlat(ax, ay); cam.z += (cam.tz - cam.z) * Math.min(1, dt / 90);
    if (Math.abs(cam.z - cam.tz) < 1e-3) cam.z = cam.tz;
    const w1 = s2wFlat(ax, ay); cam.x += w0[0] - w1[0]; cam.y += w0[1] - w1[1];
  }
  // pan por teclado e bordas da tela (em direção de tela)
  let kx = 0, ky = 0;
  if (KEYS.has('w') || KEYS.has('arrowup')) ky--; if (KEYS.has('s') || KEYS.has('arrowdown')) ky++;
  if (KEYS.has('a') || KEYS.has('arrowleft')) kx--; if (KEYS.has('d') || KEYS.has('arrowright')) kx++;
  if (VOPT.edge && MOUSE.in && !window.DRAGGING) {
    const m = 14; if (MOUSE.x < m) kx--; else if (MOUSE.x > cw - m) kx++; if (MOUSE.y < m) ky--; else if (MOUSE.y > ch - m) ky++;
  }
  const sp = 0.9 * dt;   // px de tela por ms
  cam.vx += ((kx * sp) - cam.vx) * Math.min(1, dt / 80); cam.vy += ((ky * sp) - cam.vy) * Math.min(1, dt / 80);
  if (Math.abs(cam.vx) > 0.01 || Math.abs(cam.vy) > 0.01) { const [dx, dy] = screenVecToWorld(cam.vx, cam.vy); cam.x += dx; cam.y += dy; }
  clampCam();
}

// ----- primitivas -----
function quad(a, b, c, d, fill, stroke) {
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
}
function poly(pts, fill) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); }
function wrect(x0, y0, x1, y1, fill, dh) { quad(P(x0, y0, dh), P(x1, y0, dh), P(x1, y1, dh), P(x0, y1, dh), fill); }
function tileQuad(x, y, fill) {
  const S1 = W + 1, k = y * S1 + x;
  ctx.beginPath(); ctx.moveTo(VSX[k], VSY[k]); ctx.lineTo(VSX[k + 1], VSY[k + 1]); ctx.lineTo(VSX[k + S1 + 1], VSY[k + S1 + 1]); ctx.lineTo(VSX[k + S1], VSY[k + S1]); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
}
// retângulo de mundo → retângulo de vista com base na menor altura do terreno
function footB(x0, y0, x1, y1) {
  const a = rotUV(x0, y0), b = rotUV(x1, y1);
  let hmin = 1e9, hmax = -1e9;
  for (const [x, y] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, (y0 + y1) / 2]]) { const h = hPt(x, y); hmin = Math.min(hmin, h); hmax = Math.max(hmax, h); }
  return { u0: Math.min(a[0], b[0]), u1: Math.max(a[0], b[0]), v0: Math.min(a[1], b[1]), v1: Math.max(a[1], b[1]), h: hmin, dh: hmax - hmin };
}
function inset(B, f) { return { u0: B.u0 + f, u1: B.u1 - f, v0: B.v0 + f, v1: B.v1 - f, h: B.h, dh: B.dh }; }
function sub(B, a0, a1, b0, b1) { const du = B.u1 - B.u0, dv = B.v1 - B.v0; return { u0: B.u0 + du * a0, u1: B.u0 + du * a1, v0: B.v0 + dv * b0, v1: B.v0 + dv * b1, h: B.h, dh: B.dh }; }
// caixa isométrica: topo, face direita (u = u1) e face esquerda (v = v1)
function isoBox(B, ht, top, left, right, h0) {
  const b = (h0 ?? B.h), t = b + ht + B.dh;
  quad(Q(B.u1, B.v0, t), Q(B.u1, B.v1, t), Q(B.u1, B.v1, b), Q(B.u1, B.v0, b), right || shade2(left, 0.78));
  quad(Q(B.u0, B.v1, t), Q(B.u1, B.v1, t), Q(B.u1, B.v1, b), Q(B.u0, B.v1, b), left);
  quad(Q(B.u0, B.v0, t), Q(B.u1, B.v0, t), Q(B.u1, B.v1, t), Q(B.u0, B.v1, t), top);
  return t;
}
// telhado de duas águas sobre uma caixa
function gable(B, t, rh, col) {
  const along = (B.u1 - B.u0) >= (B.v1 - B.v0);
  if (along) {
    const vm = (B.v0 + B.v1) / 2;
    quad(Q(B.u0, B.v0, t), Q(B.u1, B.v0, t), Q(B.u1, vm, t + rh), Q(B.u0, vm, t + rh), shade2(col, 0.85));
    quad(Q(B.u0, vm, t + rh), Q(B.u1, vm, t + rh), Q(B.u1, B.v1, t), Q(B.u0, B.v1, t), col);
    poly([Q(B.u1, B.v0, t), Q(B.u1, vm, t + rh), Q(B.u1, B.v1, t)], shade2(col, 0.65));
  } else {
    const um = (B.u0 + B.u1) / 2;
    quad(Q(B.u0, B.v0, t), Q(um, B.v0, t + rh), Q(um, B.v1, t + rh), Q(B.u0, B.v1, t), shade2(col, 0.85));
    quad(Q(um, B.v0, t + rh), Q(B.u1, B.v0, t), Q(B.u1, B.v1, t), Q(um, B.v1, t + rh), shade2(col, 0.7));
    poly([Q(B.u0, B.v1, t), Q(um, B.v1, t + rh), Q(B.u1, B.v1, t)], shade2(col, 0.9));
  }
}
// janelas nas duas faces visíveis; acesas à noite entram na fila de luzes
function windows(B, h0, ht, rows, cols, col, lit, seed) {
  const nf = lit ? nightF() : 0, late = G.hour > 22 || G.hour < 5;
  for (let side = 0; side < 2; side++) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const s0 = (c + 0.22) / cols, s1 = (c + 0.78) / cols, t0 = h0 + ht * (r + 0.3) / rows, t1 = h0 + ht * (r + 0.78) / rows;
    let a, b, cc, d;
    if (side === 0) { const ua = B.u0 + (B.u1 - B.u0) * s0, ub = B.u0 + (B.u1 - B.u0) * s1; a = Q(ua, B.v1, t0); b = Q(ub, B.v1, t0); cc = Q(ub, B.v1, t1); d = Q(ua, B.v1, t1); }
    else { const va = B.v0 + (B.v1 - B.v0) * s0, vb = B.v0 + (B.v1 - B.v0) * s1; a = Q(B.u1, va, t0); b = Q(B.u1, vb, t0); cc = Q(B.u1, vb, t1); d = Q(B.u1, va, t1); }
    quad(a, b, cc, d, side ? shade2(col, 0.8) : col);
    if (nf > 0 && hash(seed * 31 + side * 97 + r * 13 + c) > (late ? 0.72 : 0.38)) LQ.push([a, b, cc, d, nf]);
  }
}
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); const r = clamp(((n >> 16) & 255) * f, 0, 255) | 0, g = clamp(((n >> 8) & 255) * f, 0, 255) | 0, b = clamp((n & 255) * f, 0, 255) | 0; return `rgb(${r},${g},${b})`; };
const SHC = new Map();
function shade2(col, f) {
  const key = col + f; let r = SHC.get(key); if (r) return r;
  if (col[0] === '#') r = shade(col.length === 4 ? '#' + col[1] + col[1] + col[2] + col[2] + col[3] + col[3] : col, f);
  else { const m = col.match(/[\d.]+/g); r = m ? `rgb(${clamp(+m[0] * f, 0, 255) | 0},${clamp(+m[1] * f, 0, 255) | 0},${clamp(+m[2] * f, 0, 255) | 0})` : col; }
  if (SHC.size > 4000) SHC.clear(); SHC.set(key, r); return r;
}
function smoke(p, seed, n) {
  for (let k = 0; k < (n || 3); k++) {
    const ph = ((frameT / 1400 + k / 3 + seed) % 1);
    ctx.fillStyle = `rgba(200,200,200,${0.45 * (1 - ph)})`; ctx.beginPath(); ctx.arc(p[0] + ph * 12, p[1] - ph * 30, 3 + ph * 8, 0, 6.3); ctx.fill();
  }
}
const ROOFS_R = ['#b5553a', '#8c4a3a', '#5d6670', '#a8683f', '#7a3f35', '#6f7b5a'];
const WALLS = ['#efe6d6', '#e8dcc8', '#f4efe6', '#d9cdb8', '#e6d3c3'];

// ----- quadro -----
function render(now) {
  frameT = now; LQ = [];
  if (!VH || VH.length !== (W + 1) * (H + 1)) computeVH();
  vertexCache();
  const cw = cv.clientWidth, ch = cv.clientHeight, z = cam.z * dpr, edit = EDIT.on;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#1b2b34'; ctx.fillRect(0, 0, cv.width, cv.height);
  const [CX, CY] = camCenter();
  ctx.setTransform(z, 0, 0, z, cv.width / 2 - CX * z, cv.height / 2 - CY * z);
  const vx0 = CX - cw / 2 / cam.z - TW, vx1 = CX + cw / 2 / cam.z + TW, vy0 = CY - ch / 2 / cam.z - TH * 2, vy1 = CY + ch / 2 / cam.z + 260;
  const t = G.t, detail = cam.z > 0.42, S1 = W + 1;
  const V = VIEW && VIEWS[VIEW];
  // células visíveis de trás para frente
  const cells = [];
  for (let d = 0; d <= W + H - 2; d++) {
    for (let tu = Math.max(0, d - (H - 1)); tu <= Math.min(W - 1, d); tu++) {
      const tv = d - tu, [x, y] = unrotCell(tu, tv), k = y * S1 + x;
      const sx = (VSX[k] + VSX[k + S1 + 1]) / 2, sy = (VSY[k] + VSY[k + S1 + 1]) / 2;
      if (sx < vx0 || sx > vx1 || sy < vy0 || sy > vy1) continue;
      cells.push(x, y, tu, tv);
    }
  }
  // chão
  ctx.lineWidth = 1;
  for (let c = 0; c < cells.length; c += 4) {
    const x = cells[c], y = cells[c + 1], i = idx(x, y);
    if (t.ter[i]) {
      const wv = Math.sin(now / 900 + x * 0.7 + y * 0.4) * 4, pol = R.wpoll[i];
      let col = V ? '#2c4654' : pol > 0.2 ? `hsl(${205 - Math.min(1, pol) * 170},30%,${36 + wv * 0.5}%)` : `hsl(${t.flow[i] ? 203 : 210},${t.flow[i] ? 50 : 46}%,${(t.flow[i] ? 42 : 36) + wv * 0.5}%)`;
      tileQuad(x, y, col); ctx.strokeStyle = col; ctx.stroke();
      if (!V && detail && hash(i * 3) > 0.78) { const p = P(x + 0.5, y + 0.5); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(p[0] - 6 + wv * 1.5, p[1], 12, 1.5); }
    } else {
      let col = V ? (t.road[i] ? '#6d737a' : '#59615f') : R.gcol[i];
      const id = t.bld[i];
      if (!V && id >= 0 && G.blds[id]) col = lotColor(G.blds[id], i);
      tileQuad(x, y, col); ctx.strokeStyle = col; ctx.stroke();
      if (!V && detail && id < 0 && !t.road[i]) {
        if (t.res[i] === 3 && !t.zone[i]) { const p = P(x + 0.3 + hash(i) * 0.4, y + 0.4); ctx.fillStyle = '#8b8f94'; ctx.fillRect(p[0] - 3, p[1] - 2, 6, 4); ctx.fillRect(p[0] + 8, p[1] + 3, 4, 3); }
        if (t.res[i] === 4 && !t.zone[i] && hash(i * 5) < 0.35) { const p = P(x + 0.3 + hash(i) * 0.4, y + 0.3 + hash(i + 7) * 0.4); ctx.fillStyle = 'rgba(20,20,20,0.3)'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 7, 3, 0, 0, 6.3); ctx.fill(); }
      }
      const z0 = t.zone[i];
      if (z0 && id < 0) { tileQuad(x, y, ZONES[z0].col + (V ? '33' : '55')); ctx.strokeStyle = ZONES[z0].col; quad(P(x + 0.1, y + 0.1), P(x + 0.9, y + 0.1), P(x + 0.9, y + 0.9), P(x + 0.1, y + 0.9), null, ZONES[z0].col); }
    }
    if (t.road[i]) { drawRoad(i, x, y, detail, V); if (!V && !(t.rflag[i] & 8) && (t.rflag[i] || t.xing[i] || t.rdir[i] || t.acc[i])) drawRoadExtras(i, x, y, t.ter[i] ? 5 : 0); }
    if (t.rail[i]) drawRail(i, x, y);
    if (!V && G.wx && (G.wx.snow > 0.15 || R.snowRoads)) snowDraw(i, x, y);
    if (V && V.tile) { const c2 = V.tile(i); if (c2) tileQuad(x, y, c2); }
    if (!G.plots[plotOf(x, y)] && !edit) tileQuad(x, y, 'rgba(10,20,28,0.38)');
    if ((edit || VIEW === 'sewage') && t.ter[i] && t.flow[i] && (x + y) % 2 === 0) drawFlow(x, y, t.flow[i]);
  }
  drawSkirt();
  // grade dos terrenos
  ctx.strokeStyle = edit ? 'rgba(255,211,77,0.35)' : 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.2 / cam.z;
  for (let p = 0; p <= PW; p++) {
    ctx.beginPath(); for (let k = 0; k <= H; k++) { const j = k * S1 + p * PLOT; k ? ctx.lineTo(VSX[j], VSY[j]) : ctx.moveTo(VSX[j], VSY[j]); }
    for (let k = 0; k <= W; k++) { const j = p * PLOT * S1 + k; k ? ctx.lineTo(VSX[j], VSY[j]) : ctx.moveTo(VSX[j], VSY[j]); }
    ctx.stroke();
  }
  if (edit) drawEditorOverlay();
  // objetos (árvores, postes, prédios, agentes) de trás para frente
  const AB = bucketAgents(detail);
  for (let c = 0; c < cells.length; c += 4) {
    const x = cells[c], y = cells[c + 1], tu = cells[c + 2], tv = cells[c + 3], i = idx(x, y);
    if (t.tree[i] && t.bld[i] < 0 && !t.road[i] && !V) drawTree(i, x, y, detail);
    if (t.line[i]) { drawPole(x, y); if (t.line[i] === 2) drawTrafo(x, y); }
    const id = t.bld[i];
    if (id >= 0) {
      const b = G.blds[id];
      if (b) { const B = footB(b.x, b.y, b.x + b.w, b.y + b.h); if (Math.ceil(B.u1) - 1 === tu && Math.ceil(B.v1) - 1 === tv) drawBld(b, B, now, detail, V); }
    }
    const L = AB.get(i); if (L) for (const a of L) drawAgent(a);
  }
  // noite
  const nf = nightF();
  if (nf > 0 && !V && !edit) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgba(12,18,48,${nf * 0.5})`; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore();
    ctx.globalCompositeOperation = 'lighter';
    for (let c = 0; c < cells.length; c += 4) {
      const x = cells[c], y = cells[c + 1], i = idx(x, y);
      if (t.road[i] && (x + y) % 2 === 0 && R.powerNet[i]) { const p = P(x + 0.15, y + 0.15); ctx.globalAlpha = 0.55 * nf; ctx.drawImage(glowSprite(), p[0] - 22, p[1] - 11, 44, 22); ctx.globalAlpha = 1; }
    }
    ctx.fillStyle = `rgba(255,214,120,${0.6 * nf})`;
    for (const [a, b, c2, d, f] of LQ) quad(a, b, c2, d, `rgba(255,214,120,${0.65 * f})`);
    for (const a of R.agents || []) { if (a.m === 'walk') continue; const p = agentScreen(a); if (p) { ctx.fillStyle = `rgba(255,240,200,${0.5 * nf})`; ctx.fillRect(p[0] - 2, p[1] - 3, 4, 4); } }
    ctx.globalCompositeOperation = 'source-over';
  } else if (G.hour >= 17 && G.hour < 19 && !V && !edit) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = 'rgba(255,140,60,0.07)'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.restore(); }
  if (VIEW === 'districts') drawDistrictLabels();
  if (R.routeSel >= 0) drawRoutes();
  if (!edit) drawWeatherOverlay(now);
  if (VIEW === "transport" || R.newLine) drawLines();
  if (window.TOOL && TOOL.k === 'plot' && !edit) drawPlotLabels();
  drawGhost();
  if (R.sel) { const b = G.blds[R.sel.b]; if (b) outline(b.x, b.y, b.x + b.w, b.y + b.h, '#ff6b4a', 3); }
  if (R.selAgent) { const a = R.selAgent; if (R.agents.includes(a)) { const p = agentScreen(a); if (p) { ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2 / cam.z; ctx.beginPath(); ctx.ellipse(p[0], p[1] - 2, 12, 6, 0, 0, 6.3); ctx.stroke(); drawPath(a.p.slice(a.i), '#ffd34d'); } } else R.selAgent = null; }
}

let GLOW = null;
function glowSprite() {
  if (GLOW) return GLOW;
  GLOW = document.createElement('canvas'); GLOW.width = 64; GLOW.height = 64;
  const g = GLOW.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,200,120,0.55)'); gr.addColorStop(0.4, 'rgba(255,170,90,0.22)'); gr.addColorStop(1, 'rgba(255,150,70,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return GLOW;
}
function lotColor(b, i) {
  if (b.type !== 'Z') {
    const s = SV[b.type]; if (!s) return '#bdb8ac';
    if (s.c === 'parks') return b.type === 'court' ? '#4f9a5a' : '#5fae4e';
    if (b.type === 'wind' || b.type === 'solar') return '#7db35a';
    if (b.type === 'landfill') return '#7a6a4a'; if (b.type === 'cemetery') return '#7f9a6e'; if (b.type === 'parking') return '#5e6268';
    return '#bdb8ac';
  }
  if (b.ab) return '#6d6458';
  const k = kindOf(b);
  if (k === 'R' && (b.z === 1 || b.z === 8)) return '#7dbb5c';
  if (k === 'X') return ['#c9b14a', '#6b8f45', '#8d8a82', '#7f7a6c'][b.co.r] || '#8d8a82';
  if (k === 'I') return '#a29a8c';
  return '#bdb8ac';
}

function drawSkirt() {
  // laterais do "bloco" do mapa nas bordas da frente
  const base = -26, S1 = W + 1;
  const edges = [];   // pares de vértices na borda da frente (u = W ou v = H)
  for (let k = 0; k < W; k++) {
    for (const [a, b] of [[[k, 0], [k + 1, 0]], [[k, H], [k + 1, H]], [[0, k], [0, k + 1]], [[W, k], [W, k + 1]]]) {
      const ua = rotUV(a[0], a[1]), ub = rotUV(b[0], b[1]);
      if ((ua[0] === W && ub[0] === W) || (ua[1] === H && ub[1] === H)) edges.push([a, b, ua[0] === W]);
    }
  }
  for (const [a, b, right] of edges) {
    const ka = a[1] * S1 + a[0], kb = b[1] * S1 + b[0];
    const pa = [VSX[ka], VSY[ka]], pb = [VSX[kb], VSY[kb]], ua = rotUV(a[0], a[1]), ub = rotUV(b[0], b[1]);
    const qa = Q(ua[0], ua[1], base), qb = Q(ub[0], ub[1], base);
    quad(pa, pb, qb, qa, right ? '#4a3a2c' : '#5d4a38');
  }
}

function drawFlow(x, y, f) {
  const [dx, dy] = FLOW_D[f], a = P(x + 0.5 - dx * 0.3, y + 0.5 - dy * 0.3), b = P(x + 0.5 + dx * 0.3, y + 0.5 + dy * 0.3);
  ctx.strokeStyle = 'rgba(220,240,255,0.75)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  ctx.lineTo(b[0] - Math.cos(ang - 0.5) * 6, b[1] - Math.sin(ang - 0.5) * 6); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - Math.cos(ang + 0.5) * 6, b[1] - Math.sin(ang + 0.5) * 6); ctx.stroke();
}

function drawRoad(i, x, y, detail, V) {
  const t = G.t, r = t.road[i], br = t.ter[i] ? 5 : 0;
  if (t.rflag[i] & 8) { ctx.strokeStyle = 'rgba(60,60,60,0.45)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; const a = P(x + 0.3, y + 0.3), b = P(x + 0.7, y + 0.3), c = P(x + 0.7, y + 0.7), d = P(x + 0.3, y + 0.7); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]); return; }
  const con = NB.map(([dx, dy]) => inb(x + dx, y + dy) && t.road[idx(x + dx, y + dy)] > 0);
  const deg = con.filter(Boolean).length;
  if (br) { const a = P(x + 0.5, y + 0.5), b = P(x + 0.5, y + 0.5, br + 2); ctx.fillStyle = '#6b6b66'; ctx.fillRect(a[0] - 3, b[1], 6, a[1] - b[1] + 4); }
  wrect(x, y, x + 1, y + 1, br ? '#9a9890' : V ? '#7b8188' : '#bdb8ac', br);
  const asph = V ? '#4a4f55' : ['', '#5a5e64', '#4c5056', '#44484d', '#393c41', '#55595f', '#c9b48e', '#54585e', '#4e5258', '#3d4045'][r];
  const ins = r === 1 || r === 5 || r === 6 ? 0.16 : r === 7 || r === 9 ? 0.13 : r === 4 ? 0.04 : r === 8 ? 0.09 : 0.1;
  wrect(x + ins, y + ins, x + 1 - ins, y + 1 - ins, asph, br);
  if (con[0]) wrect(x + 1 - ins, y + ins, x + 1, y + 1 - ins, asph, br);
  if (con[1]) wrect(x, y + ins, x + ins, y + 1 - ins, asph, br);
  if (con[2]) wrect(x + ins, y + 1 - ins, x + 1 - ins, y + 1, asph, br);
  if (con[3]) wrect(x + ins, y, x + 1 - ins, y + ins, asph, br);
  if (!detail || V) return;
  if (t.cond[i] < 0.5) { const p = P(x + 0.3 + hash(i) * 0.4, y + 0.35 + hash(i + 2) * 0.3, br); ctx.fillStyle = 'rgba(20,20,20,0.6)'; ctx.fillRect(p[0] - 3, p[1] - 1.5, 6, 3); }
  if (deg >= 3) {
    if (r >= 2) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; for (let k = 0; k < 4; k++) { for (const yy of [y + 0.1, y + 0.9]) { const p = P(x + 0.2 + k * 0.2, yy, br); ctx.fillRect(p[0] - 2, p[1] - 1, 4, 2); } } }
    return;
  }
  const line = (col, dash, off) => {
    ctx.strokeStyle = col; ctx.setLineDash(dash); ctx.beginPath();
    NB.forEach(([dx, dy], k) => { if (!con[k]) return; const ox = -dy * off, oy = dx * off; const a = P(x + 0.5 + ox, y + 0.5 + oy, br), b = P(x + 0.5 + dx * 0.5 + ox, y + 0.5 + dy * 0.5 + oy, br); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); });
    if (deg === 0) { const a = P(x + 0.2, y + 0.5, br), b = P(x + 0.8, y + 0.5, br); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
    ctx.stroke(); ctx.setLineDash([]);
  };
  ctx.lineWidth = r === 1 ? 1.2 : 1.5;
  if (r === 1) line('rgba(255,255,255,0.6)', [5, 5], 0);
  else if (r === 5) line('rgba(255,255,255,0.75)', [], 0.12);
  else if (r === 6) line('rgba(140,110,70,0.5)', [2, 3], 0);
  else if (r === 7) line('rgba(255,255,255,0.7)', [7, 4], 0);
  else if (r === 8) { line('rgba(255,255,255,0.75)', [], 0); line('rgba(255,255,255,0.45)', [5, 5], 0.18); line('rgba(255,255,255,0.45)', [5, 5], -0.18); }
  else if (r === 9) { line('#e8c547', [], 0.12); line('rgba(255,255,255,0.6)', [4, 4], 0); }
  else if (r === 2) { line('#e8c547', [], 0.03); line('#e8c547', [], -0.03); }
  else { line('#e8c547', [], 0.035); line('#e8c547', [], -0.035); line('rgba(255,255,255,0.55)', [5, 5], 0.22); line('rgba(255,255,255,0.55)', [5, 5], -0.22); }
}

function drawTree(i, x, y, detail) {
  const n = G.t.res[i] === 2 ? 3 : 1;
  for (let k = 0; k < n; k++) {
    const p = P(x + 0.25 + hash(i * 5 + k) * 0.5, y + 0.25 + hash(i * 9 + k) * 0.5), r = 6 + hash(i + k * 3) * 4, ht = 8 + r;
    ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(p[0] + 3, p[1], r, r * 0.5, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#5c4630'; ctx.fillRect(p[0] - 1, p[1] - ht * 0.6, 2, ht * 0.6);
    ctx.fillStyle = '#2f6b2d'; ctx.beginPath(); ctx.arc(p[0], p[1] - ht, r, 0, 6.3); ctx.fill();
    if (detail) { ctx.fillStyle = '#4b8f3e'; ctx.beginPath(); ctx.arc(p[0] - r * 0.3, p[1] - ht - r * 0.3, r * 0.5, 0, 6.3); ctx.fill(); }
  }
}
function drawPole(x, y) {
  const t = G.t, p = P(x + 0.5, y + 0.5);
  ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1;
  for (const [dx, dy] of NB) { const nx = x + dx, ny = y + dy; if (inb(nx, ny) && (t.line[idx(nx, ny)] || t.bld[idx(nx, ny)] >= 0)) { const q = P(x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5, 20); ctx.beginPath(); ctx.moveTo(p[0], p[1] - 22); ctx.lineTo(q[0], q[1]); ctx.stroke(); } }
  if (t.line[idx(x, y)] === 3) { ctx.fillStyle = '#6b6b6b'; ctx.fillRect(p[0] - 1, p[1] - 16, 2, 16); return; }
  ctx.fillStyle = '#5c4630'; ctx.fillRect(p[0] - 1.5, p[1] - 24, 3, 24); ctx.fillRect(p[0] - 6, p[1] - 23, 12, 2);
}

function topCenter(B, t) { return Q((B.u0 + B.u1) / 2, (B.v0 + B.v1) / 2, t); }

function drawBld(b, B, now, detail, V) {
  const hv = hash(b.id * 11 + 3);
  if (V) {
    const col = (V.bld ? V.bld(b) : null) || '#8a9096', S = inset(B, 0.12), ht = bldHeight(b), t = S.h + S.dh + ht;
    isoBox(S, ht, col, col, col);
    quad(Q(S.u1, S.v0, t), Q(S.u1, S.v1, t), Q(S.u1, S.v1, S.h), Q(S.u1, S.v0, S.h), 'rgba(0,0,0,0.32)');
    quad(Q(S.u0, S.v1, t), Q(S.u1, S.v1, t), Q(S.u1, S.v1, S.h), Q(S.u0, S.v1, S.h), 'rgba(0,0,0,0.14)');
    return;
  }
  if (b.type !== "Z") { drawService(b, B, now, detail); drawExtensions(b, B); return; }
  const k = kindOf(b), lv = b.lv;
  let top = B.h;
  if (b.ab) {
    const S = inset(B, 0.18); top = isoBox(S, 8 + lv * 3, '#5b5149', '#463d36');
    const c = topCenter(S, top); ctx.strokeStyle = '#2b2420'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(c[0] - 8, c[1] - 3); ctx.lineTo(c[0] + 8, c[1] + 3); ctx.moveTo(c[0] + 8, c[1] - 3); ctx.lineTo(c[0] - 8, c[1] + 3); ctx.stroke();
    if (detail && cam.z > 0.75) drawIssue(b, c);
    return;
  }
  const zst = k === 'R' ? (ZRES[b.z] || ZRES[1]).st : '';
  if (zst === 'house') {
    const s = 0.2 - Math.min(lv, 4) * 0.02, S = inset(B, s), ht = 9 + lv * 3, roof = ROOFS_R[(hv * ROOFS_R.length) | 0];
    const wall = WALLS[(hv * 5) | 0]; top = isoBox(S, ht, wall, wall, shade2(wall, 0.8));
    if (detail) windows(S, S.h + S.dh, ht, 1, 2, '#7fa6c4', true, b.id);
    gable(S, top, 7 + lv, roof); top += 7 + lv;
  } else if (zst === 'row') {
    // casas geminadas: três unidades estreitas lado a lado, telhados alternados
    const roof = ROOFS_R[(hv * ROOFS_R.length) | 0], ht = 10 + Math.min(lv, 4) * 3;
    for (let u = 0; u < 3; u++) {
      const S = sub(B, 0.06 + u * 0.3, 0.06 + u * 0.3 + 0.28, 0.12, 0.88), wall = WALLS[((hv * 5 + u * 2) | 0) % 5];
      const t0 = isoBox(S, ht, wall, wall, shade2(wall, 0.8)); if (detail) windows(S, S.h + S.dh, ht, 1, 1, '#7fa6c4', true, b.id + u);
      gable(S, t0, 6 + Math.min(lv, 4), u % 2 ? shade2(roof, 0.85) : roof); top = t0 + 6 + Math.min(lv, 4);
    }
  } else if (zst === 'mid' || zst === 'mixed' || zst === 'low') {
    const ht = 14 + lv * 6, wall = zst === 'low' ? ['#c9c1b0', '#bfb8a8', '#d2cbbb'][(hv * 3) | 0] : WALLS[(hv * 5) | 0], S = inset(B, 0.1);
    if (zst === 'mixed') {
      // térreo comercial com toldo, apartamentos em cima
      const g = isoBox(S, 9, '#aeb5bf', '#e9ecef', '#c9ced6');
      if (detail) { const aw = ['#4a8ef0', '#e0533f', '#3fae6a', '#f0a03c'][(hv * 4) | 0], h0 = S.h + S.dh + 8; for (let s = 0; s < 3; s++) { const ua = S.u0 + (S.u1 - S.u0) * s / 3, ub = S.u0 + (S.u1 - S.u0) * (s + 1) / 3; quad(Q(ua, S.v1, h0), Q(ub, S.v1, h0), Q(ub, S.v1 + 0.06, h0 - 3), Q(ua, S.v1 + 0.06, h0 - 3), s % 2 ? '#fff' : aw); } }
      top = isoBox(S, ht - 9, shade2(wall, 0.82), shade2(wall, 0.95), shade2(wall, 0.78), g);
      if (detail) windows(S, g + 2, ht - 13, Math.max(1, Math.round(ht / 10)), 3, '#6f8fae', true, b.id);
    } else {
      top = isoBox(S, ht, shade2(wall, 0.82), shade2(wall, 0.95), shade2(wall, 0.78));
      if (detail) windows(S, S.h + S.dh + 2, ht - 4, Math.max(1, Math.round(ht / 9)), zst === 'low' ? 4 : 3, zst === 'low' ? '#7f93a6' : '#6f8fae', true, b.id);
      if (zst === 'low') isoBox(sub(S, 0.1, 0.9, 0.1, 0.9), 2, '#8f8a80', '#7a756c', '#6d6860', top);
      else gable(S, top, 4, ROOFS_R[(hv * ROOFS_R.length) | 0]);
    }
  } else if (k === 'R') {
    const ht = 22 + lv * 13, wall = WALLS[(hv * 5) | 0], S = inset(B, 0.08);
    top = isoBox(S, ht, shade2(wall, 0.82), shade2(wall, 0.95), shade2(wall, 0.78));
    if (detail) windows(S, S.h + S.dh + 2, ht - 4, Math.max(2, Math.round(ht / 9)), 3, '#6f8fae', true, b.id);
    isoBox(sub(S, 0.15, 0.4, 0.15, 0.4), 4, '#9a9a9a', '#7a7a7a', '#6a6a6a', top);
  } else if (k === 'C') {
    const ht = b.z === 4 ? 26 + lv * 15 : 11 + lv * 5, S = inset(B, 0.08);
    const glass = b.z === 4 ? ['#5f8fc9', '#4d7bb5', '#7aa1cf'][(hv * 3) | 0] : '#e9ecef';
    top = isoBox(S, ht, b.z === 4 ? shade2(glass, 0.8) : '#aeb5bf', glass, shade2(glass, 0.82));
    if (detail) {
      if (b.z === 4) windows(S, S.h + S.dh + 6, ht - 8, Math.max(2, Math.round(ht / 8)), 4, 'rgba(220,235,255,0.55)', true, b.id);
      else windows(S, S.h + S.dh + 5, ht - 6, 1, 3, '#7fa6c4', true, b.id);
      const aw = ['#4a8ef0', '#e0533f', '#3fae6a', '#f0a03c'][(hv * 4) | 0], h0 = S.h + S.dh + 5;
      for (let s = 0; s < 4; s++) { const ua = S.u0 + (S.u1 - S.u0) * s / 4, ub = S.u0 + (S.u1 - S.u0) * (s + 1) / 4; quad(Q(ua, S.v1, h0), Q(ub, S.v1, h0), Q(ub, S.v1 + 0.06, h0 - 3), Q(ua, S.v1 + 0.06, h0 - 3), s % 2 ? '#fff' : aw); }
    }
  } else if (k === 'O') {
    const ht = b.z === 11 ? 34 + lv * 20 : 14 + lv * 7, g = ['#58c4d6', '#4aaec4', '#7fd3e0'][(hv * 3) | 0], S = inset(B, b.z === 11 ? 0.14 : 0.1);
    top = isoBox(S, ht, shade2(g, 0.75), g, shade2(g, 0.72));
    if (detail) { ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; for (let hh = S.h + S.dh + 6; hh < top; hh += 7) { const a = Q(S.u0, S.v1, hh), m = Q(S.u1, S.v1, hh), c = Q(S.u1, S.v0, hh); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(m[0], m[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); } }
    if (detail) windows(S, S.h + S.dh + 4, ht - 6, 0, 0, '#fff', true, b.id);
  } else if (k === 'X') {
    const r = ({ 9: 0, 10: 2, 11: 2 })[b.co.r] ?? b.co.r;
    if (r === 0) { const S = sub(B, 0.55, 0.92, 0.1, 0.45); top = isoBox(S, 10, '#9b3a2a', '#c0503a'); if (detail) { ctx.strokeStyle = '#a89236'; ctx.lineWidth = 2; for (let s = 0.15; s < 0.9; s += 0.15) { const a = P(b.x + 0.08, b.y + 0.5 + s * 0.45), c = P(b.x + 0.5, b.y + 0.5 + s * 0.45); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); } } }
    else if (r === 1) { drawTree(b.id * 7 + 1, b.x, b.y, detail); const S = sub(B, 0.5, 0.9, 0.55, 0.9); top = isoBox(S, 5, '#8a5a2b', '#6d4520'); }
    else if (r === 2) { const c = P(b.x + 0.4, b.y + 0.45); ctx.fillStyle = '#5e5b55'; ctx.beginPath(); ctx.ellipse(c[0], c[1], 16, 8, 0, 0, 6.3); ctx.fill(); top = isoBox(sub(B, 0.6, 0.92, 0.1, 0.4), 14, '#c79c2c', '#a07a1c'); }
    else { const c = P(b.x + 0.5, b.y + 0.5), a = Math.sin(now / 500 + b.id) * 0.35; ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(c[0] - 8, c[1]); ctx.lineTo(c[0], c[1] - 24); ctx.lineTo(c[0] + 8, c[1]); ctx.stroke(); ctx.save(); ctx.translate(c[0], c[1] - 24); ctx.rotate(a); ctx.fillStyle = '#d23b2f'; ctx.fillRect(-14, -2.5, 28, 5); ctx.restore(); top = B.h + 26; }
  } else {
    const ht = 13 + lv * 5, roof = ['#b89a3e', '#9a9a9a', '#a7834a'][(hv * 3) | 0], S = inset(B, 0.06);
    top = isoBox(S, ht, roof, shade2(roof, 0.85), shade2(roof, 0.7));
    if (detail) for (let s = 0; s < 3; s++) { const ua = S.u0 + (S.u1 - S.u0) * (s + 0.1) / 3, ub = S.u0 + (S.u1 - S.u0) * (s + 0.55) / 3; quad(Q(ua, S.v0, top), Q(ub, S.v0, top), Q(ub, S.v1, top), Q(ua, S.v1, top), shade2(roof, 0.65)); }
    const ch = sub(S, 0.72, 0.9, 0.1, 0.28), ct = isoBox(ch, ht + 16, '#6b5d52', '#55483f', '#483c34');
    if (b.pw && detail) smoke(topCenter(ch, ct), hv);
  }
  if (b.fire) {
    const c = topCenter(B, top);
    for (let k2 = 0; k2 < 4; k2++) { const f = Math.sin(now / 90 + k2 * 2) * 3; ctx.fillStyle = k2 % 2 ? '#ffb020' : '#ff4a1a'; ctx.beginPath(); ctx.arc(c[0] - 9 + k2 * 6, c[1] + 2 + f, 6 + f * 0.5, 0, 6.3); ctx.fill(); }
    smoke([c[0], c[1] - 6], hv, 4);
  }
  if (detail && cam.z > 0.75) drawIssue(b, topCenter(B, top));
}
function bldHeight(b) {
  if (b.type !== 'Z') return { cityhall: 26, coal: 28, incin: 26, clinic: 20, hospital: 38, cremat: 18, police: 20, policehq: 34, fire: 20, school: 18, high: 24, univ: 32, busdepot: 14, theater: 32, cathedral: 48, fusion: 44, medcenter: 48, eduhub: 48, nuclear: 26, stadium: 22 }[b.type] || (SV[b.type] && SV[b.type].c === 'parks' ? 2 : 10);
  const k = kindOf(b), lv = b.lv;
  const zs = k === 'R' ? (ZRES[b.z] || ZRES[1]).st : '';
  return k === 'R' ? (zs === 'house' || zs === 'row' ? 12 + lv * 3 : zs === 'apt' ? 22 + lv * 13 : 14 + lv * 6) : k === 'C' ? (b.z === 4 ? 26 + lv * 15 : 11 + lv * 5) : k === 'O' ? (b.z === 11 ? 34 + lv * 20 : 14 + lv * 7) : k === 'X' ? 6 : 13 + lv * 5;
}

// ícones de alerta: forma e cor próprias do Urbia (círculo colorido com símbolo)
const ISSUE = {
  power: ['⚡', '#f2b705', 'Sem energia'], water: ['💧', '#3b8fd9', 'Sem água'], sewage: ['⇣', '#8a6a44', 'Sem esgoto'], net: ['📶', '#7b68ee', 'Sem internet'],
  garbage: ['🗑', '#8a7350', 'Lixo acumulado'], dead: ['✝', '#555', 'Falecido aguardando'], sick: ['✚', '#e0567a', 'Morador doente'], crime: ['!', '#c0392b', 'Crime'],
  rent: ['$', '#e67e22', 'Aluguel alto'], customers: ['🛒', '#4a8ef0', 'Poucos clientes'], workers: ['👷', '#16a085', 'Sem trabalhadores'], eduwk: ['🎓', '#d68910', 'Falta de trabalhadores escolarizados'], noise: ['♪', '#9b59b6', 'Barulho'],
  abandoned: ['✕', '#6d6458', 'Abandonado'], fire: ['🔥', '#ff4a1a', 'Incêndio'],
};
function bIssue(b) {
  if (b.ab) return 'abandoned'; if (b.fire) return 'fire';
  if (!b.pw) return 'power'; if (!b.wt) return 'water'; if (!b.sw && b.wt) return 'sewage';
  if (b.dead > 0) return 'dead'; if (b.garb > 25) return 'garbage';
  if (b.inc || b.crime > 60) return 'crime';
  if (b.hh && b.hh.some(h => { const hh = G.hhs[h]; return hh && hh.m.some(id => G.cits[id] && G.cits[id].sick); })) return 'sick';
  if (b.net === 0 && G.day - b.built > 10) return 'net';
  if (b.co && b.co.k === 'C' && b.co.util < 0.45 && G.day - b.built > 5) return 'customers';
  if (b.co && b.jobs && b.wk.length === 0 && G.day - b.built > 5) return 'workers';
  if (b.co && b.co.eduF !== undefined && b.co.eduF < 0.75 && G.day - b.built > 10) return 'eduwk';
  if (b.hh && b.hh.some(h => G.hhs[h] && G.hhs[h].highRent)) return 'rent';
  if (kindOf(b) === 'R' && R.noise[idx(b.x, b.y)] > 55) return 'noise';
  return '';
}
function drawIssue(b, p) {
  const key = bIssue(b); if (!key) return; const [ic, col] = ISSUE[key];
  const bob = Math.sin(frameT / 300 + b.id) * 1.5, y = p[1] - 14 + bob;
  ctx.fillStyle = col; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(p[0], y, 8, 0, 6.3); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p[0] - 3, y + 7); ctx.lineTo(p[0], y + 11); ctx.lineTo(p[0] + 3, y + 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '700 9px Rubik,"Segoe UI Emoji","Apple Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ic, p[0], y + 0.5); ctx.textBaseline = 'alphabetic';
}

function drawService(b, B, now, detail) {
  const s = SV[b.type], col = s.col.length === 7 ? s.col : '#cccccc', T = b.type;
  const label = (txt, p, c) => { ctx.fillStyle = c || '#fff'; ctx.font = '700 11px Rubik,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(txt, p[0], p[1]); };
  if (s.c === 'parks') {
    if (T === 'court') { const S = inset(B, 0.15); quad(Q(S.u0, S.v0, B.h + 0.5), Q(S.u1, S.v0, B.h + 0.5), Q(S.u1, S.v1, B.h + 0.5), Q(S.u0, S.v1, B.h + 0.5), col, '#fff'); return; }
    const a = P(b.x + 0.05, b.y + b.h / 2), m = P(b.x + b.w / 2, b.y + b.h / 2 - 0.2), c = P(b.x + b.w - 0.05, b.y + b.h / 2);
    ctx.strokeStyle = '#d8c9a3'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(m[0], m[1], c[0], c[1]); ctx.stroke();
    if (T === 'bigpark') { const p = P(b.x + b.w * 0.62, b.y + b.h * 0.65); ctx.fillStyle = '#4a90c8'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 22, 11, 0, 0, 6.3); ctx.fill(); }
    const n = b.w * b.h * 2;
    for (let k = 0; k < n; k++) { const p = P(b.x + 0.15 + hash(b.id * 7 + k) * (b.w - 0.3), b.y + 0.15 + hash(b.id * 13 + k) * (b.h - 0.3)); ctx.fillStyle = '#5c4630'; ctx.fillRect(p[0] - 1, p[1] - 8, 2, 8); ctx.fillStyle = '#2f6b2d'; ctx.beginPath(); ctx.arc(p[0], p[1] - 11, 6, 0, 6.3); ctx.fill(); ctx.fillStyle = '#4b8f3e'; ctx.beginPath(); ctx.arc(p[0] - 2, p[1] - 13, 2.6, 0, 6.3); ctx.fill(); }
    return;
  }
  if (drawSpecial2(b, B, T, s, now, detail)) return;
  if (T === 'wind') {
    const p = P(b.x + 0.5, b.y + 0.5); ctx.fillStyle = '#d8dde0'; ctx.fillRect(p[0] - 1.5, p[1] - 58, 3, 58);
    const a = now / 600 * R.wind[idx(b.x, b.y)] * (b.pw ? 1 : 0.2);
    ctx.save(); ctx.translate(p[0], p[1] - 58); ctx.fillStyle = '#f4f6f7'; ctx.rotate(a);
    for (let k = 0; k < 3; k++) { ctx.rotate(2.094); ctx.fillRect(-1.5, 0, 3, 24); }
    ctx.restore(); return;
  }
  if (T === 'solar') {
    for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 3; xx++) { const S = sub(B, 0.06 + xx * 0.31, 0.32 + xx * 0.31, 0.08 + yy * 0.31, 0.3 + yy * 0.31); quad(Q(S.u0, S.v0, B.h + 6), Q(S.u1, S.v0, B.h + 6), Q(S.u1, S.v1, B.h + 2), Q(S.u0, S.v1, B.h + 2), '#2b4a80', 'rgba(160,200,255,0.35)'); }
    return;
  }
  if (T === 'busstop') { const S = sub(B, 0.2, 0.8, 0.55, 0.8); const t = isoBox(S, 12, '#f2c230', '#c99a10'); const p = P(b.x + 0.85, b.y + 0.2); ctx.fillStyle = '#2b2b2b'; ctx.fillRect(p[0] - 1, p[1] - 20, 2, 20); ctx.fillStyle = '#f2c230'; ctx.fillRect(p[0] - 4, p[1] - 24, 8, 6); return; }
  if (T === 'landfill') {
    const f = Math.min(1, b.used / s.store), S = inset(B, 0.12);
    isoBox(S, 2 + f * 16, '#9b8a62', '#6e6046', '#5d5139');
    if (detail) for (let k = 0; k < 10; k++) { const p = Q(S.u0 + hash(b.id + k) * (S.u1 - S.u0), S.v0 + hash(b.id * 3 + k) * (S.v1 - S.v0), B.h + B.dh + 2 + f * 16); ctx.fillStyle = ['#c0503a', '#4a8ef0', '#e0c040', '#ddd'][k % 4]; ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3); }
    return;
  }
  if (T === 'cemetery') {
    const filled = Math.floor(Math.min(1, b.used / s.graves) * 24);
    for (let k = 0; k < 24; k++) { const p = P(b.x + 0.2 + (k % 6) * (b.w - 0.4) / 6, b.y + 0.2 + Math.floor(k / 6) * (b.h - 0.4) / 4); ctx.fillStyle = k < filled ? '#c9ccd0' : 'rgba(255,255,255,0.15)'; ctx.fillRect(p[0] - 2, p[1] - 7, 4, 7); }
    return;
  }
  if (T === 'parking') {
    for (let k = 0; k < 10; k++) if (hash(b.id + k + G.hour) > 0.4) { const x0 = b.x + 0.15 + (k % 5) * (b.w - 0.3) / 5, y0 = b.y + (k < 5 ? 0.15 : b.h - 0.45); isoBox(footB(x0, y0, x0 + 0.18, y0 + 0.3), 5, CAR_COLS[k % CAR_COLS.length], shade2(CAR_COLS[k % CAR_COLS.length], 0.75)); }
    return;
  }
  if (T === 'pump' || T === 'outlet' || T === 'tower') {
    if (T === 'tower') { const p = P(b.x + 0.5, b.y + 0.5); ctx.fillStyle = '#666'; ctx.fillRect(p[0] - 9, p[1] - 30, 2, 30); ctx.fillRect(p[0] + 7, p[1] - 30, 2, 30); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(p[0], p[1] - 34, 13, 10, 0, 0, 6.3); ctx.fill(); return; }
    const S = inset(B, 0.22), t = isoBox(S, 10, col, shade2(col, 0.8)); const c = topCenter(S, t); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(c[0], c[1], 4, 0, 6.3); ctx.fill();
    return;
  }
  if (T === 'treat') {
    for (const [a, c] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { const p = P(b.x + b.w * a, b.y + b.h * c); ctx.fillStyle = '#4d7a6c'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 20, 10, 0, 0, 6.3); ctx.fill(); ctx.fillStyle = '#6fb3a0'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 15, 7.5, 0, 0, 6.3); ctx.fill(); }
    return;
  }
  if (T === 'nuclear') {
    isoBox(sub(B, 0.08, 0.5, 0.5, 0.92), 26, '#c9cfd4', '#a9b0b6');
    for (const [a, c] of [[0.72, 0.28], [0.72, 0.72]]) { const p = P(b.x + b.w * a, b.y + b.h * c); ctx.fillStyle = '#9aa1a8'; ctx.beginPath(); ctx.moveTo(p[0] - 22, p[1]); ctx.quadraticCurveTo(p[0] - 12, p[1] - 22, p[0] - 16, p[1] - 44); ctx.lineTo(p[0] + 16, p[1] - 44); ctx.quadraticCurveTo(p[0] + 12, p[1] - 22, p[0] + 22, p[1]); ctx.fill(); ctx.fillStyle = '#6d7379'; ctx.beginPath(); ctx.ellipse(p[0], p[1] - 44, 16, 6, 0, 0, 6.3); ctx.fill(); smoke([p[0], p[1] - 48], b.id, 3); }
    return;
  }
  if (T === 'stadium') {
    const S = inset(B, 0.08), t = isoBox(S, 22, '#d0d4d8', '#b6bbc0', '#9aa0a6');
    const I2 = inset(S, 0.6); quad(Q(I2.u0, I2.v0, t), Q(I2.u1, I2.v0, t), Q(I2.u1, I2.v1, t), Q(I2.u0, I2.v1, t), '#3f9e4a', '#fff');
    return;
  }
  // edifício genérico com cor e símbolo
  const ht = bldHeight(b);
  let S = inset(B, 0.1);
  if (s.c === 'edu') { const yard = sub(B, 0.08, 0.6, 0.62, 0.95); quad(Q(yard.u0, yard.v0, B.h + 0.5), Q(yard.u1, yard.v0, B.h + 0.5), Q(yard.u1, yard.v1, B.h + 0.5), Q(yard.u0, yard.v1, B.h + 0.5), '#c3753e'); S = sub(B, 0.08, 0.92, 0.08, 0.58); }
  const wallC = shade2(col, 0.82), t = isoBox(S, ht, col, wallC, shade2(col, 0.66));
  if (detail) windows(S, S.h + S.dh + 3, ht - 6, Math.max(1, Math.round(ht / 10)), Math.max(2, Math.round((S.u1 - S.u0) * 3)), 'rgba(40,60,80,0.55)', true, b.id);
  const c = topCenter(S, t);
  if (s.c === 'health' && !s.death) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(c[0], c[1], 11, 6, 0, 0, 6.3); ctx.fill(); ctx.fillStyle = '#e0302a'; ctx.fillRect(c[0] - 7, c[1] - 2, 14, 4); ctx.fillRect(c[0] - 2, c[1] - 5, 4, 10); }
  else if (s.c === 'police') { ctx.fillStyle = '#f2d24a'; ctx.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 3.5 : 8, a = k * Math.PI / 5 - Math.PI / 2; ctx.lineTo(c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r * 0.6); } ctx.fill(); }
  else if (s.c === 'fire') { ctx.fillStyle = '#fff'; for (let k = 0; k < 3; k++) { const ua = S.u0 + (S.u1 - S.u0) * (k + 0.15) / 3, ub = S.u0 + (S.u1 - S.u0) * (k + 0.85) / 3; quad(Q(ua, S.v1, S.h + S.dh), Q(ub, S.v1, S.h + S.dh), Q(ub, S.v1, S.h + S.dh + 11), Q(ua, S.v1, S.h + S.dh + 11), '#f4f4f4'); } }
  else if (s.c === 'edu') { ctx.fillStyle = '#fff'; ctx.fillRect(c[0] - 1, c[1] - 16, 1.5, 16); ctx.fillStyle = '#2f8f4a'; ctx.fillRect(c[0] + 0.5, c[1] - 16, 9, 5); }
  else if (T === 'coal' || T === 'incin' || T === 'cremat') { const ch = sub(S, 0.75, 0.92, 0.1, 0.3), ct = isoBox(ch, ht + 24, '#55483f', '#3f3530', '#352c27', S.h); if (b.pw || T === 'coal') smoke(topCenter(ch, ct), b.id); if (T === 'coal') { const c2 = sub(S, 0.5, 0.67, 0.1, 0.3), t2 = isoBox(c2, ht + 20, '#55483f', '#3f3530', '#352c27', S.h); smoke(topCenter(c2, t2), b.id + 0.5); } }
  else if (T === 'busdepot') { for (let k = 0; k < 3; k++) { const x0 = b.x + 0.25 + k * 0.5; isoBox(footB(x0, b.y + b.h - 0.75, x0 + 0.3, b.y + b.h - 0.1), 8, '#f2c230', '#d9a816'); } }
  else if (T === 'cityhall') { ctx.fillStyle = '#c9b98f'; ctx.beginPath(); ctx.arc(c[0], c[1] - 6, 11, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#2f8f4a'; ctx.fillRect(c[0] - 1, c[1] - 30, 1.5, 14); ctx.fillRect(c[0], c[1] - 30, 8, 4); }
  else if (T === 'cathedral') { isoBox(sub(S, 0.4, 0.6, 0.4, 0.6), 40, '#a8946a', '#8c7a5a', '#76664a', t); }
  else if (T === 'theater') { ctx.fillStyle = '#e8c547'; ctx.beginPath(); ctx.ellipse(c[0], c[1], 12, 7, 0, 0, 6.3); ctx.fill(); }
  else if (s.c === 'monument') { const g = 0.5 + 0.5 * Math.sin(now / 400); ctx.fillStyle = `rgba(255,255,255,${0.3 + g * 0.4})`; ctx.beginPath(); ctx.arc(c[0], c[1] - 8, 14, 0, 6.3); ctx.fill(); label(T === 'fusion' ? 'F' : T === 'medcenter' ? '+' : 'U', [c[0], c[1] - 4], '#333'); }
  if (s.death) { ctx.fillStyle = '#ddd'; ctx.fillRect(c[0] - 1.5, c[1] - 12, 3, 14); ctx.fillRect(c[0] - 6, c[1] - 8, 12, 3); }
  if (s.c !== 'monument' && !b.pw && cam.z > 0.75) { ctx.fillStyle = '#e8453c'; ctx.beginPath(); ctx.arc(c[0] + 14, c[1] - 12, 7, 0, 6.3); ctx.fill(); label('E', [c[0] + 14, c[1] - 8]); }
}

// ----- agentes -----
function bucketAgents(detail) {
  const m = new Map(); if (!detail) return m;
  for (const a of R.agents || []) { const i = a.p[Math.min(a.i, a.p.length - 1)]; let L = m.get(i); if (!L) m.set(i, L = []); L.push(a); }
  return m;
}
const AG_LOOK = {
  car: { L: 0.3, w: 0.17, h: 6 }, ride: { L: 0.3, w: 0.17, h: 6 }, bus: { L: 0.55, w: 0.2, h: 10, col: '#f2c230' }, truck: { L: 0.42, w: 0.2, h: 9, col: '#8a5a2b' },
  amb: { L: 0.34, w: 0.19, h: 9, col: '#f4f4f4', siren: '#ff3030' }, police: { L: 0.3, w: 0.17, h: 6, col: '#2f5fd0', siren: '#55aaff' }, fire: { L: 0.45, w: 0.2, h: 10, col: '#e0302a', siren: '#ffdd33' },
  garbage: { L: 0.42, w: 0.2, h: 10, col: '#6c8a3a' }, hearse: { L: 0.36, w: 0.17, h: 6, col: '#222222' },
  post: { L: 0.3, w: 0.17, h: 7, col: '#e8b923' }, tram: { L: 0.8, w: 0.2, h: 11 }, taxi: { L: 0.3, w: 0.17, h: 6, col: '#f1c40f' }, roadfix: { L: 0.4, w: 0.2, h: 9, col: '#e07b39', siren: '#ffb000' }, prisonvan: { L: 0.34, w: 0.18, h: 8, col: '#4a4f5b', siren: '#55aaff' },
};
function agentScreen(a) { const p = agentPos(a); if (!p) return null; return P(p[0], p[1], a.br || 0); }
function drawAgent(a) {
  const p = agentPos(a); if (!p) return;
  const [x, y, dx, dy] = p, br = G.t.ter[a.p[Math.min(a.i, a.p.length - 1)]] ? 5 : 0;
  if (a.m === 'walk') {
    const s = P(x, y, br), sw = Math.sin(frameT / 120 + a.id) * 1.5;
    ctx.strokeStyle = '#333'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(s[0] - sw * 0.6, s[1]); ctx.lineTo(s[0], s[1] - 4); ctx.lineTo(s[0] + sw * 0.6, s[1]); ctx.stroke();
    ctx.fillStyle = a.col; ctx.fillRect(s[0] - 1.5, s[1] - 9, 3, 5.5); ctx.fillStyle = '#e8c39e'; ctx.beginPath(); ctx.arc(s[0], s[1] - 10.5, 1.7, 0, 6.3); ctx.fill();
    return;
  }
  if (drawTransitAgent(a, x, y, dx, dy)) return;
  if (a.fly) { drawHeli(x, y, dx, dy, a); return; }
  const L = AG_LOOK[a.m] || AG_LOOK.car, col = L.col || a.col, hl = L.L / 2, hw = L.w / 2;
  const x0 = dx ? x - hl : x - hw, x1 = dx ? x + hl : x + hw, y0 = dx ? y - hw : y - hl, y1 = dx ? y + hw : y + hl;
  const B = footB(x0, y0, x1, y1); B.h += br; B.dh = Math.min(B.dh, 4);
  const t = isoBox(B, L.h, shade2(col, 1.08), col, shade2(col, 0.72));
  if (a.m === 'bus' || a.m === 'amb') windows(B, B.h + B.dh + L.h * 0.45, L.h * 0.4, 1, 3, 'rgba(40,60,90,0.8)', false, 0);
  if (L.siren && a.urgent && (frameT / 200 | 0) % 2) { const c = topCenter(B, t); ctx.fillStyle = L.siren; ctx.fillRect(c[0] - 2, c[1] - 3, 4, 3); }
}

// helicóptero: voa a ~38 px do chão, com sombra e hélice girando
function drawHeli(x, y, dx, dy, a) {
  const g = P(x, y, 0), s = P(x, y, 38), col = a.m === 'medheli' ? '#f4f4f4' : '#e0302a';
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(g[0], g[1], 9, 4, 0, 0, 6.3); ctx.fill();
  const [ex, ey] = P(x + dx * 0.35, y + dy * 0.35, 38);
  ctx.strokeStyle = shade2(col, 0.7); ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[0] - (ex - s[0]) * 1.6, s[1] - (ey - s[1]) * 1.6); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(s[0], s[1], 7, 4.5, 0, 0, 6.3); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = 'rgba(40,60,90,0.85)'; ctx.beginPath(); ctx.ellipse(s[0] + (ex - s[0]) * 0.8, s[1] - 1 + (ey - s[1]) * 0.8, 3, 2.2, 0, 0, 6.3); ctx.fill();
  if (a.m === 'medheli') { ctx.fillStyle = '#e0302a'; ctx.fillRect(s[0] - 1, s[1] - 3, 2, 6); ctx.fillRect(s[0] - 3, s[1] - 1, 6, 2); }
  const ang = frameT / 40 + a.id; ctx.strokeStyle = 'rgba(30,30,30,0.7)'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (let k = 0; k < 2; k++) { const c = Math.cos(ang + k * 1.57) * 13, d = Math.sin(ang + k * 1.57) * 6.5; ctx.moveTo(s[0] - c, s[1] - 6 - d); ctx.lineTo(s[0] + c, s[1] - 6 + d); } ctx.stroke();
  if (a.urgent && (frameT / 200 | 0) % 2) { ctx.fillStyle = '#ff3030'; ctx.beginPath(); ctx.arc(s[0], s[1] + 4, 1.8, 0, 6.3); ctx.fill(); }
}
// extensões: anexos baixos encostados no prédio, um por extensão
function drawExtensions(b, B) {
  const n = b.ext || 0; if (!n) return; const s = SV[b.type], col = s.col.length === 7 ? s.col : '#cccccc';
  for (let k = 0; k < n; k++) {
    const u0 = 0.04 + k * 0.32, S = sub(B, u0, u0 + 0.28, 0.72, 0.96);
    const t = isoBox(S, 6, shade2(col, 0.92), shade2(col, 0.8), shade2(col, 0.66));
    if (s.c === 'power' || s.c === 'telecom') { quad(Q(S.u0 + 0.03, S.v0 + 0.03, t), Q(S.u1 - 0.03, S.v0 + 0.03, t), Q(S.u1 - 0.03, S.v1 - 0.03, t), Q(S.u0 + 0.03, S.v1 - 0.03, t), '#2b4a7a'); }
  }
}
function drawPath(path, col) {
  if (!path || path.length < 2) return;
  ctx.strokeStyle = col; ctx.lineWidth = 2.5 / cam.z; ctx.globalAlpha = 0.85; ctx.beginPath();
  path.forEach((i, k) => { const q = P((i % W) + 0.5, ((i / W) | 0) + 0.5, G.t.ter[i] ? 6 : 1); k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
  ctx.stroke(); ctx.globalAlpha = 1;
}
function drawRoutes() {
  const sel = R.routeSel;
  const cols = { car: '#ff6b4a', bus: '#f2c230', truck: '#b07cff', walk: '#7fe07f', ride: '#ff9f80' };
  for (const tr of R.trips) if (tr.p.includes(sel)) drawPath(tr.p, cols[tr.m] || '#fff');
  outline(sel % W, (sel / W) | 0, sel % W + 1, ((sel / W) | 0) + 1, '#fff', 2);
}
function outline(x0, y0, x1, y1, col, lw) {
  ctx.strokeStyle = col; ctx.lineWidth = lw / cam.z; ctx.beginPath();
  const pts = []; for (let x = x0; x <= x1; x++) pts.push([x, y0]); for (let y = y0 + 1; y <= y1; y++) pts.push([x1, y]); for (let x = x1 - 1; x >= x0; x--) pts.push([x, y1]); for (let y = y1 - 1; y > y0; y--) pts.push([x0, y]);
  pts.forEach(([x, y], k) => { const p = P(x, y, 1); k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }); ctx.closePath(); ctx.stroke();
}
function drawGhost() {
  const g = R.ghost; if (!g) return;
  for (const [x, y, ok] of g.tiles) if (inb(x, y)) tileQuad(x, y, ok ? 'rgba(120,230,140,0.45)' : 'rgba(255,80,70,0.45)');
  if (g.rect) {
    const [x, y, w, h, ok] = g.rect; outline(x, y, x + w, y + h, ok ? '#7be38c' : '#ff5046', 2);
    if (g.r) { const c = P(x + w / 2, y + h / 2); ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.ellipse(c[0], c[1], g.r * TW / Math.SQRT2, g.r * TH / Math.SQRT2, 0, 0, 6.3); ctx.stroke(); ctx.setLineDash([]); }
  }
  if (g.circle) { const [cx, cy, r] = g.circle, c = P(cx, cy); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 2 / cam.z; ctx.beginPath(); ctx.ellipse(c[0], c[1], r * TW / Math.SQRT2, r * TH / Math.SQRT2, 0, 0, 6.3); ctx.stroke(); }
}
function drawPlotLabels() {
  ctx.font = `600 ${Math.max(14, 16 / cam.z)}px Rubik,sans-serif`; ctx.textAlign = 'center';
  for (let p = 0; p < PW * PW; p++) {
    if (G.plots[p]) continue;
    const px = (p % PW) * PLOT, py = ((p / PW) | 0) * PLOT, e = canBuyPlot(p), c = P(px + PLOT / 2, py + PLOT / 2, 10);
    ctx.fillStyle = e ? 'rgba(0,0,0,0.45)' : 'rgba(255,107,74,0.85)'; const txt = e ? (e.length > 30 ? 'Indisponível' : e) : 'Comprar ' + money(plotPrice());
    const w = ctx.measureText(txt).width + 16; ctx.fillRect(c[0] - w / 2, c[1] - 14, w, 22);
    ctx.fillStyle = '#fff'; ctx.fillText(txt, c[0], c[1] + 2);
  }
}
function drawDistrictLabels() {
  ctx.font = `700 ${Math.max(12, 14 / cam.z)}px Rubik,sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  G.districts.forEach((d, k) => { let sx = 0, sy = 0, n = 0; for (let i = 0; i < N; i++) if (G.t.dist[i] === k + 1) { sx += i % W; sy += (i / W) | 0; n++; } if (n) { const c = P(sx / n + 0.5, sy / n + 0.5, 20); ctx.fillText(d.name, c[0], c[1]); } });
}
