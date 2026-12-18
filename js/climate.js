'use strict';
// ---------- Clima, estações e desastres ----------
// O tempo muda a cada "dia de simulação" (24 passos; 30 por mês visível). Estação = 3 meses.
const CLIMATES = {
  temperado: { n: 'Temperado', t: [26, 18, 9, 18], rain: [0.35, 0.3, 0.3, 0.35], amp: 5, dis: { fire: 1, hail: 1, tornado: 0.6, flood: 1 } },
  tropical: { n: 'Tropical', t: [30, 27, 22, 27], rain: [0.55, 0.35, 0.2, 0.4], amp: 3, dis: { fire: 0.6, hail: 0.5, tornado: 0.3, flood: 1.6 } },
  frio: { n: 'Frio de montanha', t: [19, 9, -4, 9], rain: [0.35, 0.4, 0.45, 0.35], amp: 6, dis: { fire: 0.6, hail: 1.3, tornado: 0.4, flood: 0.8 } },
  arido: { n: 'Semiárido', t: [33, 27, 17, 27], rain: [0.15, 0.08, 0.05, 0.12], amp: 6, dis: { fire: 1.8, hail: 0.4, tornado: 1.2, flood: 0.4 } },
};
const CLIMATE_OF = { vale: 'temperado', baia: 'tropical', serra: 'frio', petro: 'arido', arqui: 'tropical' };
const DIS = {
  fire: { n: 'Incêndio florestal', icon: '🔥' }, hail: { n: 'Chuva de granizo', icon: '🧊' },
  tornado: { n: 'Tornado', icon: '🌪' }, flood: { n: 'Enchente', icon: '🌊' },
};
const climate = () => CLIMATES[G.climate] || CLIMATES.temperado;
const seasonIdx = () => Math.floor(((G.monthCount + 1) % 12) / 3);
function wxInit() {
  if (!G.climate) G.climate = CLIMATE_OF[(PRESETS.find(p => p.name === G.mapName) || {}).id] || 'temperado';
  if (!G.wx) G.wx = { temp: climate().t[seasonIdx()], rain: 0, cloud: 0.3, wind: 1, snow: 0, dry: 0, rain30: 0.3 };
  if (G.disOn === undefined) G.disOn = true;
  if (!R.snowT || R.snowT.length !== N) R.snowT = new Float32Array(N);
}
// novo dia de simulação
function wxDaily() {
  wxInit();
  const C = climate(), s = seasonIdx(), W2 = G.wx, ns = (s + 1) % 4, f = (G.day % MONTH_DAYS) / MONTH_DAYS;
  const base = C.t[s] * (1 - f * 0.33) + C.t[ns] * f * 0.33;            // transição suave entre estações
  W2.temp = W2.temp * 0.5 + (base + (rand() - 0.5) * 2 * C.amp) * 0.5;
  const pr = C.rain[s] * (W2.dry > 20 ? 0.5 : 1);
  W2.rain = rand() < pr ? 0.3 + rand() * 0.7 : 0;
  W2.cloud = Math.min(1, W2.rain ? 0.6 + rand() * 0.4 : rand() * 0.5);
  W2.wind = 0.6 + rand() * 0.8 + (W2.rain ? 0.2 : 0);
  W2.rain30 = W2.rain30 * 0.95 + W2.rain * 0.05;
  W2.dry = W2.rain ? Math.max(0, W2.dry - 3) : W2.dry + 1;                   // dias seguidos sem chuva
  // neve: chuva abaixo de 1 °C acumula; acima de 3 °C derrete
  if (W2.rain && W2.temp < 1) W2.snow = Math.min(1, W2.snow + W2.rain * 0.35); else if (W2.temp > 3) W2.snow = Math.max(0, W2.snow - 0.25);
  snowRoads();
  if (W2.dry === 25) note('Seca: 25 dias sem chuva. Os aquíferos estão baixando e o risco de incêndio florestal aumentou.', 'bad');
  if (G.disOn && G.day > 20) disasterRoll();
  disasterTick();
}
// neve nas vias: acumula com a nevasca e a garagem de manutenção limpa dentro do raio
function snowRoads() {
  const W2 = G.wx, t = G.t, S = R.snowT; let n = 0;
  for (let i = 0; i < N; i++) {
    if (!t.road[i]) { S[i] = 0; continue; }
    if (W2.rain && W2.temp < 1) S[i] = Math.min(1, S[i] + W2.rain * 0.4);
    if (W2.temp > 3) S[i] = Math.max(0, S[i] - 0.3);
    if (R.rdep && R.rdep[i] > 0) S[i] = Math.max(0, S[i] - 0.5 * Math.min(1, R.rdep[i]));
    if (S[i] > 0.3) n++;
  }
  R.snowRoads = n;
  if (n > 40 && !R.snowWarn) { R.snowWarn = 1; note(`Neve bloqueando ${n} trechos de via. Construa garagens de manutenção viária para limpar.`, 'bad'); } else if (n < 10) R.snowWarn = 0;
}
const snowSpeedF = i => R.snowT && R.snowT[i] > 0.1 ? 1 - 0.55 * R.snowT[i] : 1;
// consumo de energia: ar-condicionado no calor, aquecimento no frio
const powerWxF = () => { const T = G.wx ? G.wx.temp : 20; return 1 + Math.max(0, T - 24) * 0.025 + Math.max(0, 12 - T) * 0.02; };
const solarWxF = () => G.wx ? (1 - 0.6 * G.wx.cloud) * [1.15, 0.95, 0.7, 1][seasonIdx()] : 1;
const windWxF = () => G.wx ? G.wx.wind : 1;
const waterWxF = () => G.wx ? 1 + Math.max(0, G.wx.temp - 26) * 0.02 : 1;
// recarga do aquífero depende da chuva; seca prolongada baixa os aquíferos
const rechargeWxF = () => !G.wx ? 1 : G.wx.dry > 20 ? -0.6 : 0.4 + G.wx.rain30 * 2;

