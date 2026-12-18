'use strict';
// ---------- Estado ----------
let G = null;          // estado salvo
const R = {};          // estado derivado (recalculado)
const TILE_KEYS = { ter: Uint8Array, elev: Float32Array, res: Uint8Array, tree: Uint8Array, road: Uint8Array, cond: Float32Array, zone: Uint8Array, bld: Int32Array, line: Uint8Array, dist: Uint8Array, lv: Float32Array, poll: Float32Array, flow: Uint8Array, aq: Float32Array, aqb: Uint8Array, aqc: Float32Array, rdir: Uint8Array, rflag: Uint8Array, xing: Uint8Array, acc: Uint8Array, rail: Uint8Array };

function vnoise(x, y, s, seed) {
  const xi = Math.floor(x / s), yi = Math.floor(y / s), fx = x / s - xi, fy = y / s - yi;
  const h = (a, b) => hash(Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ seed);
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = h(xi, yi), b = h(xi + 1, yi), c = h(xi, yi + 1), d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, sd) => vnoise(x, y, 16, sd) * 0.55 + vnoise(x, y, 8, sd + 1) * 0.3 + vnoise(x, y, 4, sd + 2) * 0.15;

function newGame(seed) {
  newGameFromMap(generateMap(Object.assign({}, PRESETS[0], { seed, name: 'Vale do Rio' })), seed);
}
function newGameBase(seed) {
  rand = mkRng(seed);
  G = {
    v: 1, name: 'Urbia', seed, day: 0, hour: 6, min: 0, vt: 0, ticks: 0, sh: 0, xp: 0, msV: 3, hvV: 1, devPts: 0, dev: {}, popMax: 0, xpSrc: { build: 0, grow: 0, happy: 0 }, cash: 70000,
    t: {}, plots: new Array(PW * PW).fill(0), plotsBought: 0,
    blds: [], nextB: 0, hhs: [], nextH: 0, cits: [], nextC: 0,
    districts: [], ms: 0,
    tax: { res: [9, 9, 9, 9], com: 10, comR: new Array(NRES).fill(10), ind: new Array(NRES).fill(10), ext: 10, off: 10 },
    budget: Object.fromEntries(Object.keys(BUDGET_KEYS).map(k => [k, 100])),
    fees: { power: 100, water: 100, garbage: 100, fare: 2, parking: 0, street: 0, toll: 2 },
    priv: { garbage: false, transport: false },
    pol: {}, loans: [], contracts: [], offers: [],
    mk: { price: BASE_PRICE.slice(), walk: BASE_PRICE.map(() => 1), phase: BASE_PRICE.map(() => rand() * 6.28), per: BASE_PRICE.map(() => 18 + rand() * 30), prev: { fs: new Array(NRES).fill(0), fb: new Array(NRES).fill(0), util: 1, ratio: 0, S: new Array(NRES).fill(0), D: new Array(NRES).fill(0), rd: 0, rc: 0, exp: new Array(NRES).fill(0), imp: new Array(NRES).fill(0) }, recession: 0, boom: 0 },
    cpi: 1, wageIdx: 1, cpiHist: [1],
    acc: newAcc(), lastAcc: null,
    hist: { pop: [], cash: [], net: [], unemp: [], happy: [], cpi: [], exp: [], imp: [], births: [], deaths: [], traffic: [], tour: [], edu: [], poll: [] },
    births: 0, deaths: 0, msgs: [], mayor: -1, approval: 60, strike: null, rating: 'BBB', ratingScore: 55,
    follow: -1, monthCount: 0, demand: { R: 0.8, C: 0.1, I: 0.5, O: 0 },
  };
  for (const k in TILE_KEYS) G.t[k] = new TILE_KEYS[k](N);
  G.t.bld.fill(-1); G.t.cond.fill(1); G.t.lv.fill(20);
}

function newAcc() { return { inc: { res: 0, com: 0, ind: 0, off: 0, fees: 0, fares: 0, health: 0, edu: 0, parking: 0, tolls: 0, contracts: 0, other: 0 }, exp: { svc: {}, roads: 0, loans: 0, pension: 0, subsidy: 0, policy: 0, penalty: 0, build: 0 } }; }

function computeWaterDist() {
  const d = R.dWater = new Float32Array(N).fill(99), q = [];
  for (let i = 0; i < N; i++) if (G.t.ter[i]) { d[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
      const j = idx(nx, ny); if (d[j] > d[i] + 1) { d[j] = d[i] + 1; q.push(j); }
    }
  }
}

