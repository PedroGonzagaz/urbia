'use strict';
// ---------- Trânsito: rotas, escolha de modal e veículos ----------
class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(k, p) {
    const K = this.k, P = this.p; let i = K.length; K.push(k); P.push(p);
    while (i > 0) { const j = (i - 1) >> 1; if (P[j] <= p) break; K[i] = K[j]; P[i] = P[j]; i = j; }
    K[i] = k; P[i] = p;
  }
  pop() {
    const K = this.k, P = this.p, top = K[0], tp = P[0], lk = K.pop(), lp = P.pop(), n = K.length;
    if (n) {
      let i = 0;
      while (true) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && P[c + 1] < P[c]) c++; if (P[c] >= lp) break; K[i] = K[c]; P[i] = P[c]; i = c; }
      K[i] = lk; P[i] = lp;
    }
    this.lastP = tp; return top;
  }
}
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function computeDOut() {
  const d = R.dOut; d.fill(1e9); const hp = new Heap();
  for (let i = 0; i < N; i++) {
    if (!G.t.road[i]) continue; const x = i % W, y = (i / W) | 0;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { d[i] = 0; hp.push(i, 0); }
  }
  while (hp.size) {
    const i = hp.pop(), di = hp.lastP; if (di > d[i] + 1e-3) continue;
    const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of NB) {
      const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny);
      if (!G.t.road[j]) continue; const nd = di + 1 / tileSpeed(j);
      if (nd < d[j]) { d[j] = nd; hp.push(j, nd); }
    }
  }
}

let PC = new Float32Array(N), PP = new Int32Array(N), PS = new Int32Array(N); let pStamp = 1;
function findPath(s, g, truck) {
  if (PC.length !== N) { PC = new Float32Array(N); PP = new Int32Array(N); PS = new Int32Array(N); pStamp = 1; }
  if (s < 0 || g < 0 || R.comp[s] !== R.comp[g]) return null;
  if (s === g) return [s];
  pStamp++; const hp = new Heap(), gx = g % W, gy = (g / W) | 0;
  PC[s] = 0; PP[s] = -1; PS[s] = pStamp; hp.push(s, 0);
  let it = 0;
  while (hp.size && it++ < 6000) {
    const i = hp.pop(); if (i === g) break;
    const x = i % W, y = (i / W) | 0, ci = PC[i];
    for (const [dx, dy] of NB) {
      const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny);
      if (!G.t.road[j] || !roadPass(i, j, dx, dy)) continue;
      let c = 1 / tileSpeed(j) + roadExtra(i, j, dx, dy);
      if (truck && j !== g && (districtPol(j, 'heavyBan') || (G.pol.heavyBan && G.t.road[j] === 1))) c *= 5;
      const nc = ci + c;
      if (PS[j] !== pStamp || nc < PC[j]) { PS[j] = pStamp; PC[j] = nc; PP[j] = i; hp.push(j, nc + (Math.abs(nx - gx) + Math.abs(ny - gy)) / 2.4); }
    }
  }
  if (PS[g] !== pStamp) return null;
  const p = []; for (let i = g; i >= 0; i = PP[i]) p.push(i);
  return p.reverse();
}
function pathToOutside(s) {
  if (s < 0 || R.dOut[s] >= 1e8) return null;
  const p = [s]; let i = s, guard = 0;
  while (R.dOut[i] > 0 && guard++ < 400) {
    const x = i % W, y = (i / W) | 0; let best = -1, bd = R.dOut[i];
    for (const [dx, dy] of NB) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny); if (G.t.road[j] && R.dOut[j] < bd) { bd = R.dOut[j]; best = j; } }
    if (best < 0) break; p.push(best); i = best;
  }
  return p;
}
const pathTime = p => { let t = 0; for (const i of p) t += 1 / tileSpeed(i); return t * 1.5; };

