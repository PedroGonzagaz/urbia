'use strict';
// ---------- Mapas: gerador parametrizado, mapas prontos, código de exportação ----------
// Um "mapa" M é independente do jogo: { name, size, ter, elev, res, tree, road, flow, plots }
// flow: direção da correnteza por quadra de água: 0 parada, 1 norte, 2 leste, 3 sul, 4 oeste
const FLOW_D = [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]];
const FLOW_ARROW = ['•', '↑', '→', '↓', '←'];
const MAP_SIZES = { 48: 'Pequeno (48×48)', 64: 'Médio (64×64)', 80: 'Grande (80×80)' };

const PRESETS = [
  { id: 'vale', name: 'Vale do Rio', diff: 'Fácil', desc: 'Um rio largo corta o vale de norte a sul. Solo fértil nas margens e água à vontade.', kind: 'river', size: 64, seed: 4127, water: 0.55, relief: 0.35, res: 0.6, fert: 1.6, oil: 0.6 },
  { id: 'baia', name: 'Baía', diff: 'Médio', desc: 'Litoral a leste com corrente marítima para o sul: o esgoto lançado no mar desce pela costa.', kind: 'bay', size: 64, seed: 9031, water: 0.7, relief: 0.4, res: 0.5 },
  { id: 'serra', name: 'Serra', diff: 'Médio', desc: 'Relevo alto, minério nas encostas, florestas densas e vento forte para energia eólica.', kind: 'hills', size: 64, seed: 2210, water: 0.3, relief: 0.95, res: 0.8, ore: 1.7, forest: 1.5, oil: 0.4, aquifer: 0.25 },
  { id: 'petro', name: 'Planície do Petróleo', diff: 'Médio', desc: 'Terreno plano com muito petróleo, mas pouca água: só um riacho e um açude.', kind: 'oil', size: 64, seed: 7718, water: 0.18, relief: 0.12, res: 0.75, oil: 2.2, aquifer: 0.2 },
  { id: 'arqui', name: 'Arquipélago', diff: 'Difícil', desc: 'Ilhas ligadas por pontes. Pouco espaço plano e ligação externa só pela ponte da rodovia.', kind: 'islands', size: 64, seed: 5550, water: 0.85, relief: 0.5, res: 0.55 },
];

function blankMap(size) {
  const n = size * size;
  return { v: 1, name: 'Sem nome', size, ter: new Uint8Array(n), elev: new Float32Array(n).fill(0.45), res: new Uint8Array(n), tree: new Uint8Array(n), road: new Uint8Array(n), flow: new Uint8Array(n), aq: new Uint8Array(n), plots: startPlots(size) };
}
function startPlots(size) {
  const pw = Math.round(size / PLOT), c0 = Math.max(0, Math.floor((pw - 2) / 2));
  return [c0 * pw + c0, c0 * pw + c0 + 1, (c0 + 1) * pw + c0, (c0 + 1) * pw + c0 + 1];
}

