'use strict';
// ---------- Políticas ampliadas, áreas extrativistas especializadas e prédios assinatura ----------
Object.assign(POLICIES, {
  speedLimit: { n: 'Limite de velocidade reduzido', d: 'Acidentes −40% e ruído do trânsito −20%; carros 12% mais lentos', cost: 'Sem custo direto' },
  lowEmission: { n: 'Zona de baixa emissão', d: 'Poluição de indústria e trânsito −30%; comércio e indústria faturam 5% menos', cost: '$0,30 por empresa/dia' },
  dimLights: { n: 'Iluminação pública reduzida', d: 'Consumo de energia −6%; criminalidade +12%', cost: 'Economiza energia' },
  neighWatch: { n: 'Vigilância comunitária', d: 'Criminalidade −15%; felicidade +1', cost: '$0,40 por família/dia' },
  smallBiz: { n: 'Incentivo ao pequeno comércio', d: 'Demanda comercial +15%; imposto do comércio de baixa densidade −30%', cost: 'Receita menor' },
  cycling: { n: 'Incentivo à bicicleta', d: 'Mais gente vai a pé ou de bicicleta em trajetos curtos; saúde +', cost: '$0,15 por morador/dia' },
});
Object.assign(DPOL, {
  speedLimit: { n: 'Limite de velocidade reduzido', d: 'Só neste distrito: acidentes −40%, ruído −20%, carros mais lentos' },
  morePatrol: { n: 'Mais patrulhas', d: 'Só neste distrito: crime −15%' },
  lowEmission: { n: 'Zona de baixa emissão', d: 'Só neste distrito: poluição −30%, faturamento −5%; $0,30 por empresa/dia' },
  neighWatch: { n: 'Vigilância comunitária', d: 'Só neste distrito: crime −15%; $0,40 por família/dia' },
  dimLights: { n: 'Iluminação reduzida', d: 'Só neste distrito: energia −6%, crime +12%' },
});
const SV_CAT_N = { industryarea: 'Áreas extrativistas', signature: 'Prédios assinatura', unique: 'Prédios únicos', gov: 'Administração', monument: 'Monumentos' };
const polOn = (i, k) => !!(G.pol[k] || (i >= 0 && districtPol(i, k)));
function crimePolF(i) { return (polOn(i, 'neighWatch') ? 0.85 : 1) * (polOn(i, 'dimLights') ? 1.12 : 1) * (polOn(i, 'morePatrol') ? 0.85 : 1); }
const speedPolF = i => polOn(i, 'speedLimit') ? 0.88 : 1;
const accPolF = i => polOn(i, 'speedLimit') ? 0.6 : 1;
const noisePolF = i => (polOn(i, 'speedLimit') ? 0.8 : 1) * (polOn(i, 'lowEmission') ? 0.85 : 1);
const pollPolF = i => polOn(i, 'lowEmission') ? 0.7 : 1;
const revPolF = (i, k) => (k === 'C' || k === 'I' || k === 'X') && polOn(i, 'lowEmission') ? 0.95 : 1;
const powerPolF = b => polOn(idx(b.x, b.y), 'dimLights') ? 0.94 : 1;
function policyDaily() {
  const A = G.acc; let cost = 0;
  for (const b of G.blds) {
    if (!b || b.type !== 'Z') continue; const i = idx(b.x, b.y);
    if (b.co && polOn(i, 'lowEmission')) cost += 0.3;
    if (b.hh && b.hh.length && polOn(i, 'neighWatch')) cost += 0.4 * b.hh.length;
  }
  if (G.pol.cycling) cost += 0.15 * (R.stats ? R.stats.pop : 0);
  if (G.pol.noSmoking) cost += 0.05 * (R.stats ? R.stats.pop : 0);
  if (G.pol.morePatrol) for (const b of G.blds) if (b && SV[b.type] && SV[b.type].c === 'police') cost += SV[b.type].up * 0.25 / 30;
  cost *= adminF();
  if (cost) { A.exp.policy += cost; G.cash -= cost; }
}

