'use strict';
// ---------- Tela de novo jogo e editor de mapas ----------
const EDIT = { on: false, tool: 'raise', brush: 3, flow: 3, res: 1, name: 'Meu mapa', prev: null, stroke: null };
const KIND_N = { river: 'Vale com rio', bay: 'Litoral (baía)', hills: 'Serra', oil: 'Planície seca', islands: 'Arquipélago', lakes: 'Lagos' };

// ---------- iniciar jogo a partir de um mapa ----------
function startFromMap(M, cityName) {
  EDIT.on = false; document.getElementById('app').classList.remove('editing'); $('edbar').hidden = true;
  newGameFromMap(M); buildTerrainColors(); computeStats(); computeDOut(); trafficDaily();
  if (cityName) G.name = cityName.slice(0, 24);
  const pw = PW, c0 = Math.max(0, Math.floor((pw - 2) / 2));
  cam.x = (c0 + 1) * PLOT - 4; cam.y = (c0 + 1) * PLOT - 2; cam.z = cam.tz = 1; cam.ax = -1;
  $('cityName').value = G.name; R.sel = null; R.selAgent = null; R.routeSel = -1; setView(null);
  addPost({ k: 'news', a: -1, an: paper(), txt: `Fundada a cidade de ${G.name} no mapa "${M.name}". Por enquanto, só a rodovia e muito chão pela frente.` });
  note('Bem-vindo, prefeito! Puxe uma rua a partir da rodovia e zoneie os primeiros bairros.', 'good');
  setSpeed(1);
}
function startNew(seed) { startFromMap(generateMap(Object.assign({}, PRESETS[0], { seed: seed | 0 })), 'Urbia'); }

