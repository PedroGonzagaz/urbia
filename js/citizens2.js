'use strict';
// ---------- Fatores de felicidade, pensamentos dos moradores e turismo/hotéis ----------
const HFN = {
  power: ['Energia', 'Casas sem luz: construa usinas e ligue a rede'], water: ['Água', 'Casas sem água: bombas e canos'], sewage: ['Esgoto', 'Sem coleta de esgoto'],
  health: ['Saúde', 'Postos e hospitais por perto'], safety: ['Segurança', 'Polícia e bombeiros por perto'], leisure: ['Lazer', 'Parques e praças'], school: ['Escola', 'Escolas para as crianças'],
  pollution: ['Poluição', 'Afaste a indústria das casas'], noise: ['Barulho', 'Barreiras acústicas, árvores nas vias'], crime: ['Crime', 'Mais polícia, emprego e vigilância'],
  garbage: ['Lixo acumulado', 'Mais caminhões e aterros'], dead: ['Corpos não recolhidos', 'Cemitérios e crematórios'], taxes: ['Impostos', 'Impostos residenciais altos'],
  fees: ['Tarifas', 'Tarifas de serviços e taxas'], wealth: ['Renda', 'Empregos melhores e mais escolaridade'], jobs: ['Desemprego', 'Zoneie comércio, indústria e escritórios'],
  commute: ['Tempo de deslocamento', 'Transporte público e vias melhores'], rent: ['Aluguel alto', 'Zonas de baixo aluguel e mais oferta'], waterq: ['Água contaminada', 'Esgoto rio acima de uma bomba'],
  landmarks: ['Marcos da cidade', 'Prédios únicos e assinatura'], social: ['Clima nas redes', 'O humor da Rede social'], services: ['Internet e correio', 'Antenas e agências'],
  disaster: ['Desastres', 'Danos de granizo ou enchente'], care: ['Creche', 'Creches perto das famílias com crianças pequenas'], policies: ['Políticas', 'Efeito das políticas e concessões'],
};
// ---------- painel ----------
function renderHappiness() {
  const A = R.hapAcc; if (!A || !A.n) return '<p class="sub">Ainda sem dados: aguarde um dia.</p>';
  const rows = Object.keys(HFN).filter(k => A[k]).map(k => [k, A[k] / A.n]).sort((a, b) => a[1] - b[1]);
  const mx = Math.max(1, ...rows.map(r => Math.abs(r[1])));
  const avg = R.stats ? R.stats.happy : 0;
  const line = ([k, v]) => `<div class="hf ${v >= 0 ? 'pos' : 'neg'}"><i>${v >= 0 ? '▲' : '▼'}</i><span>${HFN[k][0]}</span><div class="hb"><b style="width:${(Math.abs(v) / mx * 100).toFixed(1)}%"></b></div><em>${v >= 0 ? '+' : ''}${v.toFixed(1)}</em></div>`;
  const neg = rows.filter(r => r[1] < -0.3), pos = rows.filter(r => r[1] > 0.3).reverse();
  return `<div class="kv"><span>Felicidade média</span><b class="big">${Math.round(avg)}%</b><span>Base</span><b>62 + fatores</b></div>
    <h4>O que mais incomoda</h4>${neg.map(line).join('') || '<p class="sub">Nada relevante.</p>'}
    ${neg.length ? `<p class="sub">Dica: ${HFN[neg[0][0]][1]}.</p>` : ''}
    <h4>O que mais agrada</h4>${pos.map(line).join('') || '<p class="sub">Nada relevante.</p>'}
    <p class="sub">Média ponderada pelos moradores, em pontos de felicidade. Clique num morador para ver os fatores e pensamentos dele.</p>`;
}
// fatores de uma família, para o cartão do morador
function hhFactorsHTML(hh) {
  if (!hh || !hh.hf) return '';
  const r = Object.entries(hh.hf).filter(([k, v]) => Math.abs(v) >= 0.8 && HFN[k]).sort((a, b) => a[1] - b[1]);
  return `<h4 style="margin:8px 0 4px;font-size:13px;color:var(--mut)">O que pesa na felicidade</h4><div class="hfl">${r.map(([k, v]) => `<span class="${v >= 0 ? 'pos' : 'neg'}">${v >= 0 ? '▲' : '▼'} ${HFN[k][0]} ${v >= 0 ? '+' : ''}${Math.round(v)}</span>`).join('') || '<span>Nada fora do normal</span>'}</div>`;
}
// ---------- pensamentos ----------
const THOUGHTS = {
  power: ['Ficamos sem luz de novo. Assim não dá.', 'Comprei velas pra semana toda.'], water: ['Torneira seca hoje cedo.', 'Tive que comprar água no mercado.'], sewage: ['O cheiro do esgoto aqui na rua…'],
  health: ['Que bom ter um posto de saúde perto de casa.', 'Consegui consulta rápido hoje.'], safety: ['Me sinto seguro andando à noite por aqui.'], leisure: ['Passei a tarde no parque, que delícia.', 'As crianças adoram a praça nova.'],
  school: ['A escola das crianças é ótima.'], pollution: ['O ar está pesado por causa das fábricas.', 'Minha rinite piorou com essa fumaça.'], noise: ['Não consigo dormir com esse barulho.', 'Trânsito barulhento o dia inteiro.'],
  crime: ['Assaltaram meu vizinho ontem.', 'Não deixo mais a bicicleta na rua.'], garbage: ['O lixo está acumulando na calçada.'], dead: ['Ninguém veio buscar o corpo ainda…'],
  taxes: ['Imposto alto demais pra quem trabalha.'], fees: ['A conta de luz e água veio salgada.'], wealth: ['O dinheiro mal dá até o fim do mês.', 'Finalmente consegui guardar um dinheirinho!'],
  jobs: ['Procurando emprego há semanas.', 'Mandei currículo pra todo lado.'], commute: ['Duas horas no trânsito pra chegar ao trabalho.', 'O ônibus demorou uma eternidade.'],
  rent: ['O aluguel subiu de novo.', 'Talvez a gente tenha que se mudar.'], waterq: ['A água da torneira está com gosto estranho.'], landmarks: ['Adoro morar perto dos pontos turísticos.'],
  social: ['Todo mundo na Rede está falando da prefeitura.'], services: ['A internet aqui é rapidíssima.', 'A internet aqui cai toda hora.'], disaster: ['Ainda arrumando o estrago do temporal.'],
  policies: ['Gostei das novas regras da prefeitura.'],
};
function thinkDaily() {
  // amostra pequena de moradores por dia (barato) + quem está sendo inspecionado
  const L = G.cits; if (!L.length) return;
  const n = Math.min(40, Math.ceil(L.length * 0.03)), pickC = [];
  for (let k = 0; k < n; k++) pickC.push(L[ri(L.length)]);
  if (R.selCit !== undefined && L[R.selCit]) pickC.push(L[R.selCit]);
  for (const c of pickC) {
    if (!c || c.a < 12) continue; const hh = G.hhs[c.hh]; if (!hh || !hh.hf) continue;
    const e = Object.entries(hh.hf).filter(([k]) => THOUGHTS[k]); if (!e.length) continue;
    e.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const [k, v] = e[Math.min(e.length - 1, ri(2))]; if (Math.abs(v) < 2) continue;
    const opts = THOUGHTS[k]; let txt = opts[ri(opts.length)];
    if (k === 'wealth') txt = v > 0 ? opts[1] : opts[0]; if (k === 'services') txt = v > 0 ? opts[0] : opts[1];
    if (v > 0 && /não|sem|seca|cheiro|Assalt|acumul|salgad|alto|demor|subiu|estranho|cai/i.test(txt) && !['wealth', 'services'].includes(k)) continue;  // positivos só com frases positivas
    if (v < 0 && ['health', 'safety', 'leisure', 'school', 'landmarks', 'policies'].includes(k)) continue;
    c.th = c.th || []; if (c.th[0] && c.th[0].t === txt) continue;
    c.th.unshift({ t: txt, s: v > 0 ? 1 : -1, d: G.day }); if (c.th.length > 6) c.th.length = 6;
  }
}
function thoughtsHTML(c) {
  const th = c.th || [];
  return `<h4 style="margin:8px 0 4px;font-size:13px;color:var(--mut)">Pensamentos</h4><ul class="log th">${th.map(x => `<li class="${x.s > 0 ? 'pos' : 'neg'}"><i>${x.s > 0 ? '☺' : '☹'}</i> “${esc(x.t)}” <small>dia ${x.d}</small></li>`).join('') || '<li>Nenhum pensamento registrado ainda.</li>'}</ul>`;
}