// ---------- áreas extrativistas especializadas ----------
// prédio principal sobre um recurso natural; cada anexo (extensão) aumenta área e produção
const XAREA = { farmhq: { res: 1, r: 0 }, foresthq: { res: 2, r: 1 }, orehq: { res: 3, r: 2 }, oilhq: { res: 4, r: 3 } };
const xareaR = b => 5 + 2 * (b.ext || 0);
function xareaTiles(b) {
  const s = XAREA[b.type], [cx, cy] = ctr(b), r = xareaR(b); let n = 0;
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if (inb(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= r * r && G.t.res[idx(x, y)] === s.res && !G.t.road[idx(x, y)]) n++;
  return n;
}
function xareaDaily() {
  const td = G.mk.today, P = G.mk.price, A = G.acc; let inc = 0;
  for (const b of G.blds) {
    if (!b || !XAREA[b.type]) continue; const s = XAREA[b.type];
    const eff = Math.min(1.2, b.eff ?? 1) * (b.pw ? 1 : 0.3), tiles = xareaTiles(b);
    const q = tiles * 2.4 * (0.3 + 0.7 * eff) * (1 + 0.25 * (b.ext || 0)) * (devFx('lessg') ? 1.05 : 1);
    b.xq = q; b.xt = tiles;
    td.S[s.r] += q; const loc = q * (G.mk.prev.fs[s.r] || 0); td.exp[s.r] += q - loc; td.expV += (q - loc) * P[s.r] * 0.9;
    const v = q * P[s.r] * 0.85 * revPolF(idx(b.x, b.y), 'X'); inc += v; b.xv = v;
  }
  if (inc) { A.inc.other += inc; G.cash += inc; }
}
// extratores privados dentro da área produzem 30% mais
function xareaBoost(b) {
  if (!b.co || b.co.k !== 'X') return 1;
  for (const o of G.blds) if (o && XAREA[o.type] && XAREA[o.type].r === b.co.r) { const [cx, cy] = ctr(o), r = xareaR(o); if ((b.x - cx) ** 2 + (b.y - cy) ** 2 <= r * r) return 1.3; }
  return 1;
}

// ---------- prédios assinatura ----------
// um por tipo; liberados quando a cidade tem prédios suficientes daquela zona no nível exigido; bônus local forte
const SIG = {
  sigR1: { z: [1, 8], lvl: 4, need: 6, kind: 'R' }, sigR2: { z: [7, 2], lvl: 4, need: 5, kind: 'R' }, sigR3: { z: [10], lvl: 3, need: 5, kind: 'R' },
  sigC: { z: [3, 4, 9], lvl: 3, need: 6, kind: 'C' }, sigI: { z: [5], lvl: 3, need: 6, kind: 'I' }, sigO: { z: [6], lvl: 3, need: 5, kind: 'O' },
  sigR4: { z: [9], lvl: 4, need: 5, kind: 'R' }, sigC2: { z: [3, 4], lvl: 5, need: 5, kind: 'C' }, sigI2: { z: [5], lvl: 5, need: 5, kind: 'I' }, sigO2: { z: [11], lvl: 5, need: 4, kind: 'O' },
};
function sigProgress(type) {
  const g = SIG[type]; let n = 0;
  for (const b of G.blds) if (b && b.type === 'Z' && g.z.includes(b.z) && b.lv >= g.lvl && !b.ab) n++;
  return n;
}
function sigLock(type) { const g = SIG[type]; if (!g) return ''; const n = sigProgress(type); return n >= g.need ? '' : `Requer ${g.need} prédios de ${g.z.map(z => ZONES[z].n.toLowerCase()).join(' ou ')} no nível ${g.lvl}+ (tem ${n})`; }
// bônus local: empresas +12% de faturamento, moradias +4 de felicidade
function sigFields() {
  if (!R.sig || R.sig.length !== N) R.sig = new Float32Array(N); else R.sig.fill(0);
  for (const b of G.blds) if (b && SIG[b.type]) { const [cx, cy] = ctr(b); addRadial(R.sig, cx, cy, SV[b.type].r, 1); }
}
const sigF = i => R.sig && R.sig[i] > 0 ? 1 + 0.12 * Math.min(1, R.sig[i]) : 1;
const sigHappy = i => R.sig && R.sig[i] > 0 ? 4 * Math.min(1, R.sig[i]) : 0;

// ---------- desenho de prédios novos (assinatura, áreas extrativistas e transporte) ----------
function drawSpecial2(b, B, T, s, now, detail) {
  const col = s.col, dk = c => shade2(c, 0.78), dd = c => shade2(c, 0.62);
  const box = (S, h, c, h0) => isoBox(S, h, c, dk(c), dd(c), h0);
  const lbl = (txt, x, y, h, c) => { const p = P(x, y, h); ctx.fillStyle = c || '#fff'; ctx.font = '800 12px Rubik,sans-serif'; ctx.textAlign = 'center'; ctx.fillText(txt, p[0], p[1]); };
  if (T === 'sigR1') { // vila com casas em volta de uma praça
    quad(Q(B.u0, B.v0, B.h + 0.5), Q(B.u1, B.v0, B.h + 0.5), Q(B.u1, B.v1, B.h + 0.5), Q(B.u0, B.v1, B.h + 0.5), '#8fc46a');
    for (const [a, c] of [[0.05, 0.05], [0.4, 0.05], [0.72, 0.05], [0.05, 0.68], [0.72, 0.68]]) { const S = sub(B, a, a + 0.24, c, c + 0.26); const t = box(S, 12, '#f6e6d0'); gable(S, t, 9, '#c4553a'); }
    const p = P(b.x + 1.5, b.y + 1.5); ctx.fillStyle = '#4a90c8'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 12, 6, 0, 0, 6.3); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(p[0] - 1, p[1] - 10, 2, 8);
    return true;
  }
  if (T === 'sigR2') { // torre escalonada com mirante
    let t = box(sub(B, 0.1, 0.9, 0.1, 0.9), 40, '#b9d6f2'); t = box(sub(B, 0.2, 0.8, 0.2, 0.8), 34, '#cfe3f7', t); t = box(sub(B, 0.3, 0.7, 0.3, 0.7), 26, '#e6f1fb', t);
    if (detail) windows(sub(B, 0.1, 0.9, 0.1, 0.9), B.h + 4, 36, 0, 0, '#fff', true, b.id);
    const p = P(b.x + 1, b.y + 1, t + 10); ctx.fillStyle = '#ff6b4a'; ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, 6.3); ctx.fill();
    return true;
  }
  if (T === 'sigR3') { for (const a of [0.04, 0.36, 0.68]) { const S = sub(B, a, a + 0.28, 0.15, 0.85); box(S, 26, '#e9b872'); if (detail) windows(S, B.h + 4, 22, 0, 0, '#fff', true, b.id + a * 10); } return true; }
  if (T === 'sigC') { // galeria com cobertura de vidro
    const t = box(sub(B, 0.05, 0.95, 0.1, 0.9), 18, '#f28fb1');
    const S = sub(B, 0.15, 0.85, 0.3, 0.7); quad(Q(S.u0, S.v0, t), Q(S.u1, S.v0, t), Q(S.u1, (S.v0 + S.v1) / 2, t + 12), Q(S.u0, (S.v0 + S.v1) / 2, t + 12), 'rgba(170,220,255,0.85)', '#fff'); quad(Q(S.u0, (S.v0 + S.v1) / 2, t + 12), Q(S.u1, (S.v0 + S.v1) / 2, t + 12), Q(S.u1, S.v1, t), Q(S.u0, S.v1, t), 'rgba(140,200,240,0.85)', '#fff');
    return true;
  }
  if (T === 'sigI') { const t = box(sub(B, 0.05, 0.7, 0.1, 0.9), 22, '#c7a46a'); for (let k = 0; k < 3; k++) box(sub(B, 0.1 + k * 0.18, 0.22 + k * 0.18, 0.15, 0.3), 14, '#3bb273', t); box(sub(B, 0.75, 0.95, 0.3, 0.7), 34, '#e8e1d0'); return true; }
  if (T === 'sigR4') { const t = box(sub(B, 0.05, 0.95, 0.05, 0.95), 10, '#e8c27a'); box(sub(B, 0.12, 0.88, 0.12, 0.88), 34, '#9fd6c6', t); if (detail) windows(sub(B, 0.12, 0.88, 0.12, 0.88), B.h + t + 4, 28, 0, 0, '#fff', true, b.id); return true; }
  if (T === 'sigC2') { const t = box(sub(B, 0.05, 0.95, 0.08, 0.92), 18, '#e07a5f'); box(sub(B, 0.3, 0.7, 0.3, 0.7), 12, '#f2cc8f', t); return true; }
  if (T === 'sigI2') { const t = box(sub(B, 0.05, 0.6, 0.1, 0.9), 20, '#a8b5a2'); box(sub(B, 0.65, 0.95, 0.1, 0.45), 30, '#d8e2dc'); box(sub(B, 0.65, 0.95, 0.55, 0.9), 16, '#3bb273'); for (let k = 0; k < 4; k++) box(sub(B, 0.1 + k * 0.12, 0.18 + k * 0.12, 0.2, 0.3), 6, '#7fe0ff', t); return true; }
  if (T === 'sigO2') { const t = box(sub(B, 0.12, 0.88, 0.12, 0.88), 90, '#5c7fa3'); if (detail) windows(sub(B, 0.12, 0.88, 0.12, 0.88), B.h + 4, 84, 0, 0, '#dfe9f3', true, b.id); box(sub(B, 0.35, 0.65, 0.35, 0.65), 14, '#c9d6e3', t); return true; }
  if (T === 'sigO') { const t = box(sub(B, 0.15, 0.85, 0.15, 0.85), 70, '#8fb7d9'); if (detail) windows(sub(B, 0.15, 0.85, 0.15, 0.85), B.h + 4, 64, 0, 0, '#fff', true, b.id); const p = P(b.x + 1, b.y + 1, t + 2); ctx.strokeStyle = '#ccc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - 18); ctx.stroke(); return true; }
  if (XAREA[T]) {
    const t = box(sub(B, 0.05, 0.55, 0.1, 0.8), 16, col);
    if (T === 'farmhq') { for (const a of [0.62, 0.8]) { const S = sub(B, a, a + 0.14, 0.2, 0.45); box(S, 26, '#d8d0c0'); } }
    else if (T === 'foresthq') { for (let k = 0; k < 3; k++) box(sub(B, 0.6, 0.95, 0.15 + k * 0.25, 0.3 + k * 0.25), 5, '#8a5a2b'); }
    else if (T === 'orehq') { const S = sub(B, 0.62, 0.92, 0.2, 0.6); box(S, 30, '#6b6f75'); const p = P(b.x + b.w * 0.77, b.y + b.h * 0.4, B.h + 30); ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p[0], p[1] - 8, 7, 0, 6.3); ctx.stroke(); }
    else { const p = P(b.x + b.w * 0.8, b.y + b.h * 0.5), a = Math.sin(now / 500 + b.id) * 0.35; ctx.strokeStyle = '#222'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p[0] - 10, p[1]); ctx.lineTo(p[0], p[1] - 22); ctx.lineTo(p[0] + 10, p[1]); ctx.stroke(); ctx.save(); ctx.translate(p[0], p[1] - 22); ctx.rotate(a); ctx.fillStyle = '#e67e22'; ctx.fillRect(-14, -3, 28, 6); ctx.restore(); }
    return true;
  }
  if (T === 'hostel') { const S = sub(B, 0.1, 0.9, 0.1, 0.9); const t = box(S, 16, '#f3d2b3'); gable(S, t, 10, '#b5523b'); return true; }
  if (T === 'hotel') { const S = sub(B, 0.12, 0.88, 0.12, 0.88), t = box(S, 46, '#c38d9e'); if (detail) windows(S, B.h + 4, 40, 0, 0, '#fff', true, b.id); lbl('H', b.x + 1, b.y + 1, t + 4); return true; }
  if (T === 'resort') { const t = box(sub(B, 0.05, 0.6, 0.1, 0.9), 30, '#41b3a3'); box(sub(B, 0.1, 0.5, 0.2, 0.8), 14, '#e8f6f3', t); const p = P(b.x + b.w * 0.8, b.y + b.h * 0.5); ctx.fillStyle = '#5dade2'; ctx.beginPath(); ctx.ellipse(p[0], p[1], 14, 7, 0, 0, 6.3); ctx.fill(); return true; }
  if (T === 'tramstop') { const S = sub(B, 0.2, 0.8, 0.55, 0.8); box(S, 12, '#e0533f'); return true; }
  if (T === 'metrostation') { const t = box(sub(B, 0.2, 0.8, 0.2, 0.8), 12, '#3a7bd5'); lbl('M', b.x + 1, b.y + 1, t + 4); return true; }
  if (T === 'trainstation' || T === 'hub') { const t = box(sub(B, 0.05, 0.95, 0.15, 0.6), 18, col); quad(Q(B.u0, B.v0 + (B.v1 - B.v0) * 0.62, t - 4), Q(B.u1, B.v0 + (B.v1 - B.v0) * 0.62, t - 4), Q(B.u1, B.v1, t - 8), Q(B.u0, B.v1, t - 8), shade2(col, 1.2), dd(col)); return true; }
  if (T === 'airport') {
    quad(Q(B.u0, B.v0 + (B.v1 - B.v0) * 0.55, B.h + 0.5), Q(B.u1, B.v0 + (B.v1 - B.v0) * 0.55, B.h + 0.5), Q(B.u1, B.v0 + (B.v1 - B.v0) * 0.85, B.h + 0.5), Q(B.u0, B.v0 + (B.v1 - B.v0) * 0.85, B.h + 0.5), '#4a4f55');
    const t = box(sub(B, 0.08, 0.6, 0.08, 0.4), 16, '#cfd8dc'); box(sub(B, 0.7, 0.8, 0.1, 0.22), 40, '#eceff1');
    return true;
  }
  if (T === 'port' || T === 'cargoterm') {
    const t = box(sub(B, 0.05, 0.5, 0.1, 0.9), 10, col);
    const cc = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71']; for (let k = 0; k < 4; k++) box(sub(B, 0.55 + (k % 2) * 0.2, 0.72 + (k % 2) * 0.2, 0.15 + (k >> 1) * 0.35, 0.4 + (k >> 1) * 0.35), 6 + (k % 2) * 6, cc[k]);
    if (T === 'port') { const p = P(b.x + b.w * 0.3, b.y + b.h * 0.5, t); ctx.strokeStyle = '#e67e22'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], p[1] - 36); ctx.lineTo(p[0] + 30, p[1] - 30); ctx.stroke(); }
    return true;
  }
  if (T === 'taxidepot' || T === 'tramdepot') { const t = box(sub(B, 0.05, 0.95, 0.1, 0.7), 14, col); for (let k = 0; k < 3; k++) box(sub(B, 0.1 + k * 0.3, 0.3 + k * 0.3, 0.75, 0.92), 5, T === 'taxidepot' ? '#f1c40f' : '#e0533f'); return true; }
  return false;
}