function initRuntime() {
  R.comp = new Int32Array(N); R.powerNet = new Uint8Array(N);
  for (const k of ['noise', 'crime', 'health', 'police', 'fire', 'edu0', 'edu1', 'edu2', 'garb', 'death', 'park', 'wpoll', 'comm', 'wind', 'loadPrev', 'loadToday', 'dOut', 'tour'])
    R[k] = new Float32Array(N);
  for (let i = 0; i < N; i++) R.wind[i] = 0.45 + vnoise(i % W, (i / W) | 0, 14, G.seed + 77) * 0.7 + G.t.elev[i] * 0.3;
  if (!R.dWater) computeWaterDist();
  R.trips = []; R.agents = []; R.svcN = 0; R.sickQ = []; R.crimeQ = []; R.selAgent = null; R.netDirty = true; R.svc = {}; R.issues = {};
  R.power = { prod: 0, cons: 0, ratio: 1 }; R.water = { prod: 0, cons: 0, ratio: 1, q: 1 }; R.sew = { cap: 0, load: 0, ratio: 1 };
  R.garbStat = { cap: 0, gen: 0 }; R.deathCap = 0; R.sel = null; R.routeSel = -1;
  R.flow = 1; R.stats = {};
}

// ---------- Consultas ----------
const owned = (x, y) => inb(x, y) && G.plots[plotOf(x, y)] === 1;
const bldAt = (x, y) => { const id = G.t.bld[idx(x, y)]; return id >= 0 ? G.blds[id] : null; };
const isZoneB = b => b && b.type === 'Z';
const kindOf = b => b.type === 'Z' ? (b.co && !b.co.mixed ? b.co.k : ZONES[b.z].kind) : 'S';
function footprint(b, fn) { for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) fn(x, y, idx(x, y)); }
function perimeter(x0, y0, w, h, fn) {
  for (let x = x0; x < x0 + w; x++) { fn(x, y0 - 1); fn(x, y0 + h); }
  for (let y = y0; y < y0 + h; y++) { fn(x0 - 1, y); fn(x0 + w, y); }
}
function roadNear(x0, y0, w, h, allowHw) {
  let best = -1;
  perimeter(x0, y0, w, h, (x, y) => {
    if (!inb(x, y)) return; const i = idx(x, y), r = G.t.road[i];
    if (r && (allowHw || r !== 4) && (best < 0 || (G.t.road[best] === 4 && r !== 4))) best = i;
  });
  return best;
}
function nearWater(x0, y0, w, h) {
  let ok = false; perimeter(x0, y0, w, h, (x, y) => { if (inb(x, y) && G.t.ter[idx(x, y)]) ok = true; }); return ok;
}
function waterTileNear(b) { let r = -1; perimeter(b.x, b.y, b.w, b.h, (x, y) => { if (r < 0 && inb(x, y) && G.t.ter[idx(x, y)]) r = idx(x, y); }); return r; }
const msUnlocked = ms => G.ms >= ms;
function districtPol(i, key) {
  const d = G.t.dist[i]; if (!d) return false; const D = G.districts[d - 1]; if (!D) return false;
  if (key === 'incentive') return D.pol.incentive > G.monthCount;
  return !!D.pol[key];
}

// ---------- Construção ----------
function markDirty() { R.netDirty = true; }
function spend(v, cat) { G.cash -= v; G.acc.exp.build += v; }

function addBld(o) {
  o.id = G.nextB++; o.wk = o.wk || []; o.built = G.day;
  G.blds[o.id] = o; footprint(o, (x, y, i) => { G.t.bld[i] = o.id; G.t.tree[i] = 0; });
  markDirty(); return o;
}

function removeBld(b, why) {
  if (!b) return;
  footprint(b, (x, y, i) => { G.t.bld[i] = -1; });
  for (const cid of b.wk) { const c = G.cits[cid]; if (c) { c.job = -1; c.jr = -1; logC(c, 'Perdeu o emprego (' + (why || 'prédio removido') + ')'); } }
  b.wk = [];
  if (b.hh) for (const hid of b.hh.slice()) relocateHH(G.hhs[hid], b);
  G.blds[b.id] = null;
  if (G.mayorHall === b.id) G.mayorHall = -1;
  if (R.sel && R.sel.b === b.id) R.sel = null;
  markDirty();
}

