'use strict';
// ---------- Serviços ampliados: extensões, internet, correios, manutenção de vias, presídio, baterias ----------

// extensões: cada uma aumenta capacidade/eficiência em 25% e a manutenção em 35%
const EXT_MAX = 3;
const EXT_N = { power: 'Módulo gerador', water: 'Bomba extra', garbage: 'Pátio de triagem', health: 'Ala de atendimento', police: 'Garagem de viaturas', fire: 'Garagem de viaturas', edu: 'Ala de salas de aula', parks: 'Playground', transport: 'Pátio de garagem', telecom: 'Antena extra', post: 'Doca de carga', roads: 'Garagem de caminhões', unique: 'Anexo', gov: 'Anexo' };
const capM = b => 1 + 0.25 * (b.ext || 0);
const extCost = b => Math.round(SV[b.type].cost * 0.4 * (1 + 0.25 * (b.ext || 0)));
function canExtend(b) {
  const s = b && SV[b.type]; if (!s || s.c === 'monument' || b.type === 'busstop' || b.type === 'park') return 'Este prédio não aceita extensões';
  if ((b.ext || 0) >= EXT_MAX) return 'Já tem o máximo de extensões';
  if (G.cash < extCost(b)) return 'Dinheiro insuficiente';
  return '';
}
function addExtension(b) {
  const e = canExtend(b); if (e) return e;
  const c = extCost(b); spend(c); addXP(c / 40, 'build'); b.ext = (b.ext || 0) + 1; markDirty();
  note(`${EXT_N[SV[b.type].c] || 'Extensão'} adicionada a ${bName(b)}: capacidade +25%.`, 'good'); return '';
}

// presídio: presos levados pelas delegacias; reduz o crime em toda a cidade
function prisonCap() { let c = 0; for (const b of G.blds) if (b && SV[b.type] && SV[b.type].cells) c += SV[b.type].cells * capM(b) * Math.min(1, b.eff ?? 1); return c; }
function prisonTransfer(station) {
  if (!station || (G.prisoners || 0) >= prisonCap()) return;
  let pr = null, bd = 1e9; for (const b of G.blds) if (b && b.type === 'prison' && b.acc >= 0 && R.comp[b.acc] === R.comp[station.acc]) { const d = Math.abs(b.x - station.x) + Math.abs(b.y - station.y); if (d < bd) { bd = d; pr = b; } }
  if (pr) svcAgent('prisonvan', station, pr, { why: `Levando um preso para ${bName(pr)}` });
}
function prisonFactor() { const pop = R.stats.pop || 0, cap = prisonCap(); return cap ? 1 - 0.25 * Math.min(1, cap / Math.max(50, pop * 0.02)) : 1; }

// vans dos correios e caminhões de manutenção (cada viagem tem destino real)
function services2Hourly() {
  const h = G.hour;
  if (h >= 8 && h <= 17) for (const f of G.blds) {
    if (!f || !SV[f.type] || !SV[f.type].mail || f.acc < 0 || !f.pw || rand() > 0.3) continue;
    let best = null, bd = 0; const r = SV[f.type].r * devRad('post');
    for (let k = 0; k < 12; k++) { const b = G.blds[ri(G.blds.length)]; if (!b || b.type !== 'Z' || b.acc < 0 || R.comp[b.acc] !== R.comp[f.acc]) continue; const d = Math.hypot(b.x - f.x, b.y - f.y); const age = G.day - (b.mail || 0); if (d <= r && age > bd) { bd = age; best = b; } }
    if (best) svcAgent('post', f, best, { b: best.id, why: `Entregando correspondência em ${bName(best)}` });
  }
  if (h >= 7 && h <= 18) for (const f of G.blds) {
    if (!f || f.type !== 'roaddepot' || f.acc < 0 || !f.pw || rand() > 0.35) continue;
    let worst = -1, wc = 0.7; const r = SV.roaddepot.r;
    for (let k = 0; k < 40; k++) { const x = f.x + ri(r * 2 + 1) - r, y = f.y + ri(r * 2 + 1) - r; if (!inb(x, y)) continue; const i = idx(x, y); if (G.t.road[i] && G.t.road[i] !== 4 && G.t.cond[i] < wc && R.comp[i] === R.comp[f.acc]) { wc = G.t.cond[i]; worst = i; } }
    if (worst >= 0) { const tgt = { id: -1, acc: worst, x: worst % W, y: (worst / W) | 0, w: 1, h: 1 }; const a = svcAgent('roadfix', f, tgt, { why: `Consertando o asfalto (${pct(wc)} de conservação)` }); if (a) a.to = f.id; }
  }
}
function services2Monthly() { if (G.prisoners) G.prisoners = Math.max(0, Math.floor(G.prisoners * 0.85)); }

