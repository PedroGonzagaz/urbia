'use strict';
// ---------- Progressão: XP, marcos e árvore de desenvolvimento ----------
// XP vem de três fontes: construir (custo da obra), crescer (novos moradores e prédios que sobem de nível) e felicidade (por dia).
function addXP(v, src) {
  if (!G || !(v > 0) || EDIT.on) return;
  G.xp = (G.xp || 0) + v; const X = G.xpSrc || (G.xpSrc = { build: 0, grow: 0, happy: 0 }); X[src] = (X[src] || 0) + v;
}
// XP passivo: crescimento (novos moradores acima do recorde) diário; felicidade por mês (xpMonthly)
function xpDaily() {
  const S = R.stats, pop = S.pop || 0;
  if (pop > (G.popMax || 0)) { addXP((pop - (G.popMax || 0)) * 5, 'grow'); G.popMax = pop; }
}
function xpMonthly() {
  const S = R.stats, pop = S.pop || 0, hap = S.happy || 0;
  if (pop > 0 && hap > 40) addXP((hap - 40) / 60 * pop * 0.5, 'happy');
}
// XP ativo por construção: vias por quadra, serviços pelo porte, prédios únicos com bônus, níveis alcançados
const xpRoad = type => ROADS[type].cost / 10;
const xpService = s => s.cost / 40 + (s.unique ? 300 : 0) + (s.c === 'monument' ? 1500 : 0);
function checkMilestones() {
  while (G.ms < MILESTONES.length - 1 && (G.xp || 0) >= MILESTONES[G.ms + 1].xp) {
    G.ms++; const m = MILESTONES[G.ms]; G.cash += m.bonus || 0; G.acc.inc.bonus = (G.acc.inc.bonus || 0) + (m.bonus || 0); G.devPts = (G.devPts || 0) + (m.pts || 0);
    const un = [...Object.values(SV).filter(s => s.ms === G.ms).map(s => s.n), ...Object.values(ZONES).filter(z => z.ms === G.ms).map(z => z.n), ...Object.values(ROADS).filter(z => z.ms === G.ms).map(z => z.n)];
    const feat = Object.entries(FEATURES).filter(([k, v]) => v === G.ms).map(([k]) => ({ districts: 'distritos', loans: 'empréstimos', policies: 'políticas', contracts: 'contratos de energia', ppp: 'parcerias público-privadas' })[k]);
    note(`Marco ${G.ms} atingido: ${m.n}! Bônus de ${money(m.bonus || 0)} e ${m.pts} ponto(s) de desenvolvimento. ${[...un, ...feat].length ? 'Desbloqueado: ' + [...un, ...feat].join(', ') + '. ' : ''}${m.plots > MILESTONES[G.ms - 1].plots ? 'Pode comprar até ' + m.plots + ' terrenos extras.' : ''}`, 'good');
    if (window.onMilestone) window.onMilestone();
  }
}
function xpProgress() {
  const a = MILESTONES[G.ms], b = MILESTONES[G.ms + 1];
  return b ? clamp(((G.xp || 0) - a.xp) / (b.xp - a.xp), 0, 1) : 1;
}

// árvore de desenvolvimento
const devLvl = c => (G.dev && G.dev[c]) || 0;
function devSum(c, key) { const T = DEVTREE[c]; if (!T) return 0; let s = 0; for (let k = 0; k < devLvl(c); k++) s += T.nodes[k][2][key] || 0; return s; }
function devFx(name) { if (!G.dev) return false; for (const c in G.dev) { const T = DEVTREE[c]; for (let k = 0; k < G.dev[c]; k++) if (T.nodes[k][2].fx === name) return true; } return false; }
const DEV_CAT = { power: 'power', water: 'water', garbage: 'garbage', health: 'health', police: 'police', fire: 'fire', edu: 'edu', parks: 'parks', transport: 'transport', telecom: 'telecom', roads: 'roads' };
const devEff = c => 1 + devSum(DEV_CAT[c], 'ef') + devSum(DEV_CAT[c], 'out');
const devUp = c => 1 + devSum(DEV_CAT[c], 'up');
const devRad = c => 1 + devSum(DEV_CAT[c], 'rad');
function buyDev(c) {
  const l = devLvl(c), cost = DEV_COST[l];
  if (l >= 4) return 'Ramo completo';
  if ((G.devPts || 0) < cost) return 'Pontos insuficientes';
  G.devPts -= cost; G.dev = G.dev || {}; G.dev[c] = l + 1;
  note(`Desenvolvimento: ${DEVTREE[c].nodes[l][0]} (${DEVTREE[c].nodes[l][1]}).`, 'good');
  if (R) R.netDirty = true; return '';
}