// ---------- tela "Novo jogo" ----------
let NG = { tab: 'pre', rnd: { size: 64, kind: 'river', water: 0.5, relief: 0.5, res: 0.5, aquifer: 0.5, seed: (Math.random() * 99999) | 0 }, cache: {} };
function showNewGame() {
  setSpeed(0); $('newgame').hidden = false; renderNewGame();
}
function hideNewGame() { $('newgame').hidden = true; if (!EDIT.on) setSpeed(LASTSPEED || 1); }
function presetMap(p) { return NG.cache[p.id] || (NG.cache[p.id] = generateMap(p)); }
function rndOpts() { return Object.assign({ name: 'Aleatório ' + NG.rnd.seed }, NG.rnd); }
function renderNewGame() {
  const el = $('ngBody');
  $('ngTabs').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.t === NG.tab));
  $('ngCont').hidden = !hasSave();
  if (NG.tab === 'pre') {
    el.innerHTML = `<div class="maps">${PRESETS.map(p => `<div class="mapcard"><canvas width="160" height="160" data-pre="${p.id}"></canvas><div><h3>${p.name} <span class="diff d-${p.diff[0]}">${p.diff}</span></h3><p>${p.desc}</p><div class="row"><button class="pri" data-play="${p.id}">Jogar</button><button data-edit="${p.id}">Editar</button></div></div></div>`).join('')}</div>`;
    el.querySelectorAll('canvas[data-pre]').forEach(c => drawMini(c, presetMap(PRESETS.find(p => p.id === c.dataset.pre))));
  } else if (NG.tab === 'rnd') {
    const r = NG.rnd, sl = (id, n, v) => `<label class="sl"><span>${n}</span><input type="range" id="${id}" min="0" max="100" value="${Math.round(v * 100)}"><b id="${id}V">${Math.round(v * 100)}%</b></label>`;
    el.innerHTML = `<div class="rnd"><canvas id="ngPrev" width="220" height="220"></canvas><div class="rndf">
      <label class="sl"><span>Tamanho</span><select id="rSize">${Object.entries(MAP_SIZES).map(([k, n]) => `<option value="${k}" ${+k === r.size ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="sl"><span>Tipo</span><select id="rKind">${Object.entries(KIND_N).map(([k, n]) => `<option value="${k}" ${k === r.kind ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      ${sl('rWater', 'Água', r.water)}${sl('rRelief', 'Relevo', r.relief)}${sl('rRes', 'Recursos', r.res)}${sl('rAq', 'Água subterrânea', r.aquifer)}
      <label class="sl"><span>Semente</span><input type="number" id="rSeed" value="${r.seed}" style="width:8em"><button id="rDice" title="Sortear">🎲</button></label>
      <div class="row"><button class="pri" id="rPlay">Jogar neste mapa</button><button id="rEdit">Abrir no editor</button></div></div></div>`;
    drawMini($('ngPrev'), generateMap(rndOpts()));
  } else {
    const L = savedMaps();
    el.innerHTML = `${L.length ? `<div class="maps">${L.map((m, k) => `<div class="mapcard"><canvas width="160" height="160" data-my="${k}"></canvas><div><h3>${esc(m.name)}</h3><p>${MAP_SIZES[m.size] || m.size} · salvo em ${new Date(m.at).toLocaleDateString('pt-BR')}</p><div class="row"><button class="pri" data-myplay="${k}">Jogar</button><button data-myedit="${k}">Editar</button><button data-mycopy="${k}">Copiar código</button><button data-mydel="${k}">Excluir</button></div></div></div>`).join('')}</div>` : '<p class="sub">Você ainda não salvou mapas. Crie um no editor ou importe um código abaixo.</p>'}
      <h4>Importar código de mapa</h4><textarea id="ngCode" rows="3" placeholder="Cole aqui um código URBIA-MAP2:..."></textarea><div class="row"><button id="ngImport" class="pri">Importar e salvar</button><button id="ngBlank">Editor em branco</button></div>`;
    el.querySelectorAll('canvas[data-my]').forEach(c => { try { drawMini(c, decodeMap(L[+c.dataset.my].code)); } catch (e) { } });
  }
}
function bindNewGame() {
  $('ngTabs').onclick = e => { const b = e.target.closest('button'); if (b) { NG.tab = b.dataset.t; renderNewGame(); } };
  $('ngClose').onclick = hideNewGame;
  $('ngCont').onclick = () => { if (loadGame()) { hideNewGame(); toast('Cidade carregada.', 'good'); } };
  const body = $('ngBody'), city = () => $('ngCity').value.trim() || 'Urbia';
  body.addEventListener('input', e => {
    const id = e.target.id, r = NG.rnd, v = +e.target.value;
    if (id === 'rWater') r.water = v / 100; else if (id === 'rRelief') r.relief = v / 100; else if (id === 'rRes') r.res = v / 100; else if (id === 'rAq') r.aquifer = v / 100;
    else if (id === 'rSeed') r.seed = v | 0; else return;
    const o = $(id + 'V'); if (o) o.textContent = v + '%';
    clearTimeout(NG.tm); NG.tm = setTimeout(() => drawMini($('ngPrev'), generateMap(rndOpts())), 60);
  });
  body.addEventListener('change', e => {
    const id = e.target.id; if (id === 'rSize') NG.rnd.size = +e.target.value; else if (id === 'rKind') NG.rnd.kind = e.target.value; else return;
    drawMini($('ngPrev'), generateMap(rndOpts()));
  });
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, L = savedMaps();
    if (d.play) { $('newgame').hidden = true; startFromMap(presetMap(PRESETS.find(p => p.id === d.play)), city()); }
    else if (d.edit) { $('newgame').hidden = true; openEditor(cloneMap(presetMap(PRESETS.find(p => p.id === d.edit)))); }
    else if (b.id === 'rDice') { NG.rnd.seed = (Math.random() * 99999) | 0; renderNewGame(); }
    else if (b.id === 'rPlay') { $('newgame').hidden = true; startFromMap(generateMap(rndOpts()), city()); }
    else if (b.id === 'rEdit') { $('newgame').hidden = true; openEditor(generateMap(rndOpts())); }
    else if (d.myplay) { try { const M = decodeMap(L[+d.myplay].code); $('newgame').hidden = true; startFromMap(M, city()); } catch (er) { toast(er.message, 'bad'); } }
    else if (d.myedit) { try { const M = decodeMap(L[+d.myedit].code); $('newgame').hidden = true; openEditor(M); } catch (er) { toast(er.message, 'bad'); } }
    else if (d.mycopy) { copyText(L[+d.mycopy].code); }
    else if (d.mydel) { deleteMapLocal(L[+d.mydel].name); renderNewGame(); }
    else if (b.id === 'ngImport') { try { const M = decodeMap($('ngCode').value); saveMapLocal(M); toast(`Mapa "${M.name}" importado.`, 'good'); renderNewGame(); } catch (er) { toast(er.message, 'bad'); } }
    else if (b.id === 'ngBlank') { $('newgame').hidden = true; openEditor(null); }
  });
}
function cloneMap(M) { return decodeMap(encodeMap(M)); }
function copyText(s) {
  const done = () => toast('Código copiado.', 'good');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(s).then(done, () => fallbackCopy(s));
  else fallbackCopy(s);
}
function fallbackCopy(s) {
  const ta = document.createElement('textarea'); ta.value = s; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { }
  ta.remove(); toast(ok ? 'Código copiado.' : 'Não foi possível copiar: selecione o código e copie manualmente.', ok ? 'good' : 'bad');
}