function canRoad(x, y) {
  if (!owned(x, y)) return false;
  const b = bldAt(x, y); return !b || isZoneB(b);
}
function roadCost(x, y, type) {
  const i = idx(x, y), old = G.t.road[i];
  if (old === type) return 0;
  let c = ROADS[type].cost * (G.t.ter[i] ? (devFx('bigworks') ? 2.8 : 4) : 1);
  if (old) c = Math.max(5, c - ROADS[old].cost * 0.5);
  return c;
}
function placeRoad(x, y, type) {
  if (!canRoad(x, y)) return false;
  const i = idx(x, y); if (G.t.road[i] === type) return false;
  const c = roadCost(x, y, type); if (G.cash < c) return false;
  const b = bldAt(x, y); if (b) removeBld(b, 'via construída');
  G.t.road[i] = type; G.t.cond[i] = 1; G.t.zone[i] = 0; G.t.tree[i] = 0; G.t.line[i] = 0;
  spend(c); addXP(xpRoad(type), 'build'); markDirty(); return true;
}
function canZone(x, y) {
  if (!owned(x, y)) return false; const i = idx(x, y);
  if (G.t.ter[i] || G.t.road[i]) return false;
  const b = bldAt(x, y); return !b || isZoneB(b);
}
function placeZone(x, y, z) {
  if (!canZone(x, y)) return false; const i = idx(x, y);
  if (G.t.zone[i] === z) return false;
  const b = bldAt(x, y); if (b) removeBld(b, 'rezoneamento');
  G.t.zone[i] = z; return true;
}
function svCheck(type, x, y) {
  const s = SV[type];
  if (!msUnlocked(s.ms)) return 'Bloqueado até o marco ' + MILESTONES[s.ms].n;
  if (s.unique && G.blds.some(b => b && b.type === type)) return 'Já existe na cidade';
  for (let yy = y; yy < y + s.h; yy++) for (let xx = x; xx < x + s.w; xx++) {
    if (!owned(xx, yy)) return 'Terreno não comprado';
    const i = idx(xx, yy); if (G.t.ter[i]) return 'Sobre a água'; if (G.t.road[i]) return 'Sobre uma via'; if (G.t.rail[i]) return 'Sobre os trilhos';
    const b = bldAt(xx, yy); if (b && !isZoneB(b)) return 'Ocupado';
  }
  if (s.shore && !nearWater(x, y, s.w, s.h)) return 'Precisa ficar na margem da água';
  if (s.onres) { let n = 0; for (let yy = y; yy < y + s.h; yy++) for (let xx = x; xx < x + s.w; xx++) if (G.t.res[idx(xx, yy)] === s.onres) n++; if (n < 2) return 'Precisa ficar sobre ' + ['', 'solo fértil', 'floresta', 'minério', 'petróleo'][s.onres]; }
  if (SIG[type]) { const e = sigLock(type); if (e) return e; }
  if (s.rail && railNear(x, y, s.w, s.h) < 0) return 'Precisa ficar junto aos trilhos';
  if (s.sea && !(() => { let ok = false; perimeter(x, y, s.w, s.h, (xx, yy) => { if (!ok && inb(xx, yy) && G.t.ter[idx(xx, yy)] && waterToEdge(idx(xx, yy))) ok = true; }); return ok; })()) return 'Precisa de água ligada ao mar (borda do mapa)';
  if (s.hydro && hydroFactor({ x, y, w: s.w, h: s.h }) < 1) return 'Precisa ficar junto a um rio com correnteza';
  if (s.aquifer && aquiferAt(x, y).yield < 0.08) return 'Sem água subterrânea aqui (veja o mapa Água subterrânea)';
  if (!s.noRoad && roadNear(x, y, s.w, s.h, false) < 0) return 'Precisa de acesso a uma rua';
  if (G.cash < s.cost) return 'Dinheiro insuficiente';
  return '';
}
function placeService(type, x, y) {
  const err = svCheck(type, x, y); if (err) return err;
  const s = SV[type];
  for (let yy = y; yy < y + s.h; yy++) for (let xx = x; xx < x + s.w; xx++) {
    const b = bldAt(xx, yy); if (b) removeBld(b, 'desapropriação'); G.t.zone[idx(xx, yy)] = 0; G.t.line[idx(xx, yy)] = 0;
  }
  const nb = addBld({ type, x, y, w: s.w, h: s.h, jobs: (s.jobs || [0, 0, 0, 0]).slice(), used: 0 });
  spend(s.cost); addXP(xpService(s), 'build');
  if (s.c === 'parks') socEvent('park', null, { b: nb.id });
  if (type === 'cityhall') pickMayor();
  return '';
}
// linhas: 1 = alta tensão, 2 = subestação transformadora sobre a linha, 3 = baixa tensão
function placeLine(x, y, lvl) {
  if (!owned(x, y)) return false; const i = idx(x, y), v = lvl || 1, c = v === 3 ? 6 : 15;
  if (G.t.road[i] || G.t.bld[i] >= 0 || G.t.line[i]) return false;
  if (G.cash < c) return false; G.t.line[i] = v; G.t.tree[i] = 0; spend(c); markDirty(); return true;
}
function bulldoze(x, y) {
  if (!owned(x, y)) return false; const i = idx(x, y);
  const b = bldAt(x, y);
  if (b) { if (b.type !== 'Z') { const rf = Math.round(SV[b.type].cost * 0.25); G.cash += rf; G.acc.inc.refund = (G.acc.inc.refund || 0) + rf; } removeBld(b, 'demolição'); return true; }
  if (G.t.road[i]) {
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) return false; // mantém a conexão externa
    G.t.road[i] = 0; markDirty(); return true;
  }
  if (G.t.rail[i]) { if ((G.preRail || []).includes(i)) return false; G.t.rail[i] = 0; markDirty(); return true; }
  if (G.t.line[i]) { G.t.line[i] = G.t.line[i] === 2 ? 1 : 0; markDirty(); return true; }
  if (G.t.zone[i]) { G.t.zone[i] = 0; return true; }
  if (G.t.tree[i]) { G.t.tree[i] = 0; spend(5); return true; }
  return false;
}
function plotPrice() { return 20000 + G.plotsBought * 15000; }
function canBuyPlot(p) {
  if (G.plots[p]) return 'Já é seu';
  const allowed = MILESTONES[G.ms].plots; if (G.plotsBought >= allowed) return 'Atinja o próximo marco para comprar mais terrenos';
  const px = p % PW, py = (p / PW) | 0;
  const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = px + dx, ny = py + dy; return nx >= 0 && ny >= 0 && nx < PW && ny < PW && G.plots[ny * PW + nx]; });
  if (!adj) return 'Precisa ser vizinho de um terreno seu';
  if (G.cash < plotPrice()) return 'Dinheiro insuficiente';
  return '';
}
function buyPlot(p) { const e = canBuyPlot(p); if (e) return e; spend(plotPrice()); G.plotsBought++; G.plots[p] = 1; note('Novo terreno comprado. A cidade pode crescer para lá.', 'good'); return ''; }

