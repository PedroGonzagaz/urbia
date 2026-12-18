'use strict';
// ---------- Interface ----------
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
var TOOL = { k: 'inspect' };
let PANEL = null, PTAB = null, CAT = null, hoverT = null, spaceDown = false;

function svDesc(s) {
  const p = [];
  if (s.mw) p.push(`${s.mw} MW${s.wind ? ' × vento' : ''}`); if (s.water) p.push(`${s.water} m³ de água`); if (s.sewage) p.push(`${s.sewage} m³ de esgoto`);
  if (s.cap) p.push(`atende ${s.cap} pessoas`); if (s.seats) p.push(`${s.seats} vagas`); if (s.rate) p.push(`${s.rate}${s.death ? ' corpos' : ' ton'}/dia`);
  if (s.graves) p.push(`${s.graves} túmulos`); if (s.r) p.push(`raio ${s.r}`); if (s.lv) p.push('valoriza a terra'); if (s.tour) p.push('atrai turistas');
  if (s.shore) p.push('na margem'); if (s.wp === 1) p.push('polui o rio abaixo'); if (s.poll) p.push('polui');
  if (s.up) p.push(`manutenção $${Math.round(s.up / 1.5)}/dia + salários`); if (s.desc) p.push(s.desc);
  return p.join(' · ');
}
const svItems = cs => () => Object.keys(SV).filter(k => cs.includes(SV[k].c)).map(k => ({ tool: { k: 'sv', type: k }, n: SV[k].n, cost: SV[k].cost, d: svDesc(SV[k]), ms: SV[k].ms, col: SV[k].col }));
const ZDESC = {  7: 'Sobrados e prédios baixos: densidade média, aluguel intermediário', 8: 'Casas geminadas: mais famílias por lote que casas, aluguel um pouco menor', 9: 'Moradias em cima, lojinhas no térreo: gera empregos e atende o bairro', 10: 'Conjuntos habitacionais com aluguel 45% menor: atraem famílias de baixa renda', 1: 'Casas. Barato morar, aluguel sobe com o valor da terra', 2: 'Prédios: muitas famílias dividem o aluguel', 3: 'Lojas de bairro vendem bens aos moradores', 4: 'Shoppings, o dobro de vagas e vendas', 5: 'Fábricas e extração (em solo com recurso natural). Polui', 6: 'Escritórios baixos: software, finanças, mídia e telecom; exigem ensino médio e superior', 11: 'Torres de escritórios: o dobro de vagas, quase todas para quem tem curso superior' };
const CATS = [
  { k: 'inspect', n: 'Inspecionar', col: '#9eabb6', tool: { k: 'inspect' } },
  { k: 'roads', n: 'Vias', col: '#7d8590', items: () => ROAD_ORDER.map(r => ({ tool: { k: 'road', type: +r }, n: ROADS[r].n, cost: ROADS[r].cost, d: `${ROADS[r].lanes ? ROADS[r].lanes + ' faixas' : 'só pedestres e serviços'} · capacidade ${ROADS[r].cap}${STREET_SPOTS[r] ? ' · ' + STREET_SPOTS[r] + ' vagas na rua por quadra' : ''}${ROADS[r].noAccess ? ' · sem acesso a lotes' : ''}${r === 9 ? ' · liga a rodovia às ruas sem cruzamento em nível' : r === 4 ? ' · use rampas para ligar às ruas' : ''} · ×4 sobre a água (ponte)`, ms: ROADS[r].ms, dev: ROADS[r].dev })).concat(Object.keys(RFLAG).map(f => ({ tool: { k: 'rflag', f: +f }, n: RFLAG[f].n, cost: RFLAG[f].cost || undefined, d: RFLAG[f].d, ms: +f === 16 ? 6 : +f === 32 || +f === 64 ? 1 : 2, col: '#7a9a6a' }))).concat(Object.keys(XING).map(v => ({ tool: { k: 'xing', v: +v }, n: XING[v].n, cost: XING[v].cost, d: XING[v].d, ms: +v === 5 ? 8 : +v === 3 ? 4 : +v === 6 ? 1 : 2, col: '#c9a64a' }))).concat(svItems(['roads'])()) },
  { k: 'zones', n: 'Zonas', col: '#5cb85c', items: () => [1, 8, 7, 9, 2, 10, 3, 4, 5, 6, 11].map(String).map(z => ({ tool: { k: 'zone', z: +z }, n: ZONES[z].n, cost: 0, d: ZDESC[z], ms: ZONES[z].ms, col: ZONES[z].col })).concat([{ tool: { k: 'dezone' }, n: 'Remover zona', d: 'Arraste para limpar o zoneamento', ms: 0 }]) },
  { k: 'power', n: 'Energia', col: '#f2c230', items: () => svItems(['power'])().concat(POWER_TOOLS) },
  { k: 'water', n: 'Água', col: '#4aa3df', items: svItems(['water']) },
  { k: 'comm', n: 'Comunicação', col: '#7b68ee', items: svItems(['telecom', 'post']) },
  { k: 'garbage', n: 'Lixo', col: '#8a7350', items: svItems(['garbage']) },
  { k: 'health', n: 'Saúde', col: '#ff8fa3', items: svItems(['health']) },
  { k: 'safety', n: 'Segurança', col: '#3156a8', items: svItems(['police', 'fire']) },
  { k: 'edu', n: 'Educação', col: '#f09a3e', items: svItems(['edu']) },
  { k: 'parks', n: 'Lazer', col: '#6fbf5a', items: svItems(['parks']) },
  { k: 'transport', n: 'Transporte', col: '#f2c230', items: () => [{ tool: { k: 'rail' }, n: 'Ferrovia', cost: 60, d: 'Trilhos para trens de passageiros e de carga (×4 sobre a água). Ligue à ferrovia externa na borda do mapa.', ms: 7, col: '#9aa0a6' }].concat(svItems(['transport'])()) },
  { k: 'special', n: 'Especiais', col: '#d9c9a8', items: svItems(['gov', 'unique', 'signature', 'monument']) },
  { k: 'tur', n: 'Turismo', col: '#c38d9e', items: svItems(['tourism']) },
  { k: 'xarea', n: 'Áreas extrativistas', col: '#c9b14a', items: svItems(['industryarea']) },
  { k: 'districts', n: 'Distritos', col: '#a66cff', items: () => [{ tool: { k: 'newdist' }, n: 'Novo distrito', d: 'Cria um bairro e ativa o pincel', ms: FEATURES.districts }, ...G.districts.map((d, k) => ({ tool: { k: 'district', id: k + 1 }, n: 'Pintar ' + d.name, d: 'Arraste para incluir quadras', ms: FEATURES.districts, col: DIST_COLS[k % DIST_COLS.length] })), { tool: { k: 'undistrict' }, n: 'Apagar distrito', d: 'Arraste para remover quadras de qualquer distrito', ms: FEATURES.districts }] },
  { k: 'plot', n: 'Terrenos', col: '#ff6b4a', tool: { k: 'plot' } },
  { k: 'bulldoze', n: 'Demolir', col: '#ff5a4d', tool: { k: 'bulldoze' } },
];

const TOOL_GROUPS = [['inspect'], ['roads', 'zones', 'districts', 'plot'], ['power', 'water', 'garbage', 'comm'], ['health', 'safety', 'edu', 'parks', 'tur'], ['transport'], ['special', 'xarea'], ['bulldoze']];
const CAT_ICON = { inspect: '⌕', roads: '═', zones: '▦', districts: '⬡', plot: '⊞', power: 'ϟ', water: '≈', garbage: '♻', comm: '⌁', health: '✚', safety: '⛨', edu: '✎', parks: '♣', tur: '⌂', transport: '⇄', special: '♜', xarea: '⛏', bulldoze: '✖' };
// mapa de informação que abre junto com cada categoria de ferramenta
const CAT_VIEW = { power: 'power', water: 'water', garbage: 'garbage', comm: 'net', health: 'health', safety: 'crime', edu: 'edu0', parks: 'tour', tur: 'tour', transport: 'transport', xarea: 'resources', districts: 'districts', zones: null, roads: 'traffic' };
let AUTO_VIEW = null;
function buildTools() {
  $('tools').innerHTML = TOOL_GROUPS.map(g => `<div class="tg">${g.map(k => CATS.find(c => c.k === k)).filter(Boolean).map(c => `<button data-c="${c.k}" title="${c.n}"><i style="color:${c.col}">${CAT_ICON[c.k] || '•'}</i><span>${({ inspect: 'Inspecionar', comm: 'Comunic.', xarea: 'Extração', transport: 'Transporte', districts: 'Distritos', special: 'Especiais', bulldoze: 'Demolir' })[c.k] || c.n}</span></button>`).join('')}</div>`).join('');
  $('tools').onclick = e => { const b = e.target.closest('button'); if (!b) return; const c = CATS.find(x => x.k === b.dataset.c); pickCat(c); };
}
function pickCat(c) {
  const want = c && CAT !== c.k && !c.tool ? CAT_VIEW[c.k] : undefined;
  if (want !== undefined && want && VIEWS[want] && (VIEW === null || VIEW === AUTO_VIEW)) { AUTO_VIEW = want; setView(want); }
  else if ((want === undefined || want === null) && AUTO_VIEW && VIEW === AUTO_VIEW) { AUTO_VIEW = null; setView(null); }
  if (c.tool) { CAT = null; $('palette').hidden = true; setTool(c.tool); }
  else if (CAT === c.k) { CAT = null; $('palette').hidden = true; setTool({ k: 'inspect' }); }
  else { CAT = c.k; renderPalette(); $('palette').hidden = false; }
  document.querySelectorAll('#tools button').forEach(b => b.classList.toggle('on', b.dataset.c === (CAT || (TOOL.k === 'inspect' ? 'inspect' : TOOL.k === 'plot' ? 'plot' : TOOL.k === 'bulldoze' ? 'bulldoze' : ''))));
}
function renderPalette() {
  const c = CATS.find(x => x.k === CAT); if (!c) return;
  const items = c.items();
  $('palette').innerHTML = `<h3>${c.n}</h3>` + (c.k === 'roads' ? roadModeBar() : '') + items.map((it, k) => {
    const lock = !msUnlocked(it.ms) || (it.dev && !devFx(it.dev)), on = JSON.stringify(it.tool) === JSON.stringify(TOOL);
    return `<button class="item${lock ? ' lock' : ''}${on ? ' on' : ''}" data-k="${k}"><span>${it.col ? `<i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${it.col};margin-right:6px"></i>` : ''}${esc(it.n)}</span><em>${it.cost ? money(it.cost) : ''}</em><small>${lock ? (it.dev && msUnlocked(it.ms) ? 'Compre o nó “' + devNodeName(it.dev) + '” na árvore de desenvolvimento' : 'Desbloqueia no marco ' + MILESTONES[it.ms].n + ' (' + MILESTONES[it.ms].xp.toLocaleString('pt-BR') + ' XP)') : esc(it.d || '')}</small></button>`;
  }).join('');
  $('palette').onclick = e => {
    const rm = e.target.closest('[data-rm]'); if (rm) { ROADMODE = rm.dataset.rm; renderPalette(); return; }
    const b = e.target.closest('.item'); if (!b) return; const it = items[+b.dataset.k];
    if (!msUnlocked(it.ms) || (it.dev && !devFx(it.dev))) return;
    if (it.tool.k === 'newdist') { const n = G.districts.length; G.districts.push({ name: 'Bairro ' + (n + 1), pol: {} }); setTool({ k: 'district', id: n + 1 }); renderPalette(); setView('districts'); return; }
    setTool(it.tool); renderPalette();
  };
}
function setTool(t) {
  TOOL = t; R.ghost = null; $('tip').hidden = true;
  if (t.k === 'district' || t.k === 'undistrict') setView('districts');
  cv.style.cursor = t.k === 'inspect' ? 'grab' : 'crosshair';
}

