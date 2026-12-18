'use strict';
// ---------- Laço principal da simulação ----------
let SPEED = 1, LASTSPEED = 1;
const SPEEDMUL = [0, 1, 2.5, 6];
const SAVE_KEY = 'urbia-save-v1';

function setSpeed(s) { if (s) LASTSPEED = s; SPEED = s; }

function onHour(h) {
  // tick escalonado: cada família e empresa é processada uma vez por dia, na sua hora
  for (const hh of G.hhs) if (hh && hh.id % 24 === h) hhDay(hh);
  for (const b of G.blds) if (b && b.co && b.id % 24 === h) coDay(b);
  if (h >= 5 && h <= 21) sampleTrips(18, 4);
  if (h >= 9 && h <= 21) sampleLeisure(10);
  sicknessHourly(); crimeHourly(); dispatchHourly(); socialHourly(h);
  if (h === 0) onDay();
  if (h === 1) { if (R.netDirty) computeNetworks(); computeDOut(); computeFields(); updateUtilities(); }
  if (h === 3) { growth(); const S = R.stats; if ((G.immig ?? G.demand.R) > 0.02) immigrate(Math.ceil(G.immig * (4 + S.pop * 0.02))); }
  if (h === 4) matchJobs();
  if (h === 6) fireDaily();
  if (h === 13) updateUtilities();
}
function onDay() {
  G.day++;
  endOfDayMarket(); trafficDaily(); computeStats(); computeDemand(); checkMilestones();
  buildingsDaily(); garbageDaily(); deathDaily(); cityDailyCosts(); contractsDaily(); tourismDaily(); alertsDaily();
  R.mExp = (R.mExp || 0) + (G.mk.prev.expV || 0); R.mImp = (R.mImp || 0) + (G.mk.prev.impV || 0);
  if (G.day % MONTH_DAYS === 0) onMonth();
}
function onMonth() {
  const life = citizensMonthly();
  payLoans();
  for (const c of G.contracts) { c.monthsLeft--; if (!c.monthsLeft) note(`Contrato de ${c.mw} MW encerrado.`, 'info'); }
  G.contracts = G.contracts.filter(c => c.monthsLeft > 0);
  marketMonthly(); contractOffers(); politicsMonthly(); socialMonthly();
  G.districts.forEach(d => { if (d.pol.incentive && d.pol.incentive === G.monthCount + 1) note(`A isenção fiscal de ${d.name} termina no mês que vem.`, 'info'); });
  const prev = G.lastAcc; G.lastAcc = G.acc;
  rating(); diagnose(prev, G.lastAcc, life);
  if (G.leftCity && R.leftWhy) { /* contabilizado */ }
  const h = G.hist, S = R.stats, push = (k, v) => { h[k].push(v); if (h[k].length > 120) h[k].shift(); };
  push('pop', S.pop); push('cash', G.cash); push('net', totalInc(G.lastAcc) - totalExp(G.lastAcc)); push('unemp', S.unemp || 0); push('happy', S.happy || 0);
  push('cpi', G.cpi); push('exp', R.mExp || 0); push('imp', R.mImp || 0); push('traffic', R.flow); push('births', life.births); push('deaths', life.deaths); push('tour', R.tourists || 0);
  R.mExp = 0; R.mImp = 0;
  G.acc = newAcc(); G.monthCount++;
  if (G.cash < -20000 && G.monthCount % 3 === 0) note('A cidade está muito endividada. Aumente impostos, corte orçamentos ou faça um empréstimo.', 'bad');
  saveGame();
}

function advance(mins) {
  G.min += mins;
  while (G.min >= 60) { G.min -= 60; G.hour = (G.hour + 1) % 24; onHour(G.hour); }
}

let last = performance.now(), uiT = 0, inspT = 0;
function frame(now) {
  const dt = Math.min(250, now - last); last = now;
  try {
    if (SPEED > 0 && !EDIT.on) advance(dt * SPEEDMUL[SPEED] * 1440 / DAY_MS);
    if (R.netDirty) computeNetworks();
    if (!EDIT.on) updateAgents(dt, SPEEDMUL[SPEED]); updateCamera(dt);
    render(now);
    if (now - uiT > 250) { uiT = now; updateTop(); if (VIEW) renderLegend(); }
    if (now - inspT > 700) { inspT = now; if ((R.sel || R.selAgent || R.routeSel >= 0) && !$("insp").matches(":hover")) renderInsp(); if (!$("panel").matches(":hover")) renderPanel(false); }
  } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}

// ---------- Salvar e carregar ----------
const r2 = v => Math.round(v * 100) / 100;
function serialize() {
  const t = {};
  for (const k in TILE_KEYS) { const a = G.t[k]; t[k] = TILE_KEYS[k] === Float32Array ? Array.from(a, r2) : Array.from(a); }
  const cits = G.cits.map(c => c ? Object.assign({}, c, { log: c.log.slice(0, 4) }) : null);
  return JSON.stringify(Object.assign({}, G, { t, cits }));
}
function deserialize(s) {
  const o = JSON.parse(s); if (!o || o.v !== 1 || !o.t) throw new Error('save inválido');
  setMapSize(o.W || 64);
  if (!o.t.flow) o.t.flow = o.t.ter.map(v => v ? 3 : 0);
  for (const k in TILE_KEYS) o.t[k] = TILE_KEYS[k].from(o.t[k]);
  G = o; rand = mkRng((G.seed + G.day * 7919) | 0);
  R.dWater = null; initRuntime(); buildTerrainColors(); computeNetworks(); computeFields(); computeStats(); computeDOut(); trafficDaily(); updateUtilities();
  $('cityName').value = G.name; R.sel = null; R.routeSel = -1;
}
function saveGame() { try { localStorage.setItem(SAVE_KEY, serialize()); return true; } catch (e) { return false; } }
function loadGame() { try { const s = localStorage.getItem(SAVE_KEY); if (!s) return false; deserialize(s); return true; } catch (e) { console.error(e); return false; } }
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }


// teste sem interface: simula n dias
window.simDays = n => { for (let d = 0; d < n * 24; d++) { G.hour = (G.hour + 1) % 24; onHour(G.hour); if (R.netDirty) computeNetworks(); } return R.stats; };

function boot(data) {
  initRuntime_dummy();
  let loaded = false;
  if (data && data.save) { try { deserialize(data.save); loaded = true; } catch (e) { } }
  if (!loaded) { newGame(((Math.random() * 1e6) | 0)); }
  initRender();
  if (!loaded) startNew(G.seed);
  buildTools(); bindInput(); bindPanel(); bindNewGame(); bindEditor(); pickCat(CATS[0]);
  document.querySelector('.speed').onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.s); };
  if (!loaded) showNewGame();
  window.claude?.hot?.snapshot?.(() => ({ save: serialize() }));
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
}
function initRuntime_dummy() { /* garante R mínimo antes do primeiro newGame */ R.stats = R.stats || { pop: 0 }; }

window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
