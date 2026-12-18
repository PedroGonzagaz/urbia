'use strict';
// ---------- Transporte público e carga ----------
// Linhas desenhadas parada a parada (ônibus, bonde, metrô e trem), táxi, trilhos, porto e aeroporto.
// A escolha de modal continua abstrata (amostra de viagens reais); os veículos na tela são as linhas operando.
const LK = {
  bus: { n: 'Ônibus', stops: ['busstop', 'hub'], speed: 1, cap: 50, catch: 4, up: 8, cost: 0, col: '#f2c230', ms: 2 },
  tram: { n: 'Bonde', stops: ['tramstop', 'hub'], speed: 1.25, cap: 120, catch: 4, up: 13, cost: 0, col: '#e0533f', ms: 6 },
  metro: { n: 'Metrô', stops: ['metrostation', 'hub'], speed: 3, cap: 420, catch: 6, up: 26, cost: 0, col: '#3a7bd5', ms: 10 },
  train: { n: 'Trem de passageiros', stops: ['trainstation', 'hub'], speed: 3.4, cap: 520, catch: 7, up: 40, cost: 0, col: '#8e44ad', ms: 8 },
};
const LINE_COLS = ['#f2c230', '#e0533f', '#3a7bd5', '#2ecc71', '#8e44ad', '#e67e22', '#16a085', '#d35400', '#c0392b', '#7f8c8d'];
const lineById = id => (G.lines || []).find(l => l.id === id);
const stopKinds = b => Object.keys(LK).filter(k => LK[k].stops.includes(b.type));

// ---------- trilhos ----------
function canRail(x, y) { if (!inb(x, y) || !owned(x, y)) return false; const b = bldAt(x, y); return !b || isZoneB(b); }
const railCost = (x, y) => 60 * (G.t.ter[idx(x, y)] ? 4 : 1);
function placeRail(x, y) {
  if (!canRail(x, y)) return false; const i = idx(x, y); if (G.t.rail[i]) return false;
  const c = railCost(x, y); if (G.cash < c) return false;
  const b = bldAt(x, y); if (b) removeBld(b, 'ferrovia'); G.t.zone[i] = 0; G.t.tree[i] = 0;
  G.t.rail[i] = 1; spend(c); addXP(c / 10, 'build'); markDirty(); return true;
}
function railNear(x0, y0, w, h) { let r = -1; perimeter(x0, y0, w, h, (x, y) => { if (r < 0 && inb(x, y) && G.t.rail[idx(x, y)]) r = idx(x, y); }); return r; }
// conexão ferroviária externa pré-colocada (ao lado da rodovia), mantida pelo governo estadual
function addRailConnection() {
  if (!G.t.rail || G.t.rail.some(v => v)) return;
  const hw = []; for (let i = 0; i < N; i++) if (G.t.road[i] === 4) hw.push(i);
  if (!hw.length) return;
  const e = hw.find(i => { const x = i % W, y = (i / W) | 0; return x === 0 || y === 0 || x === W - 1 || y === H - 1; }); if (e === undefined) return;
  const ex = e % W, ey = (e / W) | 0, horiz = ex === 0 || ex === W - 1;
  const off = 3;
  G.preRail = [];
  for (let k = 0; k < W; k++) {
    const x = horiz ? (ex === 0 ? k : W - 1 - k) : ex + off, y = horiz ? ey + off : (ey === 0 ? k : H - 1 - k);
    if (!inb(x, y)) break; if (owned(x, y)) break; const i = idx(x, y); if (G.t.road[i] && !G.t.ter[i]) continue;
    G.t.rail[i] = 1; G.preRail.push(i);
  }
}
// BFS nos trilhos (para trens) e distância até a borda
function railPath(a, b) {
  if (a < 0 || b < 0) return null; if (a === b) return [a];
  const prev = new Int32Array(N).fill(-2); prev[a] = -1; const q = [a];
  for (let h = 0; h < q.length; h++) { const i = q[h]; if (i === b) break; const x = i % W, y = (i / W) | 0; for (const [dx, dy] of NB) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny); if (G.t.rail[j] && prev[j] === -2) { prev[j] = i; q.push(j); } } }
  if (prev[b] === -2) return null; const p = []; for (let i = b; i >= 0; i = prev[i]) p.push(i); return p.reverse();
}
function railToEdge(a) {
  if (a < 0) return null; const prev = new Int32Array(N).fill(-2); prev[a] = -1; const q = [a];
  for (let h = 0; h < q.length; h++) { const i = q[h], x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { const p = []; for (let k = i; k >= 0; k = prev[k]) p.push(k); return p.reverse(); } for (const [dx, dy] of NB) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny); if (G.t.rail[j] && prev[j] === -2) { prev[j] = i; q.push(j); } } }
  return null;
}
// mar: água ligada à borda do mapa
function waterToEdge(a) {
  if (a < 0) return null; const prev = new Int32Array(N).fill(-2); prev[a] = -1; const q = [a];
  for (let h = 0; h < q.length && h < N; h++) { const i = q[h], x = i % W, y = (i / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { const p = []; for (let k = i; k >= 0; k = prev[k]) p.push(k); return p.reverse(); } for (const [dx, dy] of NB) { const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny); if (G.t.ter[j] && prev[j] === -2) { prev[j] = i; q.push(j); } } }
  return null;
}
function seaTile(b) { let r = -1; perimeter(b.x, b.y, b.w, b.h, (x, y) => { if (r < 0 && inb(x, y) && G.t.ter[idx(x, y)]) r = idx(x, y); }); return r; }

