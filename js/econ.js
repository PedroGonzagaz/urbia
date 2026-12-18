'use strict';
// ---------- Cidadãos, famílias e empresas ----------
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const dateStr = () => `${(G.day % MONTH_DAYS) + 1} ${MONTHS[G.monthCount % 12]} ano ${1 + Math.floor(G.monthCount / 12)}`;
const clock = () => String(G.hour).padStart(2, '0') + ':' + String(Math.floor(G.min)).padStart(2, '0');
function logC(c, txt) { if (!c) return; c.log.unshift(`${clock()} · ${txt}`); if (c.log.length > 8) c.log.length = 8; socLog(c, txt); }
function note(txt, type) { G.msgs.unshift({ d: dateStr(), txt, type: type || 'info' }); socNews(txt, type); if (G.msgs.length > 60) G.msgs.length = 60; if (window.onNote) window.onNote(txt, type); }

function popOf(b) { let p = 0; if (b.hh) for (const h of b.hh) { const x = G.hhs[h]; if (x) p += x.m.length; } return p; }
function capOf(b) { return ZONES[b.z].kind !== 'R' ? 0 : b.z === 1 ? b.lv + 1 : 8 * b.lv; }
function jobsFor(b) { const m = b.z === 4 ? 2 : 1; return JOBS[b.co.k][b.lv - 1].map(v => v * m); }
function bRent(b) {
  const lv = G.t.lv[idx(b.x, b.y)], k = kindOf(b);
  if (k === "R") return b.z === 1 ? 12 + lv * 0.5 + 5 * b.lv : 40 + lv * 2 + 15 * b.lv;
  if (k === "C") return (8 + lv * 0.4 + 6 * b.lv) * (b.z === 4 ? 2 : 1);
  if (k === "O") return 12 + lv * 0.6 + 10 * b.lv;
  return 8 + lv * 0.2 + 6 * b.lv;
}
function bName(b) {
  if (!b) return '—';
  if (b.type !== 'Z') return SV[b.type].n;
  const n = ' nº ' + b.id;
  if (!b.co) return (b.z === 1 ? 'Casa' : 'Edifício residencial') + n;
  return ({ C: b.z === 4 ? 'Shopping' : 'Loja', O: 'Escritório', X: EXTRACT_N[b.co.r], I: FACTORY_N[b.co.r - 4] })[b.co.k] + n;
}
const canWork = c => c.a >= 18 && c.a < 65 && c.st !== 'uni';

function newCit(age, edu, hh, last) {
  const c = { id: G.nextC++, n: pick(FIRST) + ' ' + last, a: age, e: edu, hh: hh.id, job: -1, jr: -1, h: 75, prog: [0, 0, 0], under: 0, mode: '', st: '', cm: 0, log: [] };
  G.cits[c.id] = c; hh.m.push(c.id); return c;
}
function newHH(b) { const hh = { id: G.nextH++, b: b.id, m: [], cash: 250 + rand() * 700, hap: 62, sur: 0, bad: 0, rent: 0, inc: 0 }; G.hhs[hh.id] = hh; b.hh.push(hh.id); return hh; }
function quitJob(c) { if (c.job >= 0) { const w = G.blds[c.job]; if (w) { const k = w.wk.indexOf(c.id); if (k >= 0) w.wk.splice(k, 1); } } c.job = -1; c.jr = -1; c.mode = ''; }
function removeCit(c) {
  quitJob(c); const hh = G.hhs[c.hh];
  if (hh) { const k = hh.m.indexOf(c.id); if (k >= 0) hh.m.splice(k, 1); }
  if (G.mayor === c.id) { G.mayor = -1; }
  if (G.follow === c.id) G.follow = -1;
  G.cits[c.id] = null;
}
function removeHH(hh) {
  if (!hh) return;
  for (const id of hh.m.slice()) { const c = G.cits[id]; if (c) removeCit(c); }
  const b = G.blds[hh.b]; if (b) { const k = b.hh.indexOf(hh.id); if (k >= 0) b.hh.splice(k, 1); }
  G.hhs[hh.id] = null;
}
function relocateHH(hh, from) {
  if (!hh) return;
  const opts = G.blds.filter(b => b && b !== from && b.type === 'Z' && !b.ab && ZONES[b.z].kind === 'R' && b.acc >= 0 && b.hh.length < capOf(b));
  const k = from.hh.indexOf(hh.id); if (k >= 0) from.hh.splice(k, 1);
  if (!opts.length) { G.leftCity = (G.leftCity || 0) + hh.m.length; hh.b = -1; removeHH(hh); return; }
  const b = pick(opts); hh.b = b.id; b.hh.push(hh.id);
  for (const id of hh.m) logC(G.cits[id], 'Mudou-se para ' + bName(b));
}

function eduPick() { const v = rand(), off = (R.stats.vac ? (R.stats.vac[2] + R.stats.vac[3]) > 10 : false) ? 0.12 : 0; return v < 0.32 - off ? 0 : v < 0.76 - off ? 1 : v < 0.95 ? 2 : 3; }
function immigrate(n) {
  const avail = G.blds.filter(b => b && b.type === 'Z' && !b.ab && ZONES[b.z].kind === 'R' && b.acc >= 0 && b.hh.length < capOf(b));
  let moved = 0;
  while (n > 0 && avail.length) {
    const k = ri(avail.length), b = avail[k], hh = newHH(b), last = pick(LAST), r = rand();
    const kid = a => newCit(a, a >= 19 ? (rand() < 0.6 ? 2 : 1) : a >= 15 ? 1 : 0, hh, last);
    if (r < 0.12) { const a = 60 + ri(18); newCit(a, eduPick(), hh, last); if (rand() < 0.6) newCit(a - 3 + ri(6), eduPick(), hh, last); }
    else if (r < 0.42) newCit(18 + ri(24), eduPick(), hh, last);
    else { const a = 22 + ri(28); newCit(a, eduPick(), hh, last); newCit(clamp(a - 4 + ri(8), 19, 64), eduPick(), hh, last); const kids = ri(4); for (let j = 0; j < kids; j++) kid(Math.max(0, Math.min(a - 18, ri(18)))); }
    hh.m.forEach(id => logC(G.cits[id], 'Chegou à cidade e mora em ' + bName(b)));
    if (b.hh.length >= capOf(b)) avail.splice(k, 1);
    n--; moved++;
  }
  return moved;
}