function renderProgress(tab) {
  const nx = MILESTONES[G.ms + 1], X = G.xpSrc || {};
  if (tab === 'dev') {
    return `<p>Pontos de desenvolvimento: <b>${G.devPts || 0}</b>. Cada marco dá pontos; em cada ramo, os nós custam 1, 2, 4 e 8 e precisam do anterior.</p><div class="devtree">` +
      Object.entries(DEVTREE).map(([c, T]) => `<div class="devcat"><h4>${T.n}</h4>` + T.nodes.map((nd, k) => {
        const have = devLvl(c) > k, next = devLvl(c) === k, can = next && (G.devPts || 0) >= DEV_COST[k];
        return `<button class="devnode${have ? ' have' : ''}${can ? ' can' : ''}" ${next ? `data-dev="${c}"` : 'disabled'} title="${esc(nd[1])}"><b>${esc(nd[0])}</b><small>${esc(nd[1])}</small><em>${have ? '✓' : DEV_COST[k] + ' pt'}</em></button>`;
      }).join('') + `</div>`).join('') + `</div>`;
  }
  return `<div class="xpbig"><b>${esc(MILESTONES[G.ms].n)}</b> <small>marco ${G.ms} de ${MILESTONES.length - 1}</small>${bar('XP', xpProgress(), 1, '#f0a030', nx ? `${Math.floor(G.xp || 0).toLocaleString('pt-BR')} / ${nx.xp.toLocaleString('pt-BR')}` : 'máximo')}</div>
    <h4>De onde vem o XP</h4>${bar('Construção', X.build || 0, G.xp || 1, '#7aa2ff', Math.round(X.build || 0))}${bar('Crescimento', X.grow || 0, G.xp || 1, '#5cb85c', Math.round(X.grow || 0))}${bar('Felicidade', X.happy || 0, G.xp || 1, '#f2c230', Math.round(X.happy || 0))}
    <h4>Marcos</h4><table class="ms"><tr><th>#</th><th>Marco</th><th>XP</th><th>Bônus</th><th>Pontos</th><th>Terrenos</th><th>Desbloqueia</th></tr>` +
    MILESTONES.map((m, k) => { const un = [...Object.values(SV).filter(s => s.ms === k).map(s => s.n), ...Object.values(ZONES).filter(z => z.ms === k).map(z => z.n), ...Object.values(ROADS).filter(z => z.ms === k).map(z => z.n)];
      return `<tr class="${k <= G.ms ? 'done' : ''}"><td>${k}</td><td>${esc(m.n)}</td><td>${m.xp.toLocaleString('pt-BR')}</td><td>${m.bonus ? money(m.bonus) : '—'}</td><td>${m.pts}</td><td>${m.plots}</td><td><small>${esc(un.join(', '))}</small></td></tr>`; }).join('') + `</table>`;
}
// saves anteriores (8 marcos por população)
function migrateProgress(o) {
  for (const k in BUDGET_KEYS) if (o.budget && o.budget[k] === undefined) o.budget[k] = 100;
  if (o.msV === 3) return;
  if (o.msV === 2) { const ms = o.ms || 0, OLD = [0, 80, 200, 380, 600, 900, 1300, 1800, 2500, 3400, 4500, 5900, 7600, 9600, 12000, 15000, 18500, 22500, 27000, 32000]; const lo = OLD[ms] || 0, hi = OLD[ms + 1] || lo * 1.2 + 1, f = Math.max(0, Math.min(1, ((o.xp || 0) - lo) / (hi - lo))); const nlo = MILESTONES[ms].xp, nhi = (MILESTONES[ms + 1] || MILESTONES[ms]).xp; o.xp = nlo + f * (nhi - nlo); o.msV = 3; return; }
  o.ms = MS_MAP[Math.min(o.ms || 0, MS_MAP.length - 1)];
  o.xp = Math.max(o.xp || 0, MILESTONES[o.ms].xp); o.devPts = MILESTONES.slice(1, o.ms + 1).reduce((a, m) => a + m.pts, 0);
  o.dev = o.dev || {}; o.xpSrc = { build: 0, grow: o.xp, happy: 0 }; o.popMax = 0; o.msV = 3;
}

const devNodeName = fx => { for (const c in DEVTREE) for (const n of DEVTREE[c].nodes) if (n[2].fx === fx) return n[0]; return fx; };