// ---------- Redes: vias, energia, água, esgoto ----------
function svEff(b) {
  const s = SV[b.type]; if (!s) return 1;
  if (s.c === 'monument') return 1;
  const total = (b.jobs || [0]).reduce((a, c) => a + c, 0);
  const staff = total ? 0.5 + 0.5 * Math.min(1, b.wk.length / total) : 1;
  const bud = (G.budget[s.c] ?? 100) / 100;
  const bf = bud < 1 ? 0.4 + 0.6 * bud : 1 + 0.3 * (bud - 1);
  let e = staff * bf * devEff(s.c) * capM(b);
  if (G.strike && G.strike.c === s.c) e *= 0.2;
  if (s.c !== 'power' && b.pw === 0) e *= 0.5;
  return e;
}

function computeNetworks() {
  R.netVer = (R.netVer || 0) + 1;
  const t = G.t;
  // componentes de vias
  R.comp.fill(-1); let cid = 0;
  for (let i = 0; i < N; i++) {
    if (!t.road[i] || R.comp[i] >= 0) continue;
    const q = [i]; R.comp[i] = cid;
    for (let h = 0; h < q.length; h++) {
      const j = q[h], x = j % W, y = (j / W) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
        const k = idx(nx, ny); if (t.road[k] && R.comp[k] < 0) { R.comp[k] = cid; q.push(k); }
      }
    }
    cid++;
  }
  // componentes com saída da cidade
  R.outComps = new Set();
  for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (t.road[i] && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) R.outComps.add(R.comp[i]); }
  for (const b of G.blds) if (b) { const s = SV[b.type]; b.acc = roadNear(b.x, b.y, b.w, b.h, b.type !== 'Z' && !!(s && s.noRoad)); }
  // energia: conduz por vias, prédios e linhas de transmissão
  R.powerNet.fill(0);
  const q = [];
  for (const b of G.blds) if (b && SV[b.type] && (SV[b.type].mw || b.type === 'incin')) footprint(b, (x, y, i) => { if (!R.powerNet[i]) { R.powerNet[i] = 1; q.push(i); } });
  for (let h = 0; h < q.length; h++) {
    const j = q[h], x = j % W, y = (j / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue;
      const k = idx(nx, ny);
      if (!R.powerNet[k] && (t.road[k] || t.bld[k] >= 0 || t.line[k])) {
        // alta tensão (linhas) ↔ baixa tensão (vias e prédios): só passa numa subestação ou saindo direto da usina
        const hvj = (t.line[j] === 1 || t.line[j] === 2) && !t.road[j] && t.bld[j] < 0, hvk = (t.line[k] === 1 || t.line[k] === 2) && !t.road[k] && t.bld[k] < 0;
        if (hvj !== hvk && !(hvj ? t.line[j] === 2 : (t.line[k] === 2 || isPlantTile(j)))) continue;
        R.powerNet[k] = 1; q.push(k);
      }
    }
  }
  R.netDirty = false;
  updateUtilities();
}