function newCompany(b) {
  const k = ZONES[b.z].kind;
  if (k === 'C') b.co = { k: 'C', cash: 500, p: 0, util: 1 };
  else if (k === 'O') b.co = { k: 'O', r: 8, cash: 600, p: 0 };
  else {
    const res = G.t.res[idx(b.x, b.y)];
    if (res) b.co = { k: 'X', r: res - 1, cash: 500, p: 0 };
    else {
      let best = 4 + ri(4), bs = -1e9; const mp = G.mk.prev;
      for (let r = 0; r < 4; r++) { const s = mp.S[r] - mp.D[r] + rand() * 25; if (s > bs) { bs = s; best = 4 + r; } }
      b.co = { k: 'I', r: best, cash: 500, p: 0 };
    }
  }
  b.jobs = jobsFor(b);
}

function abandon(b, why) {
  for (const cid of b.wk.slice()) { const c = G.cits[cid]; if (c) { quitJob(c); logC(c, 'Perdeu o emprego: ' + why); } }
  if (b.hh) for (const hid of b.hh.slice()) relocateHH(G.hhs[hid], b);
  b.ab = 1; b.abDays = 0; b.abWhy = why; R.abandonedToday = (R.abandonedToday || 0) + 1;
  R.abReasons = R.abReasons || {}; R.abReasons[why] = (R.abReasons[why] || 0) + 1;
}

// ---------- Mercado de trabalho ----------
function matchJobs() {
  const vac = [[], [], [], []];
  for (const b of G.blds) {
    if (!b || b.ab || !b.jobs) continue;
    const fill = [0, 0, 0, 0];
    for (const cid of b.wk) { const c = G.cits[cid]; if (c) fill[c.jr]++; }
    for (let l = 0; l < 4; l++) {
      while (fill[l] > b.jobs[l]) { const cid = b.wk.find(id => G.cits[id] && G.cits[id].jr === l); const c = G.cits[cid]; quitJob(c); logC(c, 'Foi demitido de ' + bName(b)); fill[l]--; }
      if (b.jobs[l] > fill[l] && b.acc >= 0) vac[l].push({ b, l, n: b.jobs[l] - fill[l], comp: R.comp[b.acc] });
    }
  }
  vac.forEach(v => v.sort(() => rand() - 0.5));
  const find = (c, comp, minL) => { for (let l = c.e; l >= minL; l--) for (const v of vac[l]) if (v.n > 0 && v.comp === comp) return v; return null; };
  const assign = (c, v) => {
    c.job = v.b.id; c.jr = v.l; v.b.wk.push(c.id); v.n--;
    const home = G.blds[G.hhs[c.hh].b]; c.cm = (Math.abs(home.x - v.b.x) + Math.abs(home.y - v.b.y)) * 1.3;
    logC(c, 'Começou a trabalhar em ' + bName(v.b) + (v.l < c.e ? ' (abaixo da sua formação)' : ''));
  };
  const un = [];
  for (const c of G.cits) if (c && c.job < 0 && canWork(c)) un.push(c);
  un.sort((a, b) => b.e - a.e);
  for (const c of un) {
    const hh = G.hhs[c.hh], home = hh && G.blds[hh.b]; if (!home || home.acc < 0) continue;
    const v = find(c, R.comp[home.acc], 0); if (v) assign(c, v);
  }
  for (const c of G.cits) {
    if (!c || c.job < 0 || c.jr >= c.e) continue;
    const hh = G.hhs[c.hh], home = hh && G.blds[hh.b]; if (!home || home.acc < 0) continue;
    const v = find(c, R.comp[home.acc], c.jr + 1); if (v) { quitJob(c); assign(c, v); }
  }
}

// ---------- Crescimento e demanda ----------
function growth() {
  const cand = { R: [], C: [], I: [], O: [] };
  for (let i = 0; i < N; i++) {
    const z = G.t.zone[i]; if (!z || G.t.bld[i] >= 0) continue;
    if (roadNear(i % W, (i / W) | 0, 1, 1, false) < 0) continue;
    cand[ZONES[z].kind].push(i);
  }
  for (const k of ['R', 'C', 'I', 'O']) {
    const dm = G.demand[k]; if (dm <= 0.05) continue;
    if (k === "R" && R.stats.freeCap > 6 + R.stats.pop * 0.04) continue;
    let n = Math.ceil(dm * (4 + R.stats.pop / 400)); const c = cand[k];
    while (n-- > 0 && c.length) {
      const j = ri(c.length), i = c[j]; c.splice(j, 1);
      const x = i % W, y = (i / W) | 0, z = G.t.zone[i];
      const b = addBld({ type: 'Z', z, x, y, w: 1, h: 1, lv: 1, xp: 0, hh: [], garb: 0, dead: 0, fire: 0, crime: 0, ab: 0, noP: 0, noW: 0, jobs: null });
      b.acc = roadNear(x, y, 1, 1, false);
      if (k !== 'R') newCompany(b);
    }
  }
}

function computeStats() {
  const S = { pop: 0, hh: 0, wf: 0, emp: 0, un: 0, unByE: [0, 0, 0, 0], vac: [0, 0, 0, 0], jobs: 0, freeCap: 0, happy: 0, kids: 0, elderly: 0, students: 0, eduCount: [0, 0, 0, 0], ages: new Array(10).fill(0), under: 0, cars: 0, bus: 0, walk: 0, wealth: [0, 0, 0, 0, 0], highRent: 0 };
  let hs = 0;
  for (const hh of G.hhs) { if (!hh) continue; S.hh++; hs += hh.hap; S.wealth[wealthClass(hh.cash)]++; if (hh.highRent) S.highRent++; }
  for (const c of G.cits) {
    if (!c) continue; S.pop++; S.eduCount[c.e]++; S.ages[Math.min(9, (c.a / 10) | 0)]++;
    if (c.a < 18) S.kids++; if (c.a >= 65) S.elderly++; if (c.st) S.students++;
    if (canWork(c)) { S.wf++; if (c.job >= 0) { S.emp++; if (c.jr < c.e) S.under++; } else { S.un++; S.unByE[c.e]++; } }
    if (c.mode === 'car') S.cars++; else if (c.mode === 'bus') S.bus++; else if (c.mode === 'walk') S.walk++;
  }
  for (const b of G.blds) {
    if (!b || b.ab) continue;
    if (b.jobs) { const f = [0, 0, 0, 0]; for (const id of b.wk) { const c = G.cits[id]; if (c) f[c.jr]++; } for (let l = 0; l < 4; l++) { S.vac[l] += Math.max(0, b.jobs[l] - f[l]); S.jobs += b.jobs[l]; } }
    if (b.type === 'Z' && ZONES[b.z].kind === 'R' && b.acc >= 0) S.freeCap += capOf(b) - b.hh.length;
  }
  S.happy = S.hh ? hs / S.hh : 60;
  S.unemp = S.wf ? S.un / S.wf : 0;
  R.stats = S;
  return S;
}