function generateMap(o) {
  const S = o.size || 64, sd = o.seed | 0, rng = mkRng(sd ^ 0x5bd1e995), rr = () => rng();
  const M = blankMap(S); M.name = o.name || 'Mapa aleatório'; M.seed = sd; M.kind = o.kind || 'river';
  const id = (x, y) => y * S + x, ok = (x, y) => x >= 0 && y >= 0 && x < S && y < S;
  const water = o.water ?? 0.5, relief = o.relief ?? 0.5, resA = o.res ?? 0.5;
  const pw = Math.round(S / PLOT), c0 = Math.max(0, Math.floor((pw - 2) / 2));
  const lot = { x0: c0 * PLOT, y0: c0 * PLOT, x1: (c0 + 2) * PLOT - 1, y1: (c0 + 2) * PLOT - 1 };
  const k = M.kind, sc = S / 64;
  // relevo base
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const f = fbm(x / sc, y / sc, sd);
    M.elev[id(x, y)] = clamp(0.45 + (f - 0.5) * (0.4 + relief * 2.1), 0.05, 1);
  }
  const setW = (x, y, f) => { if (ok(x, y)) { const i = id(x, y); M.ter[i] = 1; if (f !== undefined && (!M.flow[i] || f)) M.flow[i] = f; } };
  // rio meandrando ao longo de um eixo: 'v' corre para o sul, 'h' corre para o leste
  const river = (axis, base, lo, hi, wd0, from = 0, to = S - 1) => {
    let c = base; const dir = axis === 'v' ? 3 : 2;
    for (let t = from; t <= to; t++) {
      c += (rr() - 0.5) * 1.1 + Math.sin(t / 7 + sd) * 0.35; c = clamp(c, lo, hi);
      const wd = wd0 + vnoise(0, t, 10, sd + 5) * wd0 * 0.9;
      for (let u = Math.floor(c - wd); u <= Math.ceil(c + wd); u++) axis === 'v' ? setW(u, t, dir) : setW(t, u, dir);
    }
  };
  const lake = (lx, ly, lr) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d = Math.hypot(x - lx, (y - ly) * 1.15) + (vnoise(x, y, 4, sd + 9) - 0.5) * 3;
      if (d < lr) setW(x, y, 0);
    }
  };
  const wdR = 0.8 + water * 2.4;
  if (k === 'river') {
    river('v', lot.x1 + 5 + rr() * 6 * sc, lot.x1 + 3, S - 6, wdR);
    const nl = water > 0.6 ? 2 : 1;
    for (let j = 0; j < nl; j++) lake(4 + rr() * lot.x0 * 0.9 + j * 6, lot.y1 - 4 + rr() * (S - lot.y1), 3 + water * 4);
  } else if (k === 'bay') {
    // mar a leste, costa recortada; corrente costeira para o sul
    const coast0 = lot.x1 + 4 + (1 - water) * 8 * sc;
    for (let y = 0; y < S; y++) {
      const cx = coast0 + (vnoise(0, y, 9, sd + 3) - 0.5) * 10 * sc - Math.max(0, Math.sin((y / S) * Math.PI) * water * 7 * sc);
      for (let x = Math.max(lot.x1 + 3, Math.floor(cx)); x < S; x++) setW(x, y, x - cx < 6 ? 3 : 0);
    }
    // riacho correndo do oeste para o mar
    river('h', lot.y1 + 4 + rr() * 6, lot.y1 + 3, S - 4, 0.7 + water * 0.8, 0, S - 1);
  } else if (k === 'hills') {
    river('v', lot.x1 + 4 + rr() * 6 * sc, lot.x1 + 3, S - 5, 0.7 + water * 1.2);
    lake(5 + rr() * 8, 4 + rr() * 8, 2.5 + water * 2.5);
  } else if (k === 'oil') {
    river('h', lot.y1 + 5 + rr() * 5, lot.y1 + 3, S - 3, 0.5 + water * 0.8, 0, S - 1);
    lake(lot.x1 + 8 + rr() * 6, 6 + rr() * 8, 2.5 + water * 4);
  } else if (k === 'islands') {
    // tudo é mar; ilhas são manchas de terra, a ilha principal cobre o lote inicial
    const isl = [{ x: (lot.x0 + lot.x1) / 2, y: (lot.y0 + lot.y1) / 2, r: 14 * sc }];
    const n = 4 + Math.round(rr() * 3);
    for (let j = 0; j < n; j++) isl.push({ x: rr() * S, y: rr() * S, r: (4 + rr() * 7) * sc * (1.25 - water * 0.4) });
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let land = false;
      for (const s of isl) { const d = Math.hypot(x - s.x, y - s.y) + (vnoise(x, y, 5, sd + 11) - 0.5) * 7; if (d < s.r) { land = true; break; } }
      if (!land) setW(x, y, 0);
    }
    // canal entre ilhas com corrente para leste
    for (let i = 0; i < S * S; i++) if (M.ter[i]) { const y = (i / S) | 0; if (Math.abs(y - S * 0.25) < 3 || Math.abs(y - S * 0.8) < 3) M.flow[i] = 2; }
  } else if (k === 'lakes') {
    const n = 2 + Math.round(water * 4);
    for (let j = 0; j < n; j++) lake(rr() * S, rr() * S, 2 + water * 5 * rr() + 1.5);
  }
  if (o.river && k === 'lakes') river('v', S * 0.75, S * 0.6, S - 4, wdR);
  // relevo perto da água desce
  const dW = waterDistOf(M);
  for (let i = 0; i < S * S; i++) {
    if (M.ter[i]) { M.elev[i] = Math.min(M.elev[i], 0.2) * 0.6; continue; }
    M.elev[i] = clamp(M.elev[i] * 0.82 + Math.min(1, dW[i] / 12) * 0.22 * (0.5 + relief), 0.08, 1);
  }
  paintResources(M, sd, resA, o, dW);
  genAquifer(M, sd, o.aquifer ?? 0.5);
  // rodovia de conexão externa (oeste por padrão), com ponte se cruzar água
  const conn = o.conn || 'W', hy = lot.y0 + PLOT - 2;
  if (conn === 'W') for (let x = 0; x <= lot.x0 + 8; x++) setRoad(M, x, hy);
  else if (conn === 'N') for (let y = 0; y <= lot.y0 + 8; y++) setRoad(M, lot.x0 + PLOT - 2, y);
  else if (conn === 'S') for (let y = S - 1; y >= lot.y1 - 8; y--) setRoad(M, lot.x0 + PLOT - 2, y);
  else if (conn === 'E') for (let x = S - 1; x >= lot.x1 - 8; x--) setRoad(M, x, hy);
  return M;
}
// veios de água subterrânea: manchas por ruído + sempre um veio dentro do lote inicial
function genAquifer(M, sd, amt) {
  const S = M.size, sc = S / 64, rng = mkRng(sd + 313), th = 0.78 - amt * 0.4;
  M.aq = new Uint8Array(S * S);
  for (let i = 0; i < S * S; i++) {
    if (M.ter[i]) continue; const x = i % S, y = (i / S) | 0;
    const n = vnoise(x / sc, y / sc, 9, sd + 60) * 0.7 + vnoise(x / sc, y / sc, 4, sd + 61) * 0.3;
    if (n > th) M.aq[i] = Math.min(255, Math.round(90 + (n - th) * 900));
  }
  const pw = Math.round(S / PLOT), c0 = Math.max(0, Math.floor((pw - 2) / 2));
  const cx = c0 * PLOT + 4 + rng() * (PLOT * 2 - 8), cy = c0 * PLOT + 4 + rng() * (PLOT * 2 - 8), r = 3 + rng() * 2;
  for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) {
    if (x < 0 || y < 0 || x >= S || y >= S) continue; const i = y * S + x; if (M.ter[i]) continue;
    const d = Math.hypot(x - cx, y - cy); if (d <= r) M.aq[i] = Math.max(M.aq[i], Math.round(200 - d * 18));
  }
}
function setRoad(M, x, y) { const i = y * M.size + x; M.road[i] = 4; M.tree[i] = 0; M.res[i] = 0; }

