'use strict';
// ---------- Vias e trânsito ampliados ----------
// rdir: sentido da mão única (1 L, 2 O, 3 S, 4 N = índice de NB + 1)
// rflag: 1 arborizada, 2 barreira acústica, 4 faixa de ônibus, 8 túnel
// xing: controle do cruzamento: 1 semáforo, 2 pare, 3 rotatória, 4 proibir conversão à esquerda, 5 viaduto
// acc: acidente em andamento (horas de simulação restantes)
const RFLAG = {
  1: { n: 'Arborizar via', d: 'Árvores no canteiro: ruído −30%, valoriza a vizinhança', cost: 40 },
  2: { n: 'Barreira acústica', d: 'Muro antirruído: ruído −60% (avenidas e rodovias)', cost: 70, min: 2 },
  4: { n: 'Faixa exclusiva de ônibus', d: 'Ônibus andam livres do congestionamento; carros perdem 20% da capacidade', cost: 30, min: 2 },
  8: { n: 'Enterrar via (túnel)', d: 'A via passa por baixo da terra: sem ruído, custo 4× da via', cost: 0 },
};
const XING = {
  0: { n: 'Cruzamento automático', d: 'Sem controle especial', cost: 0, delay: 0.15, cap: 1 },
  1: { n: 'Semáforo', d: 'Espera um pouco mais, mas escoa 25% mais carros', cost: 200, delay: 0.5, cap: 1.25 },
  2: { n: 'Placa de pare', d: 'Barato e rápido com pouco trânsito; congestiona com muito', cost: 50, delay: 0.35, cap: 0.85 },
  3: { n: 'Rotatória', d: 'Fluxo contínuo: +40% de capacidade e menos acidentes', cost: 1500, delay: 0.2, cap: 1.4 },
  4: { n: 'Proibir conversão à esquerda', d: 'Menos conflito no cruzamento (+15%), mas rotas ficam mais longas', cost: 20, delay: 0.1, cap: 1.15 },
  5: { n: 'Viaduto (cruzamento em desnível)', d: 'Uma via passa por cima da outra: sem espera, capacidade dobrada, sem conversões', cost: 6000, delay: 0, cap: 2 },
};
const isXing = i => { const x = i % W, y = (i / W) | 0; let n = 0; for (const [dx, dy] of NB) if (inb(x + dx, y + dy) && G.t.road[idx(x + dx, y + dy)]) n++; return n >= 3; };
// pode ir de i para j (passo dx,dy)? mão única: proíbe andar contra o sentido
function roadPass(i, j, dx, dy) {
  const t = G.t;
  if (t.rdir[j]) { const [ex, ey] = NB[t.rdir[j] - 1]; if (dx === -ex && dy === -ey) return false; }
  if (t.rdir[i]) { const [ex, ey] = NB[t.rdir[i] - 1]; if (dx === -ex && dy === -ey) return false; }
  if (t.xing[i] === 5 && PP[i] >= 0) { const ax = (i % W) - (PP[i] % W), ay = ((i / W) | 0) - ((PP[i] / W) | 0); if (ax !== dx || ay !== dy) return false; }   // viaduto: sem conversões
  return true;
}
// custo extra ao atravessar: espera no cruzamento, conversão proibida, rua de pedestres
function roadExtra(i, j, dx, dy) {
  const t = G.t; let c = 0;
  if (t.road[j] === 6) c += 5;   // carros evitam ruas de pedestres (só serviços cortam por ela)
  if (isXing(j)) c += XING[t.xing[j]].delay;
  if (t.xing[i] === 4 && PP[i] >= 0) { const ax = (i % W) - (PP[i] % W), ay = ((i / W) | 0) - ((PP[i] / W) | 0); if (ax * dy - ay * dx < 0) c += 6; }
  return c;
}
const xingCapF = i => (G.t.xing[i] ? XING[G.t.xing[i]].cap : 1) * ((G.t.rflag[i] & 4) ? 0.8 : 1);
const accF = i => G.t.acc[i] ? 0.3 : 1;
const roadNoiseF = i => { const f = G.t.rflag[i]; return f & 8 ? 0 : (f & 2 ? 0.4 : 1) * (f & 1 ? 0.7 : 1); };