function computeDemand() {
  const S = R.stats, mp = G.mk.prev;
  const vacLow = S.vac[0] + S.vac[1], vacHigh = S.vac[2] + S.vac[3];
  const unLow = S.unByE[0] + S.unByE[1], unHigh = S.unByE[2] + S.unByE[3];
  const avgRT = G.tax.res.reduce((a, b) => a + b, 0) / 4;
  let r = 0.2 + (vacLow + vacHigh - (unLow + unHigh) * 0.8) / Math.max(10, S.wf * 0.15);
  if (S.pop < 60) r = Math.max(r, 0.7);
  r += (S.happy - 55) / 100 - (avgRT - 9) / 15;
  G.immig = (G.immig || 0.5) * 0.6 + clamp(r, -1, 1) * 0.4;
  r -= S.freeCap / Math.max(15, S.pop * 0.08) * 0.5;
  let c = (mp.rd - mp.rc) / Math.max(20, mp.rd) * 1.3 + 0.05 - (G.tax.com - 10) / 15 + (R.tourists || 0) / 2000;
  if (S.pop < 40) c = Math.min(c, 0.05);
  const procD = [4, 5, 6, 7].reduce((a, k) => a + mp.D[k], 0), procS = [4, 5, 6, 7].reduce((a, k) => a + mp.S[k], 0);
  const pIdx = G.mk.price.reduce((a, p, k) => a + p / BASE_PRICE[k], 0) / 9;
  const it = (G.tax.ind.reduce((a, b) => a + b, 0) / 4 + G.tax.ext) / 2;
  let i = 0.1 + (unLow - vacLow) / Math.max(10, S.wf * 0.2) + clamp((procD - procS) / Math.max(30, procD + procS), -0.5, 0.5) * 0.4 + (pIdx - 1) * 0.8 - (it - 10) / 15;
  if (S.pop < 200 && vacLow < 15) i = Math.max(i, 0.4);
  let o = (unHigh - vacHigh) / Math.max(5, S.wf * 0.08) - (G.tax.off - 10) / 15 + (G.districts.some(d => d.pol.tech) ? 0.15 : 0);
  if (!msUnlocked(ZONES[6].ms)) o = 0;
  const D = G.demand;
  D.R = D.R * 0.6 + clamp(r, -1, 1) * 0.4; D.C = D.C * 0.6 + clamp(c, -1, 1) * 0.4;
  D.I = D.I * 0.6 + clamp(i, -1, 1) * 0.4; D.O = D.O * 0.6 + clamp(o, -1, 1) * 0.4;
}

// ---------- Ciclo diário das famílias (tick escalonado) ----------
function hhDay(hh) {
  const b = G.blds[hh.b]; if (!b) { removeHH(hh); return; }
  if (!hh.m.length) { removeHH(hh); return; }
  const i = idx(b.x, b.y), t = G.t, A = G.acc;
  let income = 0, tax = 0, cars = 0, bus = 0, unemp = 0, kids = 0, cm = 0, cmN = 0, taxR = 0;
  for (const id of hh.m) {
    const c = G.cits[id]; if (!c) continue;
    if (c.job >= 0) {
      const w = WAGE[c.jr] * G.wageIdx; income += w; tax += w * G.tax.res[c.e] / 100; taxR += G.tax.res[c.e];
      if (c.mode === 'car') cars++; else if (c.mode === 'bus') bus++;
      cm += c.cm; cmN++;
    } else if (c.a >= 65) income += 12 * G.wageIdx; // aposentadoria (paga pela previdência nacional)
    else if (canWork(c)) unemp++;
    if (c.a < 15) kids++;
  }
  const rent = bRent(b) / capOf(b), sz = hh.m.length / 2.5, F = G.fees;
  const fP = b.pw ? 1.6 * F.power / 100 * sz : 0, fW = b.wt ? 1.4 * F.water / 100 * sz : 0;
  const fG = 1.0 * F.garbage / 100 * sz * (G.priv.garbage ? 1.6 : 1);
  const wc = wealthClass(hh.cash);
  const units = 0.35 * hh.m.length * (0.8 + wc * 0.25) * (hh.cash < 0 ? 0.6 : 1);
  const ratio = G.mk.prev.ratio, cons = units * RETAIL_PRICE * G.cpi * (ratio + (1 - ratio) * 1.15);
  G.mk.today.rd += units;
  const fare = G.pol.freeTransit ? 0 : F.fare * (G.priv.transport ? 1.4 : 1);
  const park = R.parkSpots > 0 ? F.parking : 0;
  const trans = cars * (3 * G.cpi + park) + bus * fare * 2;
  const sur = income - tax - rent - fP - fW - fG - cons - trans;
  hh.cash += sur; hh.sur = hh.sur * 0.8 + sur * 0.2; hh.rent = rent; hh.inc = income; hh.unemp = unemp;
  // receitas do governo
  const gIn = fP + fW + (G.priv.garbage ? fG * 0.2 : fG);
  const fareIn = bus * fare * 2 * (G.priv.transport ? 0.15 : 1), parkIn = cars * park;
  G.cash += tax + gIn + fareIn + parkIn;
  if (tax >= 0) A.inc.res += tax; else A.exp.subsidy -= tax;
  A.inc.fees += gIn; A.inc.fares += fareIn; A.inc.parking += parkIn;
  // investimento no imóvel → evolução de nível
  if (hh.cash > 250 + 120 * hh.m.length && sur > 0) { const inv = sur * 0.4; b.xp += inv; hh.cash -= inv; }
  hh.highRent = rent > Math.max(income, 1) * 0.45;
  hh.bad = (hh.cash < -80 || hh.hap < 22) ? hh.bad + 1 : Math.max(0, hh.bad - 1);
  // felicidade
  let h = 62;
  if (!b.pw) h -= 25; if (!b.wt) h -= 20; if (!b.sw) h -= 8;
  h += Math.min(1, R.health[i]) * 8 + Math.min(1, R.police[i]) * 5 + Math.min(1, R.fire[i]) * 5 + Math.min(1.5, R.park[i]) * 6;
  if (kids) h += Math.min(1, R.edu0[i]) * 6 - 3;
  h -= t.poll[i] * 0.25 + R.noise[i] * 0.12 + R.crime[i] * 0.2;
  if (b.garb > 25) h -= 8; if (b.dead > 0) h -= 12;
  if (cmN) h -= (taxR / cmN - 9) * 1.5;
  h -= ((F.power + F.water + F.garbage) / 3 - 100) / 8;
  h += [-12, -5, 0, 5, 9][wc] - unemp * 7 - (cmN ? cm / cmN : 0) / 6;
  if (hh.highRent) h -= 10; if (R.water.q < 0.7) h -= 12;
  h += (R.uniqHappy || 0) + (G.socHap || 0); if (G.pol.energySave) h -= 2; if (G.pol.waterSave) h -= 2;
  if (G.priv.garbage) h -= 2; if (G.priv.transport) h -= 2;
  hh.hap = hh.hap * 0.7 + clamp(h, 0, 100) * 0.3;
}