// ---------- linhas ----------
function newLine(kind) {
  G.lines = G.lines || []; G.lineSeq = (G.lineSeq || 0) + 1;
  const n = G.lines.filter(l => l.kind === kind).length + 1;
  const L = { id: G.lineSeq, kind, name: `${LK[kind].n} ${n}`, col: LINE_COLS[(G.lineSeq - 1) % LINE_COLS.length], stops: [], fleet: kind === 'bus' ? 3 : 2, fare: kind === 'train' ? 5 : kind === 'metro' ? 3 : 2, riders: 0, ridersToday: 0, hrs: '24h' };
  return L;
}
function lineAddStop(L, b) {
  if (!b || !stopKinds(b).includes(L.kind)) return `Clique numa parada de ${LK[L.kind].n.toLowerCase()}`;
  if (L.stops.length && L.stops[L.stops.length - 1] === b.id) return 'Parada repetida';
  L.stops.push(b.id); return '';
}
function finishLine(L) {
  if (L.stops.length < 2) return 'A linha precisa de pelo menos 2 paradas';
  G.lines = G.lines || []; if (!G.lines.includes(L)) G.lines.push(L);
  linePaths(); note(`Linha criada: ${L.name} com ${L.stops.length} paradas.`, 'good'); addXP(50, 'build'); return '';
}
function deleteLine(id) { G.lines = (G.lines || []).filter(l => l.id !== id); R.agents = R.agents.filter(a => a.line !== id); linePaths(); }
// rota de cada linha (circular: volta da última para a primeira parada)
function segPath(kind, a, b) {
  if (kind === 'bus' || kind === 'tram') return a.acc >= 0 && b.acc >= 0 ? routeC(a.acc, b.acc, false) : null;
  if (kind === 'metro') return lineTiles(bCenter(a), bCenter(b));
  if (kind === 'train') return railPath(railNear(a.x, a.y, a.w, a.h), railNear(b.x, b.y, b.w, b.h));
  return null;
}
function linePaths() {
  R.lineMask = new Uint32Array(N); R.lineIdx = {};
  (G.lines || []).forEach((L, k) => {
    R.lineIdx[L.id] = k;
    const st = L.stops.map(id => G.blds[id]).filter(Boolean); L.stops = st.map(b => b.id);
    L.path = []; L.ok = st.length >= 2; L.cyc = 0;
    for (let s = 0; s < st.length && L.ok; s++) {
      const a = st[s], b = st[(s + 1) % st.length]; if (st.length === 2 && s === 1) { const p = L.path.slice().reverse(); L.path.push(...p.slice(1)); break; }
      const p = segPath(L.kind, a, b); if (!p) { L.ok = false; break; }
      L.path.push(...(L.path.length ? p.slice(1) : p));
    }
    L.st = st;
    if (L.ok) {
      L.cyc = L.path.length / LK[L.kind].speed * 0.9;
      const bit = k < 32 ? 1 << k : 0, r = LK[L.kind].catch;
      for (const b of st) { const [cx, cy] = ctr(b); for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (inb(x, y) && Math.abs(x - cx) + Math.abs(y - cy) <= r) R.lineMask[idx(x, y)] |= bit; }
    }
  });
  // baldeação: duas linhas se conectam quando uma parada de uma está a até 3 quadras de uma parada da outra
  const LS = G.lines || [];
  LS.forEach(L => { L.xm = 0; });
  for (let a = 0; a < LS.length && a < 32; a++) for (let b = a + 1; b < LS.length && b < 32; b++) {
    const A = LS[a], B = LS[b]; if (!A.ok || !B.ok) continue;
    if (A.st.some(s => B.st.some(t => s.id === t.id || Math.abs(ctr(s)[0] - ctr(t)[0]) + Math.abs(ctr(s)[1] - ctr(t)[1]) <= 3))) { A.xm |= 1 << b; B.xm |= 1 << a; }
  }
}
// tempo de espera: metade do intervalo entre veículos + lotação
function lineWait(L) {
  const fleet = Math.max(1, L.fleet * fleetEff(L.kind)), head = L.cyc / fleet;
  const crowd = Math.max(0, (L.riders || 0) / Math.max(1, fleet * LK[L.kind].cap * 1.2) - 1);
  return 1 + head / 4 + crowd * 20;
}
// horário de operação: dia (6h–22h), 24h ou só nos picos (6h–10h e 16h–20h)
const LHRS = { '24h': { n: '24 horas', up: 1, w: 1 }, dia: { n: 'Dia (6h–22h)', up: 0.75, w: 1 }, pico: { n: 'Só picos', up: 0.45, w: 1.35 } };
const lineHrs = L => LHRS[L.hrs || '24h'] || LHRS['24h'];
function lineOpen(L, h) { const k = L.hrs || '24h'; if (k === '24h') return true; if (k === 'dia') return h >= 6 && h < 22; return (h >= 6 && h < 10) || (h >= 16 && h < 20); }
// ônibus e bondes precisam de garagem; a capacidade da garagem limita a frota
function fleetEff(kind) {
  if (kind === 'bus') { const need = (G.lines || []).filter(l => l.kind === 'bus').reduce((a, l) => a + l.fleet, 0); return need ? Math.min(1, (R.buses || 0) / need) : 1; }
  if (kind === 'tram') { let cap = 0; for (const b of G.blds) if (b && b.type === 'tramdepot') cap += 8 * capM(b) * Math.min(1.15, b.eff ?? 1); const need = (G.lines || []).filter(l => l.kind === 'tram').reduce((a, l) => a + l.fleet, 0); return need ? Math.min(1, cap / need) : 1; }
  return 1;
}
// melhor linha para ir de casa ao trabalho (retorna [custo, tempo, linha])
// ns = trabalha no turno da noite: só linhas 24h servem
const XFER_MIN = 6;
const rideT = (L, time) => time / LK[L.kind].speed * (L.kind === 'bus' ? (devFx('ticket') ? 1.05 : 1.15) : 0.95);
const lFare = L => G.pol.freeTransit ? 0 : L.fare * (G.priv.transport ? 1.4 : 1);
function lineUsable(L, k, ns) { return k < 32 && L.ok && fleetEff(L.kind) > 0 && (!ns || (L.hrs || '24h') === '24h'); }
function bestTransit(hAcc, wAcc, time, wt, wm, ns) {
  if (!R.lineMask || !G.lines || !G.lines.length) return null;
  const mh = R.lineMask[hAcc], mw = R.lineMask[wAcc]; if (!mh || !mw) return null;
  const m = mh & mw, LS = G.lines;
  let best = null;
  LS.forEach((L, k) => {
    if (!(m & (1 << k)) || !lineUsable(L, k, ns)) return;
    const t = rideT(L, time) + lineWait(L) * lineHrs(L).w + 1;
    const cost = t * wt + lFare(L) * wm * 2 + 2;
    if (!best || cost < best[0]) best = [cost, t, L];
  });
  if (best) return best;
  // uma baldeação: linha A perto de casa, linha B perto do trabalho, A e B com paradas próximas
  LS.forEach((A, a) => {
    if (!(mh & (1 << a)) || !lineUsable(A, a, ns) || !A.xm) return;
    LS.forEach((B, b) => {
      if (b === a || !(mw & (1 << b)) || !(A.xm & (1 << b)) || !lineUsable(B, b, ns)) return;
      const ride = (rideT(A, time) + rideT(B, time)) * 0.6;
      const t = ride + lineWait(A) * lineHrs(A).w + lineWait(B) * lineHrs(B).w + XFER_MIN + 1;
      const cost = t * wt + (lFare(A) + lFare(B)) * wm * 2 + 2;
      if (!best || cost < best[0]) best = [cost, t, A, B];
    });
  });
  return best;
}
function lineFare(c) { const L = lineById(c.tl); const f = (L ? L.fare : G.fees.fare) + ((c.tl2 && lineById(c.tl2)) ? lineById(c.tl2).fare : 0); return G.pol.freeTransit ? 0 : f * (G.priv.transport ? 1.4 : 1); }