function canFlag(x, y, f) {
  if (!inb(x, y) || !owned(x, y)) return 'Terreno não comprado';
  const i = idx(x, y), r = G.t.road[i]; if (!r) return 'Precisa ser uma via';
  if (G.t.rflag[i] & f) return 'Já tem';
  const F = RFLAG[f]; if (F.min && r < F.min && r !== 4) return 'Só em avenidas e rodovias';
  if (f === 4 && (r === 1 || r === 5 || r === 6)) return 'Só em avenidas e rodovias';
  if (f === 8 && G.t.ter[i]) return 'Sobre a água use ponte';
  return '';
}
const flagCost = (i, f) => f === 8 ? ROADS[G.t.road[i]].cost * 4 : RFLAG[f].cost;
function placeFlag(x, y, f) {
  if (canFlag(x, y, f)) return false; const i = idx(x, y), c = flagCost(i, f); if (G.cash < c) return false;
  G.t.rflag[i] |= f; if (f === 1) G.t.tree[i] = 0; spend(c); addXP(c / 20, 'build'); markDirty(); return true;
}
function setXing(x, y, v) {
  if (!inb(x, y)) return 'Fora do mapa'; const i = idx(x, y);
  if (!G.t.road[i] || !isXing(i)) return 'Clique num cruzamento (3 ou 4 vias se encontrando)';
  if (!owned(x, y)) return 'Terreno não comprado';
  if (G.t.xing[i] === v) return 'Já está assim';
  const c = XING[v].cost; if (G.cash < c) return 'Dinheiro insuficiente';
  G.t.xing[i] = v; spend(c); addXP(c / 20, 'build'); markDirty(); return '';
}
// mão única: sentido segue o arrasto
function setOneWay(path) {
  for (let k = 0; k < path.length; k++) {
    const [x, y] = path[k], i = idx(x, y); if (G.t.road[i] !== 5) continue;
    const [nx, ny] = path[Math.min(path.length - 1, k + 1)], [px, py] = path[Math.max(0, k - 1)];
    const dx = Math.sign(nx - px), dy = Math.sign(ny - py); const d = NB.findIndex(([a, b]) => a === dx && b === dy);
    if (d >= 0) G.t.rdir[i] = d + 1;
  }
}

// acidentes: mais prováveis em cruzamentos cheios; bloqueiam parte da via até a polícia liberar
function accidentsHourly() {
  const t = G.t;
  for (let i = 0; i < N; i++) if (t.acc[i]) { t.acc[i]--; if (!t.acc[i]) R.netDirty = true; }
  if (!R.loadPrev) return;
  for (let k = 0; k < 30; k++) {
    const i = ri(N); if (!t.road[i] || t.acc[i] || t.road[i] === 6 || (t.rflag[i] & 8)) continue;
    const cg = congestion(i); if (cg < 0.35) continue;
    const x = isXing(i), xf = x ? ({ 0: 1, 1: 0.55, 2: 0.8, 3: 0.4, 4: 0.7, 5: 0.25 })[t.xing[i]] : 0.35;
    if (rand() < 0.0009 * cg * xf * (2 - t.cond[i]) * 30 * accPolF(i)) {
      t.acc[i] = 10; R.accN = (R.accN || 0) + 1;
      const st = nearestSvc(['police', 'policehq'], { acc: i, x: i % W, y: (i / W) | 0 }, s => fleetBusy(s) < fleetOf(s));
      if (st) { const a = svcAgent('police', st, { id: -1, acc: i, x: i % W, y: (i / W) | 0, w: 1, h: 1 }, { urgent: true, accTile: i, why: 'Atendendo acidente de trânsito e liberando a via' }); if (a) a.to = st.id; }
      if (rand() < 0.25) socNews(`Acidente de trânsito em ${bairro(i)} bloqueia uma faixa; motoristas enfrentam lentidão.`, 'info');
    }
  }
}