// ---------- desastres ----------
function disasterRoll() {
  if (G.dis) return;
  const C = climate(), W2 = G.wx, s = seasonIdx(), D = C.dis;
  const p = {
    fire: 0.004 * D.fire * (W2.dry > 15 ? 3 : 1) * (W2.temp > 28 ? 2 : 1) * (W2.rain ? 0.1 : 1),
    hail: 0.002 * D.hail * (W2.rain ? 2 : 0.1) * (s === 3 || s === 0 ? 1.5 : 0.6),
    tornado: 0.0012 * D.tornado * (s === 3 || s === 0 ? 1.5 : 0.4),
    flood: 0.003 * D.flood * (W2.rain > 0.8 ? 3 : 0) * (W2.rain30 > 0.4 ? 2 : 1),
  };
  for (const k in p) if (rand() < p[k] * (devFx('events') ? 0.9 : 1)) { startDisaster(k); return; }
}
function startDisaster(k, at) {
  const [x, y] = at || (() => { const L = G.blds.filter(b => b && b.type === 'Z'); if (k === 'fire') { const tr = []; for (let i = 0; i < N; i += 7) if (G.t.tree[i] && owned(i % W, (i / W) | 0)) tr.push(i); if (tr.length) { const i = pick(tr); return [i % W, (i / W) | 0]; } } if (k === 'flood') { const ws = []; for (let i = 0; i < N; i += 5) if (G.t.ter[i] && owned(i % W, (i / W) | 0)) ws.push(i); if (ws.length) { const i = pick(ws); return [i % W, (i / W) | 0]; } } const b = L.length ? pick(L) : null; return b ? [b.x, b.y] : [ri(W), ri(H)]; })();
  const warned = warnedAt(x, y);
  G.dis = { k, x, y, t: warned ? 2 : 0, age: 0, dmg: 0, dead: 0, warned, dir: [rand() < 0.5 ? 1 : -1, rand() < 0.5 ? 1 : -1] };
  if (warned) note(`ALERTA: ${DIS[k].n} se aproximando de (${x}, ${y}). Sirenes acionadas, moradores indo para os abrigos.`, 'bad');
  else note(`${DIS[k].n} atingiu a cidade sem aviso! Construa sirenes e um centro de alerta para avisar antes.`, 'bad');
  socNewsDisaster(k);
}
function warnedAt(x, y) {
  if (G.blds.some(b => b && b.type === 'alertcenter' && b.pw)) return true;
  return G.blds.some(b => b && b.type === 'siren' && (b.x - x) ** 2 + (b.y - y) ** 2 <= SV.siren.r ** 2);
}
function shelterCover(x, y) {
  let cap = 0; for (const b of G.blds) if (b && b.type === 'shelter' && (b.x - x) ** 2 + (b.y - y) ** 2 <= SV.shelter.r ** 2) cap += SV.shelter.cap * capM(b);
  return cap;
}
// danos a um prédio: moradores podem morrer, salvo se avisados e com abrigo
function disHit(b, sev) {
  const D = G.dis; if (!b || b.type !== 'Z') { if (b && SV[b.type] && rand() < sev * 0.3) b.dmg = 1; return; }
  const prot = D.warned ? Math.min(1, shelterCover(b.x, b.y) / 60 + 0.4) : 0;
  if (b.hh) for (const hid of b.hh.slice()) { const hh = G.hhs[hid]; if (!hh) continue; for (const cid of hh.m.slice()) if (rand() < sev * 0.06 * (1 - prot)) { const c = G.cits[cid]; if (c) { logC(c, 'Morreu em um desastre: ' + DIS[D.k].n.toLowerCase()); removeCit(c); D.dead++; } } }
  if (rand() < sev) { D.dmg++; removeBld(b, DIS[D.k].n.toLowerCase()); }
  else if (sev > 0.2) b.fire = b.fire || (D.k === 'fire' ? 3 : 0);
}
function disasterTick() {
  const D = G.dis; if (!D) return;
  if (D.t > 0) { D.t--; return; }               // tempo de aviso: evacuação
  D.age++;
  const near = (r, f) => { for (const b of G.blds) if (b && (b.x - D.x) ** 2 + (b.y - D.y) ** 2 <= r * r) f(b); };
  if (D.k === 'fire') {      // espalha pelas árvores; queima prédios vizinhos; chuva apaga
    const r = 2 + D.age * 1.5; let burnt = 0;
    for (let y = Math.floor(D.y - r); y <= D.y + r; y++) for (let x = Math.floor(D.x - r); x <= D.x + r; x++) if (inb(x, y) && G.t.tree[idx(x, y)] && rand() < 0.35) { G.t.tree[idx(x, y)] = 0; burnt++; }
    near(r, b => { if (b.type === 'Z' && rand() < 0.15 * (1 - Math.min(0.9, R.fire[idx(b.x, b.y)] || 0))) b.fire = b.fire || 3; });
    D.burnt = (D.burnt || 0) + burnt;
    if (G.wx.rain || D.age > 5 || !burnt) endDisaster();
  } else if (D.k === 'hail') {  // dano leve: telhados, carros; custo de reparo e felicidade
    near(10, b => { if (b.type === 'Z') { b.hailT = G.day + 30; D.dmg++; } });
    const cost = D.dmg * 25; G.cash -= cost; G.acc.exp.policy += cost; endDisaster();
  } else if (D.k === 'tornado') {  // caminho reto destruindo o que passa
    for (let k = 0; k < 4; k++) { D.x += D.dir[0] * (0.6 + rand()); D.y += D.dir[1] * (0.6 + rand() * 0.8); const i = inb(Math.round(D.x), Math.round(D.y)) ? idx(Math.round(D.x), Math.round(D.y)) : -1; if (i < 0) break; const hit = new Set(); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = Math.round(D.x) + dx, yy = Math.round(D.y) + dy; if (!inb(xx, yy)) continue; G.t.tree[idx(xx, yy)] = 0; const b = bldAt(xx, yy); if (b && !hit.has(b.id)) { hit.add(b.id); disHit(b, dx || dy ? 0.35 : 0.75); } } }
    if (D.age > 3 || !inb(Math.round(D.x), Math.round(D.y))) endDisaster();
  } else if (D.k === 'flood') {  // terras baixas perto da água: sem energia e água, alguns prédios perdidos
    const lvl = 0.06 + D.age * 0.03; D.tiles = [];
    for (let y = D.y - 9; y <= D.y + 9; y++) for (let x = D.x - 9; x <= D.x + 9; x++) { if (!inb(x, y)) continue; const i = idx(x, y); if (!G.t.ter[i] && R.dWater && R.dWater[i] <= Math.min(4, 1 + D.age) && G.t.elev[i] < 0.5 + lvl) D.tiles.push(i); }
    const set = new Set(D.tiles); for (const b of G.blds) if (b && set.has(idx(b.x, b.y))) { b.flooded = G.day + 3; if (rand() < 0.05) disHit(b, 0.25); }
    if (D.age > 3) endDisaster();
  }
}
function endDisaster() {
  const D = G.dis; if (!D) return;
  G.disLog = (G.disLog || []).concat([{ k: D.k, day: G.day, dmg: D.dmg, dead: D.dead, warned: D.warned }]).slice(-12);
  note(`${DIS[D.k].n} terminou: ${D.dmg} prédios atingidos, ${D.dead} mortes${D.burnt ? `, ${D.burnt} árvores queimadas` : ''}.${D.warned ? ' O aviso antecipado salvou vidas.' : ''}`, D.dead ? 'bad' : 'info');
  G.dis = null; markDirty();
}
function socNewsDisaster(k) { if (typeof socPost === 'function') try { socPost({ k: 'news', a: -1, an: 'Gazeta de ' + G.name, txt: `URGENTE: ${DIS[k].n.toLowerCase()} em ${G.name}. Defesa civil pede que moradores sigam as orientações.` }); } catch (e) { } }
const disHappy = b => (b.hailT && b.hailT > G.day ? -4 : 0) + (b.flooded && b.flooded > G.day ? -10 : 0);