function waterDistOf(M) {
  const S = M.size, d = new Float32Array(S * S).fill(99), q = [];
  for (let i = 0; i < S * S; i++) if (M.ter[i]) { d[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % S, y = (i / S) | 0;
    for (const [dx, dy] of NB4) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue; const j = ny * S + nx; if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); } }
  }
  return d;
}
const NB4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function paintResources(M, sd, a, o, dW) {
  const S = M.size, sc = S / 64, rng = mkRng(sd + 99);
  // limiar de ruído por recurso: mais abundância (a) e multiplicador do mapa → limiar menor
  const th = (v0, mult) => v0 + (0.5 - a) * 0.12 - (mult - 1) * 0.08;
  const fert = o.fert || 1, ore = o.ore || 1, oil = o.oil || 1, forest = o.forest || 1;
  for (let i = 0; i < S * S; i++) {
    M.res[i] = 0; M.tree[i] = 0;
    if (M.ter[i]) continue;
    const x = i % S, y = (i / S) | 0, X = x / sc, Y = y / sc;
    const fo = vnoise(X, Y, 9, sd + 10), or = vnoise(X, Y, 7, sd + 20), ol = vnoise(X, Y, 6, sd + 30), fe = vnoise(X, Y, 10, sd + 40);
    if (ol > th(0.86, oil)) M.res[i] = 4;
    else if (or > th(0.8, ore) && M.elev[i] > 0.46) M.res[i] = 3;
    else if (fo > th(0.66, forest)) M.res[i] = 2;
    else if (fe > th(0.57, fert) && dW[i] < 7 * fert) M.res[i] = 1;
    M.tree[i] = M.res[i] === 2 ? (rng() < 0.75 ? 1 : 0) : (rng() < 0.06 ? 1 : 0);
  }
}