function trafficDaily() {
  // troca carga do dia
  let tot = 0, ok = 0;
  for (let i = 0; i < N; i++) {
    R.loadPrev[i] = R.loadToday[i]; R.loadToday[i] = 0;
    if (G.t.road[i] && R.loadPrev[i] > 0) { const cg = congestion(i); tot += R.loadPrev[i]; ok += R.loadPrev[i] / (1 + 2 * Math.max(0, cg - 0.6) ** 2); }
  }
  R.flow = tot ? ok / tot : 1;
  R.truckLoad = R.truckToday || new Float32Array(N); R.truckToday = new Float32Array(N);
  R.workerList = []; for (const c of G.cits) if (c && c.job >= 0) R.workerList.push(c.id);
  R.indList = []; R.shopList = []; R.parkList = [];
  for (const b of G.blds) if (b && SV[b.type] && SV[b.type].c === 'parks' && b.acc >= 0) R.parkList.push(b.id);
  for (const b of G.blds) if (b && b.co && !b.ab) { if ((b.co.k === 'I' || b.co.k === 'X') && b.wk.length) R.indList.push(b.id); if (b.co.k === 'C') R.shopList.push(b.id); }
  // ônibus e estacionamento
  let buses = 0, stops = 0, spots = 0; R.stopNear = new Uint8Array(N);
  for (const b of G.blds) {
    if (!b) continue;
    if (b.type === 'busdepot') buses += SV.busdepot.buses * Math.min(1.15, b.eff ?? svEff(b));
    if (b.type === 'busstop') { stops++; for (let y = b.y - 4; y <= b.y + 4; y++) for (let x = b.x - 4; x <= b.x + 4; x++) if (inb(x, y) && Math.abs(x - b.x) + Math.abs(y - b.y) <= 4) R.stopNear[idx(x, y)] = 1; }
    if (b.type === 'parking') spots += SV.parking.spots;
  }
  R.buses = buses; R.busOK = buses > 0 && stops >= 2; R.parkSpots = spots;
  const riders = R.busRidersToday || 0; R.busRiders = riders; R.busRidersToday = 0;
  R.busWait = 5 + 25 * Math.max(0, riders / Math.max(1, buses * 50) - 1);
  transportDaily();
  for (const id of R.indList) { const b = G.blds[id]; if (b) { b.fc = freightChoice(b); b.fm = b.fc.mode; } }
  R.samplePerDay = 17 * 18; R.truckPerDay = 17 * 4;
}

