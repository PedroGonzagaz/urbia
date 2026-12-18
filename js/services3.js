'use strict';
// ---------- Serviços 3: alta/baixa tensão, creche, especialidades, inteligência, administração ----------

// usinas têm transformador próprio: injetam energia tanto na alta quanto na baixa tensão
function isPlantTile(i) { const id = G.t.bld[i]; if (id < 0) return false; const b = G.blds[id], s = b && SV[b.type]; return !!(s && (s.mw || b.type === 'incin')); }
const TRAFO_COST = 900, TRAFO_UP = 6;
function placeTrafo(x, y) {
  if (!inb(x, y)) return 'Fora do mapa'; const i = idx(x, y);
  if (!owned(x, y)) return 'Terreno não comprado';
  if (G.t.line[i] !== 1) return 'Coloque sobre uma linha de alta tensão, encostada numa via ou prédio';
  if (G.cash < TRAFO_COST) return 'Dinheiro insuficiente';
  G.t.line[i] = 2; spend(TRAFO_COST); addXP(TRAFO_COST / 40, 'build'); markDirty(); return '';
}
const POWER_TOOLS = [
  { tool: { k: 'line', v: 1 }, n: 'Linha de alta tensão', cost: 15, d: 'Leva muita energia por terrenos vazios; só entra nas vias e prédios por uma subestação (ou saindo direto da usina)', ms: 0, col: '#c0392b' },
  { tool: { k: 'trafo' }, n: 'Subestação transformadora', cost: TRAFO_COST, d: 'Sobre a linha de alta tensão, encostada numa via: baixa a tensão para os bairros. Manutenção $6/dia', ms: 0, col: '#e67e22' },
  { tool: { k: 'line', v: 3 }, n: 'Linha de baixa tensão', cost: 6, d: 'Postes de bairro: ligam prédios afastados à rede local (vias também levam baixa tensão)', ms: 0, col: '#7f8c8d' },
];
// saves antigos: linhas encostadas em vias ou prédios ganham subestação para não perder energia
function migrateHV() {
  if (G.hvV) return; const t = G.t;
  for (let i = 0; i < N; i++) {
    if (t.line[i] !== 1) continue; const x = i % W, y = (i / W) | 0;
    for (const [dx, dy] of NB) { if (!inb(x + dx, y + dy)) continue; const k = idx(x + dx, y + dy); if ((t.road[k] || t.bld[k] >= 0) && !isPlantTile(k)) { t.line[i] = 2; break; } }
  }
  G.hvV = 1;
}
const trafoUpkeep = () => { let n = 0; for (let i = 0; i < N; i++) if (G.t.line[i] === 2) n++; return n * TRAFO_UP; };
function drawTrafo(x, y) {
  const p = P(x + 0.5, y + 0.5);
  ctx.fillStyle = '#8a8f96'; ctx.fillRect(p[0] - 7, p[1] - 9, 14, 9); ctx.fillStyle = '#e67e22'; ctx.fillRect(p[0] - 7, p[1] - 11, 14, 2);
  ctx.fillStyle = '#2c3e50'; for (const dx of [-4, 0, 4]) ctx.fillRect(p[0] + dx - 1, p[1] - 15, 2, 4);
}

// prédios únicos de efeito amplo
const countSv = t => { let n = 0; for (const b of G.blds) if (b && b.type === t && (b.eff ?? 1) > 0.3) n++; return n; };
function intelF() { return R.intelOn ? 0.85 : 1; }
function specF() { return 1 - Math.min(0.3, 0.1 * (R.specN || 0)); }
function adminF() { return R.adminOn ? 0.75 : 1; }

// creche: campo de cobertura limitado pelas vagas (crianças de 0 a 5 anos por perto)
function services3Fields(popIn) {
  if (!R.care || R.care.length !== N) R.care = new Float32Array(N); else R.care.fill(0);
  for (const b of G.blds) {
    if (!b || b.type !== 'daycare') continue; const s = SV.daycare, [cx, cy] = ctr(b), e = Math.min(1.3, b.eff ?? 1) * capM(b);
    addRadial(R.care, cx, cy, s.r, 1.6 * e * Math.min(1, s.kids * capM(b) / Math.max(1, popIn(cx, cy, s.r) * 0.08)));
  }
  R.intelOn = countSv('intel') > 0; R.specN = countSv('specclinic'); R.adminOn = countSv('adminctr') > 0;
}
// felicidade de famílias com crianças pequenas
function careHappy(hh, i) {
  let small = 0; for (const id of hh.m) { const c = G.cits[id]; if (c && c.a < 6) small++; }
  if (!small || !msUnlocked(SV.daycare.ms)) return 0;
  return R.care && R.care[i] > 0.3 ? 3 : -2;
}