// ---------- editor ----------
const ED_TOOLS = [
  ['pan', 'Mover', '#8aa0b4'], ['raise', 'Elevar', '#b48a5a'], ['lower', 'Rebaixar', '#7a6048'], ['smooth', 'Alisar', '#a8a070'], ['level', 'Nivelar', '#9a8a60'],
  ['river', 'Rio', '#3c8cff'], ['lake', 'Lago', '#2a6fc0'], ['sea', 'Mar', '#1f4f8f'], ['land', 'Terra', '#7dbb5c'],
  ['res', 'Recursos', '#e6d23c'], ['aq', 'Aquífero', '#3c8cff'], ['unaq', 'Tirar aquífero', '#7a8a9a'], ['tree', 'Árvores', '#2f6b2d'], ['untree', 'Tirar árvores', '#6b8f45'],
  ['hwy', 'Rodovia (conexão)', '#cfcfcf'], ['unhwy', 'Apagar rodovia', '#8a8a8a'], ['plot', 'Lote inicial', '#ffd34d'],
];
function openEditor(M) {
  if (!EDIT.on && G) { try { EDIT.prev = serialize(); } catch (e) { EDIT.prev = null; } }
  if (!M) { M = blankMap(64); M.name = 'Meu mapa'; for (let x = 0; x <= 24; x++) setRoad(M, x, 30); genAquifer(M, 7, 0.5); }
  setSpeed(0); EDIT.on = true; EDIT.name = M.name; $('tip').hidden = true;
  newGameFromMap(M, 1); buildTerrainColors(); computeStats();
  R.agents = []; R.trips = [];
  document.getElementById('app').classList.add('editing');
  $('edbar').hidden = false; $('panel').hidden = true; $('insp').hidden = true; $('palette').hidden = true; setView(null);
  cam.x = W / 2; cam.y = H / 2; cam.z = cam.tz = Math.min(0.7, 900 / (W * TW)); cam.ax = -1;
  renderEdBar();
}
function closeEditor() {
  EDIT.on = false; document.getElementById('app').classList.remove('editing'); $('edbar').hidden = true; R.ghost = null; setView(null);
  if (EDIT.prev) { try { deserialize(EDIT.prev); EDIT.prev = null; setSpeed(0); return; } catch (e) { } }
  showNewGame();
}
function editorMap() { const M = mapFromGame(); M.name = EDIT.name || 'Meu mapa'; return M; }
function renderEdBar() {
  const el = $('edbar');
  el.innerHTML = `<div class="edrow"><b class="edt">Editor de mapas</b><input id="edName" value="${esc(EDIT.name)}" maxlength="40" aria-label="Nome do mapa">
    <button id="edSave" class="pri">Salvar</button><button id="edCopy">Copiar código</button><button id="edImp">Importar</button><button id="edPlay" class="pri">Jogar este mapa</button><button id="edExit">Sair</button></div>
    <div class="edrow tools">${ED_TOOLS.map(([k, n, c]) => `<button data-et="${k}" class="${EDIT.tool === k ? 'on' : ''}"><i style="background:${c}"></i>${n}</button>`).join('')}</div>
    <div class="edrow opts">
      <label class="sl"><span>Pincel</span><input type="range" id="edBrush" min="0" max="10" value="${EDIT.brush}"><b id="edBrushV">${EDIT.brush * 2 + 1}</b></label>
      ${EDIT.tool === 'river' ? `<span class="sub">Correnteza:</span>${[[1, '↑ Norte'], [2, '→ Leste'], [3, '↓ Sul'], [4, '← Oeste']].map(([d, n]) => `<button data-ef="${d}" class="${EDIT.flow === d ? 'on' : ''}">${n}</button>`).join('')}` : ''}
      ${EDIT.tool === 'res' ? [[1, 'Solo fértil'], [2, 'Floresta'], [3, 'Minério'], [4, 'Petróleo'], [0, 'Limpar']].map(([d, n]) => `<button data-er="${d}" class="${EDIT.res === d ? 'on' : ''}">${n}</button>`).join('') : ''}
      <span class="sub edhelp">${edHelp()}</span>
    </div>
    <div id="edImpBox" hidden><textarea id="edCode" rows="2" placeholder="Cole um código URBIA-MAP2:..."></textarea><button id="edImpGo" class="pri">Carregar</button></div>`;
}
function edHelp() {
  return {
    pan: 'Arraste para mover. Q/E giram a visão.', raise: 'Clique e arraste para elevar o terreno.', lower: 'Clique e arraste para rebaixar.', smooth: 'Suaviza morros e vales.', level: 'Iguala tudo à altura do ponto onde começou.',
    river: 'Pinte o leito; as setas mostram para onde a água corre (o esgoto segue a correnteza).', lake: 'Água parada: o esgoto só se espalha ao redor.', sea: 'Mar: use pincel grande nas bordas.', land: 'Transforma água em terra.',
    res: 'Pinte recursos naturais para extração.', aq: 'Pinte veios de água subterrânea: poços artesianos rendem conforme o aquífero embaixo.', unaq: 'Remove água subterrânea.', tree: 'Planta árvores.', untree: 'Remove árvores.',
    hwy: 'Arraste uma rodovia; se tocar a borda do mapa vira conexão externa. Passa sobre a água como ponte.', unhwy: 'Arraste para apagar rodovias.', plot: 'Clique nos terrenos que o jogador já possui no início.',
  }[EDIT.tool] || '';
}
function bindEditor() {
  const el = $('edbar');
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.et) { EDIT.tool = d.et; setView(d.et === 'aq' || d.et === 'unaq' ? 'aquifer' : null); cv.style.cursor = d.et === 'pan' ? 'grab' : 'crosshair'; if (d.et === 'sea' && EDIT.brush < 5) EDIT.brush = 6; renderEdBar(); }
    else if (d.ef) { EDIT.flow = +d.ef; renderEdBar(); }
    else if (d.er) { EDIT.res = +d.er; renderEdBar(); }
    else if (b.id === 'edSave') { const M = editorMap(); toast(saveMapLocal(M) ? `Mapa "${M.name}" salvo neste navegador.` : 'Não foi possível salvar.', 'good'); }
    else if (b.id === 'edCopy') copyText(encodeMap(editorMap()));
    else if (b.id === 'edImp') { $('edImpBox').hidden = !$('edImpBox').hidden; }
    else if (b.id === 'edImpGo') { try { openEditor(decodeMap($('edCode').value)); toast('Mapa carregado no editor.', 'good'); } catch (er) { toast(er.message, 'bad'); } }
    else if (b.id === 'edPlay') {
      const M = editorMap(), S = M.size;
      const conn = M.road.some((r, i) => r && (i % S === 0 || i % S === S - 1 || i < S || i >= S * (S - 1)));
      if (!conn) { toast('Desenhe uma rodovia que toque a borda do mapa: é a ligação com o resto do mundo.', 'bad'); return; }
      if (!M.plots.length) { toast('Marque ao menos um terreno como lote inicial.', 'bad'); return; }
      EDIT.prev = null; startFromMap(M, M.name);
    }
    else if (b.id === 'edExit') closeEditor();
  });
  el.addEventListener('input', e => {
    if (e.target.id === 'edName') EDIT.name = e.target.value.slice(0, 40) || 'Meu mapa';
    if (e.target.id === 'edBrush') { EDIT.brush = +e.target.value; $('edBrushV').textContent = EDIT.brush * 2 + 1; }
  });
}