function sampleTrips(n, nTruck) {
  const L = R.workerList || []; if (!L.length && !(R.indList || []).length) return;
  const wgt = L.length / R.samplePerDay;
  for (let k = 0; k < n && L.length; k++) {
    const c = G.cits[pick(L)]; if (!c || c.job < 0) continue;
    const hh = G.hhs[c.hh], home = hh && G.blds[hh.b], work = G.blds[c.job];
    if (!home || !work || home.acc < 0 || work.acc < 0) continue;
    const p = routeC(home.acc, work.acc, false); if (!p) continue;
    const time = pathTime(p), wc = wealthClass(hh.cash);
    const wt = [0.6, 0.8, 1, 1.3, 1.7][wc], wm = [3, 2, 1.2, 0.8, 0.5][wc];
    const opts = [];
    if (hash(hh.id * 3 + 1) < [0.3, 0.55, 0.8, 0.95, 1][wc]) {
      const park = R.parkSpots > 0 && (kindOf(work) === 'C' || kindOf(work) === 'O') ? G.fees.parking : 0;
      opts.push(['car', (time + 5) * wt + (4 * G.cpi + park) * wm * 2, time + 3]); // +5 min: estacionar e caminhar
    }
    const tr = bestTransit(home.acc, work.acc, time, wt, wm);
    if (tr) opts.push(['bus', tr[0], tr[1], tr[2]]);
    if (R.taxis > 0 && (R.taxiToday || 0) < R.taxis * 25) opts.push(['taxi', time * wt + (3 + time * 0.25) * wm * 2, time * 1.05]);
    const d = Math.abs(home.x - work.x) + Math.abs(home.y - work.y);
    const wl = G.pol.cycling ? 15 : 10, wf = G.pol.cycling ? 2 : 3;
    if (d <= wl) opts.push(['walk', d * wf * wt + d * 0.4, d * wf]);
    if (!opts.length || (opts.length === 1 && opts[0][0] === 'walk') || hash(hh.id * 7 + 3) < 0.5) opts.push(['ride', time * 1.5 * wt + 14, time * 1.3]); // carona (nem todos têm a quem pedir)
    opts.sort((a, b) => a[1] - b[1]);
    const [mode, , t, ln] = opts[0];
    c.mode = mode; c.cm = t; c.tl = ln ? ln.id : undefined;
    if (ln) ln.ridersToday = (ln.ridersToday || 0) + wgt; if (mode === 'taxi') R.taxiToday = (R.taxiToday || 0) + wgt;
    if (mode === 'car' || mode === 'ride' || mode === 'taxi') for (const i of p) R.loadToday[i] += wgt * (mode === 'ride' ? 0.5 : 1);
    else if (mode === 'bus') { for (const i of p) R.loadToday[i] += wgt / 12; R.busRidersToday = (R.busRidersToday || 0) + wgt; }
    if (c.lt !== G.day) logC(c, `Foi trabalhar ${mode === 'car' ? 'de carro' : mode === 'bus' ? (ln ? 'de ' + LK[ln.kind].n.toLowerCase() + ' (' + ln.name + ')' : 'de ônibus') : mode === 'taxi' ? 'de táxi' : mode === 'ride' ? 'de carona' : 'a pé'} (${Math.round(t)} min)`);
    c.lt = G.day; pushTrip({ p, m: mode, c: c.id, ln: ln ? ln.id : undefined, from: home.id, to: work.id, why: 'Indo trabalhar em ' + bName(work) });
  }
  const I = R.indList || [];
  const tw = I.reduce((a, id) => a + (G.blds[id] ? G.blds[id].wk.length : 0), 0) * 0.4 / R.truckPerDay;
  for (let k = 0; k < nTruck && I.length; k++) {
    const b = G.blds[pick(I)]; if (!b || b.acc < 0) continue;
    let p, to;
    const shops = R.shopList || [];
    if (rand() < 0.5 && shops.length) { const s = G.blds[pick(shops)]; if (s && s.acc >= 0) { p = routeC(b.acc, s.acc, true); to = s; } }
    const fc = b.fc || { mode: 'truck' };
    if (!p && fc.t && fc.t.acc >= 0) { p = routeC(b.acc, fc.t.acc, true); to = fc.t; }
    if (!p) { p = pathToOutside(b.acc); to = null; }
    if (!p || p.length < 2) continue;
    for (const i of p) { R.loadToday[i] += tw; R.truckToday[i] += tw; }
    pushTrip({ p, m: 'truck', b: b.id, from: b.id, to: to ? to.id : undefined, why: to ? 'Levando mercadorias de ' + bName(b) + ' para ' + bName(to) : 'Exportando a produção de ' + bName(b) + ' para fora da cidade' });
  }
}
function pushTrip(tr) { R.trips.push(tr); if (R.trips.length > 260) R.trips.shift(); }

// ---------- Atividade por hora e cores ----------
const ACT = [0.08, 0.05, 0.04, 0.04, 0.08, 0.3, 0.7, 1, 0.9, 0.55, 0.4, 0.45, 0.55, 0.5, 0.45, 0.5, 0.75, 1, 0.9, 0.6, 0.4, 0.3, 0.2, 0.12];
const CAR_COLS = ['#e8e8e8', '#d64545', '#3a6fd8', '#2b2b2b', '#9aa3ad', '#e0c040', '#3f9e6a', '#8a4fd1'];