function bPower(b) {
  const e = (G.pol.energySave ? 0.85 : 1) * (devFx('pcons') ? 0.95 : 1) * powerPolF(b) * (b.type === 'Z' ? powerWxF() : 1);
  if (b.type === 'Z') {
    if (b.ab) return 0;
    const k = kindOf(b);
    if (k === 'R') return Math.max(0.1, 0.12 * b.hh.length) * e;
    return ({ C: 0.35, I: 0.7, X: 0.4, O: 0.45 }[k] || 0.3) * b.lv * (b.z === 4 || b.z === 11 ? 2 : 1) * e;
  }
  const s = SV[b.type]; if (s.mw || s.c === 'monument' || b.type === 'busstop' || b.type === 'park') return 0;
  return b.w * b.h * 0.25 * e;
}
function bWater(b) { const e = (G.pol.waterSave ? 0.85 : 1) * (devFx('wcons') ? 0.95 : 1) * waterWxF() / (b.type === 'Z' ? powerWxF() : 1); return b.type === 'Z' ? bPower(b) * 1.1 * e / (G.pol.energySave ? 0.85 : 1) : (SV[b.type].c === 'parks' ? 0.3 : bPower(b) * e); }

function updateUtilities() {
  let prod = 0, cons = 0, wprod = 0, wcons = 0, scap = 0, sload = 0, wq = 0;
  const wComps = new Set(), sComps = new Set();
  const night = G.hour < 6 || G.hour > 19;
  for (const b of G.blds) {
    if (!b) continue; const s = SV[b.type];
    if (s) {
      const e = svEff(b);
      if (b.type === 'landfill' && devFx('biogas')) prod += 2;
      if (s.mw) prod += (s.hydro ? hydroFactor(b) : 1) * s.mw * ((s.wind || b.type === 'solar') && devFx('renew') ? 1.15 : 1) * (s.wind ? R.wind[idx(b.x, b.y)] * windWxF() : 1) * (b.type === 'solar' ? 0.55 * solarWxF() : 1) * (s.c === 'monument' ? 1 : Math.min(1.15 * capM(b), e));
      if (b.type === 'incin') prod += s.mw * Math.min(1, e);
      if (s.water && b.acc >= 0) { const aqf = s.aquifer ? aquiferAt(b.x, b.y) : null; const amt = s.water * Math.min(1.15 * capM(b), e) * (aqf ? aqf.yield : 1); if (aqf) { b.yield = aqf.yield; b.aqq = aqf.q; } wprod += amt; wComps.add(R.comp[b.acc]); const wt = waterTileNear(b); wq += amt * (aqf ? aqf.q : s.shore && wt >= 0 ? 1 - Math.min(1, R.wpoll[wt]) : 1); }
      if (s.sewage && b.acc >= 0) { scap += s.sewage * Math.min(1.15 * capM(b), e); sComps.add(R.comp[b.acc]); }
    }
    if (R.powerNet[idx(b.x, b.y)]) cons += bPower(b);
    if (b.acc >= 0) { wcons += bWater(b); sload += bWater(b) * 0.9; }
  }
  const contractMW = G.contracts.reduce((a, c) => a + c.mw, 0);
  const avail = Math.max(0, prod - contractMW);
  R.power = { prod, cons, contract: contractMW, avail, ratio: cons ? Math.min(1, avail / cons) : 1 };
  { const give = batteryBalance(R.power); if (give) { R.power.avail += give; R.power.batt = give; R.power.ratio = cons ? Math.min(1, R.power.avail / cons) : 1; } }
  R.water = { prod: wprod, cons: wcons, ratio: wcons ? Math.min(1, wprod / wcons) : 1, q: wprod ? wq / wprod : 1 };
  R.sew = { cap: scap, load: sload, ratio: sload ? Math.min(1, scap / sload) : 1 };
  for (const b of G.blds) {
    if (!b) continue; const s = SV[b.type];
    const hb = hash(b.id * 13 + 7);
    b.pw = (s && s.mw) ? 1 : (R.powerNet[idx(b.x, b.y)] && hb < R.power.ratio + 1e-6 ? 1 : 0);
    if (s && (s.c === 'parks' || b.type === 'busstop' || b.type === 'tramstop' || s.mw)) b.pw = 1;
    b.wt = (b.acc >= 0 && wComps.has(R.comp[b.acc]) && hash(b.id * 31 + 3) < R.water.ratio + 1e-6) ? 1 : 0;
    b.sw = (b.acc >= 0 && sComps.has(R.comp[b.acc]) && hash(b.id * 17 + 5) < R.sew.ratio + 1e-6) ? 1 : 0;
    if (s && (s.c === 'parks' || b.type === 'busstop' || b.type === 'tramstop' || s.c === 'monument' || s.water || s.sewage)) { b.wt = 1; b.sw = 1; }
  }
}

