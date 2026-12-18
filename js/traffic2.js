'use strict';
// ---------- Vias e trânsito 2 ----------
// Rota de menor custo total com 4 fatores (tempo, conforto, dinheiro, comportamento),
// estacionamento na rua e em garagens, pedágio, rampas, iluminação, ciclovias e modos de traçado.

// Comportamento: cada perfil pesa os outros três fatores de um jeito. Regras simples e previsíveis.
const RPROF = {
  0: { n: 'Padrão', wt: 1, wc: 1, wm: 1 },
  1: { n: 'Com pressa', wt: 1.6, wc: 0.6, wm: 0.4 },
  2: { n: 'Econômico', wt: 0.8, wc: 1, wm: 2.4 },
  3: { n: 'Turista', wt: 0.7, wc: 2.2, wm: 0.8 },            // não conhece a cidade: evita conversões e prefere vias largas
  4: { n: 'Caminhão (carga barata)', wt: 0.9, wc: 1.4, wm: 1.8 },
  5: { n: 'Caminhão (carga valiosa)', wt: 1.8, wc: 1.4, wm: 0.5 },
};
const MIN_PER_$ = 0.25;          // 1 $ pesa como 15 s de viagem para o perfil padrão
const FUEL_TILE = 0.05;          // combustível por quadra ($, × inflação)
const TURN_C = 0.35;             // conforto: cada conversão
const RAMP_C = 2.5;              // conforto: entrar ou sair da rodovia sem rampa (cruzamento em nível)
const isRamp = r => r === 9;
const isHwy = r => r === 4;

// custo de um passo i→j, separado nos fatores (usado pelo A* e pelo inspetor)
function stepCost(i, j, dx, dy, prev, out) {
  const t = G.t, rj = t.road[j], ri0 = t.road[i];
  const time = 1 / tileSpeed(j) + (isXing(j) ? XING[t.xing[j]].delay : 0);
  let comf = 0, money = FUEL_TILE * G.cpi;
  if (rj === 6) comf += 5;
  if (prev >= 0) {
    const ax = (i % W) - (prev % W), ay = ((i / W) | 0) - ((prev / W) | 0);
    if (ax !== dx || ay !== dy) { comf += TURN_C * (ROADS[ri0].lanes >= 4 ? 1.5 : 1); if (t.xing[i] === 4 && ax * dy - ay * dx < 0) comf += 6; }
  }
  if (isHwy(rj) !== isHwy(ri0) && !isRamp(rj) && !isRamp(ri0)) comf += RAMP_C;
  if ((t.rflag[j] & 16) && !(t.rflag[i] & 16)) money += G.fees.toll || 0;
  if (out) { out.t += time; out.c += comf; out.m += money; }
  return [time, comf, money];
}