// ---------- Ciclo diário das empresas ----------
function coDay(b) {
  const co = b.co; if (b.ab || !co) return;
  const i = idx(b.x, b.y), A = G.acc;
  let wages = 0; for (const id of b.wk) { const c = G.cits[id]; if (c) wages += WAGE[c.jr] * G.wageIdx; }
  const nW = b.wk.length, eff = (b.pw ? 1 : 0.35) * (b.wt ? 1 : 0.7) * (b.fire ? 0 : 1);
  const conn = b.acc >= 0 && R.outComps.has(R.comp[b.acc]);
  const dOut = conn && R.dOut[b.acc] < 1e8 ? R.dOut[b.acc] : 90;
  const heavy = (G.pol.heavyBan || districtPol(i, 'heavyBan')) ? 1.2 : 1;
  const syn = co.k === 'I' && co.syn ? 0.85 : 1;
  const tc = 0.03 * dOut * heavy * syn * (conn ? 1 : 3), tl = (0.6 + 1.2 * (1 - R.flow)) * heavy * syn;
  const P = G.mk.price, mp = G.mk.prev, td = G.mk.today;
  let rev = 0, inp = 0, trans = 0;
  const sell = (r, q) => { const loc = q * mp.fs[r], ex = q - loc; td.S[r] += q; td.exp[r] += ex; td.expV += ex * P[r] * 0.9; if (r !== 8) trans += ex * tc; return loc * P[r] * 0.95 + ex * P[r] * 0.9; };
  const buy = (r, q) => { const loc = q * mp.fb[r], im = q - loc; td.D[r] += q; td.imp[r] += im; td.impV += im * P[r] * 1.05; trans += loc * tl + im * tc; return loc * P[r] * 0.95 + im * P[r] * 1.05; };
  const lvF = 1 + 0.15 * (b.lv - 1);
  if (co.k === "X") { co.q = nW * 4 * eff * lvF; rev = sell(co.r, co.q); }
  else if (co.k === "I") { co.q = nW * 5 * eff * lvF; inp = buy(co.r - 4, co.q); rev = sell(co.r, co.q); }
  else if (co.k === 'C') {
    const cap = nW * 6 * eff * lvF; td.rc += cap; co.q = cap * mp.util; co.util = mp.util;
    rev = co.q * RETAIL_PRICE * G.cpi; for (let r = 4; r < 8; r++) inp += buy(r, co.q / 20);
  } else if (co.k === 'O') {
    let f = 1; if (districtPol(i, 'tech')) f = R.edu2[i] > 0.2 ? 1.2 : 1.08;
    if (R.edu2[i] > 0.3) f *= 1.05;
    co.q = nW * 2 * eff * lvF * f; rev = sell(8, co.q);
  }
  if ((co.k === 'I' || co.k === 'X') && G.pol.smokeCtl) rev *= 0.92;
  const rate = co.k === 'C' ? G.tax.com : co.k === 'O' ? G.tax.off : co.k === 'X' ? G.tax.ext : G.tax.ind[co.r - 4];
  const tax = districtPol(i, "incentive") ? 0 : rev * rate / 100 * 0.35;
  const rent = nW ? bRent(b) : bRent(b) * 0.3, profit = rev - inp - trans - wages - rent - tax;
  Object.assign(co, { rev, inp, trans, wages, rent, tax, last: profit });
  co.cash += profit; co.p = co.p * 0.8 + profit * 0.2;
  G.cash += tax;
  const key = co.k === 'C' ? 'com' : co.k === 'O' ? 'off' : 'ind';
  if (tax >= 0) A.inc[key] += tax; else A.exp.subsidy -= tax;
  if (co.cash > 500 * b.lv && profit > 0) { const inv = profit * 0.4; b.xp += inv; co.cash -= inv; }
  if (co.cash < -300 * b.lv - 250 && G.day - b.built > 60) abandon(b, 'falência');
}