// ---------- operação diária: passageiros, custos, conexões externas e carga ----------
function transportDaily() {
  linePaths();
  let up = 0;
  const bm = (G.budget.transport ?? 100) / 100 * devUp('transport');
  for (const L of G.lines || []) {
    L.riders = L.ridersToday || 0; L.ridersToday = 0; L.xr = L.xferToday || 0; L.xferToday = 0;
    L.hist = (L.hist || []).concat([Math.round(L.riders)]).slice(-30);
    L.cost = L.fleet * LK[L.kind].up * (L.ok ? 1 : 0.3) * lineHrs(L).up * bm;
    L.rev = L.riders * lFare(L) * 2; L.profit = L.rev - L.cost;
    L.ph = (L.ph || []).concat([Math.round(L.profit)]).slice(-30);
    up += L.cost;
  }
  if (up) { G.cash -= up; G.acc.exp.svc.transport = (G.acc.exp.svc.transport || 0) + up; }
  // táxis
  let taxis = 0; for (const b of G.blds) if (b && b.type === 'taxidepot') taxis += 12 * capM(b) * Math.min(1.15, b.eff ?? 1);
  R.taxis = taxis; R.taxiRiders = R.taxiToday || 0; R.taxiToday = 0;
  // conexões externas
  const X = R.ext = { rail: false, sea: false, seaPax: false, air: false, airCargo: [], cargoRail: [], port: [], airport: [] };
  for (const b of G.blds) {
    if (!b || !SV[b.type]) continue;
    if (b.type === 'trainstation' || b.type === 'cargoterm' || b.type === 'hub') { const r = railNear(b.x, b.y, b.w, b.h); const p = r >= 0 ? railToEdge(r) : null; b.ext = undefined; b.rail = p ? p : null; if (p) { if (b.type === 'cargoterm') X.cargoRail.push(b); else X.rail = true; } }
    if (b.type === 'port') { const w = seaTile(b), p = w >= 0 ? waterToEdge(w) : null; b.sea = p; if (p) { X.sea = true; X.port.push(b); } }
    if (b.type === 'ferry') { const w = seaTile(b), p = w >= 0 ? waterToEdge(w) : null; b.sea = p; if (p) X.seaPax = true; }
    if (b.type === 'airport' && b.pw) { X.air = true; X.airport.push(b); }
  }
  if (X.air) for (const b of G.blds) if (b && b.type === 'aircargo' && b.pw) X.airCargo.push(b);
}
// carga: cada indústria escolhe o modal mais barato para exportar (caminhão até a borda, trem ou navio)
function freightChoice(b) {
  if (!R.ext || b.acc < 0) return { f: 1, mode: 'truck' };
  const dTruck = Math.max(4, R.dOut[b.acc] < 1e8 ? R.dOut[b.acc] : 60);
  let best = { f: 1, mode: 'truck', cost: dTruck };
  for (const t of R.ext.cargoRail) { const d = Math.abs(t.x - b.x) + Math.abs(t.y - b.y), c = d * 1.1 + 6 + 0.25 * dTruck; if (c < best.cost) best = { mode: 'rail', cost: c, t }; }
  for (const t of R.ext.port) { const d = Math.abs(t.x - b.x) + Math.abs(t.y - b.y), c = d * 1.1 + 8 + 0.12 * dTruck; if (c < best.cost) best = { mode: 'sea', cost: c, t }; }
  const val = b.co ? BASE_PRICE[b.co.r] : 0;   // avião só compensa para carga cara
  if (val >= 55) for (const t of R.ext.airCargo) { const d = Math.abs(t.x - b.x) + Math.abs(t.y - b.y), c = d * 1.1 + 3 + 0.08 * dTruck; if (c < best.cost) best = { mode: 'air', cost: c, t }; }
  best.f = Math.max(0.45, best.cost / dTruck); return best;
}
const tourismExt = () => R.ext ? 1 + (R.ext.rail ? 0.25 : 0) + (R.ext.seaPax ? 0.3 : 0) + (R.ext.air ? 0.6 : 0) : 1;