// A* com custo generalizado por perfil
function findPath2(s, g, truck, prof) {
  if (PC.length !== N) { PC = new Float32Array(N); PP = new Int32Array(N); PS = new Int32Array(N); pStamp = 1; }
  if (s < 0 || g < 0 || R.comp[s] !== R.comp[g]) return null;
  if (s === g) return [s];
  const P = RPROF[prof] || RPROF[0], hk = Math.min(1, P.wt) / 2.4;
  pStamp++; const hp = new Heap(), gx = g % W, gy = (g / W) | 0;
  PC[s] = 0; PP[s] = -1; PS[s] = pStamp; hp.push(s, 0);
  let it = 0;
  while (hp.size && it++ < 7000) {
    const i = hp.pop(); if (i === g) break;
    const x = i % W, y = (i / W) | 0, ci = PC[i];
    for (const [dx, dy] of NB) {
      const nx = x + dx, ny = y + dy; if (!inb(nx, ny)) continue; const j = idx(nx, ny);
      if (!G.t.road[j] || !roadPass(i, j, dx, dy)) continue;
      const [tm, cf, mn] = stepCost(i, j, dx, dy, PP[i], null);
      let c = P.wt * tm + P.wc * cf + P.wm * mn * MIN_PER_$;
      if (truck && j !== g && (districtPol(j, 'heavyBan') || (G.pol.heavyBan && (G.t.road[j] === 1 || G.t.road[j] === 7)))) c *= 5;
      const nc = ci + c;
      if (PS[j] !== pStamp || nc < PC[j]) { PS[j] = pStamp; PC[j] = nc; PP[j] = i; hp.push(j, nc + (Math.abs(nx - gx) + Math.abs(ny - gy)) * hk); }
    }
  }
  if (PS[g] !== pStamp) return null;
  const p = []; for (let i = g; i >= 0; i = PP[i]) p.push(i);
  return p.reverse();
}
// fatores de uma rota já escolhida (para mostrar ao jogador de onde vem o custo)
function routeBreak(p, prof) {
  const o = { t: 0, c: 0, m: 0, turns: 0, toll: 0 };
  for (let k = 1; k < p.length; k++) {
    const i = p[k - 1], j = p[k], dx = (j % W) - (i % W), dy = ((j / W) | 0) - ((i / W) | 0);
    const before = o.c; stepCost(i, j, dx, dy, k > 1 ? p[k - 2] : -1, o);
    if (o.c - before >= TURN_C - 1e-6 && o.c - before < RAMP_C) o.turns++;
    if ((G.t.rflag[j] & 16) && !(G.t.rflag[i] & 16)) o.toll += G.fees.toll || 0;
  }
  o.t *= 1.5; const P = RPROF[prof] || RPROF[0];
  o.total = P.wt * o.t + P.wc * o.c + P.wm * o.m * MIN_PER_$;
  return o;
}
// perfil de cada agente
function citProfile(c, hh) {
  if (c.tour) return 3;
  const wc = wealthClass(hh ? hh.cash : 0), h = hash(c.id * 13 + 5);
  if (wc >= 3 && h < 0.55) return 1;
  if (wc <= 1 || h > 0.85) return 2;
  return h < 0.2 ? 1 : 0;
}
const truckProfile = b => b && b.co && BASE_PRICE[b.co.r] >= 9 ? 5 : 4;

// ---------- Estacionamento ----------
// vagas na rua por quadra de via (rua pequena e média têm vagas dos dois lados; avenidas e rodovias não)
const STREET_SPOTS = { 1: 4, 5: 3, 7: 6, 8: 4 };
function boxSum(src, r) {
  const out = new Float32Array(N), tmp = new Float32Array(N);
  for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x < W + r; x++) { if (x + r < W && x + r >= 0) s += src[y * W + x + r]; if (x - r - 1 >= 0) s -= src[y * W + x - r - 1]; if (x >= 0 && x < W) tmp[y * W + x] = s; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y < H + r; y++) { if (y + r < H && y + r >= 0) s += tmp[(y + r) * W + x]; if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * W + x]; if (y >= 0 && y < H) out[y * W + x] = s; } }
  return out;
}
function parkingDaily() {
  const st = new Float32Array(N), gr = new Float32Array(N);
  for (let i = 0; i < N; i++) { const r = G.t.road[i]; if (r && !(G.t.rflag[i] & 8)) st[i] = STREET_SPOTS[r] || 0; }
  for (const b of G.blds) if (b && (b.type === 'parking' || b.type === 'garage')) gr[idx(b.x, b.y)] += SV[b.type].spots * Math.min(1, b.eff ?? 1);
  R.parkStreet = boxSum(st, 3); R.parkGar = boxSum(gr, 5);
  const use = R.parkUseT || new Float32Array(N); R.parkUse = boxSum(use, 3); R.parkUseT = new Float32Array(N);
  R.parkRev = R.parkRevT || 0; R.parkRevT = 0;
  let sup = 0, dem = 0; for (let i = 0; i < N; i++) { sup += st[i] + gr[i]; dem += use[i]; }
  R.parkSup = sup; R.parkDem = dem;
}
// custo de estacionar no destino d: dinheiro (tarifa) e conforto (procurar vaga, andar)
function parkCost(d) {
  if (!R.parkStreet) return { m: 0, c: 1, k: 'rua' };
  const st = R.parkStreet[d], gr = R.parkGar[d], use = R.parkUse ? R.parkUse[d] : 0;
  if (use <= st * 0.85) return { m: G.fees.street || 0, c: 1 + 3 * use / Math.max(1, st), k: 'rua' };
  if (gr > 0 && use <= st * 0.85 + gr) return { m: G.fees.parking || 0, c: 2, k: 'garagem' };
  const over = (use - st * 0.85 - gr) / Math.max(4, st + gr);
  return { m: gr > 0 ? G.fees.parking || 0 : G.fees.street || 0, c: 3 + 10 * Math.min(2, over), k: 'cheio' };
}
const parkOcc = i => R.parkUse && R.parkStreet ? R.parkUse[i] / Math.max(1, R.parkStreet[i] + R.parkGar[i]) : 0;