// ---------- Rotinas diárias de cidade ----------
const LVCOST_R = [1200, 2800, 5600, 11000], LVCOST_B = [3000, 8000];
function buildingsDaily() {
  const S = R.stats; let uniqHappy = 0;
  R.abandonedToday = 0;
  for (const b of G.blds) {
    if (!b) continue;
    if (b.type !== 'Z') { if (SV[b.type].happy) uniqHappy += SV[b.type].happy; continue; }
    const i = idx(b.x, b.y);
    if (b.ab) { b.abDays++; if (b.abDays > 90) { removeBld(b); } continue; }
    // energia e água
    b.noP = b.pw ? 0 : b.noP + 1; b.noW = b.wt ? 0 : b.noW + 1;
    const k = kindOf(b);
    if (k === 'R') {
      if ((b.noP > 25 || b.noW > 25) && b.hh.length && rand() < 0.2) relocateHH(G.hhs[b.hh[0]], b);
      for (const hid of b.hh.slice()) { const hh = G.hhs[hid]; if (hh && hh.bad > 25) { G.leftCity = (G.leftCity || 0) + hh.m.length; R.leftWhy = hh.cash < -80 ? 'aluguel e contas' : 'infelicidade'; removeHH(hh); } }
      if (!b.hh.length) { b.empty = (b.empty || 0) + 1; if (b.empty > 45 && G.day - b.built > 45 && G.demand.R < 0.15) abandon(b, 'sem moradores'); } else b.empty = 0;
      if (b.lv < 5 && b.xp >= LVCOST_R[b.lv - 1] * (b.z === 2 ? 6 : 1)) { b.lv++; b.xp = 0; }
      // crime
      let un = 0, wf = 0, poor = 0; for (const hid of b.hh) { const hh = G.hhs[hid]; if (!hh) continue; un += hh.unemp; wf += hh.m.length; if (hh.cash < 300) poor++; }
      b.crime = clamp(8 + (wf ? un / wf : 0) * 60 + (b.hh.length ? poor / b.hh.length : 0) * 12 - Math.min(1, R.police[i]) * 30, 0, 100);
    } else {
      if (b.noP > 25 && G.day - b.built > 25) { abandon(b, 'sem energia'); continue; }
      if (b.co && b.lv < 3 && b.xp >= LVCOST_B[b.lv - 1] * (b.z === 4 ? 2 : 1)) { b.lv++; b.xp = 0; b.jobs = jobsFor(b); }
      b.crime = clamp(10 - Math.min(1, R.police[i]) * 20 + (k === 'C' ? 6 : 0), 0, 100);
    }
  }
  R.uniqHappy = uniqHappy;
}

function garbageDaily() {
  let cap = 0; const fac = [];
  for (const b of G.blds) {
    if (!b || !SV[b.type] || SV[b.type].c !== 'garbage') continue; const s = SV[b.type];
    if (b.type === 'landfill' && b.used >= s.store) continue;
    const c = s.rate * Math.min(1.15, b.eff ?? svEff(b)); cap += c; fac.push([b, c]);
  }
  let gen = 0, left = cap, collected = 0;
  const rec = G.pol.recycling ? 0.75 : 1;
  for (const b of G.blds) {
    if (!b || b.type !== 'Z' || b.ab) continue; const k = kindOf(b), i = idx(b.x, b.y);
    const g = (k === "R" ? 0.25 * popOf(b) : k === 'C' ? 2 * b.lv : k === 'O' ? b.lv : 3 * b.lv) * rec;
    gen += g; b.garb += g;
    if (R.garb[i] > 0.1 && left > 0) { const take = Math.min(b.garb, left); b.garb -= take; left -= take; collected += take; }
  }
  for (const [b, c] of fac) if (b.type === 'landfill') b.used += collected * (c / cap);
  R.garbStat = { cap, gen };
}

function deathDaily() {
  let cap = 0; const fac = [];
  for (const b of G.blds) {
    if (!b || !SV[b.type] || !SV[b.type].death) continue; const s = SV[b.type];
    if (s.graves && b.used >= s.graves) continue;
    const c = s.rate * Math.min(1.15, b.eff ?? 1); cap += c; fac.push([b, c]);
  }
  let left = cap, got = 0;
  for (const b of G.blds) {
    if (!b || !b.dead) continue; const i = idx(b.x, b.y);
    if (R.death[i] > 0.1 && left > 0) { const n = Math.min(b.dead, Math.floor(left)); b.dead -= n; left -= n; got += n; }
  }
  for (const [b, c] of fac) if (SV[b.type].graves) b.used += got * (c / cap);
  R.deathCap = cap;
}

function fireDaily() {
  for (const b of G.blds) {
    if (!b || b.type !== 'Z' || b.ab) continue; const i = idx(b.x, b.y);
    if (b.fire) {
      if (rand() < Math.min(0.95, R.fire[i] * 0.8)) { b.fire = 0; note('Bombeiros apagaram um incêndio em ' + bName(b) + '.', 'info'); dispatch('fire', b); }
      else if (--b.fire <= 0) { note('Incêndio destruiu ' + bName(b) + '. Falta cobertura de bombeiros na região.', 'bad'); removeBld(b, 'incêndio'); }
      continue;
    }
    let p = 0.0005 * (1 - Math.min(1, R.fire[i]) * 0.9) * (G.pol.smokeDet ? 0.5 : 1) * (kindOf(b) === 'I' ? 2 : 1);
    if (rand() < p) { b.fire = 3; dispatch('fire', b); }
  }
}

function cityDailyCosts() {
  const A = G.acc;
  for (const b of G.blds) {
    if (!b || b.type === 'Z') continue; const s = SV[b.type];
    if ((s.c === 'garbage' && G.priv.garbage) || (s.c === 'transport' && G.priv.transport)) continue;
    let wages = 0; for (const id of b.wk) { const c = G.cits[id]; if (c) wages += WAGE[c.jr] * G.wageIdx * 0.6; }
    let mult = (G.budget[s.c] ?? 100) / 100;
    if (s.c === 'edu' && G.pol.eduBoost) mult *= 1.2;
    if (s.c === 'garbage' && G.pol.recycling) mult *= 1.15;
    const cost = (s.up / 1.5 * mult + wages * Math.min(1, 0.5 + mult / 2)) * (0.9 + G.cpi * 0.1);
    A.exp.svc[s.c] = (A.exp.svc[s.c] || 0) + cost; G.cash -= cost;
  }
  let rc = 0; const rb = G.budget.roads / 100;
  for (let i = 0; i < N; i++) {
    const r = G.t.road[i]; if (!r) continue;
    rc += ROADS[r].up * rb;
    const wear = R.loadPrev[i] * 0.000012 * (1 + (R.truckLoad ? R.truckLoad[i] : 0) * 0.002);
    G.t.cond[i] = clamp(G.t.cond[i] - wear + 0.0025 * rb, 0.05, 1);
  }
  A.exp.roads += rc; G.cash -= rc;
  if (G.pol.smokeDet) { let n = 0; for (const b of G.blds) if (b && b.type === 'Z') n++; A.exp.policy += n * 0.2; G.cash -= n * 0.2; }
}