// ---------- desenho ----------
function wxLabel() { if (!G.wx) return ''; const W2 = G.wx, ic = W2.snow > 0.2 && W2.temp < 2 ? '❄' : W2.rain ? (W2.temp < 1 ? '❄' : '☂') : W2.cloud > 0.5 ? '☁' : '☀'; return `${ic} ${Math.round(W2.temp)}°C`; }
function drawWeatherOverlay(now) {
  const W2 = G.wx; if (!W2) return;
  const cw = cv.width, ch = cv.height;
  if (W2.rain) {
    const snow = W2.temp < 1, n = Math.round(W2.rain * (snow ? 160 : 260));
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.strokeStyle = 'rgba(200,220,255,0.45)'; ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1;
    for (let k = 0; k < n; k++) {
      const x = (hash(k * 3.1) * cw + (snow ? Math.sin(now / 900 + k) * 20 : now * 0.05)) % cw, y = (hash(k * 7.7) * ch + now * (snow ? 0.05 : 0.6)) % ch;
      if (snow) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 6.3); ctx.fill(); } else { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 10); ctx.stroke(); }
    }
    ctx.fillStyle = `rgba(40,50,70,${0.12 * W2.cloud})`; ctx.fillRect(0, 0, cw, ch); ctx.restore();
  }
  const D = G.dis;
  if (D && D.t === 0) {
    if (D.k === 'tornado') { const p = P(D.x, D.y, 0); ctx.save(); ctx.fillStyle = 'rgba(90,90,100,0.55)'; for (let k = 0; k < 8; k++) { const r = 4 + k * 4, yy = p[1] - k * 12; ctx.beginPath(); ctx.ellipse(p[0] + Math.sin(now / 120 + k) * 4, yy, r, r * 0.35, 0, 0, 6.3); ctx.fill(); } ctx.restore(); }
    if (D.k === 'flood' && D.tiles) { ctx.save(); ctx.fillStyle = 'rgba(60,110,180,0.45)'; for (const i of D.tiles) { const x = i % W, y = (i / W) | 0; quad(Q(x, y, 1), Q(x + 1, y, 1), Q(x + 1, y + 1, 1), Q(x, y + 1, 1), 'rgba(60,110,180,0.45)'); } ctx.restore(); }
    if (D.k === 'fire') { const p = P(D.x, D.y, 0); ctx.save(); ctx.fillStyle = 'rgba(80,70,60,0.25)'; ctx.beginPath(); ctx.ellipse(p[0], p[1] - 30, 60 + D.age * 20, 25 + D.age * 8, 0, 0, 6.3); ctx.fill(); ctx.restore(); }
  }
}
// tom de inverno no chão e neve sobre as vias
function snowDraw(i, x, y) {
  if (G.t.road[i]) { if (R.snowT && R.snowT[i] > 0.15) tileQuad(x, y, `rgba(250,252,255,${(0.9 * R.snowT[i]).toFixed(2)})`); }
  else if (!G.t.ter[i] && G.wx.snow > 0.15) tileQuad(x, y, `rgba(245,248,255,${(0.85 * G.wx.snow).toFixed(2)})`);
}

