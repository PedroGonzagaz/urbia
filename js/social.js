'use strict';
// ---------- Rede social da cidade: tudo gerado a partir da simulação (sem IA, sem rede) ----------
// Posts vêm de eventos reais de cidadãos (logC), de notícias (note), do estado da cidade
// (reclamações e sugestões com curtidas = moradores afetados) e de petições com assinaturas reais.
const FEED_MAX = 160;
const BAIRROS = ['Centro', 'Vila Nova', 'Jardim das Flores', 'Bela Vista', 'Beira-Rio', 'São Pedro', 'Santa Luzia', 'Alto da Colina', 'Vila Operária', 'Parque das Águas', 'Morro Verde', 'Porto Velho', 'Campo Belo', 'Boa Esperança', 'Jardim Europa', 'Vila Rica', 'Recanto', 'Pedra Branca', 'Lagoa Seca', 'Vale Verde', 'Sol Nascente', 'Ipê Amarelo', 'Cidade Alta', 'Cidade Baixa', 'Planalto'];
const SOC_ICON = { vida: '💬', recl: '⚠️', elogio: '👏', news: '📰', sug: '💡', pet: '✍️', prefeito: '🏛️', critico: '👎', apoio: '👍' };

function bairro(i) {
  if (i < 0) return G.name;
  const d = G.t.dist[i]; if (d && G.districts[d - 1]) return G.districts[d - 1].name;
  return BAIRROS[plotOf(i % W, (i / W) | 0) % BAIRROS.length];
}
function homeOf(c) { const hh = c && G.hhs[c.hh]; return hh ? G.blds[hh.b] : null; }
function locOf(b) { return b ? idx(b.x, b.y) : -1; }
const first = c => c.n.split(' ')[0];
const vary = (arr, seed) => arr[Math.floor(hash(seed * 7 + G.day) * arr.length) % arr.length];
const paper = () => 'Gazeta de ' + (G.name || 'Urbia');

function feed() { if (!G.feed) G.feed = []; return G.feed; }
function addPost(p) {
  const F = feed(); G.nextPost = (G.nextPost || 0) + 1;
  const post = Object.assign({ id: G.nextPost, d: dateStr(), day: G.day, h: G.hour, likes: 0, loc: -1, a: -1 }, p);
  if (post.a >= 0 && G.cits[post.a]) post.an = G.cits[post.a].n;
  F.unshift(post); if (F.length > FEED_MAX) F.length = FEED_MAX;
  R.feedNew = (R.feedNew || 0) + 1;
  return post;
}