// ---------- veículos das linhas e da carga na tela ----------
function spawnLineVehicles() {
  if (!G.lines || !G.lines.length) return;
  for (const L of G.lines) {
    if (!L.ok || L.path.length < 2) continue;
    if (!lineOpen(L, G.hour)) { R.agents = R.agents.filter(a => a.line !== L.id || a.i < a.p.length * 0.9); continue; }
    const want = Math.min(Math.ceil(L.fleet * fleetEff(L.kind)), 3 + Math.round(L.fleet / 3));
    let have = 0; for (const a of R.agents) if (a.line === L.id) have++;
    if (have >= want || rand() > 0.02) continue;
    const start = ri(Math.max(1, L.path.length - 1));
    const pax = Math.round(Math.min(LK[L.kind].cap, (L.riders || 0) / Math.max(1, L.fleet) * 0.6));
    newAgent({ p: L.path.slice(start).concat(L.path.slice(1, start + 1)), m: L.kind, line: L.id, col: L.col, fly: L.kind === 'metro' || L.kind === 'train', rail: L.kind === 'train', why: `${L.name}: ${pax} passageiros a bordo` });
  }
  // turistas passeando do hotel até uma atração
  if ((R.tourStay || 0) > 5 && rand() < 0.02) {
    const hs = G.blds.filter(b => b && SV[b.type] && SV[b.type].beds && b.acc >= 0), at = G.blds.filter(b => b && SV[b.type] && SV[b.type].tour && b.acc >= 0);
    if (hs.length && at.length) { const h = pick(hs), a = pick(at), p = routeC(h.acc, a.acc, false); if (p && p.length > 1 && p.length < 40) newAgent({ p, m: 'walk', col: '#ff9ff3', tourist: true, why: `Turista hospedado no ${bName(h)} visitando ${SV[a.type].n}` }); }
  }
  // trens de carga, navios e aviões (um por terminal de cada vez)
  if (R.ext && rand() < 0.01) {
    for (const t of R.ext.cargoRail) if (t.rail && !R.agents.some(a => a.m === 'cargotrain' && a.from === t.id)) newAgent({ p: t.rail.slice(), m: 'cargotrain', from: t.id, fly: true, rail: true, why: `Trem de carga levando a produção de ${G.name} para fora, a partir do ${bName(t)}` });
    for (const t of R.ext.port) if (t.sea && !R.agents.some(a => a.m === 'ship' && a.from === t.id)) newAgent({ p: t.sea.slice(), m: 'ship', from: t.id, fly: true, why: `Navio cargueiro saindo do ${bName(t)} com exportações` });
    for (const t of R.ext.airport) if (!R.agents.some(a => a.m === 'plane' && a.from === t.id)) { const e = idx(rand() < 0.5 ? 0 : W - 1, ri(H)); newAgent({ p: lineTiles(bCenter(t), e), m: 'plane', from: t.id, fly: true, why: `Voo saindo do ${bName(t)} com turistas e carga leve` }); }
  }
}
const VSPEED = { bus: null, tram: null, metro: 3, train: 3.4, cargotrain: 2.4, ship: 0.8, plane: 5 };