// ---------- Mouse, toque e teclado ----------
const ptrs = new Map(); let drag = null;
const tileAt = (sx, sy) => { const [wx, wy] = s2w(sx, sy); return [Math.floor(wx), Math.floor(wy)]; };
function lPath(a, b) {
  const out = []; let [x, y] = a; const [bx, by] = b; const horizFirst = Math.abs(bx - x) >= Math.abs(by - y);
  const stepX = () => { while (x !== bx) { out.push([x, y]); x += Math.sign(bx - x); } };
  const stepY = () => { while (y !== by) { out.push([x, y]); y += Math.sign(by - y); } };
  if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
  out.push([bx, by]); return out.filter(([x, y]) => inb(x, y));
}
function rectTiles(a, b) { const out = []; for (let y = Math.min(a[1], b[1]); y <= Math.max(a[1], b[1]); y++) for (let x = Math.min(a[0], b[0]); x <= Math.max(a[0], b[0]); x++) if (inb(x, y)) out.push([x, y]); return out; }
function svOrigin(type, tx, ty) { const s = SV[type]; return [tx - Math.floor((s.w - 1) / 2), ty - Math.floor((s.h - 1) / 2)]; }

function updateGhost(sx, sy) {
  const [tx, ty] = tileAt(sx, sy); hoverT = [tx, ty];
  if (EDIT.on) { R.ghost = inb(tx, ty) ? editorGhost(tx, ty) : null; $('tip').hidden = true; return; }
  const tip = $('tip'); let txt = '';
  R.ghost = null;
  if (TOOL.k === 'sv') {
    const [ox, oy] = svOrigin(TOOL.type, tx, ty), s = SV[TOOL.type], err = svCheck(TOOL.type, ox, oy);
    R.ghost = { tiles: [], rect: [ox, oy, s.w, s.h, !err], r: XAREA[TOOL.type] ? 5 : s.r };
    txt = `<b>${esc(s.n)}</b> · ${money(s.cost)}${err ? `<br><span class="neg">${esc(err)}</span>` : ''}`;
    if (s.aquifer && inb(ox, oy)) { const a = aquiferAt(ox, oy); txt += `<br>Vazão do aquífero: <b>${pct(a.yield)}</b>${a.q < 0.85 ? ` · <span class="neg">água contaminada (${pct(1 - a.q)})</span>` : ''}`; }
  } else if (drag && !drag.pan && drag.start) {
    const a = drag.start, b = [tx, ty];
    if (TOOL.k === 'rail') {
      const ts = lPath(a, b); let cost = 0; const tiles = ts.map(([x, y]) => { const ok = canRail(x, y) && !G.t.rail[idx(x, y)]; if (ok) cost += railCost(x, y); return [x, y, ok]; });
      R.ghost = { tiles }; txt = `Ferrovia · ${money(cost)}`;
    } else     if (TOOL.k === 'rflag') {
      const ts = lPath(a, b); let cost = 0; const tiles = ts.map(([x, y]) => { const ok = !canFlag(x, y, TOOL.f); if (ok) cost += flagCost(idx(x, y), TOOL.f); return [x, y, ok]; });
      R.ghost = { tiles }; txt = `${RFLAG[TOOL.f].n} · ${money(cost)}`;
    } else if (TOOL.k === 'road' || TOOL.k === 'line') {
      const ts = TOOL.k === 'road' ? roadTiles(a, b, drag.trail) : lPath(a, b); let cost = 0;
      const tiles = ts.map(([x, y]) => { const ok = TOOL.k === 'road' ? canRoad(x, y) : (owned(x, y) && !G.t.road[idx(x, y)] && G.t.bld[idx(x, y)] < 0); if (ok) cost += TOOL.k === 'road' ? roadCost(x, y, TOOL.type) : (TOOL.v === 3 ? 6 : 15); return [x, y, ok]; });
      R.ghost = { tiles }; txt = `${TOOL.k === 'road' ? ROAD_MODES[ROADMODE] + ' · ' : ''}${ts.length} quadras · ${money(cost)}${cost > G.cash ? ' <span class="neg">sem dinheiro</span>' : ''}`;
    } else if (['zone', 'dezone', 'bulldoze', 'district', 'undistrict'].includes(TOOL.k)) {
      const ts = rectTiles(a, b);
      R.ghost = { tiles: ts.map(([x, y]) => [x, y, TOOL.k === 'zone' ? canZone(x, y) : owned(x, y)]) };
      txt = TOOL.k === 'zone' ? ZONES[TOOL.z].n : TOOL.k === 'bulldoze' ? 'Demolir' : TOOL.k === 'dezone' ? 'Remover zona' : 'Distrito';
    }
  } else if (TOOL.k !== 'inspect' && TOOL.k !== 'plot' && inb(tx, ty)) {
    R.ghost = { tiles: [[tx, ty, owned(tx, ty)]] };
    if (TOOL.k === 'road') txt = `${ROADS[TOOL.type].n} · ${money(ROADS[TOOL.type].cost)} por quadra (×4 sobre a água)`;
    if (TOOL.k === 'zone') txt = ZONES[TOOL.z].n;
    if (TOOL.k === 'trafo') { const i = idx(tx, ty), ok = G.t.line[i] === 1 && owned(tx, ty); R.ghost = { tiles: [[tx, ty, ok]] }; txt = `Subestação transformadora · ${money(TRAFO_COST)}${ok ? '' : '<br><span class="neg">Escolha um trecho de linha de alta tensão</span>'}`; }
    if (TOOL.k === 'xing') { const i = idx(tx, ty), ok = G.t.road[i] && isXing(i); R.ghost = { tiles: [[tx, ty, ok]] }; txt = `${XING[TOOL.v].n} · ${money(XING[TOOL.v].cost)}${ok ? ' · atual: ' + XING[G.t.xing[i]].n : '<br><span class="neg">Escolha um cruzamento</span>'}`; }
    if (TOOL.k === 'rflag') { const e = canFlag(tx, ty, TOOL.f); txt = `${RFLAG[TOOL.f].n}${e ? '<br><span class="neg">' + e + '</span>' : ''}`; }
  } else if (TOOL.k === 'inspect' && inb(tx, ty)) {
    const i = idx(tx, ty), b = bldAt(tx, ty);
    if (b) txt = `<b>${esc(bName(b))}</b>${b.type === 'Z' ? ' · nível ' + b.lv : ''}`;
    else if (G.t.road[i]) txt = `${ROADS[G.t.road[i]].n}${G.t.rdir[i] ? ' (mão única)' : ''}${G.t.acc[i] ? ' · <span class="neg">acidente</span>' : ''}${G.t.xing[i] ? ' · ' + XING[G.t.xing[i]].n : ''}${G.t.rflag[i] ? ' · ' + Object.keys(RFLAG).filter(f => G.t.rflag[i] & f).map(f => RFLAG[f].n.replace(/^(Arborizar via|Enterrar via \(túnel\))$/, m => m.startsWith('Arb') ? 'arborizada' : 'túnel')).join(', ') : ''}` + ` · ${pct(Math.min(1, congestion(i)))} da capacidade · conservação ${pct(G.t.cond[i])}`;
    else if (G.t.ter[i]) txt = R.wpoll[i] > 0.1 ? `Água poluída (${pct(Math.min(1, R.wpoll[i]))})` : 'Rio / lago';
    else txt = `Valor da terra ${Math.round(G.t.lv[i])}${G.t.res[i] ? ' · ' + ['', 'Solo fértil', 'Floresta', 'Minério', 'Petróleo'][G.t.res[i]] : ''}${G.t.dist[i] ? ' · ' + esc(G.districts[G.t.dist[i] - 1].name) : ''}`;
  }
  if (txt) { tip.innerHTML = txt; tip.hidden = false; tip.style.left = Math.min(sx + 16, cv.clientWidth - 270) + 'px'; tip.style.top = (sy + 18) + 'px'; } else tip.hidden = true;
}

function applyTool(a, b) {
  if (TOOL.k === 'road') { const pth = roadTiles(a, b, drag && drag.trail); for (const [x, y] of pth) placeRoad(x, y, TOOL.type); if (ROADS[TOOL.type].oneway) setOneWay(pth); else for (const [x, y] of pth) if (inb(x, y) && G.t.road[idx(x, y)] === TOOL.type) G.t.rdir[idx(x, y)] = 0; }
  else if (TOOL.k === 'rflag') { let n = 0; for (const [x, y] of lPath(a, b)) if (placeFlag(x, y, TOOL.f)) n++; if (!n) toast(canFlag(b[0], b[1], TOOL.f) || 'Dinheiro insuficiente', 'bad'); }
  else if (TOOL.k === 'rail') { let n = 0; for (const [x, y] of lPath(a, b)) if (placeRail(x, y)) n++; if (n) markDirty(); }
  else if (TOOL.k === 'tline') lineToolClick(b[0], b[1]);
  else if (TOOL.k === 'xing') { const e = setXing(b[0], b[1], TOOL.v); if (e) toast(e, 'bad'); }
  else if (TOOL.k === 'line') { for (const [x, y] of lPath(a, b)) placeLine(x, y, TOOL.v); }
  else if (TOOL.k === 'trafo') { const e = placeTrafo(b[0], b[1]); if (e) toast(e, 'bad'); }
  else if (TOOL.k === 'zone') { for (const [x, y] of rectTiles(a, b)) placeZone(x, y, TOOL.z); }
  else if (TOOL.k === 'dezone') { for (const [x, y] of rectTiles(a, b)) { if (!owned(x, y)) continue; const i = idx(x, y); const bb = bldAt(x, y); if (bb && bb.type === 'Z') removeBld(bb, 'zona removida'); G.t.zone[i] = 0; } }
  else if (TOOL.k === 'bulldoze') { for (const [x, y] of rectTiles(a, b)) bulldoze(x, y); }
  else if (TOOL.k === 'district') { for (const [x, y] of rectTiles(a, b)) if (owned(x, y) && !G.t.ter[idx(x, y)]) G.t.dist[idx(x, y)] = TOOL.id; }
  else if (TOOL.k === 'undistrict') { for (const [x, y] of rectTiles(a, b)) G.t.dist[idx(x, y)] = 0; }
  else if (TOOL.k === 'sv') { const [ox, oy] = svOrigin(TOOL.type, b[0], b[1]); const e = placeService(TOOL.type, ox, oy); if (e) toast(e, 'bad'); }
  else if (TOOL.k === 'plot') { if (inb(b[0], b[1])) { const e = buyPlot(plotOf(b[0], b[1])); if (e) toast(e, 'bad'); } }
}

function inspectAt(x, y) {
  if (!inb(x, y)) return;
  const b = bldAt(x, y), i = idx(x, y);
  if (G.t.road[i] && (VIEW === 'traffic' || !b)) { R.routeSel = i; if (VIEW !== 'traffic') setView('traffic'); R.sel = null; renderInsp(); return; }
  R.routeSel = -1;
  if (b) { R.sel = { b: b.id }; } else R.sel = null;
  renderInsp();
}