// pincel: aplica na área circular em volta do cursor
function editorStroke(sx, sy, first) {
  const [wx, wy] = s2w(sx, sy), tx = Math.floor(wx), ty = Math.floor(wy), T = EDIT.tool, t = G.t;
  if (first) EDIT.stroke = { h: inb(tx, ty) ? t.elev[idx(tx, ty)] : 0.45, start: [tx, ty] };
  if (T === 'hwy' || T === 'unhwy' || T === 'pan') return;
  if (T === 'plot') { if (first && inb(tx, ty)) { const p = plotOf(tx, ty); G.plots[p] = G.plots[p] ? 0 : 1; } return; }
  // interpola entre o último ponto e o atual para o traço não falhar em movimentos rápidos
  const pts = [[tx, ty]], L = !first && EDIT.last;
  if (L) { const d = Math.hypot(tx - L[0], ty - L[1]), n = Math.min(40, Math.ceil(d / Math.max(1, EDIT.brush * 0.7))); pts.length = 0; for (let s = 1; s <= n; s++) pts.push([Math.round(L[0] + (tx - L[0]) * s / n), Math.round(L[1] + (ty - L[1]) * s / n)]); }
  EDIT.last = [tx, ty];
  const r = EDIT.brush + 0.5; let water = false, terrain = false;
  for (const [cx, cy] of pts)
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    if (!inb(x, y)) continue; const d = Math.hypot(x - cx, y - cy); if (d > r) continue;
    const i = idx(x, y), f = 1 - d / (r + 0.5);
    if (T === 'raise') { t.elev[i] = clamp(t.elev[i] + 0.035 * f, 0.05, 1); terrain = true; }
    else if (T === 'lower') { t.elev[i] = clamp(t.elev[i] - 0.035 * f, 0.05, 1); terrain = true; }
    else if (T === 'level') { t.elev[i] += (EDIT.stroke.h - t.elev[i]) * 0.5 * f; terrain = true; }
    else if (T === 'smooth') { let s = 0, n = 0; for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (inb(x + dx, y + dy)) { s += t.elev[idx(x + dx, y + dy)]; n++; } t.elev[i] += (s / n - t.elev[i]) * 0.5 * f; terrain = true; }
    else if (T === 'river' || T === 'lake' || T === 'sea') { t.ter[i] = 1; t.flow[i] = T === 'river' ? EDIT.flow : 0; t.tree[i] = 0; t.res[i] = 0; if (t.road[i] !== 4) t.road[i] = 0; t.elev[i] = Math.min(t.elev[i], 0.15); water = true; }
    else if (T === 'land') { if (t.ter[i]) { t.ter[i] = 0; t.flow[i] = 0; t.elev[i] = Math.max(t.elev[i], 0.35); water = true; } }
    else if (T === 'aq') { if (!t.ter[i]) { t.aqb[i] = Math.min(255, t.aqb[i] + Math.round(45 * f) + (t.aqb[i] ? 0 : 60)); t.aq[i] = t.aqb[i]; } }
    else if (T === 'unaq') { t.aqb[i] = Math.max(0, t.aqb[i] - Math.round(60 * f)); t.aq[i] = t.aqb[i]; }
    else if (T === 'res') { if (!t.ter[i] && !t.road[i]) { t.res[i] = EDIT.res; if (EDIT.res === 2 && hash(i) < 0.75) t.tree[i] = 1; terrain = true; } }
    else if (T === 'tree') { if (!t.ter[i] && !t.road[i] && hash(i * 3 + G.hour) < 0.7) t.tree[i] = 1; }
    else if (T === 'untree') t.tree[i] = 0;
  }
  if (water) { R.dWater = null; computeWaterDist(); }
  if (water || terrain) buildTerrainColors();
}
function editorEnd(a, b) {
  const T = EDIT.tool;
  if (T === 'hwy' || T === 'unhwy') { for (const [x, y] of lPath(a, b)) { const i = idx(x, y); if (T === 'hwy') { G.t.road[i] = 4; G.t.tree[i] = 0; G.t.res[i] = 0; } else if (G.t.road[i] === 4) G.t.road[i] = 0; } }
  EDIT.stroke = null;
}
function editorGhost(tx, ty) {
  const T = EDIT.tool;
  if (T === 'pan') return null;
  if ((T === 'hwy' || T === 'unhwy') && drag && !drag.pan && drag.start) return { tiles: lPath(drag.start, [tx, ty]).map(([x, y]) => [x, y, true]) };
  if (T === 'plot' || T === 'hwy' || T === 'unhwy') return { tiles: [[tx, ty, true]] };
  return { tiles: [], circle: [tx + 0.5, ty + 0.5, EDIT.brush + 0.5] };
}
function drawEditorOverlay() {
  // lotes iniciais em destaque e conexões externas
  ctx.lineWidth = 3 / cam.z;
  for (let p = 0; p < PW * PW; p++) if (G.plots[p]) { const x = (p % PW) * PLOT, y = ((p / PW) | 0) * PLOT; outline(x, y, x + PLOT, y + PLOT, '#ffd34d', 3); }
  ctx.font = `700 ${Math.max(12, 13 / cam.z)}px Rubik,sans-serif`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  for (let i = 0; i < N; i++) {
    if (G.t.road[i] !== 4) continue; const x = i % W, y = (i / W) | 0;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { const p = P(x + 0.5, y + 0.5, 18); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(p[0] - 46, p[1] - 13, 92, 18); ctx.fillStyle = '#fff'; ctx.fillText('Conexão externa', p[0], p[1]); }
  }
}