// ---------- painel ----------
function renderClimate() {
  wxInit(); const C = climate(), W2 = G.wx, s = seasonIdx();
  const row = (k, n) => `<tr><td>${n}</td>${C.t.map((t, j) => `<td${j === s ? ' style="font-weight:700"' : ''}>${t}°C · ${Math.round(C.rain[j] * 100)}%</td>`).join('')}</tr>`;
  const sh = G.blds.filter(b => b && b.type === 'shelter').length, sr = G.blds.filter(b => b && b.type === 'siren').length, ac = G.blds.some(b => b && b.type === 'alertcenter');
  const log = (G.disLog || []).slice().reverse().map(d => `<tr><td>${DIS[d.k].icon} ${DIS[d.k].n}</td><td>dia ${d.day}</td><td>${d.dmg} prédios</td><td>${d.dead} mortes</td><td>${d.warned ? 'com aviso' : 'sem aviso'}</td></tr>`).join('');
  return `<div class="kv"><span>Clima do mapa</span><b>${C.n}</b><span>Agora</span><b>${wxLabel()} · ${SEASONS[s]}</b><span>Chuva</span><b>${W2.rain ? 'chovendo' : 'sem chuva'} · ${W2.dry} dias secos</b><span>Neve acumulada</span><b>${pct(W2.snow)} · ${R.snowRoads || 0} trechos de via com neve</b>
    <span>Consumo de energia pelo clima</span><b>${powerWxF() >= 1 ? '+' : ''}${pct(powerWxF() - 1)} (${W2.temp > 24 ? 'ar-condicionado' : W2.temp < 12 ? 'aquecimento' : 'ameno'})</b><span>Rendimento solar</span><b>${pct(solarWxF())}</b><span>Vento</span><b>${pct(windWxF())}</b><span>Recarga dos aquíferos</span><b class="${rechargeWxF() < 0 ? 'neg' : ''}">${rechargeWxF() < 0 ? 'SECA: aquíferos baixando' : pct(rechargeWxF())}</b></div>
    <h4>Estações (temperatura média · chance de chuva)</h4><table class="flow"><tr><th></th>${SEASONS.map(x => `<th>${x}</th>`).join('')}</tr>${row('t', 'Média')}</table>
    <h4>Defesa civil</h4><div class="kv"><span>Sirenes</span><b>${sr}</b><span>Abrigos</span><b>${sh}</b><span>Centro de alerta</span><b>${ac ? 'Sim (toda a cidade)' : 'Não'}</b><span>Desastre em andamento</span><b>${G.dis ? DIS[G.dis.k].icon + ' ' + DIS[G.dis.k].n + (G.dis.t ? ' (chega em breve)' : '') : 'Nenhum'}</b></div>
    <p class="sub">Riscos deste clima: incêndio ×${C.dis.fire}, granizo ×${C.dis.hail}, tornado ×${C.dis.tornado}, enchente ×${C.dis.flood}. Sirenes e o centro de alerta avisam antes; moradores avisados com abrigo por perto quase não se ferem.</p>
    <div class="row"><button class="mini" data-distog="1">${G.disOn ? 'Desativar desastres naturais' : 'Ativar desastres naturais'}</button></div>
    ${log ? `<h4>Histórico</h4><table class="flow">${log}</table>` : ''}`;
}
function climateClick(b) {
  if (b.dataset.distog) { G.disOn = !G.disOn; renderPanel(true); return true; }
  return false;
}