// ---------- mapa ↔ jogo ----------
function newGameFromMap(M, seed) {
  setMapSize(M.size);
  newGameBase(seed ?? ((Math.random() * 1e9) | 0));
  const t = G.t;
  t.ter.set(M.ter); t.elev.set(M.elev); t.res.set(M.res); t.tree.set(M.tree); t.road.set(M.road); t.flow.set(M.flow);
  if (!M.aq) genAquifer(M, 1, 0.5);
  t.aqb.set(M.aq); t.aq.set(M.aq);
  G.mapName = M.name; G.W = M.size;
  G.preRoads = []; for (let i = 0; i < N; i++) if (M.road[i]) G.preRoads.push(i);
  G.plots = new Array(PW * PW).fill(0); for (const p of M.plots) if (p >= 0 && p < PW * PW) G.plots[p] = 1;
  G.lines = []; addRailConnection(); G.climate = M.climate || CLIMATE_OF[(PRESETS.find(p => p.name === M.name) || {}).id] || ({ river: 'temperado', bay: 'tropical', hills: 'frio', oil: 'arido', islands: 'tropical' })[M.kind] || 'temperado'; G.wx = null; wxInit();
  R.dWater = null; computeWaterDist();
  G.mk.today = freshToday();
  initRuntime(); computeNetworks(); computeFields();
}
function mapFromGame() {
  const M = blankMap(W); M.name = G.mapName || G.name; M.climate = G.climate;
  for (const k of ['ter', 'elev', 'res', 'tree', 'flow']) M[k].set(G.t[k]);
  M.aq.set(G.t.aqb);
  for (let i = 0; i < N; i++) M.road[i] = G.t.road[i] === 4 ? 4 : 0;
  M.plots = G.plots.map((v, i) => v ? i : -1).filter(i => i >= 0);
  return M;
}

// ---------- código de exportação: URBIA-MAP2:<base64> ----------
function encodeMap(M) {
  const S = M.size, n = S * S, name = unescape(encodeURIComponent(M.name || '')).slice(0, 60);
  const plots = M.plots.slice(0, 64);
  const b = new Uint8Array(4 + name.length + 1 + plots.length + n * 3);
  let o = 0; b[o++] = 2; b[o++] = S; b[o++] = name.length; for (let j = 0; j < name.length; j++) b[o++] = name.charCodeAt(j);
  b[o++] = plots.length; for (const p of plots) b[o++] = p;
  for (let i = 0; i < n; i++) b[o++] = Math.round(clamp(M.elev[i], 0, 1) * 255);
  for (let i = 0; i < n; i++) b[o++] = M.aq ? M.aq[i] : 0;
  // 1 byte por quadra: ter(1) flow(3) res(3) tree(1); rodovias à parte
  for (let i = 0; i < n; i++) b[o++] = (M.ter[i] & 1) | ((M.flow[i] & 7) << 1) | ((M.res[i] & 7) << 4) | ((M.tree[i] & 1) << 7);
  const roads = []; for (let i = 0; i < n; i++) if (M.road[i]) roads.push(i);
  const rb = new Uint8Array(2 + roads.length * 2); rb[0] = roads.length >> 8; rb[1] = roads.length & 255;
  roads.forEach((r, j) => { rb[2 + j * 2] = r >> 8; rb[3 + j * 2] = r & 255; });
  const all = new Uint8Array(o + rb.length); all.set(b.subarray(0, o)); all.set(rb, o);
  return 'URBIA-MAP2:' + rle64(all);
}
function decodeMap(code) {
  const m = String(code).trim().replace(/\s+/g, '').match(/^URBIA-MAP([12]):([A-Za-z0-9+\/=]+)$/);
  if (!m) throw new Error('Código inválido: deve começar com URBIA-MAP2: (ou MAP1)');
  const b = unrle64(m[2]); let o = 0; const ver = b[o++];
  if (ver !== 1 && ver !== 2) throw new Error('Versão de mapa desconhecida');
  const S = b[o++]; if (![48, 64, 80].includes(S)) throw new Error('Tamanho de mapa inválido');
  const nl = b[o++]; let name = ''; for (let j = 0; j < nl; j++) name += String.fromCharCode(b[o++]);
  const M = blankMap(S); try { M.name = decodeURIComponent(escape(name)); } catch (e) { M.name = name; }
  const np = b[o++]; M.plots = []; for (let j = 0; j < np; j++) M.plots.push(b[o++]);
  const n = S * S; if (b.length < o + n * (ver === 2 ? 3 : 2) + 2) throw new Error('Código incompleto');
  for (let i = 0; i < n; i++) M.elev[i] = b[o++] / 255;
  if (ver === 2) for (let i = 0; i < n; i++) M.aq[i] = b[o++];
  for (let i = 0; i < n; i++) { const v = b[o++]; M.ter[i] = v & 1; M.flow[i] = (v >> 1) & 7; M.res[i] = (v >> 4) & 7; M.tree[i] = v >> 7; }
  const nr = (b[o] << 8) | b[o + 1]; o += 2;
  for (let j = 0; j < nr; j++) { const r = (b[o] << 8) | b[o + 1]; o += 2; if (r < n) M.road[r] = 4; }
  if (ver === 1) genAquifer(M, (M.name.length * 7919) | 0, 0.5);   // códigos antigos: gera veios
  return M;
}
// compressão simples (RLE) antes do base64: mapas têm longas sequências iguais
function rle64(u) {
  const out = []; let i = 0;
  while (i < u.length) { let j = i; while (j < u.length && u[j] === u[i] && j - i < 255) j++; out.push(j - i, u[i]); i = j; }
  let s = ''; for (const v of out) s += String.fromCharCode(v); return btoa(s);
}
function unrle64(s) {
  const r = atob(s), out = [];
  for (let i = 0; i + 1 < r.length; i += 2) { const c = r.charCodeAt(i), v = r.charCodeAt(i + 1); for (let j = 0; j < c; j++) out.push(v); }
  return Uint8Array.from(out);
}

