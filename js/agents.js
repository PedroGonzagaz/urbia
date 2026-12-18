'use strict';
// ---------- Agentes visíveis: cada um é uma amostra de uma viagem ou serviço real ----------
// Nada é aleatório no propósito: carros e pedestres vêm das viagens amostradas (R.trips),
// ambulâncias buscam um doente real, viaturas atendem uma ocorrência real, caminhões de lixo
// recolhem o lixo acumulado de um prédio real, carros funerários buscam um falecido real.
const AG_CAP = 360;           // limite de agentes de viagens comuns na tela
const SVC_CAP = 80;           // limite de veículos de serviço simultâneos
const PED_COLS = ['#3a6fd8', '#d64545', '#3f9e6a', '#e0a040', '#8a4fd1', '#2b2b2b', '#e8e8e8', '#c0508a'];

// cache de rotas: invalida quando a malha muda
function routeC(s, g, truck, prof) {
  const C = R.routeCache || (R.routeCache = { ver: -1, m: new Map() });
  if (C.ver !== R.netVer) { C.ver = R.netVer; C.m.clear(); }
  prof = prof || (truck ? 4 : 0);
  const key = (s * 1e5 + g * 2 + (truck ? 1 : 0)) * 8 + prof;
  if (C.m.has(key)) return C.m.get(key);
  const p = findPath2(s, g, truck, prof);
  if (C.m.size > 3000) C.m.clear();
  C.m.set(key, p); return p;
}

function newAgent(o) {
  R.agentId = (R.agentId || 0) + 1;
  const a = Object.assign({ id: R.agentId, i: 0, t: 0 }, o);
  R.agents.push(a); return a;
}
function agentPos(a) {
  const n = a.p.length; if (!n) return null;
  const i0 = a.p[Math.min(a.i, n - 1)], i1 = a.p[Math.min(a.i + 1, n - 1)];
  const ax = i0 % W + 0.5, ay = ((i0 / W) | 0) + 0.5, bx = i1 % W + 0.5, by = ((i1 / W) | 0) + 0.5;
  let dx = Math.sign(bx - ax), dy = Math.sign(by - ay);
  if (!dx && !dy) { dx = a.ldx || 1; dy = a.ldy || 0; } else { a.ldx = dx; a.ldy = dy; }
  const lane = a.m === 'walk' ? 0.4 : (ROADS[G.t.road[i0]] && ROADS[G.t.road[i0]].lanes >= 4 ? 0.2 : 0.15) + (a.lo || 0);
  return [ax + (bx - ax) * a.t - dy * lane, ay + (by - ay) * a.t + dx * lane, dx, dy];
}