// ---------- Campos (cobertura, poluição, valor da terra) ----------
function addRadial(f, cx, cy, r, amt) {
  const r2 = r * r, x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const d2 = (x - cx) ** 2 + (y - cy) ** 2; if (d2 > r2) continue;
    f[idx(x, y)] += amt * (1 - Math.sqrt(d2) / r);
  }
}
const ctr = b => [b.x + b.w / 2 - 0.5, b.y + b.h / 2 - 0.5];

function computeFields() {
  const t = G.t;
  for (const k of ['noise', 'crime', 'health', 'police', 'fire', 'edu0', 'edu1', 'edu2', 'garb', 'death', 'park', 'comm', 'wpoll', 'tour']) R[k].fill(0);
  for (let i = 0; i < N; i++) t.poll[i] *= 0.8;
  // população por prédio residencial para capacidade dos serviços
  const res = [];
  for (const b of G.blds) if (b && b.type === 'Z' && b.hh && b.hh.length) res.push([b.x, b.y, popOf(b)]);
  const popIn = (cx, cy, r) => { let p = 0; for (const [x, y, n] of res) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) p += n; return p; };
  const seats = [0, 0, 0];
  services2Fields(popIn); sigFields(); services3Fields(popIn);
  R.svcCount = {};
  for (const b of G.blds) {
    if (!b) continue; const s = SV[b.type]; const [cx, cy] = ctr(b);
    if (!s) {
      const k = kindOf(b); if (b.ab) { addRadial(R.crime, cx, cy, 3, 15); continue; }
      if (k === 'C') { addRadial(R.comm, cx, cy, 5, 0.5 * b.lv); addRadial(R.noise, cx, cy, 2, 6); }
      if (k === 'I' || k === 'X') {
        const prod = b.co ? b.co.r : 0;
        let e = k === 'X' ? ({ 0: 1, 1: 0.4, 2: 4, 3: 5, 9: 1.5, 10: 3, 11: 6 })[prod] ?? 2 : ({ 6: 4, 7: 4, 17: 5, 19: 5, 14: 3.5, 15: 1.5, 18: 1.5, 12: 2 })[prod] ?? 3; e *= b.lv * (G.pol.smokeCtl ? 0.6 : 1) * pollPolF(idx(b.x, b.y)) * (R.sig && R.sig[idx(b.x, b.y)] > 0 && G.blds.some(o => o && o.type === 'sigI') ? 0.85 : 1);
        addRadial(t.poll, cx, cy, 4, e * 1.3); addRadial(R.noise, cx, cy, 3, 8 * b.lv);
      }
      if (k === 'O') addRadial(R.noise, cx, cy, 2, 2);
      if (b.garb > 30) addRadial(t.poll, cx, cy, 1.5, 4);
      if (b.crime) addRadial(R.crime, cx, cy, 3, b.crime * 0.25);
      continue;
    }
    R.svcCount[b.type] = (R.svcCount[b.type] || 0) + 1;
    const e = svEff(b); b.eff = e;
    if (s.poll) addRadial(t.poll, cx, cy, 5, s.poll * 1.8 * (s.c === 'power' && devFx('cleanp') ? 0.6 : 1));
    if (s.noise) addRadial(R.noise, cx, cy, s.noise > 5 ? 5 : 3, s.noise * 4);
    const r0 = s.r; if (s.r) s.r = Math.round(r0 * devRad(s.c));
    if (s.c === 'health' && s.cap) addRadial(R.health, cx, cy, s.r, 1.6 * e * Math.min(1, s.cap / Math.max(1, popIn(cx, cy, s.r))));
    if (s.death) addRadial(R.death, cx, cy, s.r, 1.6 * e);
    if (s.c === 'police') addRadial(R.police, cx, cy, s.r, 1.6 * e * Math.min(1, s.cap / Math.max(1, popIn(cx, cy, s.r))));
    if (s.c === 'fire') addRadial(R.fire, cx, cy, s.r, 1.6 * e);
    if (s.c === 'edu' && s.seats) { addRadial(R['edu' + s.lv], cx, cy, s.r, 1.6 * e); seats[s.lv] += s.seats * Math.min(1.2 * capM(b), e); }
    if (s.c === 'garbage' && !(b.type === 'landfill' && b.used >= s.store * (devFx('compact') ? 1.3 : 1))) addRadial(R.garb, cx, cy, s.r, 1.6 * Math.min(1, e));
    if (s.lv) addRadial(R.park, cx, cy, s.r, s.lv / 10 * Math.min(1, e + 0.3));
    if (s.tour) addRadial(R.tour, cx, cy, s.r, s.tour / 10);
    s.r = r0;
  }
  if (G.blds.some(b => b && b.type === 'medcenter')) R.health.fill(1.5);
  if (G.blds.some(b => b && b.type === 'eduhub')) { R.edu0.fill(1.5); R.edu1.fill(1.5); R.edu2.fill(1.5); seats[0] = seats[1] = seats[2] = 1e9; }
  R.seats = seats;
  // ruído das vias
  for (let i = 0; i < N; i++) if (t.road[i]) {
    const cg = congestion(i); addRadial(R.noise, i % W, (i / W) | 0, 2, ROADS[t.road[i]].noise * (0.6 + Math.min(1.5, cg)) * 4 * roadNoiseF(i) * noisePolF(i)); if (t.rflag[i] & 1) addRadial(R.park, i % W, (i / W) | 0, 1.5, 0.25);
  }
  // poluição da água: fontes e correnteza (direção de cada quadra)
  for (const b of G.blds) {
    if (!b) continue; const s = SV[b.type];
    if (s && s.wp) { const w = waterTileNear(b); if (w >= 0) R.wpoll[w] += (devFx('cleanw') ? 0.6 : 1) * s.wp * Math.min(1.2, R.sew.load / Math.max(1, R.sew.cap)) * 1.2; }
    if (b.type === 'Z' && b.co && (b.co.k === 'I' || b.co.k === 'X') && R.dWater[idx(b.x, b.y)] <= 1) { const w = waterTileNear(b); if (w >= 0) R.wpoll[w] += 0.15 * b.lv; }
  }
  propagateWater();
  // valor da terra (prédios abandonados derrubam o valor dos vizinhos)
  const AB = R.abnd = new Float32Array(N); for (const b of G.blds) if (b && b.ab) { const [cx, cy] = ctr(b); addRadial(AB, cx, cy, 3, 14); }
  for (let i = 0; i < N; i++) {
    if (t.ter[i]) { t.lv[i] = 0; continue; }
    t.poll[i] = Math.min(100, t.poll[i]); R.noise[i] = Math.min(100, R.noise[i]); R.crime[i] = Math.min(100, R.crime[i]);
    const dw = R.dWater[i];
    let v = 16 + Math.min(1, R.health[i]) * 10 + Math.min(1, R.police[i]) * 8 + Math.min(1, R.fire[i]) * 7
      + Math.min(1, R.edu0[i]) * 5 + Math.min(1, R.edu1[i]) * 5 + Math.min(1, R.edu2[i]) * 4
      + Math.min(1.5, R.park[i]) * 14 + Math.min(1, R.comm[i]) * 7 + (dw <= 2 ? 8 : dw <= 4 ? 4 : 0)
      + (R.powerNet[i] ? 3 : 0) - t.poll[i] * 0.5 - R.noise[i] * 0.22 - R.crime[i] * 0.3 - AB[i];
    v = clamp(v, 0, 100);
    t.lv[i] = t.lv[i] * 0.75 + v * 0.25;
  }
}