function bindInput() {
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (ptrs.size === 2) { const [p, q] = [...ptrs.values()]; drag = { pinch: true, d0: Math.hypot(p[0] - q[0], p[1] - q[1]), z0: cam.z, mx: (p[0] + q[0]) / 2, my: (p[1] + q[1]) / 2, w0: s2wFlat((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) }; R.ghost = null; return; }
    const ed = EDIT.on;
    const pan = e.button === 1 || e.button === 2 || (!ed && TOOL.k === 'inspect') || (ed && EDIT.tool === 'pan') || spaceDown;
    drag = { sx: e.offsetX, sy: e.offsetY, pan, moved: false, cx: cam.x, cy: cam.y, start: tileAt(e.offsetX, e.offsetY), btn: e.button };
    window.DRAGGING = true;
    if (pan) cv.style.cursor = 'grabbing';
    else if (ed) editorStroke(e.offsetX, e.offsetY, true);
    updateGhost(e.offsetX, e.offsetY);
  });
  cv.addEventListener('pointermove', e => {
    MOUSE.x = e.offsetX; MOUSE.y = e.offsetY; MOUSE.in = true;
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
    if (drag && drag.pinch && ptrs.size === 2) {
      const [p, q] = [...ptrs.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]), mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      cam.z = cam.tz = clamp(drag.z0 * d / drag.d0, 0.22, 3);
      const w1 = s2wFlat(mx, my); cam.x += drag.w0[0] - w1[0]; cam.y += drag.w0[1] - w1[1]; clampCam(); return;
    }
    if (drag && drag.pan) {
      const dx = e.offsetX - drag.sx, dy = e.offsetY - drag.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true;
      const [wx, wy] = screenVecToWorld(dx, dy); cam.x = drag.cx - wx; cam.y = drag.cy - wy; clampCam(); $('tip').hidden = true; return;
    }
    if (drag && EDIT.on) editorStroke(e.offsetX, e.offsetY, false);
    if (drag && !drag.pan && drag.start && TOOL.k === 'road') { const t = tileAt(e.offsetX, e.offsetY), tr = drag.trail || (drag.trail = [drag.start]), l = tr[tr.length - 1]; if (t[0] !== l[0] || t[1] !== l[1]) tr.push(t); }
    updateGhost(e.offsetX, e.offsetY);
  });
  const end = e => {
    ptrs.delete(e.pointerId); window.DRAGGING = false;
    if (!drag) return;
    if (drag.pinch) { if (ptrs.size === 0) drag = null; return; }
    const t = tileAt(e.offsetX, e.offsetY), ed = EDIT.on;
    if (ed) { if (!drag.pan) editorEnd(drag.start, t); }
    else if (drag.pan) { if (!drag.moved && drag.btn === 0) { if (TOOL.k === 'inspect') { if (!pickAgent(e.offsetX, e.offsetY)) inspectAt(t[0], t[1]); } else applyTool(t, t); } }
    else applyTool(drag.start, t);
    drag = null; cv.style.cursor = (ed ? EDIT.tool === 'pan' : TOOL.k === 'inspect') ? 'grab' : 'crosshair'; updateGhost(e.offsetX, e.offsetY);
    if (CAT && !ed) renderPalette();
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', () => { MOUSE.in = false; if (!drag) { R.ghost = null; $('tip').hidden = true; } });
  cv.addEventListener('pointerenter', () => { MOUSE.in = true; });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    zoomAt(e.offsetX, e.offsetY, Math.exp(-dy * 0.0016));
  }, { passive: false });
  addEventListener('keydown', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const key = e.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) { KEYS.add(key); e.preventDefault(); return; }
    if (key === 'q') { rotateView(-1); return; }
    if (key === 'e') { rotateView(1); return; }
    if (key === '+' || key === '=') { zoomAt(-1, -1, 1.25); return; }
    if (key === '-') { zoomAt(-1, -1, 0.8); return; }
    if (EDIT.on) return;
    if (e.key === ' ') { e.preventDefault(); if (!spaceDown) { spaceDown = true; setSpeed(SPEED ? 0 : (LASTSPEED || 1)); } }
    else if (e.key >= '1' && e.key <= '4') setSpeed(+e.key);
    else if (e.key === 'Escape') { setTool({ k: 'inspect' }); CAT = null; $('palette').hidden = true; setView(null); R.sel = null; R.selAgent = null; R.routeSel = -1; renderInsp(); closePanel(); pickCat(CATS[0]); }
    else if (key === 'b') pickCat(CATS.find(c => c.k === 'bulldoze'));
  });
  addEventListener('keyup', e => { KEYS.delete(e.key.toLowerCase()); if (e.key === ' ') spaceDown = false; });
  addEventListener('blur', () => KEYS.clear());
  // controles da câmera
  $('camCtl').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'rl') rotateView(-1); else if (a === 'rr') rotateView(1);
    else if (a === 'zi') zoomAt(-1, -1, 1.3); else if (a === 'zo') zoomAt(-1, -1, 0.77);
    else if (a === 'n') { while (ROT) rotateView(1); }
  };
}
// clique em agente (pedestre, carro, serviço) mostra quem é e para onde vai
function pickAgent(sx, sy) {
  if (cam.z < 0.42) return false;
  let best = null, bd = 14;
  for (const a of R.agents || []) {
    const p = agentScreen(a); if (!p) continue;
    const [CX, CY] = camCenter(), X = (p[0] - CX) * cam.z + cv.clientWidth / 2, Y = (p[1] - 4 - CY) * cam.z + cv.clientHeight / 2;
    const d = Math.hypot(X - sx, Y - sy); if (d < bd) { bd = d; best = a; }
  }
  if (!best) return false;
  R.selAgent = best; R.sel = null; R.routeSel = -1; renderInsp(); return true;
}