// ---------- viagens comuns (amostra de R.trips, que são viagens reais de cidadãos e empresas) ----------
function spawnFromTrips(spd) {
  const pop = R.stats.pop || 0, T = R.trips;
  const common = R.agents.length - (R.svcN || 0);
  const target = Math.min(AG_CAP, pop / 3.5) * ACT[G.hour];
  let spawns = 0;
  while (common + spawns < target && T.length && spawns < 5) {
    spawns++;
    const tr = T[ri(T.length)]; if (!tr.p || tr.p.length < 2) continue;
    const back = tr.m !== 'truck' && !tr.leisure && G.hour >= 14;
    const p = back ? tr.p.slice().reverse() : tr.p;
    const c = tr.c !== undefined ? G.cits[tr.c] : null;
    const home = tr.from !== undefined ? G.blds[tr.from] : null, dest = tr.to !== undefined ? G.blds[tr.to] : null;
    const why = tr.why || (tr.m === 'truck' ? 'Entrega de carga' : 'Indo trabalhar');
    const o = { p, m: tr.m, pf: tr.pf, c: tr.c, from: back ? tr.to : tr.from, to: back ? tr.from : tr.to, why: back ? (tr.leisure ? 'Voltando para casa' : 'Voltando do trabalho para casa') : why };
    if (tr.m === 'bus' && tr.ln !== undefined) {
      const L = lineById(tr.ln); if (p.length > 3) newAgent(Object.assign({}, o, { m: 'walk', p: p.slice(0, Math.min(5, p.length)), col: PED_COLS[(tr.c || 0) % PED_COLS.length], why: (back ? 'Voltando: indo ao ponto da ' : 'Indo ao ponto da ') + (L ? L.name : 'linha') }));
    } else if (tr.m === 'taxi') newAgent(Object.assign(o, { m: 'taxi', col: '#f1c40f', why: o.why + ' (de táxi)' }));
    else if (tr.m === 'bus') {
      // ônibus na rota + o passageiro a pé até o ponto
      newAgent(Object.assign({}, o, { m: 'bus', col: '#f2c230', why: 'Ônibus com passageiros (inclui ' + (c ? c.n.split(' ')[0] : 'um morador') + ')' }));
      if (p.length > 3) newAgent(Object.assign({}, o, { m: 'walk', p: p.slice(0, Math.min(4, p.length)), col: PED_COLS[(tr.c || 0) % PED_COLS.length], why: back ? 'Indo ao ponto de ônibus para voltar para casa' : 'Indo a pé até o ponto de ônibus' }));
    } else if (tr.m === 'walk') newAgent(Object.assign(o, { col: PED_COLS[(tr.c || 0) % PED_COLS.length] }));
    else newAgent(Object.assign(o, { col: tr.m === 'truck' ? '#8a5a2b' : CAR_COLS[(tr.c || tr.b || 0) % CAR_COLS.length] }));
  }
}

// lazer e compras: moradores reais vão ao comércio ou ao parque (a pé se for perto)
function sampleLeisure(n) {
  const shops = R.shopList || [], parks = R.parkList || [];
  if (!shops.length && !parks.length) return;
  for (let k = 0; k < n; k++) {
    const c = G.cits[ri(G.cits.length)]; if (!c || c.a < 8) continue;
    if (c.job >= 0 && G.hour >= 8 && G.hour < 17) continue;   // está no trabalho
    const hh = G.hhs[c.hh], home = hh && G.blds[hh.b]; if (!home || home.acc < 0) continue;
    const park = parks.length && (rand() < 0.35 || !shops.length);
    const list = park ? parks : shops;
    // escolhe o destino mais próximo entre alguns candidatos
    let best = null, bd = 1e9;
    for (let j = 0; j < 4; j++) { const b = G.blds[list[ri(list.length)]]; if (!b || b.acc < 0 || R.comp[b.acc] !== R.comp[home.acc]) continue; const d = Math.abs(b.x - home.x) + Math.abs(b.y - home.y); if (d < bd) { bd = d; best = b; } }
    if (!best) continue;
    const p = routeC(home.acc, best.acc, false); if (!p || p.length < 2) continue;
    const wc = wealthClass(hh.cash), hasCar = hash(hh.id * 3 + 1) < [0.3, 0.55, 0.8, 0.95, 1][wc];
    const m = bd <= 8 || !hasCar ? 'walk' : 'car';
    if (m === 'car') for (const i of p) R.loadToday[i] += 0.3;
    pushTrip({ p, m, c: c.id, from: home.id, to: best.id, leisure: true, why: park ? 'Passeio em ' + bName(best) : 'Compras em ' + bName(best) });
    if (c.ll !== G.day) { logC(c, park ? 'Foi passear em ' + bName(best) : 'Foi fazer compras em ' + bName(best) + (m === 'walk' ? ' a pé' : ' de carro')); c.ll = G.day; }
  }
}