// ---------- Ciclovias ----------
function bikeNear(i, r) {
  const x0 = i % W, y0 = (i / W) | 0;
  for (let y = y0 - r; y <= y0 + r; y++) for (let x = x0 - r; x <= x0 + r; x++) if (inb(x, y) && (G.t.rflag[idx(x, y)] & 64)) return true;
  return false;
}

// ---------- Modos de traçado ----------
const ROAD_MODES = { curve: 'Curva simples', straight: 'Reta', free: 'Curva contínua (à mão livre)', grid: 'Grade', upgrade: 'Substituir (upgrade sem demolir)' };
let ROADMODE = 'curve';
function roadTiles(a, b, trail) {
  if (ROADMODE === 'straight') { const hz = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]); return lPath(a, hz ? [b[0], a[1]] : [a[0], b[1]]); }
  if (ROADMODE === 'free' && trail && trail.length > 1) {
    const out = []; for (let k = 1; k < trail.length; k++) { const seg = lPath(trail[k - 1], trail[k]); if (k > 1) seg.shift(); out.push(...seg); }
    return out;
  }
  if (ROADMODE === 'grid') {
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), out = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || y === y0 || y === y1 || (x - x0) % 6 === 0 || (y - y0) % 6 === 0) if (inb(x, y)) out.push([x, y]);
    return out;
  }
  const p = lPath(a, b);
  return ROADMODE === 'upgrade' ? p.filter(([x, y]) => G.t.road[idx(x, y)] && G.t.road[idx(x, y)] !== TOOL.type) : p;
}
function roadModeBar() {
  return `<div class="rmodes">${Object.entries(ROAD_MODES).map(([k, n]) => `<button data-rm="${k}" class="${ROADMODE === k ? 'on' : ''}" title="${n}">${{ curve: '⌐ Curva', straight: '— Reta', free: '〰 Contínua', grid: '▦ Grade', upgrade: '⇧ Substituir' }[k]}</button>`).join('')}</div>`;
}

// ---------- Pedágios e iluminação ----------
function tollDaily() { R.tollRev = R.tollRevT || 0; R.tollRevT = 0; }
function lightsUpkeep() { let n = 0; for (let i = 0; i < N; i++) if (G.t.rflag[i] & 32) n++; return n * 0.6; }

// ---------- Faixas e passagem a emergências (só visual, por amostra) ----------
function laneLogic(dt) {
  const U = R.urgT || (R.urgT = new Set()); U.clear();
  for (const a of R.agents) if (a.urgent && !a.fly && a.p) { const n = a.p.length; for (let d = 0; d < 3; d++) U.add(a.p[Math.min(a.i + d, n - 1)]); }
  const k = Math.min(1, dt * 0.006);
  for (const a of R.agents) {
    if (a.urgent || a.fly || a.m === 'walk' || !a.p) continue;
    const n = a.p.length, cur = a.p[Math.min(a.i, n - 1)], nx = a.p[Math.min(a.i + 1, n - 1)];
    let tgt = 0; a.yd = false;
    if (U.has(cur)) { tgt = 0.12; a.yd = true; }                                       // encosta e deixa passar
    else if (ROADS[G.t.road[cur]] && ROADS[G.t.road[cur]].lanes >= 4 && (G.t.acc[nx] || G.t.acc[cur] || congestion(nx) > 0.85)) tgt = -0.11;  // muda para a faixa livre
    a.lo = (a.lo || 0) + (tgt - (a.lo || 0)) * k;
  }
}

function migrateTraffic2(o) {
  o.fees = o.fees || {}; if (o.fees.street === undefined) o.fees.street = 0; if (o.fees.toll === undefined) o.fees.toll = 2;
  if (o.acc && o.acc.inc && o.acc.inc.tolls === undefined) o.acc.inc.tolls = 0;
}