// desenho: flags, cruzamentos e acidentes sobre a via
function drawRoadExtras(i, x, y, br) {
  const t = G.t, f = t.rflag[i], xg = t.xing[i];
  if (f & 4) { const r = t.road[i]; ctx.fillStyle = 'rgba(200,60,50,0.55)'; for (const yy of [0.18, 0.82]) { const a = P(x + 0.12, y + yy, br), b = P(x + 0.88, y + yy, br); ctx.beginPath(); ctx.arc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.2, 0, 6.3); ctx.fill(); } }
  if (f & 1) for (const [u, v] of [[0.08, 0.08], [0.92, 0.92]]) { const p = P(x + u, y + v, br); ctx.fillStyle = "#5c4630"; ctx.fillRect(p[0] - 0.8, p[1] - 6, 1.6, 6); ctx.fillStyle = "#3f8a3a"; ctx.beginPath(); ctx.arc(p[0], p[1] - 8, 4, 0, 6.3); ctx.fill(); }
  if (f & 2) { ctx.strokeStyle = '#8f9aa3'; ctx.lineWidth = 3; ctx.beginPath(); const a = P(x, y + 0.02, br + 7), b = P(x + 1, y + 0.02, br + 7); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
  if (t.rdir[i]) { const [dx, dy] = NB[t.rdir[i] - 1], a = P(x + 0.5 - dx * 0.25, y + 0.5 - dy * 0.25, br), b = P(x + 0.5 + dx * 0.25, y + 0.5 + dy * 0.25, br); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); const ang = Math.atan2(b[1] - a[1], b[0] - a[0]); ctx.lineTo(b[0] - 5 * Math.cos(ang - 0.5), b[1] - 5 * Math.sin(ang - 0.5)); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - 5 * Math.cos(ang + 0.5), b[1] - 5 * Math.sin(ang + 0.5)); ctx.stroke(); }
  if (xg === 1) { const p = P(x + 0.12, y + 0.12, br), c = (frameT / 3000 | 0) % 2; ctx.fillStyle = '#333'; ctx.fillRect(p[0] - 1, p[1] - 12, 2, 12); ctx.fillStyle = c ? '#2ecc71' : '#e74c3c'; ctx.beginPath(); ctx.arc(p[0], p[1] - 13, 2.2, 0, 6.3); ctx.fill(); }
  else if (xg === 2) { const p = P(x + 0.12, y + 0.12, br); ctx.fillStyle = '#ccc'; ctx.fillRect(p[0] - 0.7, p[1] - 9, 1.4, 9); ctx.fillStyle = '#d0021b'; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8; ctx.lineTo(p[0] + Math.cos(a) * 3, p[1] - 11 + Math.sin(a) * 3); } ctx.fill(); }
  else if (xg === 3) { const c = P(x + 0.5, y + 0.5, br); ctx.fillStyle = '#5a9a4a'; ctx.strokeStyle = '#e8e2d0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(c[0], c[1], 9, 4.5, 0, 0, 6.3); ctx.fill(); ctx.stroke(); }
  else if (xg === 4) { const p = P(x + 0.88, y + 0.12, br); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#d0021b'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(p[0], p[1] - 10, 3.5, 0, 6.3); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(p[0] - 2.5, p[1] - 12.5); ctx.lineTo(p[0] + 2.5, p[1] - 7.5); ctx.stroke(); }
  else if (xg === 5) { const h = br + 9; for (const [u, v] of [[0.2, 0.5], [0.8, 0.5]]) { const g = P(x + u, y + v, br), s = P(x + u, y + v, h); ctx.fillStyle = '#8a8a86'; ctx.fillRect(g[0] - 2, s[1], 4, g[1] - s[1]); } wrect(x, y + 0.2, x + 1, y + 0.8, '#55595f', h); ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.setLineDash([4, 4]); ctx.beginPath(); const a = P(x, y + 0.5, h), b = P(x + 1, y + 0.5, h); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]); }
  if (t.acc[i]) { const c = P(x + 0.5, y + 0.5, br); ctx.fillStyle = '#c0392b'; ctx.fillRect(c[0] - 6, c[1] - 5, 7, 4); ctx.fillStyle = '#2f5fd0'; ctx.fillRect(c[0] - 1, c[1] - 3, 7, 4); ctx.fillStyle = '#ff8c00'; ctx.beginPath(); ctx.moveTo(c[0] + 9, c[1] + 2); ctx.lineTo(c[0] + 11, c[1] - 4); ctx.lineTo(c[0] + 13, c[1] + 2); ctx.fill(); }
}