function endOfDayMarket() {
  const td = G.mk.today, p = G.mk.prev;
  for (let r = 0; r < 9; r++) {
    const S = td.S[r], D = td.D[r], m = Math.min(S, D);
    p.fs[r] = S > 0 ? m / S : 0; p.fb[r] = D > 0 ? m / D : 0;
    p.S[r] = S; p.D[r] = D; p.exp[r] = td.exp[r]; p.imp[r] = td.imp[r];
  }
  const rd = td.rd + (R.tourists || 0) * 0.6;
  p.util = td.rc > 0 ? Math.min(1, rd / td.rc) : 1; p.ratio = rd > 0 ? Math.min(1, td.rc / rd) : 1;
  p.rd = rd; p.rc = td.rc; p.expV = td.expV; p.impV = td.impV;
  G.mk.monthShort = (G.mk.monthShort || 0) + (td.rc > 0 ? rd / td.rc : (rd > 0 ? 2 : 1));
  G.mk.monthDays = (G.mk.monthDays || 0) + 1;
  G.mk.today = freshToday();
  // sinergia industrial: indústrias do mesmo setor próximas reduzem frete
  for (const b of G.blds) if (b && b.co && b.co.k === 'I') {
    let n = 0; for (const o of G.blds) if (o && o !== b && o.co && o.co.r === b.co.r && Math.abs(o.x - b.x) + Math.abs(o.y - b.y) <= 6) n++;
    b.co.syn = n >= 2;
  }
}
const freshToday = () => ({ S: new Array(9).fill(0), D: new Array(9).fill(0), exp: new Array(9).fill(0), imp: new Array(9).fill(0), rd: 0, rc: 0, expV: 0, impV: 0 });

function contractsDaily() {
  for (const c of G.contracts) {
    const short = Math.max(0, c.mw - Math.max(0, R.power.prod - R.power.cons));
    const inc = c.mw * c.price; G.cash += inc; G.acc.inc.contracts += inc;
    if (short > 0.5) { const pen = short * c.price * 2; G.cash -= pen; G.acc.exp.penalty += pen; c.short = true; } else c.short = false;
  }
}

// ---------- Ciclo mensal ----------
function citizensMonthly() {
  let births = 0, deaths = 0, retired = 0, grads = [0, 0, 0], drain = 0;
  const students = [0, 0, 0];
  for (const c of G.cits) if (c) { if (c.a >= 6 && c.a <= 14 && c.e === 0) students[0]++; else if (c.a >= 15 && c.a <= 18 && c.e === 1) students[1]++; else if (c.a >= 19 && c.a <= 24 && c.e === 2) students[2]++; }
  const sr = [0, 1, 2].map(l => Math.min(1, R.seats[l] / Math.max(1, students[l])));
  R.studentsByL = students; R.seatRatio = sr;
  const boost = G.pol.eduBoost ? 1.5 : 1;
  const leaving = new Set();
  for (const c of G.cits) {
    if (!c) continue;
    const hh = G.hhs[c.hh], b = hh && G.blds[hh.b]; if (!b) continue;
    const i = idx(b.x, b.y);
    c.a++;
    // saúde
    const target = 68 + Math.min(1.5, R.health[i]) * 20 - G.t.poll[i] * 0.3 - (R.water.q < 0.7 ? 25 : 0) - R.noise[i] * 0.05 - (b.wt ? 0 : 15);
    c.h = clamp(c.h + (target - c.h) * 0.3, 0, 100);
    // morte
    let pd = c.a < 60 ? 0.0004 : 0.0025 * (c.a - 58) * (1.35 - c.h / 100);
    if (c.h < 30) pd += 0.01; if (c.a > 100) pd = 1;
    if (rand() < pd) { deaths++; b.dead = (b.dead || 0) + 1; logC(c, 'Faleceu aos ' + c.a + ' anos'); removeCit(c); continue; }
    // aposentadoria
    if (c.a === 65 && c.job >= 0) { const w = G.blds[c.job]; logC(c, 'Aposentou-se de ' + bName(w)); quitJob(c); retired++; }
    // escola
    c.st = '';
    const tryStudy = (l, cov) => { if (cov > 0.15 && rand() < sr[l]) { c.st = l === 2 ? 'uni' : 'esc'; c.prog[l] += boost; return true; } return false; };
    if (c.a >= 6 && c.a <= 14 && c.e === 0) { if (tryStudy(0, R.edu0[i]) && c.prog[0] >= 5) { c.e = 1; grads[0]++; logC(c, 'Concluiu o ensino fundamental'); } }
    else if (c.a >= 15 && c.a <= 18 && c.e === 1) { if (tryStudy(1, R.edu1[i]) && c.prog[1] >= 3) { c.e = 2; grads[1]++; logC(c, 'Concluiu o ensino médio'); } }
    else if (c.a >= 19 && c.a <= 24 && c.e === 2) { if (tryStudy(2, R.edu2[i])) { if (c.job >= 0) quitJob(c); if (c.prog[2] >= 3) { c.e = 3; c.st = ''; grads[2]++; logC(c, 'Formou-se na universidade'); } } }
    // subemprego e fuga de cérebros
    if (c.e >= 2 && canWork(c) && (c.job < 0 || c.jr < c.e)) c.under++; else c.under = 0;
    if (c.under >= 4 && rand() < 0.25) leaving.add(hh);
  }
  for (const hh of leaving) { if (!G.hhs[hh.id]) continue; drain += hh.m.length; hh.m.forEach(id => logC(G.cits[id], 'Emigrou: não achou emprego à altura da formação')); removeHH(hh); }
  // nascimentos
  for (const hh of G.hhs) {
    if (!hh || hh.m.length >= 6) continue;
    const adults = hh.m.filter(id => { const c = G.cits[id]; return c && c.a >= 20 && c.a <= 42; }).length;
    if (adults >= 2 && rand() < 0.05) { const last = G.cits[hh.m[0]].n.split(' ').slice(1).join(' '); const c = newCit(0, 0, hh, last); logC(c, 'Nasceu'); births++; }
  }
  G.births = births; G.deaths = deaths;
  return { births, deaths, retired, grads, drain };
}