function congestion(i) { const r = G.t.road[i]; if (!r) return 0; return R.loadPrev[i] / (ROADS[r].cap * 12 * xingCapF(i)); }
function tileSpeed(i) {
  const r = G.t.road[i]; if (!r) return 0.3;
  const cg = congestion(i), c = G.t.cond[i];
  return accF(i) * speedPolF(i) * snowSpeedF(i) * ROADS[r].speed * (devFx('roadcap') ? 1.06 : 1) * (0.55 + 0.45 * c) / (1 + 2 * Math.max(0, cg - 0.6) ** 2);
}

// Leva a poluição da água rio abaixo seguindo a correnteza de cada quadra;
// em água parada (lago, mar aberto) ela só se espalha devagar ao redor.
function propagateWater() {
  const t = G.t, wp = R.wpoll;
  for (let pass = 0; pass < 3 * W; pass++) {
    let ch = false;
    for (let i = 0; i < N; i++) {
      const f = t.flow[i]; if (!t.ter[i] || !f || wp[i] < 0.005) continue;
      const x = i % W, y = (i / W) | 0, [dx, dy] = FLOW_D[f];
      // desce reto e um pouco para os lados (espalhamento no leito)
      for (const [ox, oy, k] of [[dx, dy, 0.97], [dx - dy, dy + dx, 0.6], [dx + dy, dy - dx, 0.6]]) {
        const nx = x + ox, ny = y + oy; if (!inb(nx, ny)) continue; const j = idx(nx, ny);
        if (!t.ter[j]) continue; const v = wp[i] * k;
        if (v > wp[j] + 0.002) { wp[j] = v; ch = true; }
      }
    }
    if (!ch) break;
  }
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < N; i++) {
    if (!t.ter[i]) continue; const x = i % W, y = (i / W) | 0, k = t.flow[i] ? 0.35 : 0.85;
    for (const [dx, dy] of NB4) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny); if (t.ter[j] && wp[j] < wp[i] * k * 0.9) wp[j] = wp[i] * k * 0.9; }
  }
}