// campos de cobertura: internet (sinal cai com distância e com o uso), correios e manutenção de vias
function services2Fields(popIn) {
  for (const k of ['net', 'post', 'rdep']) { if (!R[k] || R[k].length !== N) R[k] = new Float32Array(N); else R[k].fill(0); }
  for (const b of G.blds) {
    const s = b && SV[b.type]; if (!s) continue; const [cx, cy] = ctr(b), e = Math.min(1.3, b.eff ?? 1) * capM(b);
    const r = Math.round((s.r || 0) * devRad(s.c));
    if (s.net) addRadial(R.net, cx, cy, r, 1.6 * e * Math.min(1, s.net * capM(b) / Math.max(1, popIn(cx, cy, r))));
    if (s.mail) addRadial(R.post, cx, cy, r, 1.6 * e * Math.min(1, s.mail * capM(b) / Math.max(1, popIn(cx, cy, r))));
    if (b.type === 'roaddepot') addRadial(R.rdep, cx, cy, r, 1.6 * e);
  }
  const on = msUnlocked(SV.antenna.ms);
  for (const b of G.blds) if (b && b.type === 'Z') { const i = idx(b.x, b.y); b.net = on ? (netV(i) > 0.2 ? 1 : 0) : undefined; }
}
// efeito da internet e dos correios na felicidade e nos negócios
const netV = i => Math.max(R.net ? R.net[i] : 0, devFx('satlink') ? 0.3 : 0);
const netF = i => !msUnlocked(SV.antenna.ms) ? 1 : 0.75 + 0.25 * Math.min(1, netV(i) / 0.6);
const postF = i => 1 + 0.03 * Math.min(1, (R.post ? R.post[i] : 0) / 0.5);
function hhServiceHappy(i) {
  let h = 0;
  if (msUnlocked(SV.antenna.ms)) h += netV(i) > 0.2 ? 1 : -3;
  if (R.post && R.post[i] > 0.3) h += 1;
  return h;
}

// baterias: guardam sobra e devolvem na falta
function batteryBalance(P) {
  let cap = 0; for (const b of G.blds) if (b && SV[b.type] && SV[b.type].batt && b.pw !== undefined) cap += SV[b.type].batt * capM(b) * Math.min(1, b.eff ?? 1);
  R.battCap = cap; if (!cap) { G.battE = 0; return 0; }
  G.battE = Math.min(G.battE || 0, cap * 6);
  const net = P.avail - P.cons;
  if (net < 0) { const give = Math.min(-net, cap, G.battE); G.battE -= give; return give; }
  G.battE = Math.min(cap * 6, G.battE + Math.min(net, cap)); return 0;
}
// hidrelétrica: rende conforme o fluxo do rio ao lado
function hydroFactor(b) { let f = 0; perimeter(b.x, b.y, b.w, b.h, (x, y) => { if (inb(x, y)) { const i = idx(x, y); if (G.t.ter[i] && G.t.flow[i]) f = 1; else if (G.t.ter[i]) f = Math.max(f, 0.15); } }); return f; }