function rating() {
  const L = G.lastAcc || G.acc;
  const inc = Object.values(L.inc).reduce((a, b) => a + b, 0), exp = totalExp(L);
  const debt = G.loans.reduce((a, l) => a + l.left, 0);
  let s = 55 + clamp((inc - exp) / Math.max(1, exp) * 60, -30, 25) + clamp(G.cash / Math.max(1, exp * 3) * 10, -20, 12) - debt / Math.max(1, inc * 12) * 40 - (R.stats.unemp || 0) * 100 * 1.2;
  if (G.cash < 0) s -= 15;
  G.ratingScore = clamp(s, 0, 100);
  G.rating = RATINGS.find(r => G.ratingScore >= r.min).k;
}
function totalExp(L) { return Object.values(L.exp.svc).reduce((a, b) => a + b, 0) + L.exp.roads + L.exp.loans + L.exp.pension + L.exp.subsidy + L.exp.policy + L.exp.penalty; }
function totalInc(L) { return Object.values(L.inc).reduce((a, b) => a + b, 0); }
function curRating() { return RATINGS.find(r => r.k === G.rating); }

function takeLoan(amount, months) {
  const rt = curRating(); if (!rt.max) return 'Nota de crédito D: nenhum banco empresta para a cidade';
  const debt = G.loans.reduce((a, l) => a + l.left, 0);
  if (debt + amount > rt.max) return 'Limite para a nota ' + rt.k + ': ' + money(rt.max - debt);
  const i = rt.rate / 100 / 12, pay = amount * i / (1 - Math.pow(1 + i, -months));
  G.loans.push({ amount, rate: rt.rate, months, left: amount, pay, monthsLeft: months });
  G.cash += amount; note(`Empréstimo de ${money(amount)} a ${rt.rate}% ao ano (nota ${rt.k}).`, 'info'); return '';
}
function payLoans() {
  for (const l of G.loans) {
    const i = l.rate / 100 / 12, interest = l.left * i, pay = Math.min(l.pay, l.left + interest);
    l.left = Math.max(0, l.left - (pay - interest)); l.monthsLeft--;
    G.cash -= pay; G.acc.exp.loans += pay;
  }
  G.loans = G.loans.filter(l => l.left > 1 && l.monthsLeft > 0);
}

function marketMonthly() {
  const mk = G.mk, m = G.monthCount;
  if (mk.recession > 0) { mk.recession--; if (!mk.recession) note('A recessão regional terminou. Exportações e turismo se recuperam.', 'good'); }
  else if (rand() < 0.025 && m > 6) { mk.recession = 6 + ri(7); note('Recessão nas cidades vizinhas: preços de exportação −25% e menos turistas pelos próximos meses. Quem diversificou a economia sofre menos.', 'bad'); }
  for (let r = 0; r < 9; r++) {
    mk.walk[r] = clamp(mk.walk[r] * (1 + (rand() - 0.5) * 0.08), 0.8, 1.25);
    const cyc = 1 + 0.25 * Math.sin(2 * Math.PI * m / mk.per[r] + mk.phase[r]);
    mk.price[r] = BASE_PRICE[r] * cyc * mk.walk[r] * (mk.recession ? 0.75 : 1) * (0.85 + 0.15 * G.cpi);
  }
  // inflação: falta de oferta no comércio + estímulo excessivo
  const short = mk.monthDays ? mk.monthShort / mk.monthDays : 1;
  const avgRT = G.tax.res.reduce((a, b) => a + b, 0) / 4;
  const stim = (avgRT < 5 ? 0.004 : 0) + (G.tax.ind.some(v => v < 0) || G.tax.com < 0 ? 0.003 : 0) + (G.acc.exp.subsidy > 5000 ? 0.002 : 0);
  G.cpi *= 1 + clamp(0.012 * (short - 1) + stim + 0.001, -0.008, 0.03);
  G.wageIdx += (G.cpi - G.wageIdx) * 0.3;
  G.cpiHist.push(G.cpi); if (G.cpiHist.length > 13) G.cpiHist.shift();
  mk.monthShort = 0; mk.monthDays = 0;
}
const inflation = () => G.cpiHist.length > 1 ? G.cpi / G.cpiHist[0] - 1 : 0;

function contractOffers() {
  if (!msUnlocked(FEATURES.contracts)) return;
  if (G.offers.length < 2 && rand() < 0.5) {
    const mw = pick([20, 40, 80, 150]), price = Math.round((7 + rand() * 6) * (G.mk.recession ? 0.75 : 1) * 10) / 10;
    G.offers.push({ mw, price, months: 12, id: G.monthCount * 10 + G.offers.length });
  }
}
function acceptOffer(id) { const k = G.offers.findIndex(o => o.id === id); if (k < 0) return; const o = G.offers.splice(k, 1)[0]; G.contracts.push({ mw: o.mw, price: o.price, monthsLeft: o.months }); note(`Contrato assinado: vender ${o.mw} MW por 12 meses a $${o.price}/MW por dia.`, 'info'); updateUtilities(); }

function pickMayor() {
  const c = G.cits.filter(c => c && c.a >= 30 && c.a < 70 && c.e >= 1);
  if (!c.length) { G.mayor = -1; return; }
  const m = pick(c); G.mayor = m.id; logC(m, 'Assumiu a prefeitura');
}

function politicsMonthly() {
  const S = R.stats, avgRT = G.tax.res.reduce((a, b) => a + b, 0) / 4;
  G.approval = clamp(S.happy * 0.8 + 12 - (avgRT - 9) * 2 - Math.max(0, S.unemp * 100 - 5) * 1.2 + (G.mayor >= 0 ? 3 : -5) + (G.socAppr || 0), 0, 100);
  if (G.strike) { G.strike.left--; if (G.strike.left <= 0) { note('A greve de ' + BUDGET_KEYS[G.strike.c].toLowerCase() + ' terminou.', 'good'); G.strike = null; } }
  else {
    const low = Object.keys(G.budget).filter(k => G.budget[k] < 80 && k !== 'roads');
    if (low.length && G.approval < 50 && rand() < 0.3) { const c = pick(low); G.strike = { c, left: 1 }; note(`Greve: servidores de ${BUDGET_KEYS[c].toLowerCase()} pararam por causa do orçamento cortado (${G.budget[c]}%). Eficiência do serviço −80% neste mês.`, 'bad'); }
  }
  if (G.monthCount % 24 === 0 && G.mayor >= 0) {
    const may = G.cits[G.mayor];
    if (G.approval < 40) {
      pickMayor(); const nm = G.cits[G.mayor];
      for (const k in G.budget) if (G.budget[k] < 100) G.budget[k] = 100;
      G.tax.res = G.tax.res.map(v => Math.min(v, 12)); G.tax.com = Math.min(G.tax.com, 12);
      note(`Eleição: ${may ? may.n : 'o prefeito'} perdeu (aprovação ${Math.round(G.approval)}%). ${nm ? nm.n : 'A oposição'} assumiu, restaurou os orçamentos a 100% e limitou impostos a 12%.`, 'bad');
    } else note(`Eleição: ${may ? may.n : 'o prefeito'} foi reeleito com ${Math.round(G.approval)}% de aprovação.`, 'good');
  }
}