// ---------- Água subterrânea ----------
// aqb: tamanho natural do aquífero (0–255); aq: volume atual; aqc: contaminação (0–1+)
function aquiferAt(x, y) {
  let s = 0, c = 0, n = 0;
  for (let yy = y - 1; yy <= y + 1; yy++) for (let xx = x - 1; xx <= x + 1; xx++) { if (!inb(xx, yy)) continue; const i = idx(xx, yy); s += G.t.aq[i]; c += G.t.aqc[i]; n++; }
  const a = n ? s / n : 0;
  return { yield: clamp(a / 150, 0, 1), q: clamp(1 - (n ? c / n : 0), 0, 1), vol: a };
}
function aquiferDaily() {
  const t = G.t;
  // extração dos poços (esgota devagar se superexplorado)
  for (const b of G.blds) {
    if (!b || !SV[b.type] || !SV[b.type].aquifer || b.acc < 0) continue;
    const take = SV[b.type].water * (b.yield ?? 0) * Math.min(1, R.water.cons / Math.max(1, R.water.prod)) * 0.02;
    for (let yy = b.y - 1; yy <= b.y + 1; yy++) for (let xx = b.x - 1; xx <= b.x + 1; xx++) if (inb(xx, yy)) { const i = idx(xx, yy); t.aq[i] = Math.max(0, t.aq[i] - take); }
    const a = aquiferAt(b.x, b.y);
    if (a.yield < 0.35 && !b.dryWarn) { b.dryWarn = 1; note(`O aquífero sob o ${SV[b.type].n.toLowerCase()} está se esgotando (${pct(a.yield)} da vazão). Abra poços em outros veios ou use o rio.`, 'bad'); }
    if (a.yield > 0.6) b.dryWarn = 0;
  }
  // recarga natural (depende da chuva; seca baixa os aquíferos) e contaminação pela poluição do solo acima
  const rf = rechargeWxF();
  for (let i = 0; i < N; i++) {
    const base = t.aqb[i]; if (!base) { t.aqc[i] *= 0.99; continue; }
    if (rf < 0) t.aq[i] = Math.max(0, t.aq[i] + rf * 0.15);
    else if (t.aq[i] < base) t.aq[i] = Math.min(base, t.aq[i] + (0.15 + (base - t.aq[i]) * 0.003) * rf * (devFx('aqrech') ? 2 : 1));
    if (t.poll[i] > 6) t.aqc[i] = Math.min(1.5, t.aqc[i] + (t.poll[i] - 6) * 0.00025);
    else t.aqc[i] *= 0.997;
  }
  for (const b of G.blds) if (b && (b.type === 'landfill' || (b.type === 'Z' && b.co && b.co.k === 'I'))) footprint(b, (x, y, i) => { if (t.aqb[i]) t.aqc[i] = Math.min(1.5, t.aqc[i] + (b.type === 'landfill' ? 0.004 : 0.0015)); });
}