// ---------- mapas salvos do jogador ----------
const MAPS_KEY = 'urbia-maps-v1';
function savedMaps() { try { return JSON.parse(localStorage.getItem(MAPS_KEY) || '[]'); } catch (e) { return []; } }
function saveMapLocal(M) {
  const list = savedMaps().filter(e => e.name !== M.name);
  list.unshift({ name: M.name, size: M.size, code: encodeMap(M), at: Date.now() });
  try { localStorage.setItem(MAPS_KEY, JSON.stringify(list.slice(0, 30))); return true; } catch (e) { return false; }
}
function deleteMapLocal(name) { try { localStorage.setItem(MAPS_KEY, JSON.stringify(savedMaps().filter(e => e.name !== name))); } catch (e) { } }

// ---------- miniatura ----------
function drawMini(cv, M) {
  const S = M.size, c = cv.getContext('2d'), img = c.createImageData(S, S);
  const dW = waterDistOf(M);
  for (let i = 0; i < S * S; i++) {
    let r, g, b; const e = M.elev[i];
    if (M.ter[i]) { const sea = M.flow[i] === 0 && dW[i] === 0; r = 40; g = 100 + (M.flow[i] ? 20 : 0); b = 170 + (sea ? 10 : 30); }
    else {
      r = 90 + e * 80; g = 140 + e * 50; b = 70 + e * 30;
      if (M.res[i] === 1) { r += 30; g += 20; }
      else if (M.res[i] === 2 || M.tree[i]) { r -= 40; g -= 20; b -= 30; }
      else if (M.res[i] === 3) { r = 120 + e * 40; g = 120 + e * 40; b = 140 + e * 50; }
      else if (M.res[i] === 4) { r = 50; g = 45; b = 40; }
    }
    if (M.road[i]) { r = g = b = 235; }
    img.data[i * 4] = r; img.data[i * 4 + 1] = g; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
  }
  const tmp = document.createElement('canvas'); tmp.width = tmp.height = S; tmp.getContext('2d').putImageData(img, 0, 0);
  c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(tmp, 0, 0, cv.width, cv.height);
  // lote inicial
  const pw = Math.round(S / PLOT), f = cv.width / S;
  c.strokeStyle = '#ffd34d'; c.lineWidth = 2;
  for (const p of M.plots) c.strokeRect((p % pw) * PLOT * f + 1, ((p / pw) | 0) * PLOT * f + 1, PLOT * f - 2, PLOT * f - 2);
}