// ---------- turismo e hotéis ----------
function tourismDaily2() {
  const demand = R.tourists || 0;                // visitantes interessados (atrações, valor do comércio, conexões)
  let beds = 0; for (const b of G.blds) if (b && SV[b.type] && SV[b.type].beds) beds += SV[b.type].beds * capM(b) * Math.min(1.1, b.eff ?? 1) * (b.pw ? 1 : 0.3);
  const day = demand * 0.5, stay = Math.min(demand * 0.5, beds);  // sem leito, só bate-volta (gasta menos)
  R.tourDemand = demand; R.beds = beds; R.tourStay = stay; R.tourDay = day; R.tourists = day + stay * 1.6;
  R.tourOcc = beds ? stay / beds : 0;
  const rate = (G.fees.hotel ?? 5), A = G.acc, spend = stay * (18 + 4 * G.cpi);
  const tax = spend * rate / 100; A.inc.tourism = (A.inc.tourism || 0) + tax; G.cash += tax;
  for (const b of G.blds) if (b && SV[b.type] && SV[b.type].beds) b.occ = R.tourOcc;
  R.tourOrigin = { estrada: 1, trem: R.ext && R.ext.rail ? 0.25 : 0, navio: R.ext && R.ext.sea ? 0.3 : 0, avião: R.ext && R.ext.air ? 0.6 : 0 };
  if (demand * 0.5 > beds * 1.3 && demand > 40 && G.day % 20 === 3) note(`Faltam leitos: ${Math.round(demand * 0.5 - beds)} turistas por dia desistiram de pernoitar. Construa hotéis.`, 'info');
}
const hotelTaxRateF = () => 1 - Math.max(0, (G.fees.hotel ?? 5) - 5) * 0.03;   // taxa alta afasta turistas
function renderTourism() {
  const O = R.tourOrigin || { estrada: 1 }, tot = Object.values(O).reduce((a, b) => a + b, 0) || 1;
  const att = G.blds.filter(b => b && SV[b.type] && SV[b.type].tour).sort((a, b) => SV[b.type].tour - SV[a.type].tour).slice(0, 6);
  return `<div class="kv"><span>Turistas interessados/dia</span><b>${Math.round(R.tourDemand || 0)}</b><span>Pernoitando</span><b>${Math.round(R.tourStay || 0)} de ${Math.round(R.beds || 0)} leitos (${pct(R.tourOcc || 0)})</b><span>Bate-volta</span><b>${Math.round(R.tourDay || 0)}</b><span>Turistas pernoitando gastam</span><b>60% mais no comércio</b><span>Receita da taxa de hospedagem</span><b>${money((G.lastAcc || G.acc).inc.tourism || 0)}/mês</b></div>
    ${slider('fhot', 'Taxa de hospedagem', G.fees.hotel ?? 5, 0, 20, 1, '%')}
    <h4>Como chegam</h4>${Object.entries(O).filter(([, v]) => v).map(([k, v]) => bar(k[0].toUpperCase() + k.slice(1), v, tot, '#46b5d1', pct(v / tot))).join('')}
    <h4>Principais atrações</h4>${att.map(b => `<div class="kv"><span>${esc(SV[b.type].n)}</span><b>+${SV[b.type].tour}</b></div>`).join('') || '<p class="sub">Nenhuma: construa prédios únicos, parques grandes e prédios assinatura.</p>'}
    <p class="sub">Turistas gastam no comércio local. Sem hotéis, a maioria volta no mesmo dia e gasta menos.</p>`;
}