// ---------- serviços ----------
function nearestSvc(types, b, filt) {
  if (!b || b.acc < 0) return null;
  let best = null, bd = 1e9;
  for (const s of G.blds) {
    if (!s || !types.includes(s.type) || s.acc < 0 || R.comp[s.acc] !== R.comp[b.acc] || !s.pw) continue;
    if (filt && !filt(s)) continue;
    const d = Math.abs(s.x - b.x) + Math.abs(s.y - b.y); if (d < bd) { bd = d; best = s; }
  }
  return best;
}
const FLEET = { clinic: 2, hospital: 5, medcenter: 8, police: 3, policehq: 7, fire: 3, landfill: 3, incin: 4, recycle: 3, cemetery: 2, cremat: 3, medheli: 2, fireheli: 2, postoff: 2, postsort: 6, roaddepot: 2 };
const fleetOf = f => (FLEET[f.type] || 2) + (f.ext || 0);
function fleetBusy(f) { let n = 0; for (const a of R.agents) if (a.svc && a.from === f.id) n++; return n; }
// helicópteros: rota em linha reta entre os centros (sem depender de ruas)
function lineTiles(a, b) {
  let [x0, y0] = [a % W, (a / W) | 0]; const [x1, y1] = [b % W, (b / W) | 0], dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, out = [];
  let e = dx + dy; for (let k = 0; k < 400; k++) { out.push(y0 * W + x0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  return out;
}
const bCenter = b => idx(Math.min(W - 1, b.x + (b.w >> 1)), Math.min(H - 1, b.y + (b.h >> 1)));
function nearestHeli(type, b, maxD) {
  let best = null, bd = maxD || 1e9;
  for (const s of G.blds) { if (!s || s.type !== type || !s.pw || fleetBusy(s) >= fleetOf(s)) continue; const d = Math.hypot(s.x - b.x, s.y - b.y); if (d < bd && d <= SV[type].r * devRad(SV[type].c)) { bd = d; best = s; } }
  return best;
}
function svcAgent(kind, from, to, o) {
  if ((R.svcN || 0) >= SVC_CAP) return null;
  if (fleetBusy(from) >= Math.max(1, Math.round(fleetOf(from) * Math.min(1.3, from.eff ?? 1)))) return null;
  const fly = o && o.fly;
  const p = fly ? lineTiles(bCenter(from), bCenter(to)) : routeC(from.acc, to.acc, kind === 'garbage'); if (!p || p.length < 2) return null;
  R.svcN = (R.svcN || 0) + 1;
  return newAgent(Object.assign({ p, m: kind, svc: true, from: from.id, to: to.id, leg: 0 }, o));
}

// doenças: cidadãos reais adoecem conforme poluição, idade e saúde do bairro
function sicknessHourly() {
  const L = G.cits; if (!L.length) return;
  const n = Math.max(1, Math.round((R.stats.pop || L.length) / 24));   // cada morador é avaliado ~1 vez por dia
  for (let k = 0; k < n; k++) {
    const c = L[ri(L.length)]; if (!c || c.sick) continue;
    const hh = G.hhs[c.hh], b = hh && G.blds[hh.b]; if (!b) continue;
    const i = idx(b.x, b.y);
    const p = 0.0012 * (1 + G.t.poll[i] / 25 + R.noise[i] / 80 + (c.a > 60 ? 1.5 : 0) + (b.wt ? 0 : 1.5)) * (1.4 - Math.min(1, R.health[i]) * 0.6) * (devFx('vacc') ? 0.75 : 1) * specF() * (G.pol.noSmoking ? 0.85 : 1);
    if (rand() < p) { c.sick = G.day + 1; logC(c, 'Ficou doente'); (R.sickQ || (R.sickQ = [])).push(c.id); socEvent('sick', c); }
  }
}
function crimeHourly() {
  for (const b of G.blds) {
    if (!b || b.type !== 'Z' || b.ab || b.inc || !b.crime) continue;
    if (rand() < b.crime / 100 * 0.006) {
      b.inc = { k: pick(['Furto', 'Arrombamento', 'Briga', 'Roubo de carro', 'Vandalismo']), d: G.day, h: G.hour };
      (R.crimeQ || (R.crimeQ = [])).push(b.id);
    }
  }
}
function dispatchHourly() {
  // ambulâncias
  const sq = R.sickQ || [];
  for (let k = sq.length - 1; k >= 0; k--) {
    const c = G.cits[sq[k]]; if (!c || !c.sick) { sq.splice(k, 1); continue; }
    if (c.amb) continue;
    const hh = G.hhs[c.hh], home = hh && G.blds[hh.b];
    let h = nearestSvc(['hospital', 'clinic', 'medcenter'], home, s => fleetBusy(s) < fleetOf(s));
    const heli = home && (!h || Math.abs(h.x - home.x) + Math.abs(h.y - home.y) > 16) ? nearestHeli('medheli', home) : null;
    if (heli) { const a = svcAgent('medheli', heli, home, { c: c.id, urgent: true, fly: true, why: `Resgate aéreo de ${c.n} para ${bName(heli)}` }); if (a) { c.amb = a.id; logC(c, 'Helicóptero-ambulância a caminho'); continue; } }
    if (h) { const a = svcAgent('amb', h, home, { c: c.id, urgent: true, why: `Buscando ${c.n} (doente) para ${bName(h)}` }); if (a) { c.amb = a.id; logC(c, 'Ambulância a caminho, vinda de ' + bName(h)); } }
    else if (G.day - c.sick > 3) { c.sick = 0; logC(c, 'Recuperou-se em casa, sem atendimento médico'); socEvent('nohealth', c); sq.splice(k, 1); }
  }
  // polícia
  const cq = R.crimeQ || [];
  for (let k = cq.length - 1; k >= 0; k--) {
    const b = G.blds[cq[k]]; if (!b || !b.inc) { cq.splice(k, 1); continue; }
    if (b.inc.ag) continue;
    const st = nearestSvc(['police', 'policehq'], b, s => fleetBusy(s) < fleetOf(s));
    if (st) { const a = svcAgent('police', st, b, { b: b.id, urgent: true, why: `Atendendo ocorrência (${b.inc.k}) em ${bName(b)}` }); if (a) b.inc.ag = a.id; }
    else if (G.day - b.inc.d > (devFx('intel') ? 2 : 1)) { b.crime = Math.min(100, b.crime + 2); socEvent('crime', null, { b: b.id, k: b.inc.k, solved: false }); b.inc = null; cq.splice(k, 1); }
  }
  // lixo: cada coleta sai do aterro/incinerador para o prédio com mais lixo acumulado
  if (G.hour >= 6 && G.hour <= 18) {
    const fac = G.blds.filter(s => s && (s.type === 'landfill' || s.type === 'incin' || s.type === 'recycle') && s.acc >= 0 && s.pw && !(s.type === 'landfill' && s.used >= SV.landfill.store));
    for (const f of fac) {
      for (let k = 0; k < 2; k++) {
        if (fleetBusy(f) >= Math.max(1, Math.round(fleetOf(f) * Math.min(1.3, f.eff ?? 1)))) break;
        let best = null, bg = 6;
        for (const b of G.blds) if (b && b.type === 'Z' && !b.ab && b.acc >= 0 && b.garb > bg && b.gt !== G.day * 24 + G.hour && R.comp[b.acc] === R.comp[f.acc] && Math.abs(b.x - f.x) + Math.abs(b.y - f.y) < 40) { bg = b.garb; best = b; }
        if (!best) break;
        best.gt = G.day * 24 + G.hour;
        svcAgent('garbage', f, best, { b: best.id, why: `Coletando ${Math.round(best.garb)} kg de lixo em ${bName(best)}` });
      }
    }
  }
  // funerárias: buscam falecidos reais
  for (const b of G.blds) {
    if (!b || !b.dead || b.hs) continue;
    const f = nearestSvc(['cemetery', 'cremat'], b, s => !(SV[s.type].graves && s.used >= SV[s.type].graves));
    if (!f) continue;
    const a = svcAgent('hearse', f, b, { b: b.id, why: `Buscando falecido em ${bName(b)} para ${bName(f)}` });
    if (a) b.hs = a.id;
  }
}
// bombeiros (chamado pelo incêndio real em fireDaily)
function dispatch(kind, b) {
  const st = nearestSvc(['fire'], b);
  if (st) svcAgent('fire', st, b, { b: b.id, urgent: true, why: `Combatendo incêndio em ${bName(b)}` });
  const hb = nearestHeli('fireheli', b); if (hb) svcAgent('fireheli', hb, b, { b: b.id, urgent: true, fly: true, why: `Combate aéreo ao incêndio em ${bName(b)}` });
}

// chegada ao destino: aplica o efeito real e, se for o caso, volta para a base
function arrive(a) {
  const dest = G.blds[a.to], base = G.blds[a.from];
  if (a.leg === 0) {
    if (a.m === 'amb') { const c = G.cits[a.c]; if (c) logC(c, 'Levado(a) de ambulância para ' + (base ? bName(base) : 'o hospital')); a.why = `Levando ${c ? c.n : 'paciente'} para ${base ? bName(base) : 'o hospital'}`; }
    else if (a.m === 'police') { if (a.accTile !== undefined) { G.t.acc[a.accTile] = 0; R.netDirty = true; } const b = G.blds[a.b]; if (b && b.inc) { b.crime = Math.max(0, b.crime - 4); socEvent('crime', null, { b: b.id, k: b.inc.k, solved: true }); b.inc = null; if (base) prisonTransfer(base); } a.why = 'Voltando para a delegacia'; a.urgent = false; }
    else if (a.m === 'garbage') { const b = G.blds[a.b]; if (b) { const got = Math.min(b.garb, 40); b.garb -= got; a.load = got; } a.why = `Levando ${Math.round(a.load || 0)} kg de lixo para ${base ? bName(base) : 'o aterro'}`; }
    else if (a.m === 'hearse') { const b = G.blds[a.b]; if (b && b.dead > 0) { b.dead--; a.load = 1; } if (b) b.hs = 0; a.why = 'Levando o falecido para ' + (base ? bName(base) : 'o cemitério'); }
    else if (a.m === 'fire' || a.m === 'fireheli') { const b = G.blds[a.b]; if (a.m === 'fireheli' && b && b.fire) b.fire = Math.max(0, b.fire - 1); a.why = a.m === 'fireheli' ? 'Voltando para a base' : 'Voltando para o quartel'; a.urgent = false; }
    else if (a.m === 'medheli') { const c = G.cits[a.c]; if (c) logC(c, 'Resgatado(a) de helicóptero'); a.why = `Levando ${c ? c.n : 'paciente'} para ${base ? bName(base) : 'a base'}`; }
    else if (a.m === 'post') { const b = G.blds[a.b]; if (b) b.mail = G.day; a.why = 'Voltando para ' + (base ? bName(base) : 'a agência'); }
    else if (a.m === 'roadfix') { for (const i of [a.p[a.p.length - 1], a.p[a.p.length - 2]]) if (i !== undefined && G.t.road[i]) G.t.cond[i] = Math.min(1, G.t.cond[i] + 0.35); a.why = 'Voltando para o depósito'; }
    else if (a.m === 'prisonvan') { G.prisoners = (G.prisoners || 0) + 1; a.why = 'Voltando para ' + (base ? bName(base) : 'a delegacia'); }
    if (a.fly) { a.p = a.p.slice().reverse(); a.i = 0; a.t = 0; a.leg = 1; return true; }
    if (!base || base.acc < 0) return false;
    a.p = a.p.slice().reverse(); a.i = 0; a.t = 0; a.leg = 1;
    return true;
  }
  if (a.m === 'amb' || a.m === 'medheli') { const c = G.cits[a.c]; if (c) { c.sick = 0; c.amb = 0; logC(c, 'Recebeu alta em ' + (base ? bName(base) : 'hospital')); socEvent('cured', c, { h: a.from }); } }
  else if (a.m === 'garbage' && base && base.type === 'landfill') base.used += a.load || 0;
  else if (a.m === 'garbage' && base && base.type === 'recycle') { const v = (a.load || 0) * 0.6; G.cash += v; G.acc.inc.fees += v; G.recycled = (G.recycled || 0) + (a.load || 0); }
  else if (a.m === 'hearse' && base && SV[base.type].graves) base.used += a.load || 0;
  return false;
}
function dropAgent(a) {
  // removido antes de concluir (via demolida): libera o pedido para ser atendido de novo
  if (!a.svc) return;
  R.svcN = Math.max(0, (R.svcN || 1) - 1);
  if (a.m === 'amb' || a.m === 'medheli') { const c = G.cits[a.c]; if (c) c.amb = 0; }
  if (a.m === 'police') { const b = G.blds[a.b]; if (b && b.inc) b.inc.ag = 0; }
  if (a.m === 'hearse') { const b = G.blds[a.b]; if (b) b.hs = 0; }
}

function updateAgents(dt, spd) {
  if (!R.agents) R.agents = [];
  if (spd) { spawnFromTrips(spd); spawnLineVehicles(); laneLogic(dt * Math.min(2.5, spd)); }
  const step = dt * 0.0028 * Math.min(2.5, spd || 0);
  for (let k = R.agents.length - 1; k >= 0; k--) {
    const a = R.agents[k], cur = a.p[Math.min(a.i, a.p.length - 1)];
    a.t += step * (a.m === 'walk' ? 0.32 : a.fly ? (VSPEED[a.m] || 2.6) : a.m === 'bus' && (G.t.rflag[cur] & 4) ? ROADS[G.t.road[cur]].speed : tileSpeed(cur) * (a.m === 'truck' || a.m === 'garbage' ? 0.8 : a.urgent ? 1.5 : 1) * (a.yd ? 0.35 : 1));
    while (a.t >= 1) { a.t -= 1; a.i++; }
    if (!a.fly && !G.t.road[a.p[Math.min(a.i, a.p.length - 1)]]) { dropAgent(a); R.agents.splice(k, 1); continue; }
    if (R.followAg === a) { const q = agentPos(a); if (q) camTo(q[0], q[1]); }
    if (a.i >= a.p.length - 1) {
      if (R.followAg === a) R.followAg = null;
      if (a.svc) { if (arrive(a)) continue; R.svcN = Math.max(0, (R.svcN || 1) - 1); }
      R.agents.splice(k, 1);
      if (R.selAgent === a) R.selAgent = null;
    }
  }
}
function agentInfo(a) {
  const c = a.c !== undefined ? G.cits[a.c] : null, from = G.blds[a.from], to = G.blds[a.to];
  const kind = { car: 'Carro', ride: 'Carona', bus: 'Ônibus', truck: 'Caminhão de carga', walk: 'Pedestre', amb: 'Ambulância', police: 'Viatura da polícia', fire: 'Caminhão de bombeiros', garbage: 'Caminhão de lixo', hearse: 'Carro funerário', taxi: 'Táxi', tram: 'Bonde', metro: 'Metrô', train: 'Trem de passageiros', cargotrain: 'Trem de carga', ship: 'Navio cargueiro', plane: 'Avião', medheli: 'Helicóptero-ambulância', fireheli: 'Helicóptero dos bombeiros', post: 'Van dos correios', roadfix: 'Caminhão de manutenção de vias', prisonvan: 'Camburão (transporte de preso)' }[a.m] || a.m;
  const left = Math.max(0, a.p.length - 1 - a.i), eta = a.m === 'walk' ? left * 3 : a.fly ? left / 2.6 : left / Math.max(0.2, tileSpeed(a.p[Math.min(a.i, a.p.length - 1)])) * 1.2;
  return { kind, c, from, to, why: a.why || '', eta: Math.round(eta) };
}