function diagnose(prevAcc, curAcc, life) {
  const inc = totalInc(curAcc), exp = totalExp(curAcc), net = inc - exp;
  const parts = [];
  if (prevAcc) {
    const pairs = [];
    const add = (name, a, b, sign) => { if (Math.abs(b) > 200 || Math.abs(a) > 200) { const d = b - a; pairs.push({ name, d: d * sign, rel: a ? d / Math.abs(a) : 0, isExp: sign < 0 }); } };
    for (const k in curAcc.exp.svc) add('custo de ' + BUDGET_KEYS[k].toLowerCase(), prevAcc.exp.svc[k] || 0, curAcc.exp.svc[k], -1);
    add('imposto residencial', prevAcc.inc.res, curAcc.inc.res, 1); add('imposto comercial', prevAcc.inc.com, curAcc.inc.com, 1);
    add('imposto industrial', prevAcc.inc.ind, curAcc.inc.ind, 1); add('imposto de escritórios', prevAcc.inc.off, curAcc.inc.off, 1);
    add('juros e parcelas', prevAcc.exp.loans, curAcc.exp.loans, -1);
    pairs.sort((a, b) => a.d - b.d);
    for (const p of pairs.slice(0, 2)) if (p.d < -150) parts.push(`${p.isExp ? 'o ' + p.name + ' subiu' : 'o ' + p.name + ' caiu'} ${Math.abs(Math.round(p.rel * 100))}%`);
  }
  const ctx = [];
  if (inflation() > 0.04) ctx.push(`a inflação de ${pct(inflation())} em 12 meses encareceu os salários públicos`);
  if (G.mk.recession) ctx.push('a recessão externa derrubou os preços de exportação');
  if (R.stats.unemp > 0.12) ctx.push(`o desemprego está em ${pct(R.stats.unemp)}`);
  if (G.strike) ctx.push('há uma greve em andamento');
  if (net < 0) note(`Déficit de ${money(-net)} no mês${parts.length || ctx.length ? ': ' + [...parts, ...ctx].join('; ') : ''}.`, 'bad');
  if (life.drain >= 4) note(`Fuga de cérebros: ${life.drain} moradores formados emigraram por falta de empregos qualificados. Zoneie escritórios ou construa hospitais e universidades.`, 'bad');
}

function alertsDaily() {
  const iss = R.issues = {};
  const add = (k) => iss[k] = (iss[k] || 0) + 1;
  for (const b of G.blds) {
    if (!b || b.type !== 'Z') continue;
    if (b.ab) { add('abandoned'); continue; }
    if (!b.pw) add('power'); if (!b.wt) add('water'); if (!b.sw) add('sewage'); if (b.garb > 25) add('garbage'); if (b.dead > 0) add('dead'); if (b.fire) add('fire');
    if (b.co && b.co.k === 'C' && b.co.util < 0.45 && G.day - b.built > 5) add('customers');
    if (b.co && b.jobs && b.wk.length === 0 && G.day - b.built > 5) add('workers');
    if (b.hh && b.hh.some(h => G.hhs[h] && G.hhs[h].highRent)) add('rent');
  }
  if (R.power.cons > R.power.avail + 0.01 && G.day % 10 === 0) note(`Falta energia: consumo ${R.power.cons.toFixed(0)} MW contra ${R.power.avail.toFixed(0)} MW disponíveis.`, 'bad');
  if (R.water.cons > R.water.prod + 0.01 && G.day % 10 === 3) note('Falta água: construa mais bombas de água junto ao rio.', 'bad');
  if (R.water.q < 0.7 && G.day % 15 === 5) note('Água contaminada: há esgoto rio acima de uma bomba. A população está adoecendo.', 'bad');
  for (const b of G.blds) if (b && b.type === 'landfill' && b.used >= SV.landfill.store && !b.fullNoted) { b.fullNoted = true; note('Um aterro sanitário encheu e parou de receber lixo.', 'bad'); }
}

function checkMilestones() {
  while (G.ms < MILESTONES.length - 1 && R.stats.pop >= MILESTONES[G.ms + 1].pop) {
    G.ms++; const m = MILESTONES[G.ms]; G.cash += m.bonus || 0;
    const un = [...Object.values(SV).filter(s => s.ms === G.ms).map(s => s.n), ...Object.values(ZONES).filter(z => z.ms === G.ms).map(z => z.n), ...Object.values(ROADS).filter(z => z.ms === G.ms).map(z => z.n)];
    note(`Marco atingido: ${m.n}! Bônus de ${money(m.bonus || 0)}. Desbloqueado: ${un.join(', ') || 'novos recursos'}${m.plots ? '; até ' + m.plots + ' terrenos extras' : ''}.`, 'good');
    if (window.onMilestone) window.onMilestone();
  }
}

function tourismDaily() {
  let att = 0; for (const b of G.blds) if (b && SV[b.type] && SV[b.type].tour) att += SV[b.type].tour * (b.eff ?? 1);
  let lvSum = 0, n = 0; for (const b of G.blds) if (b && b.type === 'Z' && ZONES[b.z].kind === 'C') { lvSum += G.t.lv[idx(b.x, b.y)]; n++; }
  att += (n ? lvSum / n : 0) * 0.3 + R.stats.pop * 0.005;
  R.tourists = att * 3 * (G.mk.recession ? 0.5 : 1);
}