// ---------- desenho ----------
function drawRail(i, x, y) {
  const t = G.t, br = t.ter[i] ? 6 : 0;
  const con = NB.map(([dx, dy]) => inb(x + dx, y + dy) && t.rail[idx(x + dx, y + dy)] > 0);
  const hz = con[0] || con[1], vt = con[2] || con[3];
  const seg = (ax, ay, bx, by) => { ctx.beginPath(); const a = P(ax, ay, br), b = P(bx, by, br); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
  if (br) wrect(x + 0.2, y + 0.2, x + 0.8, y + 0.8, '#7d7a72', br);
  ctx.strokeStyle = '#6b5a45'; ctx.lineWidth = 2;
  for (let k = 0.15; k < 1; k += 0.23) { if (hz || !vt) seg(x + k, y + 0.3, x + k, y + 0.7); if (vt) seg(x + 0.3, y + k, x + 0.7, y + k); }
  ctx.strokeStyle = '#9aa0a6'; ctx.lineWidth = 1.3;
  for (const o of [0.4, 0.6]) { if (hz || !vt) { if (con[1] || !vt) seg(x, y + o, x + 0.5, y + o); if (con[0] || !vt) seg(x + 0.5, y + o, x + 1, y + o); } if (vt) { if (con[3]) seg(x + o, y, x + o, y + 0.5); if (con[2]) seg(x + o, y + 0.5, x + o, y + 1); } }
}
function drawTransitAgent(a, x, y, dx, dy) {
  if (a.m === 'metro') { const s = P(x, y, 0); ctx.globalAlpha = 0.45; ctx.fillStyle = a.col || '#3a7bd5'; ctx.beginPath(); ctx.ellipse(s[0], s[1], 8, 3.5, 0, 0, 6.3); ctx.fill(); ctx.globalAlpha = 1; return true; }
  if (a.m === 'plane') { const s = P(x, y, 70), g = P(x, y, 0), ang = Math.atan2(P(x + dx, y + dy, 70)[1] - s[1], P(x + dx, y + dy, 70)[0] - s[0]); ctx.fillStyle = 'rgba(0,0,0,0.15)'; ctx.beginPath(); ctx.ellipse(g[0], g[1], 10, 4, 0, 0, 6.3); ctx.fill(); ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(ang); ctx.fillStyle = '#f4f6f8'; ctx.fillRect(-11, -2, 22, 4); ctx.fillRect(-2, -10, 5, 20); ctx.fillRect(-11, -5, 3, 10); ctx.fillStyle = '#3a7bd5'; ctx.fillRect(4, -1, 6, 2); ctx.restore(); return true; }
  if (a.m === 'ship') { const L2 = { L: 0.9, w: 0.32, h: 7 }, B = footB(x - (dx ? 0.45 : 0.16), y - (dx ? 0.16 : 0.45), x + (dx ? 0.45 : 0.16), y + (dx ? 0.16 : 0.45)); B.h = 0; B.dh = 0; const t = isoBox(B, L2.h, '#c0392b', '#2c3e50', '#22313f'); const S = sub(B, 0.2, 0.6, 0.2, 0.8); isoBox(S, 6, '#e67e22', '#d35400', '#b34700', t); isoBox(sub(B, 0.65, 0.85, 0.3, 0.7), 8, '#ecf0f1', '#bdc3c7', '#95a5a6', t); return true; }
  if (a.m === 'train' || a.m === 'cargotrain') {
    const col = a.m === 'cargotrain' ? '#7a5a3a' : (a.col || '#8e44ad'), br = G.t.ter[a.p[Math.min(a.i, a.p.length - 1)]] ? 6 : 0;
    for (let k = 0; k < 3; k++) { const ox = x - dx * k * 0.42, oy = y - dy * k * 0.42, hl = 0.19, hw = 0.13; const B = footB(dx ? ox - hl : ox - hw, dx ? oy - hw : oy - hl, dx ? ox + hl : ox + hw, dx ? oy + hw : oy + hl); B.h += br; B.dh = Math.min(B.dh, 4); isoBox(B, 8, shade2(col, 1.1), col, shade2(col, 0.7)); }
    return true;
  }
  return false;
}
// rotas das linhas no mapa de transporte
function drawLines() {
  if (!G.lines) return;
  for (const L of G.lines) { if (!L.path || L.path.length < 2) continue; ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; drawPath(L.path, L.col); ctx.restore(); }
  const NL = R.newLine; if (NL && NL.stops.length) { ctx.save(); ctx.setLineDash([6, 5]); for (let s = 0; s + 1 < NL.stops.length; s++) { const a = G.blds[NL.stops[s]], b = G.blds[NL.stops[s + 1]]; if (a && b) { const p = segPath(NL.kind, a, b); if (p) drawPath(p, NL.col); } } ctx.restore(); }
}

// ---------- painel Transporte ----------
function renderTransport(tab) {
  if (tab === 'carga') {
    const X = R.ext || {}, I = (R.indList || []).map(id => G.blds[id]).filter(Boolean), m = { truck: 0, rail: 0, sea: 0 };
    for (const b of I) m[b.fm || 'truck']++;
    return `<div class="kv"><span>Conexão ferroviária externa</span><b>${X.rail || (X.cargoRail || []).length ? 'Sim' : 'Não'}</b><span>Porto com acesso ao mar</span><b>${X.sea ? 'Sim' : 'Não'}</b><span>Aeroporto</span><b>${X.air ? 'Sim' : 'Não'}</b>
      <span>Turismo pelas conexões</span><b>+${pct(tourismExt() - 1)}</b><span>Táxis</span><b>${Math.round(R.taxis || 0)} carros · ${Math.round(R.taxiRiders || 0)} corridas/dia</b></div>
      <h4>Como a indústria exporta</h4>${bar('Caminhão até a rodovia', m.truck, I.length || 1, '#8a5a2b', m.truck)}${bar('Trem de carga', m.rail, I.length || 1, '#7a5a3a', m.rail)}${bar('Navio', m.sea, I.length || 1, '#2c3e50', m.sea)}
      <p class="sub">Cada indústria compara o frete por caminhão até a borda com o caminhão até um terminal ferroviário ou porto mais o trecho barato por trilho ou mar.</p>`;
  }
  const NL = R.newLine;
  let h = `<div class="row" style="flex-wrap:wrap;gap:6px">${Object.entries(LK).map(([k, v]) => `<button class="mini" data-nl="${k}" ${msUnlocked(v.ms) ? '' : 'disabled'} title="${msUnlocked(v.ms) ? '' : 'Marco ' + v.ms}">+ Linha de ${v.n.toLowerCase()}</button>`).join('')}</div>`;
  if (NL) h += `<div class="newline"><b style="color:${NL.col}">● ${esc(NL.name)}</b> · ${NL.stops.length} parada(s). Clique nas paradas no mapa, em ordem.<div class="row"><button class="mini" data-lf="1">Concluir linha</button><button class="mini" data-lc="1">Cancelar</button></div></div>`;
  const L = G.lines || [];
  if (!L.length && !NL) h += '<p class="sub">Nenhuma linha. Construa paradas (em Transporte) e crie uma linha aqui.</p>';
  h += L.map(l => `<div class="line"><div class="lh"><i style="background:${l.col}"></i><input data-ln="${l.id}" value="${esc(l.name)}"><small>${LK[l.kind].n} · ${l.stops.length} paradas${l.ok ? '' : ' · <span class="neg">rota interrompida</span>'}</small><button class="mini" data-ld="${l.id}">Excluir</button></div>
    <div class="kv"><span>Passageiros/dia</span><b>${Math.round(l.riders || 0)}${l.xr ? ' (' + Math.round(l.xr) + ' com baldeação)' : ''}</b><span>Espera média</span><b>${l.ok ? Math.round(lineWait(l) * lineHrs(l).w) + ' min' : '—'}</b>
    <span>Receita/dia</span><b>${money(l.rev ?? 0)}</b><span>Custo/dia</span><b>${money(l.cost ?? l.fleet * LK[l.kind].up)}</b><span>Lucro/dia</span><b class="${(l.profit ?? 0) >= 0 ? 'pos' : 'neg'}">${money(l.profit ?? 0)}</b>
    <span>Agora</span><b>${lineOpen(l, G.hour) ? 'Operando' : 'Fora do horário'}</b><span>Conexões</span><b>${(G.lines || []).filter((o, j) => l.xm & (1 << j)).map(o => esc(o.name)).join(', ') || 'nenhuma'}</b></div>
    <div class="row" style="gap:4px;margin:4px 0">${Object.entries(LHRS).map(([k, v]) => `<button class="mini${(l.hrs || '24h') === k ? ' on' : ''}" data-lhrs="${l.id}|${k}" title="Custo ×${v.up}">${v.n}</button>`).join('')}</div>
    ${slider('lf_' + l.id, 'Frota', l.fleet, 1, 30, 1, '')}${slider('lp_' + l.id, 'Tarifa', l.fare, 0, 12, 0.5, '$')}
    <div class="row">${LINE_COLS.map(c => `<button class="sw8" data-lcol="${l.id}|${c}" style="background:${c}"></button>`).join('')}</div></div>`).join('');
  return h;
}
function transportClick(b) {
  if (b.dataset.nl) { R.newLine = newLine(b.dataset.nl); TOOL = { k: 'tline' }; CAT = null; renderPanel(true); toast('Clique nas paradas em ordem; clique em Concluir quando terminar.', 'info'); return true; }
  if (b.dataset.lf) { const e = finishLine(R.newLine); if (e) toast(e, 'bad'); else { R.newLine = null; TOOL = { k: 'inspect' }; } renderPanel(true); return true; }
  if (b.dataset.lc) { R.newLine = null; TOOL = { k: 'inspect' }; renderPanel(true); return true; }
  if (b.dataset.lhrs) { const [id, k] = b.dataset.lhrs.split('|'); const l = lineById(+id); if (l) l.hrs = k; renderPanel(true); return true; }
  if (b.dataset.ld) { deleteLine(+b.dataset.ld); renderPanel(true); return true; }
  if (b.dataset.lcol) { const [id, c] = b.dataset.lcol.split('|'); const l = lineById(+id); if (l) l.col = c; for (const a of R.agents) if (a.line === +id) a.col = c; renderPanel(true); return true; }
  return false;
}
function transportInput(el) {
  if (el.dataset.ln) { const l = lineById(+el.dataset.ln); if (l) l.name = el.value.slice(0, 40); return true; }
  const m = /^l([fp])_(\d+)$/.exec(el.id || ''); if (!m) return false; const l = lineById(+m[2]); if (!l) return true;
  if (m[1] === 'f') l.fleet = +el.value; else l.fare = +el.value; return true;
}
// clique no mapa com a ferramenta de linha
function lineToolClick(x, y) {
  const NL = R.newLine; if (!NL) return; const b = bldAt(x, y);
  if (b && NL.stops.length >= 2 && b.id === NL.stops[0]) { const e = finishLine(NL); if (e) toast(e, 'bad'); else { R.newLine = null; TOOL = { k: 'inspect' }; } renderPanel(true); return; }
  const e = lineAddStop(NL, b); if (e) toast(e, 'bad'); renderPanel(true);
}
// saves antigos: cria uma linha de ônibus com os pontos existentes
function migrateTransport() {
  if (G.lines) return; G.lines = [];
  const stops = G.blds.filter(b => b && b.type === 'busstop'); if (stops.length < 2) return;
  const L = newLine('bus'); L.name = 'Linha 1 (automática)'; const left = stops.slice(); let cur = left.shift(); L.stops.push(cur.id);
  while (left.length) { left.sort((a, b) => (Math.abs(a.x - cur.x) + Math.abs(a.y - cur.y)) - (Math.abs(b.x - cur.x) + Math.abs(b.y - cur.y))); cur = left.shift(); L.stops.push(cur.id); }
  L.fleet = Math.max(2, Math.round((R.buses || 6) / 2)); G.lines.push(L);
}