// ---------- fila de eventos ----------
const SOC_PRI = { birth: 5, grad: 6, newjob: 4, fired: 7, lostjob: 7, retire: 5, died: 8, moved: 3, arrived: 2, emig: 7, sick: 4, nohealth: 8, cured: 5, crime: 6, park: 6, mayor: 9 };
function socEvent(type, c, data) {
  const Q = R.socQ || (R.socQ = []);
  Q.push({ type, c: c ? c.id : -1, data: data || {}, day: G.day, cn: c ? c.n : '' });
  if (Q.length > 200) Q.splice(0, Q.length - 200);
}
// gancho em logC: transforma eventos de vida em fila da rede social
function socLog(c, txt) {
  if (!c || !G) return;
  let m;
  if (txt === 'Nasceu') { const hh = G.hhs[c.hh]; const par = hh && hh.m.map(id => G.cits[id]).find(x => x && x.a >= 18); if (par) socEvent('birth', par, { kid: c.id }); }
  else if (txt.startsWith('Concluiu') || txt.startsWith('Formou-se')) socEvent('grad', c, { what: txt.replace('Concluiu o ', '').replace('Formou-se na ', '') });
  else if ((m = txt.match(/^Começou a trabalhar em (.*?)( \(abaixo|$)/))) socEvent('newjob', c, { w: c.job, under: !!m[2] });
  else if (txt.startsWith('Foi demitido')) socEvent('fired', c);
  else if (txt.startsWith('Perdeu o emprego')) socEvent('lostjob', c, { why: txt });
  else if (txt.startsWith('Aposentou-se')) socEvent('retire', c);
  else if (txt.startsWith('Faleceu')) { const hh = G.hhs[c.hh]; const rel = hh && hh.m.map(id => G.cits[id]).find(x => x && x.id !== c.id && x.a >= 16); if (rel) socEvent('died', rel, { who: c.n, age: c.a }); }
  else if (txt.startsWith('Mudou-se') && isHead(c)) socEvent('moved', c, { rent: G.hhs[c.hh] ? G.hhs[c.hh].rent : 0 });
  else if (txt.startsWith('Emigrou') && isHead(c)) socEvent('emig', c);
  else if (txt.startsWith('Assumiu a prefeitura')) socEvent('mayor', c);
}
function isHead(c) { const hh = G.hhs[c.hh]; if (!hh) return true; const ad = hh.m.map(id => G.cits[id]).filter(x => x && x.a >= 18); return !ad.length || ad[0].id === c.id; }
function socNews(txt, type) {
  if (!G) return;
  const Q = R.newsQ || (R.newsQ = []);
  Q.push({ txt, type, day: G.day }); if (Q.length > 40) Q.shift();
}

// ---------- textos ----------
function postFromEvent(e) {
  const c = G.cits[e.c], d = e.data;
  if (!c && e.c >= 0) return null;
  const home = homeOf(c), loc = locOf(home), bz = bairro(loc), w = c && c.job >= 0 ? G.blds[c.job] : null;
  switch (e.type) {
    case 'birth': { const k = G.cits[d.kid]; return { k: 'vida', a: c.id, loc, txt: vary([`Nasceu ${k ? first(k) : 'nosso bebê'}! Bem-vindo(a) ao ${bz} 💛`, `Família aumentou hoje: ${k ? first(k) : 'um bebê'} chegou com saúde. ${G.cits.filter(x => x && x.a < 6).length} crianças pequenas na cidade e agora uma a mais!`, `Noites sem dormir começando... ${k ? first(k) : 'O bebê'} nasceu hoje 😅`], c.id) }; }
    case 'grad': return { k: 'vida', a: c.id, loc, txt: vary([`Formado(a)! Terminei o ${d.what}. Agora é procurar emprego à altura.`, `Concluí o ${d.what} hoje. Obrigado(a) às escolas do ${bz}!`, `${d.what}: concluído ✅`], c.id) };
    case 'newjob': return w ? { k: 'vida', a: c.id, loc: locOf(w), txt: d.under ? `Consegui emprego em ${bName(w)}, mas abaixo da minha formação. Ganho ${money(WAGE[c.jr] * G.wageIdx)}/dia. Melhor que nada.` : vary([`Primeiro dia em ${bName(w)}! Salário de ${money(WAGE[c.jr] * G.wageIdx)}/dia.`, `Emprego novo em ${bName(w)} 🎉`, `Contratado(a) por ${bName(w)}. Fim do desemprego!`], c.id) } : null;
    case 'fired': case 'lostjob': return { k: 'vida', a: c.id, loc, txt: vary([`Fui demitido(a) hoje. ${R.stats.unemp > 0.08 ? `Com ${pct(R.stats.unemp)} de desemprego na cidade, vai ser difícil.` : 'Alguém sabe de vaga?'}`, `Perdi o emprego. Alguém contratando perto do ${bz}?`, `Desempregado(a) de novo... ${d.why && d.why.includes('falência') ? 'A empresa faliu.' : ''}`], c.id) };
    case 'retire': return { k: 'vida', a: c.id, loc, txt: vary([`Aposentei! Agora é praça, netos e ${R.parkList && R.parkList.length ? 'parque' : 'novela, já que não tem parque aqui'}.`, `Último dia de trabalho depois de tantos anos. Aposentado(a) aos ${c.a}.`], c.id) };
    case 'died': return { k: 'vida', a: c.id, loc, txt: `Descanse em paz, ${first({ n: d.who })} (${d.age} anos). ${home && home.dead > 0 && !G.blds.some(b => b && SV[b.type] && SV[b.type].death) ? 'E até agora nenhum serviço funerário veio buscar. Absurdo.' : 'Obrigado(a) a todos pelo carinho.'}` };
    case 'moved': return { k: 'vida', a: c.id, loc, txt: d.rent > 0 && G.hhs[c.hh] && G.hhs[c.hh].highRent ? `Mudei para o ${bz}, mas o aluguel (${money(d.rent)}/dia) come quase metade da renda.` : vary([`Casa nova no ${bz}! 📦`, `Mudança feita. ${bz} parece tranquilo.`], c.id) };
    case 'emig': return { k: 'recl', a: c.id, loc, txt: `Estou indo embora de ${G.name}. Estudei e não acho emprego à altura. ${R.stats.vac ? 'Só tem vaga de nível baixo.' : ''} #fugadecerebros` };
    case 'sick': return home && !G.blds.some(b => b && b.acc >= 0 && ['clinic', 'hospital', 'medcenter'].includes(b.type)) ? { k: 'recl', a: c.id, loc, txt: `Estou doente e não tem clínica nem hospital na cidade. Como assim?` } : null;
    case 'nohealth': return { k: 'recl', a: c.id, loc, txt: `Fiquei 3 dias doente em casa e nenhuma ambulância apareceu. Precisamos de saúde no ${bz}!` };
    case 'cured': { const h = G.blds[d.h]; return { k: 'elogio', a: c.id, loc: locOf(h), txt: vary([`A ambulância chegou rápido e fui bem atendido(a) em ${h ? bName(h) : 'hospital'}. Obrigado(a)!`, `Alta hoje em ${h ? bName(h) : 'hospital'} 🙏`], c.id) }; }
    case 'crime': { const b = G.blds[d.b]; if (!b) return null; const pop = residentsOf(b).concat((b.wk || []).map(id => G.cits[id]).filter(Boolean)); const au = pop.length ? pick(pop) : null; if (!au) return null; return { k: d.solved ? 'elogio' : 'recl', a: au ? au.id : -1, loc: locOf(b), txt: d.solved ? `${d.k} em ${bName(b)}, mas a polícia chegou rápido. Valeu!` : `${d.k} em ${bName(b)} e nenhuma viatura apareceu. Cadê a polícia no ${bairro(locOf(b))}?` }; }
    case 'park': { const b = G.blds[d.b]; if (!b) return null; const near = residentsNear(b, 6); const au = near.length ? pick(near) : null; return au ? { k: 'elogio', a: au.id, loc: locOf(b), likes: near.length, txt: `Inauguraram ${bName(b)} perto de casa! ${near.length} vizinhos ganharam área de lazer.` } : null; }
    case 'mayor': return { k: 'prefeito', a: c.id, loc: -1, txt: `Assumi hoje a prefeitura de ${G.name}. Prioridades: ${priorities().join(', ')}.` };
  }
  return null;
}
function residentsOf(b) { const out = []; if (b && b.hh) for (const h of b.hh) { const x = G.hhs[h]; if (x) for (const id of x.m) if (G.cits[id] && G.cits[id].a >= 16) out.push(G.cits[id]); } return out; }
function residentsNear(b, r) { const out = []; for (const o of G.blds) if (o && o.hh && Math.abs(o.x - b.x) + Math.abs(o.y - b.y) <= r) for (const c of residentsOf(o)) out.push(c); return out; }

// problemas medidos agora: quantos moradores são afetados (para sugestões e prioridades)
function cityProblems() {
  const P = { power: [], water: [], garbage: [], crime: [], commute: [], health: [], school: [], park: [], rent: [], sewage: [] };
  for (const b of G.blds) {
    if (!b || !b.hh || b.ab) continue; const i = idx(b.x, b.y), res = residentsOf(b); if (!res.length) continue;
    const add = (k) => { for (const c of res) P[k].push(c); };
    if (!b.pw) add('power'); if (!b.wt) add('water'); if (!b.sw) add('sewage'); if (b.garb > 25) add('garbage');
    if (R.crime[i] > 35) add('crime'); if (R.health[i] < 0.2) add('health'); if (R.park[i] < 0.1) add('park');
    for (const c of res) { if (c.cm > 40) P.commute.push(c); const hh = G.hhs[c.hh]; if (hh && hh.highRent) P.rent.push(c); }
    if (R.edu0[i] < 0.2 && b.hh.some(h => G.hhs[h] && G.hhs[h].m.some(id => G.cits[id] && G.cits[id].a < 15))) add('school');
  }
  return P;
}
const PROB_TXT = {
  power: ['Falta de luz', 'Precisamos de mais usinas e linhas de energia: casas estão sem luz.'],
  water: ['Falta de água', 'Bombas d’água e canos não chegam a todos. Sem água não dá!'],
  sewage: ['Esgoto a céu aberto', 'Precisamos de coleta de esgoto e de estação de tratamento.'],
  garbage: ['Lixo acumulado', 'O lixo está acumulando nas portas. Mais caminhões, aterro ou incinerador!'],
  crime: ['Insegurança', 'Mais delegacias e policiamento nos bairros perigosos.'],
  commute: ['Trânsito', 'Ônibus, avenidas melhores ou empregos mais perto de casa: perdemos horas no trânsito.'],
  health: ['Saúde longe', 'Clínica ou hospital mais perto, por favor.'],
  school: ['Sem escola', 'As crianças do bairro não têm escola por perto.'],
  park: ['Sem lazer', 'Uma praça ou parque faria muita diferença por aqui.'],
  rent: ['Aluguel alto', 'Aluguel está comendo metade da renda. Precisamos de empregos melhores ou moradia mais barata.'],
};
function priorities() { const P = cityProblems(); return Object.keys(P).sort((a, b) => P[b].length - P[a].length).slice(0, 3).map(k => PROB_TXT[k][0].toLowerCase()); }

// reclamações geolocalizadas a partir do estado de um morador real
function stateComplaint() {
  const L = G.cits; if (!L.length) return null;
  for (let k = 0; k < 8; k++) {
    const c = L[ri(L.length)]; if (!c || c.a < 16) continue;
    const b = homeOf(c); if (!b) continue; const i = idx(b.x, b.y), bz = bairro(i), hh = G.hhs[c.hh];
    if (!b.pw) return { k: 'recl', a: c.id, loc: i, txt: vary([`De novo sem luz no ${bz}. Geladeira desligada há horas.`, `Alguém mais sem energia no ${bz}?`], c.id) };
    if (!b.wt) return { k: 'recl', a: c.id, loc: i, txt: `Torneira seca no ${bz}. Quando vai chegar água aqui?` };
    if (b.garb > 25) return { k: 'recl', a: c.id, loc: i, txt: `${Math.round(b.garb)} kg de lixo na porta do prédio. O caminhão não passa no ${bz}!` };
    if (c.cm > 45 && c.mode === 'car') return { k: 'recl', a: c.id, loc: i, txt: `${Math.round(c.cm)} minutos para chegar ao trabalho de carro. Esse trânsito do ${bz} não dá.` };
    if (c.cm > 45 && c.mode === 'bus') return { k: 'recl', a: c.id, loc: i, txt: `${Math.round(c.cm)} min de ônibus até o trabalho. Precisamos de mais linhas.` };
    if (hh && hh.highRent) return { k: 'recl', a: c.id, loc: i, txt: `Aluguel de ${money(hh.rent)}/dia para uma renda de ${money(hh.inc)}. Assim não fecha a conta.` };
    if (R.crime[i] > 40) return { k: 'recl', a: c.id, loc: i, txt: `Tenho medo de sair à noite no ${bz}.` };
    if (G.t.poll[i] > 25) return { k: 'recl', a: c.id, loc: i, txt: `A fumaça das indústrias perto do ${bz} está insuportável.` };
    if (R.park[i] > 0.6 && hash(c.id + G.day) < 0.3) return { k: 'elogio', a: c.id, loc: i, txt: `Domingo de sol no parque do ${bz} ☀️` };
    if (hh && hh.hap > 75 && hash(c.id * 3 + G.day) < 0.3) return { k: 'elogio', a: c.id, loc: i, txt: vary([`Morar no ${bz} é muito bom.`, `Amo ${G.name}! Tudo funcionando por aqui.`], c.id) };
  }
  return null;
}

function newsPost(n) {
  const t = n.txt;
  const head = s => ({ k: 'news', a: -1, an: paper(), txt: s });
  if (/Incêndio destruiu/.test(t)) return head('🔥 ' + t);
  if (/Bombeiros apagaram/.test(t)) return head(t);
  if (/Greve/.test(t)) return head('GREVE: ' + t);
  if (/Eleição/.test(t)) return head('ELEIÇÕES: ' + t);
  if (/recess/i.test(t)) return head('ECONOMIA: ' + t);
  if (/marco|Marco|população|habitantes/i.test(t)) return head(t);
  if (/monumento|Monumento|inaugur/i.test(t)) return head(t);
  if (/faliu|falência/i.test(t)) return head('NEGÓCIOS: ' + t);
  if (n.type === 'bad' && hash(G.day + t.length) < 0.4) return head(t);
  return null;
}
function marketNews() {
  const mk = G.mk; if (!mk || !mk.price) return null;
  let best = -1, bd = 0;
  mk.price.forEach((p, k) => { const d = p / BASE_PRICE[k] - 1; if (Math.abs(d) > Math.abs(bd)) { bd = d; best = k; } });
  if (best < 0 || Math.abs(bd) < 0.12) return null;
  return { k: 'news', a: -1, an: paper(), txt: `MERCADO: ${RES[best]} ${bd > 0 ? 'sobe' : 'cai'} ${Math.round(Math.abs(bd) * 100)}% acima do normal${bd > 0 ? '' : ' (abaixo)'}. ${bd > 0 ? 'Bom para quem produz aqui.' : 'Indústrias locais sentem o golpe.'}` };
}

// sugestões: uma por problema, curtidas = moradores afetados (atualizadas todo dia)
function updateSuggestions() {
  const P = cityProblems(), F = feed();
  for (const k in P) {
    const n = P[k].length, ex = F.find(p => p.k === 'sug' && p.key === k);
    if (ex) { ex.likes = n; if (!n) ex.done = true; continue; }
    if (n >= Math.max(5, (R.stats.pop || 0) * 0.04)) {
      const au = pick(P[k]);
      addPost({ k: 'sug', key: k, a: au.id, loc: locOf(homeOf(au)), likes: n, txt: `💡 ${PROB_TXT[k][0]}: ${PROB_TXT[k][1]}` });
    }
  }
}

// ---------- petições com assinaturas reais ----------
const PETS = {
  taxres: { t: 'Baixar o imposto residencial', ok: () => Math.max(...G.tax.res) <= (G.petTarget || 9), act: () => { G.tax.res = G.tax.res.map(v => Math.min(v, G.petTarget || 9)); }, actTxt: 'Baixar agora' },
  freebus: { t: 'Ônibus grátis', ok: () => !!G.pol.freeTransit, act: () => { G.pol.freeTransit = true; }, actTxt: 'Ativar tarifa zero' },
  parks: { t: 'Mais parques e praças', ok: () => (R.parkList || []).length > (G.petBase || 0), act: null, actTxt: 'Construa um parque' },
  police: { t: 'Mais policiamento', ok: () => G.blds.filter(b => b && (b.type === 'police' || b.type === 'policehq')).length > (G.petBase || 0), act: null, actTxt: 'Construa uma delegacia' },
  fees: { t: 'Reduzir tarifas de luz, água e lixo', ok: () => G.fees.power <= 100 && G.fees.water <= 100 && G.fees.garbage <= 100, act: () => { G.fees.power = Math.min(100, G.fees.power); G.fees.water = Math.min(100, G.fees.water); G.fees.garbage = Math.min(100, G.fees.garbage); }, actTxt: 'Voltar a 100%' },
};
function petitionCheck() {
  const F = feed();
  if (F.some(p => p.k === 'pet' && !p.closed)) return;
  const resid = []; for (const b of G.blds) if (b && b.hh) for (const c of residentsOf(b)) resid.push(c);
  if (resid.length < 20) return;
  const unhappy = c => { const hh = G.hhs[c.hh]; return hh && hh.hap < 55; };
  const cand = [];
  if (Math.max(...G.tax.res) > 10) cand.push(['taxres', resid.filter(c => unhappy(c) || (G.hhs[c.hh] && G.hhs[c.hh].sur < 0))]);
  if (R.busOK && !G.pol.freeTransit && G.fees.fare > 0) cand.push(['freebus', resid.filter(c => c.mode === 'bus' || (c.mode === 'ride'))]);
  const P = cityProblems();
  if (P.park.length > resid.length * 0.35) cand.push(['parks', P.park]);
  if (P.crime.length > resid.length * 0.15) cand.push(['police', P.crime]);
  if (G.fees.power > 110 || G.fees.water > 110 || G.fees.garbage > 110) cand.push(['fees', resid.filter(unhappy)]);
  cand.sort((a, b) => b[1].length - a[1].length);
  const top = cand[0]; if (!top || top[1].length < Math.max(8, resid.length * 0.1)) return;
  const [key, signers] = top, P2 = PETS[key], au = pick(signers);
  G.petTarget = Math.max(7, Math.max(...G.tax.res) - 2);
  G.petBase = key === 'parks' ? (R.parkList || []).length : key === 'police' ? G.blds.filter(b => b && (b.type === 'police' || b.type === 'policehq')).length : 0;
  addPost({ k: 'pet', key, a: au.id, loc: locOf(homeOf(au)), sigs: signers.length, pop: resid.length, until: G.day + 30, txt: `✍️ PETIÇÃO: ${P2.t}${key === 'taxres' ? ` para ${G.petTarget}%` : ''}. ${signers.length} moradores já assinaram (${pct(signers.length / resid.length)} dos adultos).` });
}
function petitionsDaily() {
  for (const p of feed()) {
    if (p.k !== 'pet' || p.closed) continue;
    const P2 = PETS[p.key]; if (!P2) { p.closed = true; continue; }
    if (P2.ok()) {
      p.closed = true; p.result = 'atendida';
      const bonus = Math.min(8, 2 + p.sigs / Math.max(1, p.pop) * 15);
      G.socAppr = (G.socAppr || 0) + bonus;
      addPost({ k: 'news', a: -1, an: paper(), txt: `Prefeitura atende à petição "${P2.t}" assinada por ${p.sigs} moradores. Aprovação deve subir.` });
    } else if (G.day >= p.until) {
      p.closed = true; p.result = 'ignorada';
      G.socAppr = (G.socAppr || 0) - Math.min(8, 2 + p.sigs / Math.max(1, p.pop) * 15);
      G.socHap = (G.socHap || 0) - 3;
      addPost({ k: 'critico', a: p.a, loc: p.loc, txt: `A prefeitura ignorou nossa petição "${P2.t}" com ${p.sigs} assinaturas. Não esqueceremos na eleição.` });
    }
  }
}
function petitionAct(id) {
  const p = feed().find(x => x.id === id); if (!p) return;
  const P2 = PETS[p.key]; if (P2 && P2.act) { P2.act(); petitionsDaily(); }
}

// críticos, apoiadores e o próprio prefeito
function politicalPost() {
  const L = G.cits.filter(c => c && c.a >= 18); if (!L.length) return null;
  const c = L[ri(L.length)], hh = G.hhs[c.hh]; if (!hh) return null;
  const may = G.cits[G.mayor], mn = may ? may.n : 'o prefeito', mf = may ? first(may) : 'prefeito', i = locOf(homeOf(c));
  if (hh.hap < 45) return { k: 'critico', a: c.id, loc: i, txt: vary([`${mn} só promete. ${priorities()[0] ? 'E o problema de ' + priorities()[0] + '?' : ''}`, `Aprovação de ${Math.round(G.approval)}% e ainda acham pouco? Eu não voto mais ${may ? 'em ' + mf : 'nessa prefeitura'}.`, `Impostos de ${Math.max(...G.tax.res)}% e serviço ruim. Fora, ${mf}!`], c.id) };
  if (hh.hap > 68) return { k: 'apoio', a: c.id, loc: i, txt: vary([`Gestão de ${mn} está de parabéns. ${G.name} cresceu para ${R.stats.pop} habitantes.`, `${may ? 'Voto em ' + mf + ' de novo!' : 'Prefeitura de parabéns!'} Cidade melhorou muito.`, `Serviços funcionando no ${bairro(i)}. Obrigado, prefeitura!`], c.id) };
  return null;
}
function mayorPost() {
  const may = G.cits[G.mayor]; if (!may) return null;
  const S = R.stats, net = G.lastAcc ? totalInc(G.lastAcc) - totalExp(G.lastAcc) : 0;
  return { k: 'prefeito', a: may.id, txt: vary([
    `Hoje somos ${S.pop} habitantes. Desemprego em ${pct(S.unemp || 0)}. Seguimos trabalhando em ${priorities().slice(0, 2).join(' e ') || 'novos projetos'}.`,
    `Balanço do mês: ${net >= 0 ? 'superávit' : 'déficit'} de ${money(Math.abs(net))}. Nota de crédito ${G.rating}.`,
    `Visitei o ${bairro(locOf(pick(G.blds.filter(b => b && b.hh)) || null))} hoje. Ouvi os moradores sobre ${priorities()[0] || 'o futuro da cidade'}.`,
  ], G.day) };
}

// evita repetição: mesma pessoa no máximo a cada 5 dias, mesmo assunto no máximo 2 vezes por dia
function okRepeat(p) {
  const M = R.socSeen || (R.socSeen = {}), topic = p.txt.replace(/[\d$.,]+/g, '').slice(0, 24) + p.k;
  if (p.a >= 0 && M['a' + p.a] && G.day - M['a' + p.a] < 5) return false;
  const tk = 't' + topic + G.day; if ((M[tk] || 0) >= 2) return false;
  M['a' + p.a] = G.day; M[tk] = (M[tk] || 0) + 1;
  if (Object.keys(M).length > 3000) R.socSeen = {};
  return true;
}
// ---------- tick por hora: só uma amostra, priorizando o mais relevante ----------
function socialHourly(h) {
  if (!G) return;
  const Q = R.socQ || [];
  // até 2 eventos de vida por hora, os de maior prioridade
  Q.sort((a, b) => (SOC_PRI[b.type] || 0) - (SOC_PRI[a.type] || 0));
  let made = 0;
  while (Q.length && made < 2) { const e = Q.shift(); if (G.day - e.day > 2) continue; const p = postFromEvent(e); if (p) { addPost(p); made++; } }
  if (Q.length > 60) Q.length = 60;
  const NQ = R.newsQ || [];
  while (NQ.length) { const p = newsPost(NQ.shift()); if (p) { addPost(p); break; } }
  if (h >= 7 && h <= 23 && rand() < 0.3) { const p = stateComplaint(); if (p && okRepeat(p)) addPost(p); }
  if (h === 9) { updateSuggestions(); petitionsDaily(); }
  if (h === 11 && G.day % 5 === 0) { const p = marketNews(); if (p) addPost(p); }
  if (h === 12 && G.day % 3 === 0) { const p = mayorPost(); if (p) addPost(p); }
  if ((h === 19 || h === 8) && rand() < 0.7) { const p = politicalPost(); if (p) addPost(p); }
}
function socialMonthly() { G.socAppr = (G.socAppr || 0) * 0.7; G.socHap = (G.socHap || 0) * 0.6; petitionCheck(); }

// ---------- painel ----------
function renderSocial() {
  const F = feed(), f = R.socFilter || 'all';
  const tabs = [['all', 'Tudo'], ['vida', 'Moradores'], ['recl', 'Reclamações'], ['news', 'Notícias'], ['sug', 'Sugestões'], ['pet', 'Petições'], ['pol', 'Política']];
  const show = F.filter(p => f === 'all' || p.k === f || (f === 'pol' && (p.k === 'prefeito' || p.k === 'critico' || p.k === 'apoio')) || (f === 'recl' && p.k === 'elogio')).slice(0, 120);
  const list = f === 'sug' ? show.filter(p => !p.done).sort((a, b) => b.likes - a.likes) : show;
  R.feedNew = 0;
  return `<div class="tabs soc-tabs">${tabs.map(([k, n]) => `<button data-sf="${k}" class="${f === k ? 'on' : ''}">${n}</button>`).join('')}</div>
  <div class="feed">${list.length ? list.map(p => {
    const author = p.a >= 0 ? `<a data-cit="${p.a}">${esc(p.an || 'Morador')}</a>` : `<b>${esc(p.an || paper())}</b>`;
    const where = p.loc >= 0 ? ` · <a data-loc="${p.loc}">📍 ${esc(bairro(p.loc))}</a>` : '';
    const likes = p.k === 'sug' ? `<span class="lk">❤ ${p.likes} moradores afetados</span>` : p.likes ? `<span class="lk">❤ ${p.likes}</span>` : '';
    let pet = '';
    if (p.k === 'pet') {
      const P2 = PETS[p.key];
      pet = p.closed ? `<div class="pet ${p.result === 'atendida' ? 'pos' : 'neg'}">Petição ${p.result}</div>` : `<div class="pet">${p.sigs} assinaturas · prazo: ${Math.max(0, p.until - G.day)} dias ${P2 && P2.act ? `<button class="mini" data-pet="${p.id}">${P2.actTxt}</button>` : `<i>${P2 ? P2.actTxt : ''}</i>`}</div>`;
    }
    return `<div class="post k-${p.k}${p.done ? ' done' : ''}"><div class="ph">${SOC_ICON[p.k] || '💬'} ${author}${where}<span class="pd">${esc(p.d)} ${String(p.h).padStart(2, '0')}h</span></div><div class="pt">${esc(p.txt)}</div>${likes}${pet}</div>`;
  }).join('') : '<p class="sub">Nada por aqui ainda. A cidade começa a falar quando tiver moradores.</p>'}</div>`;
}
function socialClick(s) {
  if (s.dataset.sf) { R.socFilter = s.dataset.sf; renderPanel(true); }
  else if (s.dataset.cit) { const id = +s.dataset.cit, c = G.cits[id]; R.sel = { c: id }; R.selAgent = null; R.routeSel = -1; const h = homeOf(c); if (h) camTo(h.x + 0.5, h.y + 0.5); renderInsp(); }
  else if (s.dataset.loc) { const i = +s.dataset.loc; camTo(i % W + 0.5, ((i / W) | 0) + 0.5); cam.tz = Math.max(cam.tz, 1.1); cam.ax = -1; const b = G.blds[G.t.bld[i]]; if (b) { R.sel = { b: b.id }; R.selAgent = null; renderInsp(); } }
  else if (s.dataset.pet) { petitionAct(+s.dataset.pet); renderPanel(true); }
}