// ---------- Barra superior ----------
function updateTop() {
  const S = R.stats, L = G.lastAcc;
  $('socN').textContent = PANEL === 'social' ? '' : (R.feedNew ? Math.min(99, R.feedNew) : '');
  $('cCash').textContent = money(G.cash); $('cCash').className = G.cash < 0 ? 'neg' : '';
  const proj = projectMonth();
  $('cNet').textContent = (proj >= 0 ? '+' : '') + money(proj) + '/mês'; $('cNet').className = proj >= 0 ? 'pos' : 'neg';
  $('cPop').textContent = (S.pop || 0).toLocaleString('pt-BR');
  const nx = MILESTONES[G.ms + 1]; $('cMs').textContent = G.ms + ' · ' + MILESTONES[G.ms].n; $('xpFill').style.width = (xpProgress() * 100).toFixed(1) + '%';
  $('xpBar').title = nx ? `XP ${Math.floor(G.xp || 0).toLocaleString('pt-BR')} de ${nx.xp.toLocaleString('pt-BR')} para ${nx.n}` : 'Marco máximo'; $('devN').textContent = G.devPts ? G.devPts : '';
  $('cDate').textContent = dateStr(); $('cDate').title = $('cTime').title = season() + ' · semana ' + weekOf() + ' do mês · 1 ciclo de dia e noite = 1 mês'; $('cTime').textContent = clock() + ' · s' + weekOf() + (G.wx ? ' · ' + wxLabel() : '');
  $('cHappy').textContent = S.hh ? Math.round(S.happy) + '%' : '—';
  $('cUnemp').textContent = S.wf ? pct(S.unemp) : '—';
  const inf = inflation(); $('cInfl').textContent = (inf * 100).toFixed(1) + '%'; $('cInfl').className = inf > 0.06 ? 'neg' : '';
  $('cRating').textContent = G.rating; $('cFlow').textContent = pct(R.flow);
  for (const k of ['C', 'I', 'O']) $('d' + k).style.height = Math.max(0, G.demand[k]) * 100 + '%';
  const RD = G.demand.RD || { L: G.demand.R, M: 0, H: 0, A: 0 }; for (const k of ['L', 'M', 'H', 'A']) { const v = msUnlocked(ZONES[{ L: 1, M: 7, H: 2, A: 10 }[k]].ms) ? Math.max(0, RD[k]) : 0; $('dR' + k).style.height = v * 100 + '%'; }
  document.querySelectorAll('.speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === SPEED));
  const unread = G.msgs.filter(m => m.type === 'bad').length; $('msgN').textContent = PANEL === 'msgs' ? '' : (R.unread || '') + '';
}
function projectMonth() {
  const d = monthFrac() * MONTH_DAYS;
  const L = G.lastAcc;
  if (d < 3 && L) return totalInc(L) - totalExp(L);
  return (totalInc(G.acc) - totalExp(G.acc)) / Math.max(0.5, d) * MONTH_DAYS;
}

// ---------- Painéis ----------
const PANELS = {
  econ: { n: 'Economia', tabs: { geral: 'Visão geral', fluxo: 'Fluxo do dinheiro', orc: 'Orçamento', imp: 'Impostos', tar: 'Tarifas', emp: 'Empréstimos', prod: 'Produção', pol: 'Políticas', dist: 'Distritos', con: 'Contratos' } },
  stats: { n: 'Estatísticas', tabs: { graf: 'Gráficos', pop: 'População', mob: 'Mobilidade', hap: 'Felicidade', tur: 'Turismo', clima: 'Clima e desastres' } },
  views: { n: 'Mapas de dados', tabs: null },
  prog: { n: 'Progresso', tabs: { ms: 'Marcos e XP', dev: 'Desenvolvimento' } },
  trans: { n: 'Transporte', tabs: { lines: 'Linhas', carga: 'Carga e conexões' } },
  msgs: { n: 'Avisos', tabs: null },
  social: { n: 'Rede da cidade', tabs: null },
  menu: { n: 'Jogo', tabs: null },
};
function openPanel(k, tab) {
  if (k === 'prod') { if (PANEL === 'econ' && PTAB === 'prod' && !tab) { closePanel(); return; } k = 'econ'; tab = 'prod'; }
  if (PANEL === k && !tab) { closePanel(); return; }
  PANEL = k; const P = PANELS[k]; PTAB = tab || (P.tabs ? Object.keys(P.tabs)[0] : null);
  $('panel').hidden = false; $('pTitle').textContent = P.n;
  $('pTabs').hidden = !P.tabs;
  $('pTabs').innerHTML = P.tabs ? Object.entries(P.tabs).map(([t, n]) => `<button data-t="${t}" class="${t === PTAB ? 'on' : ''}">${n}</button>`).join('') : '';
  if (k === 'msgs') R.unread = 0;
  if (k === 'trans') setView('transport');
  document.querySelectorAll('.menus button').forEach(b => b.classList.toggle('on', b.dataset.p === (k === 'econ' && PTAB === 'prod' ? 'prod' : k)));
  renderPanel(true);
}
function closePanel() { PANEL = null; $('panel').hidden = true; document.querySelectorAll('.menus button').forEach(b => b.classList.remove('on')); }

const bar = (label, v, max, col, txt) => `<div class="rowbar"><span>${label}</span><div class="t"><i style="width:${clamp(max ? v / max * 100 : 0, 0, 100)}%;background:${col}"></i></div><b>${txt}</b></div>`;
const slider = (id, label, v, min, max, step, unit) => `<label class="slider"><span>${label}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><b id="${id}V">${v}${unit}</b></label>`;
const swc = (id, label, on, desc, dis) => `<label class="sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span>${label}<small>${desc}</small></span></label>`;
const locked = ms => `<p>Desbloqueia no marco ${ms}: <b>${MILESTONES[ms].n}</b> (${MILESTONES[ms].xp.toLocaleString('pt-BR')} XP).</p>`;

function renderPanel(force) {
  if (!PANEL) return;
  const body = $('pBody');
  if (!force && body.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  if (!force && (PANEL === 'menu' || (PANEL === 'econ' && ['orc', 'imp', 'tar', 'pol', 'dist'].includes(PTAB)))) return;
  const st = body.scrollTop;
  const gate = { econ: { orc: 'budget', imp: 'taxes', prod: 'production' }, stats: { graf: 'stats', pop: 'stats', mob: 'stats', hap: 'stats', tur: 'stats', clima: 'stats' } }[PANEL]?.[PTAB];
  body.innerHTML = gate && !msUnlocked(FEATURES[gate]) ? locked(FEATURES[gate]) : panelHTML();
  body.scrollTop = st;
  if (PANEL === 'stats' && PTAB === 'graf' && msUnlocked(FEATURES.stats)) drawCharts();
}

function accRows(A, sign) {
  const rows = sign > 0 ? [['Imposto residencial', A.inc.res], ['Imposto comercial', A.inc.com], ['Imposto industrial', A.inc.ind], ['Imposto de escritórios', A.inc.off], ['Tarifas de serviços', A.inc.fees], ['Passagens', A.inc.fares], ['Consultas médicas', A.inc.health || 0], ['Mensalidades escolares', A.inc.edu || 0], ['Estacionamento', A.inc.parking], ['Pedágios', A.inc.tolls || 0], ['Contratos de energia', A.inc.contracts], ['Turismo e outros', A.inc.other || 0], ['Bônus de marcos', A.inc.bonus || 0], ['Reembolso de demolições', A.inc.refund || 0], ['Empréstimos recebidos', A.inc.loan || 0]]
    : [...Object.entries(A.exp.svc).map(([k, v]) => [BUDGET_KEYS[k] || SV_CAT_N[k] || k, v]), ['Manutenção de vias', A.exp.roads], ['Empréstimos', A.exp.loans], ['Subsídios', A.exp.subsidy], ['Políticas', A.exp.policy], ['Multas de contrato', A.exp.penalty]];
  const f = rows.filter(r => Math.abs(r[1]) >= 1); const mx = Math.max(1, ...f.map(r => Math.abs(r[1])));
  return f.map(([n, v]) => bar(n, Math.abs(v), mx, sign > 0 ? 'var(--good)' : 'var(--bad)', money(v))).join('') || '<p class="sub">Nada ainda.</p>';
}

function panelHTML() {
  const S = R.stats;
  if (PANEL === 'econ') {
    if (PTAB === 'geral') {
      const L = G.lastAcc, A = G.acc, debt = G.loans.reduce((a, l) => a + l.left, 0);
      return `<div class="kv"><span>Dinheiro em caixa</span><b class="big ${G.cash < 0 ? 'neg' : ''}">${money(G.cash)}</b>
        <span>Projeção do mês</span><b class="${projectMonth() < 0 ? 'neg' : 'pos'}">${money(projectMonth())}</b>
        <span>Dívida ativa</span><b>${money(debt)}</b><span>Nota de crédito</span><b>${G.rating} (${Math.round(G.ratingScore)})</b>
        <span>Inflação em 12 meses</span><b>${(inflation() * 100).toFixed(1)}%</b><span>Índice de salários</span><b>${G.wageIdx.toFixed(3)}</b>
        <span>Aprovação do prefeito</span><b>${Math.round(G.approval)}%</b></div>
        ${L ? `<h4>Mês passado: receitas ${money(totalInc(L))}</h4>${accRows(L, 1)}<h4>Mês passado: despesas ${money(totalExp(L))}</h4>${accRows(L, -1)}` : ''}
        <h4>Este mês até agora</h4>${accRows(A, 1)}${accRows(A, -1)}<p class="sub">Construções este mês: ${money(A.exp.build)}</p>`;
    }
    if (PTAB === 'orc') {
      const L = G.lastAcc || G.acc;
      return `<p>Financie cada serviço entre 50% e 150%. Abaixo de 100% o serviço perde eficiência; cortes fortes podem gerar greve.</p>` +
        Object.entries(BUDGET_KEYS).map(([k, n]) => slider('b_' + k, n, G.budget[k], 50, 150, 5, '%') + `<div class="sub" style="margin:-4px 0 6px 10.5em;color:var(--mut);font-size:12px">mês passado ${money(k === 'roads' ? L.exp.roads : (L.exp.svc[k] || 0))}${G.strike && G.strike.c === k ? ' · EM GREVE' : ''}</div>`).join('');
    }
    if (PTAB === 'imp') {
      const L = G.lastAcc || G.acc;
      return `<p>Alíquotas negativas viram subsídio pago pelo caixa da cidade. Impostos altos reduzem a demanda e a felicidade.</p><h4>Residencial, por escolaridade (renda ${money(L.inc.res)}/mês)</h4>` +
        EDU.map((e, k) => slider('tr_' + k, e, G.tax.res[k], -10, 30, 1, '%')).join('') +
        `<h4>Empresas (comércio ${money(L.inc.com)} · indústria ${money(L.inc.ind)} · escritórios ${money(L.inc.off)})</h4>` +
        `<h4>Comércio, por produto vendido (média ${G.tax.com.toFixed(1)}%)</h4>` + RETAIL_GOODS.map(([r]) => slider('tcr_' + r, RES[r], (G.tax.comR || [])[r] ?? G.tax.com, -10, 30, 1, '%')).join('') +
        `<h4>Extração, por recurso bruto</h4>` + RAW.map(r => slider('ti_' + r, RES[r], G.tax.ind[r] ?? 10, -10, 30, 1, '%')).join('') +
        `<h4>Indústria, por produto processado</h4>` + IND.map(r => slider('ti_' + r, RES[r], G.tax.ind[r] ?? 10, -10, 30, 1, '%')).join('') +
        `<h4>Escritórios, por serviço imaterial</h4>` + IMM.map(r => slider('ti_' + r, RES[r], G.tax.ind[r] ?? 10, -10, 30, 1, '%')).join('');
    }
    if (PTAB === 'tar') {
      return `<p>Tarifas cobradas diretamente das famílias. Acima de 100% pesam na felicidade.</p>` +
        slider('fp', 'Energia', G.fees.power, 50, 200, 10, '%') + slider('fw', 'Água e esgoto', G.fees.water, 50, 200, 10, '%') + slider('fg', 'Coleta de lixo', G.fees.garbage, 50, 200, 10, '%') +
        slider('ff', 'Passagem de ônibus', G.fees.fare, 0, 6, 0.5, '') + slider('fk', 'Estacionamento em garagens e lotes (diária)', G.fees.parking, 0, 10, 1, '') + slider('fst', 'Estacionamento na rua (rotativo)', G.fees.street || 0, 0, 8, 1, '') + slider('fto', 'Pedágio (por passagem; caminhão paga 2,5×)', G.fees.toll ?? 2, 0, 10, 1, '') +
        `<h4>Saúde e educação</h4><p class="sub">Cobrar consultas e mensalidades traz receita, mas pesa no bolso e na felicidade dos mais pobres; a mensalidade reduz a matrícula.</p>` + slider('fh', 'Consulta médica', G.fees.health || 0, 0, 10, 1, '$') + slider('fe', 'Mensalidade escolar (dia)', G.fees.edu || 0, 0, 10, 1, '$') +
        `<h4>Parcerias público-privadas</h4>` + (msUnlocked(FEATURES.ppp) ?
          swc('pp_garbage', 'Conceder a coleta de lixo', G.priv.garbage, 'A empresa paga construção e salários; a tarifa sobe 60% e a cidade fica com 20% dela') +
          swc('pp_transport', 'Conceder os ônibus', G.priv.transport, 'A empresa opera de graça; passagem 40% mais cara e a cidade fica com 15%') : locked(FEATURES.ppp));
    }
    if (PTAB === 'emp') {
      if (!msUnlocked(FEATURES.loans)) return locked(FEATURES.loans);
      const rt = curRating(), debt = G.loans.reduce((a, l) => a + l.left, 0);
      return `<div class="kv"><span>Nota de crédito</span><b class="big">${rt.k}</b><span>Pontuação</span><b>${Math.round(G.ratingScore)} / 100</b><span>Juros oferecidos</span><b>${rt.max ? rt.rate + '% ao ano' : 'nenhum banco empresta'}</b><span>Limite disponível</span><b>${money(Math.max(0, rt.max - debt))}</b></div>
        <p class="sub">A nota sobe com superávit, caixa saudável, pouca dívida e baixo desemprego.</p>
        <div class="row">${[[20000, 24], [60000, 48], [150000, 120]].map(([a, m]) => `<button class="loan" data-a="${a}" data-m="${m}" ${!rt.max ? 'disabled' : ''}>${money(a)} em ${m} meses</button>`).join('')}</div>
        <h4>Empréstimos ativos</h4>${G.loans.length ? `<table><tr><th>Saldo</th><th>Juros</th><th>Parcela</th><th>Meses</th><th></th></tr>${G.loans.map((l, k) => `<tr><td>${money(l.left)}</td><td>${l.rate}%</td><td>${money(l.pay)}</td><td>${l.monthsLeft}</td><td><button class="payoff" data-k="${k}">Quitar</button></td></tr>`).join('')}</table>` : '<p class="sub">Nenhum.</p>'}`;
    }
    if (PTAB === 'prod') return renderProduction();
    if (PTAB === 'fluxo') return renderMoneyFlow();
    if (PTAB === 'pol') {
      if (!msUnlocked(FEATURES.policies)) return locked(FEATURES.policies);
      return Object.entries(POLICIES).map(([k, p]) => swc('po_' + k, p.n, G.pol[k], p.d + (p.cost ? ' · Custo: ' + p.cost : ''))).join('');
    }
    if (PTAB === 'dist') {
      if (!msUnlocked(FEATURES.districts)) return locked(FEATURES.districts);
      return `<p>Crie distritos na ferramenta <b>Distritos</b> e aplique regras só a eles.</p>` + (G.districts.length ? G.districts.map((d, k) => `<div style="border:1px solid var(--line);border-radius:8px;padding:8px;margin:8px 0"><div class="row" style="margin:0 0 6px"><i style="width:14px;height:14px;border-radius:3px;background:${DIST_COLS[k % DIST_COLS.length]};align-self:center"></i><input type="text" class="dname" data-k="${k}" value="${esc(d.name)}" maxlength="20"></div>` +
        Object.entries(DPOL).map(([pk, p]) => swc(`dp_${k}_${pk}`, p.n, pk === 'incentive' ? d.pol.incentive > G.monthCount : d.pol[pk], p.d + (pk === 'incentive' && d.pol.incentive > G.monthCount ? ` (restam ${d.pol.incentive - G.monthCount} meses)` : ''))).join('') + '</div>').join('') : '<p class="sub">Nenhum distrito ainda.</p>');
    }
    if (PTAB === 'con') {
      if (!msUnlocked(FEATURES.contracts)) return locked(FEATURES.contracts);
      return `<p>Venda energia às cidades vizinhas com preço fixo. Se faltar energia, você paga multa do dobro do valor pelo que não entregar.</p><h4>Ofertas</h4>` +
        (G.offers.length ? G.offers.map(o => `<div class="row"><span style="flex:1">${o.mw} MW por ${o.months} meses a $${o.price}/MW/dia = ${money(o.mw * o.price * 30)}/mês</span><button class="offer" data-id="${o.id}">Assinar</button></div>`).join('') : '<p class="sub">Nenhuma oferta este mês.</p>') +
        `<h4>Contratos ativos</h4>` + (G.contracts.length ? G.contracts.map(c => `<div>${c.mw} MW · $${c.price}/MW/dia · ${c.monthsLeft} meses${c.short ? ' · <span class="neg">entregando menos que o contratado</span>' : ''}</div>`).join('') : '<p class="sub">Nenhum.</p>') +
        `<p class="sub">Sobra de energia agora: ${Math.round(R.power.prod - R.power.cons)} MW</p>`;
    }
  }
  if (PANEL === 'stats' && PTAB === 'clima') return renderClimate();
  if (PANEL === 'stats' && PTAB === 'hap') return renderHappiness();
  if (PANEL === 'stats' && PTAB === 'tur') return renderTourism();
  if (PANEL === 'stats') {
    if (PTAB === 'graf') {
      const h = G.hist, last = a => a.length ? a[a.length - 1] : 0;
      const ch = (k, n, fmt) => `<div class="chart"><span>${n}</span><b>${fmt(last(h[k] || []))}</b><canvas data-h="${k}"></canvas></div>`;
      const per = R.chartN || 120;
      return (h.pop.length < 2 ? '<p class="sub">Os gráficos ganham pontos a cada mês de jogo.</p>' : '') + `<div class="row" style="gap:4px;margin-bottom:6px">Período: ${[[12, '1 ano'], [60, '5 anos'], [120, '10 anos']].map(([n, t]) => `<button class="mini${per === n ? ' on' : ''}" data-chn="${n}">${t}</button>`).join('')}</div><div class="charts">${ch('pop', 'População', v => Math.round(v).toLocaleString('pt-BR'))}${ch('cash', 'Caixa', money)}${ch('net', 'Lucro do mês', money)}${ch('unemp', 'Desemprego', v => pct(v))}${ch('happy', 'Felicidade', v => Math.round(v) + '%')}${ch('cpi', 'Índice de preços', v => v.toFixed(3))}${ch('exp', 'Exportações/mês', money)}${ch('imp', 'Importações/mês', money)}${ch('traffic', 'Fluidez do trânsito', v => pct(v))}${ch('births', 'Nascimentos/mês', v => v)}${ch('deaths', 'Mortes/mês', v => v)}${ch('tour', 'Turistas/dia', v => Math.round(v))}${ch('edu', 'Com ensino médio ou mais', v => pct(v))}${ch('poll', 'Poluição média do solo', v => v.toFixed(1))}</div>`;
    }
    if (PTAB === 'pop') {
      const mx = Math.max(1, ...S.ages || [1]);
      return `<div class="kv"><span>Habitantes</span><b>${S.pop}</b><span>Famílias</span><b>${S.hh}</b><span>Força de trabalho</span><b>${S.wf}</b><span>Empregados</span><b>${S.emp}</b><span>Desempregados</span><b>${S.un}</b><span>Trabalhando abaixo da formação</span><b>${S.under}</b><span>Vagas abertas</span><b>${S.vac ? S.vac.reduce((a, b) => a + b, 0) : 0}</b><span>Estudantes</span><b>${S.students}</b><span>Saíram da cidade (total)</span><b>${G.leftCity || 0}</b></div>
        <h4>Pirâmide etária</h4>${(S.ages || []).map((n, k) => bar(k * 10 + (k === 9 ? '+' : '–' + (k * 10 + 9)) + ' anos', n, mx, k >= 7 ? '#c98bff' : k < 2 ? '#7fd3e0' : '#5cb85c', n)).join('')}
        <p class="sub">Muitos idosos da mesma faixa anunciam uma onda de mortes: prepare cemitérios e crematórios.</p>
        <h4>Escolaridade</h4>${EDU.map((e, k) => bar(e, S.eduCount[k], S.pop, '#f09a3e', S.eduCount[k])).join('')}
        <h4>Vagas abertas por escolaridade exigida</h4>${EDU.map((e, k) => bar(e, S.vac[k], Math.max(1, ...S.vac), '#4a8ef0', S.vac[k])).join('')}
        <h4>Desempregados por escolaridade</h4>${EDU.map((e, k) => bar(e, S.unByE[k], Math.max(1, ...S.unByE), '#ff5a4d', S.unByE[k])).join('')}
        <h4>Riqueza das famílias</h4>${WEALTH.map((w, k) => bar(w, S.wealth[k], S.hh, ramp(k / 4), S.wealth[k])).join('')}<p class="sub">${S.highRent} famílias reclamam de aluguel alto.</p>`;
    }
    if (PTAB === 'mob') {
      const tot = Math.max(1, S.cars + S.bus + S.walk + (S.bike || 0));
      return `<div class="kv"><span>Fluidez do trânsito</span><b>${pct(R.flow)}</b><span>Passageiros de ônibus/dia</span><b>${Math.round(R.busRiders || 0)}</b><span>Ônibus em operação</span><b>${Math.round(R.buses || 0)}</b><span>Espera média no ponto</span><b>${Math.round(R.busWait || 0)} min</b><span>Vagas (rua + garagens)</span><b>${Math.round(R.parkSup || 0)}</b><span>Carros estacionando/dia</span><b>${Math.round(R.parkDem || 0)}</b><span>Pedágios/dia</span><b>${money(R.tollRev || 0)}</b><span>Acidentes no mês</span><b>${R.accN || 0}</b></div>
        <h4>Como os trabalhadores se deslocam (amostra)</h4>${bar('Carro', S.cars, tot, '#ff6b4a', pct(S.cars / tot))}${bar('Ônibus', S.bus, tot, '#f2c230', pct(S.bus / tot))}${bar('A pé', S.walk, tot, '#7fe07f', pct(S.walk / tot))}${bar('Bicicleta', S.bike || 0, tot, '#2ea05a', pct((S.bike || 0) / tot))}
        <h4>Como cada um escolhe a rota</h4><p class="sub">Custo total = <b>tempo</b> (distância, velocidade, congestionamento) + <b>conforto</b> (conversões, rodovia sem rampa, procurar vaga) + <b>dinheiro</b> (combustível, pedágio, estacionamento), pesados pelo <b>comportamento</b>: com pressa paga para chegar antes, econômico desvia do pedágio, turista evita conversões, caminhão de carga valiosa prefere a rota rápida.</p>
        <p class="sub">Cada trabalhador compara tempo, dinheiro e desconforto. Famílias pobres pesam mais o preço; ricas pesam mais o tempo. Pontos de ônibus perto de casa e do trabalho, passagem barata e estacionamento caro tiram carros da rua.</p>`;
    }
  }
  if (PANEL === 'views') {
    const groups = {}; for (const [k, v] of Object.entries(VIEWS)) (groups[v.g] = groups[v.g] || []).push([k, v]);
    return `<p>Escolha um mapa para pintar a cidade com dados. Clique de novo para voltar à vista normal.</p>` + Object.entries(groups).map(([g, vs]) => `<h4>${g}</h4><div class="vgrid">${vs.map(([k, v]) => `<button data-v="${k}" class="${VIEW === k ? 'on' : ''}">${v.n}</button>`).join('')}</div>`).join('');
  }
  if (PANEL === 'prog') return renderProgress(PTAB);
  if (PANEL === 'trans') return renderTransport(PTAB);
  if (PANEL === 'social') return renderSocial();
  if (PANEL === 'msgs') return issueSummary() + (G.msgs.length ? G.msgs.map(m => `<div class="msg ${m.type}"><small>${m.d}</small>${esc(m.txt)}</div>`).join('') : '<p class="sub">Sem avisos.</p>');
  if (PANEL === 'menu') {
    return `<div class="row"><button id="mSave" class="pri">Salvar agora</button><button id="mLoad">Carregar salvo</button></div>
      <p class="sub">A cidade também é salva sozinha a cada mês de jogo, neste navegador.</p>
      <h4>Novo jogo e mapas</h4><div class="row"><button id="mNew" class="pri">Novo jogo…</button><button id="mEdit">Editor de mapas</button><button id="mEditCur">Abrir este mapa no editor</button></div>
      <h4>Visão</h4><div class="row"><label><input type="checkbox" id="vRelief" ${VOPT.relief ? 'checked' : ''}> Relevo</label><label><input type="checkbox" id="vEdge" ${VOPT.edge ? 'checked' : ''}> Mover pelas bordas da tela</label></div>
      <h4>Código da cidade</h4><p class="sub">Copie para guardar ou levar para outro aparelho; cole um código para carregar.</p>
      <div class="row"><button id="mCopy">Copiar código</button><button id="mPaste">Carregar código colado</button></div><textarea id="mCode" rows="3" style="width:100%;background:#141b22;color:var(--ink);border:1px solid var(--line);border-radius:6px;margin-top:6px;font-size:12px" placeholder="Cole aqui um código de cidade"></textarea>
      <h4>Como jogar</h4><ul style="padding-left:18px;margin:0">
      <li>Arraste com o botão direito (ou com Inspecionar) para mover; WASD/setas também movem, Q/E giram a visão 90°, a roda do mouse ou a pinça dão zoom no ponto do cursor. Espaço pausa, 1–4 mudam a velocidade, Esc cancela, B demole.</li>
      <li>Como no Cities: Skylines II, um ciclo de dia e noite é um mês: cerca de 12 min reais na velocidade 1, 6 na 2, 3 na 3 e 1,5 na 4 (ultra). A cada 3 meses muda a estação.</li>
      <li>Prédios só crescem em zonas encostadas numa rua (rodovias não dão acesso). Precisam de energia, água e esgoto para não abandonar.</li>
      <li>Energia passa por ruas, prédios e linhas de transmissão. A água chega pelos canos sob as ruas ligadas a uma bomba.</li>
      <li>Sem rio por perto? Construa um poço artesiano sobre os veios do mapa Água subterrânea. Ele rende conforme o aquífero embaixo, esgota se superexplorado e se contamina com indústria ou aterro em cima.</li>
      <li>A água tem correnteza (veja as setas no mapa de esgoto): esgoto lançado rio acima de uma bomba contamina a água e adoece a população. No mar a corrente costeira também espalha o esgoto.</li>
      <li>Prédios sobem de nível quando famílias e empresas têm sobra de dinheiro depois do aluguel, impostos e contas.</li>
      <li>Clique em um prédio para ver moradores e trabalhadores; clique num morador para ver a rotina e segui-lo.</li></ul>`;
  }
  return '';
}

function bindPanel() {
  document.querySelector('.menus').onclick = e => { const b = e.target.closest('button'); if (b) openPanel(b.dataset.p); };
  $('pClose').onclick = closePanel;
  $('pTabs').onclick = e => { const b = e.target.closest('button'); if (b) openPanel(PANEL, b.dataset.t); };
  const body = $('pBody');
  body.addEventListener('input', e => {
    if (transportInput(e.target)) { const lab = document.getElementById(e.target.id + 'V'); if (lab) lab.textContent = e.target.value + (e.target.id.startsWith('lp_') ? '$' : ''); return; }
    const el = e.target, id = el.id, v = +el.value;
    if (el.type === 'range') { const out = $(id + 'V'); if (out) out.textContent = v + (out.textContent.match(/[%]$/) ? '%' : ''); }
    if (id.startsWith('b_')) G.budget[id.slice(2)] = v;
    else if (id.startsWith('tr_')) G.tax.res[+id.slice(3)] = v;
    else if (id.startsWith('tcr_')) { G.tax.comR[+id.slice(4)] = v; syncTaxAvg(); }
    else if (id.startsWith('ti_')) { G.tax.ind[+id.slice(3)] = v; syncTaxAvg(); }
    else if (id === 'fp') G.fees.power = v; else if (id === 'fw') G.fees.water = v; else if (id === 'fg') G.fees.garbage = v;
    else if (id === 'ff') G.fees.fare = v; else if (id === 'fk') G.fees.parking = v; else if (id === 'fst') G.fees.street = v; else if (id === 'fto') G.fees.toll = v; else if (id === 'fh') G.fees.health = v; else if (id === 'fhot') G.fees.hotel = v; else if (id === 'fe') G.fees.edu = v;
    else if (el.classList.contains('dname')) { G.districts[+el.dataset.k].name = el.value.slice(0, 20) || 'Distrito'; }
  });
  body.addEventListener('change', e => {
    const el = e.target, id = el.id;
    if (id === 'vRelief') { VOPT.relief = el.checked; saveVOPT(); buildTerrainColors(); return; }
    if (id === 'vEdge') { VOPT.edge = el.checked; saveVOPT(); return; }
    if (id.startsWith('po_')) { G.pol[id.slice(3)] = el.checked; markDirty(); }
    else if (id.startsWith('pp_')) { G.priv[id.slice(3)] = el.checked; note(el.checked ? 'Serviço concedido à iniciativa privada.' : 'Serviço voltou a ser público.', 'info'); }
    else if (id.startsWith('dp_')) {
      const [, k, pk] = id.split('_'); const d = G.districts[+k];
      if (pk === 'incentive') d.pol.incentive = el.checked ? G.monthCount + 24 : 0; else d.pol[pk] = el.checked;
      renderPanel(true);
    }
  });
  body.addEventListener('click', e => {
    const s = e.target.closest('[data-sf],[data-cit],[data-loc],[data-pet]');
    if (s) { socialClick(s); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (transportClick(b) || climateClick(b)) return;
    if (b.dataset.dev) { const er = buyDev(b.dataset.dev); if (er) toast(er, 'bad'); renderPanel(true); return; }
    if (b.classList.contains('loan')) { const er = takeLoan(+b.dataset.a, +b.dataset.m); if (er) toast(er, 'bad'); renderPanel(true); }
    else if (b.classList.contains('payoff')) { const l = G.loans[+b.dataset.k]; if (G.cash < l.left) toast('Dinheiro insuficiente para quitar', 'bad'); else { G.cash -= l.left; G.loans.splice(+b.dataset.k, 1); renderPanel(true); } }
    else if (b.classList.contains('offer')) { acceptOffer(+b.dataset.id); renderPanel(true); }
    else if (b.dataset.chn) { R.chartN = +b.dataset.chn; renderPanel(true); }
    else if (b.dataset.v) { setView(VIEW === b.dataset.v ? null : b.dataset.v); renderPanel(true); }
    else if (b.id === 'mSave') { toast(saveGame() ? 'Cidade salva.' : 'Não foi possível salvar neste navegador.', 'good'); }
    else if (b.id === 'mLoad') { if (!loadGame()) toast('Nenhuma cidade salva encontrada.', 'bad'); else { toast('Cidade carregada.', 'good'); closePanel(); } }
    else if (b.id === 'mNew') { closePanel(); showNewGame(); }
    else if (b.id === 'mEdit') { closePanel(); openEditor(null); }
    else if (b.id === 'mEditCur') { closePanel(); openEditor(mapFromGame()); }
    else if (b.id === 'mCopy') { const code = serialize(); $('mCode').value = code; navigator.clipboard?.writeText(code).then(() => toast('Código copiado.', 'good'), () => toast('Copie o código da caixa abaixo.', 'info')); }
    else if (b.id === 'mPaste') { try { deserialize($('mCode').value.trim()); toast('Cidade carregada.', 'good'); closePanel(); } catch (er) { toast('Código inválido.', 'bad'); } }
  });
  $('cityName').addEventListener('input', e => { G.name = e.target.value.slice(0, 24); });
}

function setView(v) {
  VIEW = v; if (v !== 'traffic') R.routeSel = -1;
  $('legend').hidden = !v; renderLegend();
  if (PANEL === 'views') renderPanel(true);
}
function renderLegend() {
  if (!VIEW) return; const v = VIEWS[VIEW];
  const cap = v.cap ? v.cap() : null;
  let extra = '';
  if (VIEW === 'districts') extra = G.districts.map((d, k) => `<div class="lg"><i style="background:${DIST_COLS[k % DIST_COLS.length]}"></i>${esc(d.name)}</div>`).join('') || '<div class="lg">Nenhum distrito</div>';
  $('legend').innerHTML = `<div class="row" style="margin:0;align-items:center"><h4 style="flex:1;margin:0">${v.n}</h4><button class="x" id="lgX" aria-label="Fechar mapa">×</button></div>${v.info ? `<div style="font-size:12px;margin:4px 0">${v.info()}</div>` : ''}${cap !== null ? `<div class="cap"><i style="width:${clamp(cap, 0, 1) * 100}%;background:${cap < 1 ? 'var(--bad)' : cap < 1.15 ? '#f1c40f' : 'var(--good)'}"></i></div>` : ''}${v.lg.map(([c, n]) => `<div class="lg"><i style="background:${c}"></i>${n}</div>`).join('')}${extra}`;
  $('lgX').onclick = () => setView(null);
}

// ---------- Inspetor ----------
function renderInsp() {
  const el = $('insp');
  if (R.selAgent) { renderAgent(el, R.selAgent); return; }
  if (!R.sel && R.routeSel < 0) { el.hidden = true; return; }
  el.hidden = false;
  if (R.routeSel >= 0) {
    const i = R.routeSel, trips = R.trips.filter(t => t.p.includes(i)), cnt = m => trips.filter(t => t.m === m).length;
    el.innerHTML = `<button class="x" style="float:right" id="iX">×</button><h3>${ROADS[G.t.road[i]] ? ROADS[G.t.road[i]].n : 'Via'}</h3><div class="sub">Rotas que passam por aqui (amostra de hoje)</div>
      <div class="kv"><span>Volume diário estimado</span><b>${Math.round(R.loadPrev[i])} veículos</b><span>Uso da capacidade</span><b>${pct(congestion(i))}</b><span>Conservação</span><b>${pct(G.t.cond[i])}</b></div>
      ${bar('Carros', cnt('car'), trips.length, '#ff6b4a', cnt('car'))}${bar('Caminhões', cnt('truck'), trips.length, '#b07cff', cnt('truck'))}${bar('Ônibus', cnt('bus'), trips.length, '#f2c230', cnt('bus'))}`;
    $('iX').onclick = () => { R.routeSel = -1; renderInsp(); };
    return;
  }
  if (R.sel.c !== undefined) { renderCitizen(el, G.cits[R.sel.c]); return; }
  const b = G.blds[R.sel.b]; if (!b) { R.sel = null; el.hidden = true; return; }
  const i = idx(b.x, b.y);
  let h = `<button class="x" style="float:right" id="iX">×</button><h3>${esc(bName(b))}</h3>`;
  const iss = [];
  if (!b.pw) iss.push('Sem energia'); if (b.type === 'Z' && !b.wt) iss.push('Sem água'); if (b.type === 'Z' && !b.sw) iss.push('Sem esgoto');
  if (b.garb > 25) iss.push('Lixo acumulado'); if (b.dead) iss.push(b.dead + ' falecido(s) aguardando'); if (b.fire) iss.push('Pegando fogo!'); if (b.ab) iss.push('Abandonado: ' + (b.abWhy || ''));
  if (b.type === 'Z') {
    const k = kindOf(b), d = G.t.dist[i] ? G.districts[G.t.dist[i] - 1].name : '';
    h += `<div class="sub">${ZONES[b.z].n} · nível ${b.lv}/${ZONES[b.z].maxL}${d ? ' · ' + esc(d) : ''} · valor da terra ${Math.round(G.t.lv[i])}</div>`;
    if (k === 'R') {
      const hhs = b.hh.map(id => G.hhs[id]).filter(Boolean), cits = hhs.flatMap(x => x.m.map(id => G.cits[id])).filter(Boolean);
      const edu = [0, 0, 0, 0]; cits.forEach(c => edu[c.e]++);
      if (hhs.some(x => x.highRent)) iss.push('Aluguel alto');
      const hap = hhs.length ? hhs.reduce((a, x) => a + x.hap, 0) / hhs.length : 0;
      const nextC = b.lv < 5 ? LVCOST_R[b.lv - 1] * (ZRES[b.z] || ZRES[1]).lvc : 0;
      h += `<div class="kv"><span>Famílias</span><b>${hhs.length} / ${capOf(b)}</b><span>Moradores</span><b>${cits.length}</b><span>Felicidade</span><b>${Math.round(hap)}%</b><span>Aluguel por família</span><b>${money(bRent(b) / capOf(b))}/dia</b><span>Consumo</span><b>${bPower(b).toFixed(1)} MW · ${bWater(b).toFixed(1)} m³</b><span>Lixo</span><b>${Math.round(b.garb)} ton</b><span>Criminalidade</span><b>${Math.round(b.crime || 0)}</b><span>Escolaridade</span><b>${edu.join(' / ')}</b></div>`;
      if (nextC) h += `<div class="sub" style="margin-top:6px">Reforma para o nível ${b.lv + 1}: ${money(b.xp)} de ${money(nextC)}</div><div class="cap"><i style="width:${clamp(b.xp / nextC, 0, 1) * 100}%;background:var(--good)"></i></div>`;
      h += `<h4 style="margin:8px 0 4px;font-size:13px;color:var(--mut)">Moradores</h4>` + hhs.map(x => `<div style="font-size:12px;margin:3px 0"><b>${WEALTH[wealthClass(x.cash)]}</b> · caixa ${money(x.cash)} · sobra ${money(x.sur)}/dia<br>${x.m.map(id => G.cits[id]).filter(Boolean).map(c => `<button class="lnk" data-c="${c.id}">${esc(c.n.split(' ')[0])} (${c.a})</button>`).join(', ')}</div>`).join('');
    } else if (b.co) {
      const co = b.co, f = [0, 0, 0, 0]; b.wk.forEach(id => { const c = G.cits[id]; if (c) f[c.jr]++; });
      if (co.k === 'C' && co.util < 0.45) iss.push('Poucos clientes'); if (!b.wk.length) iss.push('Sem trabalhadores'); if (co.eduF !== undefined && co.eduF < 0.75) iss.push('Falta de trabalhadores escolarizados (eficiência ' + pct(0.6 + 0.4 * co.eduF) + ')'); if (co.cut) iss.push(co.cut + ' vaga(s) cortada(s) pelo prejuízo');
      const nextC = b.lv < 5 ? LVCOST_B[b.lv - 1] * (isHiBiz(b) ? 2 : 1) : 0;
      const prodTxt = co.k === 'C' ? `Vende ${Math.round(co.q || 0)} unid./dia (${pct(co.util || 0)} da capacidade)` : `Produz ${(co.q || 0).toFixed(1)} de ${RES[co.r]}/dia`;
      h += `<div class="sub">${prodTxt}${co.syn ? ' · sinergia com indústrias vizinhas' : ''}</div><div class="kv"><span>Receita</span><b>${money(co.rev || 0)}</b><span>Insumos</span><b>−${money(co.inp || 0).replace('$', '$')}</b><span>Frete</span><b>−${money(co.trans || 0)}</b><span>Salários</span><b>−${money(co.wages || 0)}</b><span>Aluguel</span><b>−${money(co.rent || 0)}</b><span>Impostos</span><b>−${money(co.tax || 0)}</b><span>Lucro do dia</span><b class="${(co.last || 0) >= 0 ? 'pos' : 'neg'}">${money(co.last || 0)}</b><span>Caixa da empresa</span><b>${money(co.cash)}</b></div>
        <h4 style="margin:8px 0 4px;font-size:13px;color:var(--mut)">Vagas preenchidas por escolaridade</h4>${EDU.map((e, l) => b.jobs[l] ? bar(e, f[l], b.jobs[l], '#4a8ef0', f[l] + '/' + b.jobs[l]) : '').join('')}`;
      if (nextC) h += `<div class="sub" style="margin-top:6px">Expansão para o nível ${b.lv + 1}: ${money(b.xp)} de ${money(nextC)}</div><div class="cap"><i style="width:${clamp(b.xp / nextC, 0, 1) * 100}%;background:var(--good)"></i></div>`;
      h += `<div style="font-size:12px;margin-top:6px">${b.wk.slice(0, 12).map(id => G.cits[id]).filter(Boolean).map(c => `<button class="lnk" data-c="${c.id}">${esc(c.n.split(' ')[0])}</button>`).join(', ')}</div>`;
    }
  } else {
    const s = SV[b.type], tot = (b.jobs || []).reduce((a, c) => a + c, 0);
    h += `<div class="sub">${BUDGET_KEYS[s.c] || 'Especial'} · eficiência ${pct(b.eff ?? svEff(b))}</div><div class="sub">${svDesc(s)}</div><div class="kv">`;
    if (tot) h += `<span>Servidores</span><b>${b.wk.length} / ${tot}</b>`;
    if (s.store) h += `<span>Aterro ocupado</span><b>${pct(Math.min(1, b.used / s.store))}</b>`;
    if (s.net) h += `<span>Sinal médio na área</span><b>${pct(Math.min(1, R.net[idx(b.x, b.y)] / 0.6))}</b>`;
    if (s.batt) h += `<span>Carga guardada</span><b>${Math.round(G.battE || 0)} de ${Math.round((R.battCap || 0) * 6)}</b>`;
    if (s.hydro) h += `<span>Fluxo do rio</span><b>${pct(hydroFactor(b))}</b>`;
    if (s.cells) h += `<span>Presos</span><b>${G.prisoners || 0} / ${Math.round(prisonCap())}</b>`;
    if (XAREA[b.type]) h += `<span>Área explorada</span><b>${b.xt || 0} quadras · raio ${xareaR(b)}</b><span>Produção</span><b>${(b.xq || 0).toFixed(1)} de ${RES[XAREA[b.type].r]}/dia</b><span>Receita</span><b>${money(b.xv || 0)}/dia</b>`;
    if (SIG[b.type]) h += `<span>Bônus local</span><b>empresas +12% · moradores +4 de felicidade (raio ${SV[b.type].r})</b>`;
    if (b.type === 'recycle') h += `<span>Lixo reciclado (total)</span><b>${Math.round(G.recycled || 0).toLocaleString('pt-BR')} kg</b>`;
    if (s.graves) h += `<span>Túmulos ocupados</span><b>${Math.round(b.used)} / ${s.graves}</b>`;
    if (s.mw) h += `<span>Geração</span><b>${(s.mw * (s.wind ? R.wind[i] : 1) * (b.type === 'solar' ? 0.55 : 1)).toFixed(1)} MW</b>`;
    if (b.type === 'pump') { const w = waterTileNear(b); h += `<span>Qualidade da água captada</span><b class="${w >= 0 && R.wpoll[w] > 0.3 ? 'neg' : ''}">${pct(1 - Math.min(1, w >= 0 ? R.wpoll[w] : 0))}</b>`; }
    if (b.type === 'cityhall' && G.mayor >= 0 && G.cits[G.mayor]) { const m = G.cits[G.mayor]; h += `<span>Prefeito(a)</span><b><button class="lnk" data-c="${m.id}">${esc(m.n)}</button></b><span>Aprovação</span><b>${Math.round(G.approval)}%</b>`; }
    h += `</div>`;
    if (tot) h += EDU.map((e, l) => { const f = b.wk.filter(id => G.cits[id] && G.cits[id].jr === l).length; return b.jobs[l] ? bar(e, f, b.jobs[l], '#4a8ef0', f + '/' + b.jobs[l]) : ''; }).join('');
  }
  if (iss.length) h = h.replace('</h3>', `</h3><div class="issues">${iss.map(x => `<span>${x}</span>`).join('')}</div>`);
  const sv3 = SV[b.type]; if (sv3 && sv3.c !== 'monument' && b.type !== 'busstop' && b.type !== 'park') h += `<div class="row"><button id="iExt" ${(b.ext || 0) >= EXT_MAX ? 'disabled' : ''}>${(b.ext || 0) >= EXT_MAX ? 'Extensões no máximo' : '+ ' + (EXT_N[sv3.c] || 'Extensão') + ' (' + money(extCost(b)) + ')'}</button><small class="sub"> ${b.ext || 0}/${EXT_MAX} extensões · capacidade ${pct(capM(b))}</small></div>`;
  h += `<div class="row"><button id="iDemo">Demolir</button></div>`;
  el.innerHTML = h;
  $('iX').onclick = () => { R.sel = null; renderInsp(); };
  $('iDemo').onclick = () => { bulldoze(b.x, b.y); R.sel = null; renderInsp(); };
  if ($('iExt')) $('iExt').onclick = () => { const er = addExtension(b); if (er) toast(er, 'bad'); renderInsp(); };
  el.querySelectorAll('[data-c]').forEach(x => x.onclick = () => { R.sel = { c: +x.dataset.c, from: b.id }; renderInsp(); });
}
function renderAgent(el, a) {
  el.hidden = false;
  const I = agentInfo(a), c = I.c;
  const who = c ? `<a class="lnk" data-ac="${c.id}">${esc(c.n)}</a>, ${c.a} anos` : a.svc ? 'Serviço público' : a.m === 'truck' ? (G.blds[a.b] ? esc(bName(G.blds[a.b])) : 'Empresa') : '—';
  el.innerHTML = `<button class="x" style="float:right" id="iX">×</button><h3>${I.kind}</h3><div class="sub">${esc(I.why)}</div>
    <div class="kv"><span>Quem</span><b>${who}</b>
    <span>Saiu de</span><b>${I.from ? `<a class="lnk" data-ab="${I.from.id}">${esc(bName(I.from))}</a>` : 'Fora da cidade'}</b>
    <span>Vai para</span><b>${I.to ? `<a class="lnk" data-ab="${I.to.id}">${esc(bName(I.to))}</a>` : 'Fora da cidade'}</b>
    <span>Chegada em</span><b>~${I.eta} min</b>${a.pf !== undefined && !a.fly ? (() => { const rb = routeBreak(a.p, a.pf); return `<span>Comportamento</span><b>${RPROF[a.pf].n}</b><span>Tempo da rota</span><b>${Math.round(rb.t)} min</b><span>Conforto</span><b>${rb.turns} conversões</b><span>Dinheiro</span><b>${money(rb.m)}${rb.toll ? ' (pedágio ' + money(rb.toll) + ')' : ''}</b>`; })() : ''}${a.yd ? '<span>Agora</span><b>Dando passagem a um veículo de emergência</b>' : a.lo < -0.05 ? '<span>Agora</span><b>Mudou de faixa para fugir do trânsito</b>' : ''}</div>
    <div class="row"><button id="iFollowA" class="${R.followAg === a ? 'on' : ''}">${R.followAg === a ? 'Seguindo' : 'Seguir este veículo'}</button></div>
    <p class="sub">Cada veículo e pedestre na tela é uma amostra de uma viagem real da simulação.</p>`;
  $('iFollowA').onclick = () => { R.followAg = R.followAg === a ? null : a; renderInsp(); };
  $('iX').onclick = () => { R.selAgent = null; renderInsp(); };
  el.querySelectorAll('[data-ac]').forEach(x => x.onclick = () => { R.selAgent = null; R.sel = { c: +x.dataset.ac }; renderInsp(); });
  el.querySelectorAll('[data-ab]').forEach(x => x.onclick = () => { const b = G.blds[+x.dataset.ab]; if (!b) return; R.selAgent = null; R.sel = { b: b.id }; camTo(b.x + b.w / 2, b.y + b.h / 2); renderInsp(); });
}
function renderCitizen(el, c) {
  if (!c) { el.innerHTML = '<button class="x" style="float:right" id="iX">×</button><p>Esta pessoa não vive mais na cidade.</p>'; $('iX').onclick = () => { R.sel = null; renderInsp(); }; return; }
  const hh = G.hhs[c.hh], home = hh && G.blds[hh.b], work = c.job >= 0 ? G.blds[c.job] : null;
  const status = c.st === 'uni' ? 'Universitário(a)' : c.st === 'esc' ? 'Estudante' : c.a >= 65 ? 'Aposentado(a)' : c.a < 18 ? 'Menor de idade' : work ? (SV[work.type] ? 'Servidor(a) público(a)' : 'Empregado(a)') : 'Desempregado(a)';
  const isMayor = G.mayor === c.id;
  R.selCit = c.id;
  // onde está agora: viagem em andamento na tela, ou pela hora do dia e o turno
  const now = (() => {
    const ag = R.agents.find(a => a.c === c.id && a.p && a.i < a.p.length);
    if (ag) { const to = ag.to !== undefined ? G.blds[ag.to] : null; return 'A caminho de ' + (to ? esc(bName(to)) : 'casa'); }
    const h = G.hour, sch = c.st ? (c.st === 'uni' ? 'Na faculdade' : 'Na escola') : '';
    if (c.st && h >= 7 && h < 15) return sch;
    if (work) { const on = c.ns ? (h >= 22 || h < 6) : (h >= 8 && h < 17); if (on) return 'No trabalho em ' + esc(bName(work)); }
    if (h >= 18 && h < 21 && hash(c.id + G.day) < 0.25) return 'Passeando no bairro';
    return h >= 23 || h < 6 ? 'Dormindo em casa' : 'Em casa';
  })();
  el.innerHTML = `<button class="x" style="float:right" id="iX">×</button><h3>${esc(c.n)}</h3><div class="sub">${c.a} anos · ${EDU[c.e]} · ${status}${isMayor ? ' · Prefeito(a) da cidade' : ''}</div>
    <div class="kv"><span>Saúde</span><b>${Math.round(c.h)}%</b><span>Família</span><b>${hh ? WEALTH[wealthClass(hh.cash)] + ' · felicidade ' + Math.round(hh.hap) + '%' : '—'}</b>
    <span>Mora em</span><b>${home ? `<button class="lnk" data-b="${home.id}">${esc(bName(home))}</button>` : '—'}</b>
    <span>Agora</span><b>${now}</b>
    <span>Trabalha em</span><b>${work ? `<button class="lnk" data-b="${work.id}">${esc(bName(work))}</button>${c.ns ? ' (turno da noite)' : ''}` : '—'}</b>
    ${work ? `<span>Cargo exige</span><b>${EDU[c.jr]}${c.jr < c.e ? ' (abaixo da formação)' : ''}</b><span>Salário</span><b>${money(WAGE[c.jr] * G.wageIdx)}/dia</b><span>Deslocamento</span><b>${c.mode === 'bus' && lineById(c.tl) ? esc(lineById(c.tl).name) + (lineById(c.tl2) ? ' + ' + esc(lineById(c.tl2).name) : '') : ({ car: 'Carro', bus: 'Ônibus', walk: 'A pé', ride: 'Carona', taxi: 'Táxi', bike: 'Bicicleta' })[c.mode] || '—'} · ${Math.round(c.cm)} min</b>` : ''}${c.under ? `<span>Subemprego</span><b class="neg">${c.under} mês(es) sem vaga à altura · pode emigrar</b>` : ''}</div>
    ${hhFactorsHTML(hh)}${thoughtsHTML(c)}
    <h4 style="margin:8px 0 4px;font-size:13px;color:var(--mut)">Diário</h4><ul class="log">${c.log.map(l => `<li>${esc(l)}</li>`).join('') || '<li>Nada registrado ainda.</li>'}</ul>
    <div class="row"><button id="iFollow" class="${G.follow === c.id ? 'on' : ''}">${G.follow === c.id ? 'Seguindo' : 'Seguir este cidadão'}</button>${R.sel.from !== undefined ? '<button id="iBack">Voltar ao prédio</button>' : ''}</div>`;
  $('iX').onclick = () => { R.sel = null; renderInsp(); };
  $('iFollow').onclick = () => { G.follow = G.follow === c.id ? -1 : c.id; renderInsp(); };
  if ($('iBack')) $('iBack').onclick = () => { R.sel = { b: R.sel.from }; renderInsp(); };
  el.querySelectorAll('[data-b]').forEach(x => x.onclick = () => { const b = G.blds[+x.dataset.b]; R.sel = { b: b.id }; camTo(b.x + b.w / 2, b.y + b.h / 2); renderInsp(); });
}

// ---------- Gráficos ----------
function drawCharts() {
  document.querySelectorAll('canvas[data-h]').forEach(c => {
    const data = (G.hist[c.dataset.h] || []).slice(-(R.chartN || 120)), w = c.clientWidth, h = c.clientHeight, r = devicePixelRatio || 1;
    c.width = w * r; c.height = h * r; const g = c.getContext('2d'); g.scale(r, r);
    if (data.length < 2) return;
    const mn = Math.min(0, ...data), mx = Math.max(...data, mn + 1e-6);
    const X = k => k / (data.length - 1) * (w - 2) + 1, Y = v => h - 3 - (v - mn) / (mx - mn) * (h - 6);
    if (mn < 0) { g.strokeStyle = '#46525d'; g.beginPath(); g.moveTo(0, Y(0)); g.lineTo(w, Y(0)); g.stroke(); }
    g.strokeStyle = '#ff6b4a'; g.lineWidth = 2; g.beginPath(); data.forEach((v, k) => k ? g.lineTo(X(k), Y(v)) : g.moveTo(X(k), Y(v))); g.stroke();
  });
}

// ---------- Avisos ----------
function toast(txt, type) {
  const t = document.createElement('div'); t.className = 'toast ' + (type || ''); t.textContent = txt;
  const box = $('toasts'); box.appendChild(t); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), type === 'bad' ? 7000 : 5000);
}
window.onNote = (txt, type) => { if (type !== 'info' || txt.startsWith('Bombeiros') === false) toast(txt, type); if (type === 'bad') R.unread = (R.unread || 0) + 1; };
window.onMilestone = () => { if (CAT) renderPalette(); };

// resumo dos alertas sobre os prédios (mesmos ícones do mapa)
function issueSummary() {
  const iss = R.issues || {}, keys = Object.keys(ISSUE).filter(k => iss[k]);
  if (!keys.length) return '<p class="sub">Nenhum prédio com alerta agora.</p>';
  return `<h4>Alertas nos prédios</h4><div class="isslist">${keys.sort((a, b) => iss[b] - iss[a]).map(k => `<span><i style="background:${ISSUE[k][1]}">${ISSUE[k][0]}</i>${ISSUE[k][2]} <b>${iss[k]}</b></span>`).join('')}</div><h4>Avisos</h4>`;
}

// ---------- Produção e fluxo do dinheiro ----------
function renderProduction() {
  const p = G.mk.prev, P = G.mk.price, cnt = {};
  for (const b of G.blds) if (b && b.co && b.co.r !== undefined && !b.ab) cnt[b.co.r] = (cnt[b.co.r] || 0) + 1;
  const row = r => { const d = p.S[r] - p.D[r], pr = P[r] / BASE_PRICE[r] - 1; return `<tr><td><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${RES_COL[r]};margin-right:5px"></i>${RES[r]}</td><td>${cnt[r] || 0}</td><td>${Math.round(p.S[r])}</td><td>${Math.round(p.D[r])}</td><td class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : ''}${Math.round(d)}</td><td>${money(P[r])}<small class="${pr >= 0 ? 'pos' : 'neg'}"> ${pr >= 0 ? '▲' : '▼'}${Math.round(Math.abs(pr) * 100)}%</small></td></tr>`; };
  const tb = (t, list, note) => `<h4>${t}</h4><p class="sub">${note}</p><table class="prod"><tr><th>Recurso</th><th>Empresas</th><th>Produz</th><th>Consome</th><th>Saldo</th><th>Preço</th></tr>${list.map(row).join('')}</table>`;
  const chain = IND.map(r => `<span class="chip" style="border-color:${RES_COL[r]}">${(RECIPE[r] || []).map(([q]) => RES[q]).join(' + ')} → <b>${RES[r]}</b></span>`).join(' ');
  return `<p>Produção e consumo de ontem. Saldo positivo é exportado; déficit é importado, mais caro por causa do frete.</p>
    ${tb('Matérias-primas', RAW, 'Extraídas nas zonas industriais sobre recursos naturais.')}
    ${tb('Indústria', IND, 'Fábricas compram insumos e vendem bens para o comércio ou para fora.')}
    ${tb('Serviços imateriais', IMM, 'Produzidos pelos escritórios; dependem de escolaridade e internet.')}
    <div class="kv" style="margin-top:10px"><span>Varejo: procura × capacidade</span><b>${Math.round(p.rd)} × ${Math.round(p.rc)}</b><span>Exportação</span><b class="pos">${money(p.expV || 0)}/dia</b><span>Importação</span><b class="neg">${money(p.impV || 0)}/dia</b><span>Balança comercial</span><b class="${(p.expV || 0) >= (p.impV || 0) ? 'pos' : 'neg'}">${money((p.expV || 0) - (p.impV || 0))}/dia</b></div>
    <h4>Cadeias produtivas</h4><div class="chips">${chain}</div>`;
}
function renderMoneyFlow() {
  const L = G.lastAcc || G.acc, ti = totalInc(L), te = totalExp(L);
  const inc = [['Imposto residencial', L.inc.res], ['Imposto comercial', L.inc.com], ['Imposto industrial', L.inc.ind], ['Imposto de escritórios', L.inc.off], ['Energia, água e lixo', L.inc.fees], ['Passagens', L.inc.fares], ['Consultas médicas', L.inc.health || 0], ['Mensalidades escolares', L.inc.edu || 0], ['Estacionamento', L.inc.parking], ['Pedágios', L.inc.tolls || 0], ['Contratos', L.inc.contracts], ['Outros (turismo, vendas)', L.inc.other], ['Bônus de marcos', L.inc.bonus || 0], ['Reembolso de demolições', L.inc.refund || 0], ['Empréstimos recebidos', L.inc.loan || 0]].filter(r => r[1] >= 1);
  const exp = [...Object.entries(L.exp.svc).map(([k, v]) => [BUDGET_KEYS[k] || ({ industryarea: 'Áreas extrativistas', signature: 'Prédios assinatura', unique: 'Prédios únicos', gov: 'Administração' })[k] || k, v]), ['Manutenção de vias', L.exp.roads], ['Parcelas de empréstimos', L.exp.loans], ['Previdência', L.exp.pension], ['Subsídios (impostos negativos)', L.exp.subsidy], ['Políticas', L.exp.policy], ['Multas de contrato', L.exp.penalty]].filter(r => r[1] >= 1).sort((a, b) => b[1] - a[1]);
  const stack = (rows, tot, cols) => `<div class="stack">${rows.map(([n, v], k) => `<i title="${esc(n)}: ${money(v)}" style="width:${(v / Math.max(1, tot) * 100).toFixed(2)}%;background:${cols[k % cols.length]}"></i>`).join('')}</div>`;
  const ci = ['#3bb273', '#5fd39a', '#2e8b57', '#8fd16a', '#46b5d1', '#7aa6ff', '#c9a0ff', '#ffd166', '#e0e0a0', '#88c', '#aaa'], ce = ['#e15554', '#f08a5d', '#f9b248', '#d94f8a', '#b55ad1', '#8a6cf0', '#5a7bd1', '#c76', '#a55', '#d88', '#aaa', '#999', '#777'];
  const tbl = (rows, tot, cols) => `<table class="flow">${rows.map(([n, v], k) => `<tr><td><i style="background:${cols[k % cols.length]}"></i>${esc(n)}</td><td>${money(v)}</td><td>${Math.round(v / Math.max(1, tot) * 100)}%</td></tr>`).join('')}</table>`;
  const H = R.hhFlow, C = R.coFlow || {};
  const hhT = H && H.n ? `<h4>Orçamento médio de uma família (por dia)</h4><div class="kv"><span>Renda</span><b class="pos">${money(H.inc / H.n)}</b><span>Imposto</span><b>${money(H.tax / H.n)}</b><span>Aluguel</span><b>${money(H.rent / H.n)}</b><span>Energia, água e lixo</span><b>${money(H.util / H.n)}</b><span>Saúde e escola</span><b>${money(H.svc / H.n)}</b><span>Compras no comércio</span><b>${money(H.cons / H.n)}</b><span>Transporte</span><b>${money(H.trans / H.n)}</b><span>Sobra</span><b class="${H.inc - H.tax - H.rent - H.util - H.svc - H.cons - H.trans >= 0 ? 'pos' : 'neg'}">${money((H.inc - H.tax - H.rent - H.util - H.svc - H.cons - H.trans) / H.n)}</b></div>` : '';
  const coT = Object.keys(C).length ? `<h4>Empresas (total de ontem)</h4><table class="flow"><tr><th></th><th>Receita</th><th>Insumos</th><th>Frete</th><th>Salários</th><th>Aluguel</th><th>Imposto</th><th>Lucro</th></tr>${[['C', 'Comércio'], ['I', 'Indústria'], ['X', 'Extração'], ['O', 'Escritórios']].filter(([k]) => C[k]).map(([k, n]) => { const c = C[k]; return `<tr><td>${n} (${c.n})</td><td>${money(c.rev)}</td><td>${money(c.inp)}</td><td>${money(c.trans)}</td><td>${money(c.wages)}</td><td>${money(c.rent)}</td><td>${money(c.tax)}</td><td class="${c.profit >= 0 ? 'pos' : 'neg'}">${money(c.profit)}</td></tr>`; }).join('')}</table>` : '';
  return `<p>Para onde vai cada real da prefeitura (${G.lastAcc ? 'mês passado' : 'este mês até agora'}).</p>
    <div class="kv"><span>Receitas</span><b class="pos">${money(ti)}</b><span>Despesas</span><b class="neg">${money(te)}</b><span>Resultado</span><b class="${ti - te >= 0 ? 'pos' : 'neg'}">${money(ti - te)}</b><span>Obras (fora do resultado)</span><b>${money(L.exp.build || 0)}</b></div>
    <h4>De onde vem</h4>${stack(inc, ti, ci)}${tbl(inc, ti, ci)}<h4>Para onde vai</h4>${stack(exp, te, ce)}${tbl(exp, te, ce)}${hhT}${coT}`;
}
