'use strict';
// ---------- Constantes do mundo ----------
let W = 64, H = 64, N = W * H, PW = 4;
const PLOT = 16;
function setMapSize(s) { W = H = s; N = W * H; PW = Math.round(s / PLOT); }
const MONTH_DAYS = 30;
const MONTH_MS = 720000;         // ms reais por mês (= 1 ciclo dia/noite) na velocidade 1: 12 min
const TICK_VMIN = 1440 / (MONTH_DAYS * 24);   // minutos do relógio visível por passo de simulação (2 min)
const CLOCK_OFS = 360;           // o mês começa às 06:00 (amanhecer)
const idx = (x, y) => y * W + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const plotOf = (x, y) => ((y / PLOT) | 0) * PW + ((x / PLOT) | 0);
const hash = n => { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };

function mkRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
let rand = mkRng(Date.now() & 0xffffffff);
const ri = n => (rand() * n) | 0;
const pick = a => a[ri(a.length)];

// ---------- Vias ----------
const ROADS = {
  1: { n: 'Rua pequena', lanes: 2, cap: 40, speed: 1, cost: 20, up: 0.4, noise: 1.2, ms: 0 },
  2: { n: 'Avenida', lanes: 4, cap: 100, speed: 1.35, cost: 50, up: 0.9, noise: 2.5, ms: 0 },
  3: { n: 'Grande avenida', lanes: 6, cap: 170, speed: 1.6, cost: 90, up: 1.5, noise: 3.5, ms: 2 },
  4: { n: 'Rodovia', lanes: 6, cap: 260, speed: 2.4, cost: 140, up: 2.2, noise: 5, ms: 2, noAccess: true, dev: 'highways' },
  5: { n: 'Rua de mão única', lanes: 2, cap: 65, speed: 1.15, cost: 25, up: 0.45, noise: 1.2, msN: 3, oneway: true },
  6: { n: 'Rua de pedestres', lanes: 0, cap: 60, speed: 0.6, cost: 30, up: 0.3, noise: 0.2, msN: 4, ped: true },
  7: { n: 'Rua média', lanes: 2, cap: 60, speed: 1.1, cost: 30, up: 0.5, noise: 1.6, ms: 0 },
  8: { n: 'Rua grande', lanes: 4, cap: 110, speed: 1.25, cost: 45, up: 0.75, noise: 2.2, ms: 0 },
  9: { n: 'Rampa de acesso', lanes: 2, cap: 130, speed: 1.7, cost: 90, up: 1, noise: 3, ms: 2, noAccess: true, dev: 'highways' },
};
// ordem na paleta: ruas pequena/média/grande, avenidas, mão única, pedestres, rodovia e rampa
const ROAD_ORDER = [1, 7, 8, 2, 3, 5, 6, 4, 9];

// ---------- Zonas ----------
const ZONES = {
  1: { k: 'RL', n: 'Residencial baixa', kind: 'R', col: '#5cb85c', maxL: 5, ms: 0 },
  2: { k: 'RH', n: 'Residencial alta', kind: 'R', col: '#2e8b3e', maxL: 5, ms: 2 },
  3: { k: 'CL', n: 'Comercial baixa', kind: 'C', col: '#4a8ef0', maxL: 5, ms: 0 },
  4: { k: 'CH', n: 'Comercial alta', kind: 'C', col: '#2463c9', maxL: 5, ms: 2 },
  5: { k: 'I', n: 'Industrial', kind: 'I', col: '#e3b21f', maxL: 5, ms: 0 },
  6: { k: 'O', n: 'Escritórios baixa', kind: 'O', col: '#43c6d9', maxL: 5, ms: 2 },
  11: { k: 'OH', n: 'Escritórios alta', kind: 'O', col: '#1f9bb3', maxL: 5, msN: 7 },
  7: { k: 'RM', n: 'Residencial média', kind: 'R', col: '#46a35e', maxL: 5, msN: 4 },
  8: { k: 'RW', n: 'Residencial geminada', kind: 'R', col: '#9ccc65', maxL: 5, msN: 2 },
  9: { k: 'MX', n: 'Uso misto', kind: 'R', mixed: true, col: '#5fb3a6', maxL: 5, msN: 6 },
  10: { k: 'RA', n: 'Residencial de baixo aluguel', kind: 'R', col: '#b7bf5a', maxL: 5, msN: 8 },
};
// vagas por nível de escolaridade exigido [sem estudo, fundamental, médio, superior]
const JOBS = {
  C: [[2, 1, 0, 0], [2, 3, 1, 0], [2, 4, 3, 1]],
  I: [[4, 2, 0, 0], [3, 5, 2, 0], [2, 6, 4, 1]],
  X: [[4, 1, 0, 0], [5, 2, 1, 0], [5, 3, 2, 0]],
  O: [[0, 2, 3, 1], [0, 3, 6, 3], [0, 3, 8, 7]],
};
const WAGE = [30, 42, 60, 85];            // salário diário por nível exigido
const EDU = ['Sem estudo', 'Fundamental', 'Ensino médio', 'Superior'];
const WEALTH = ['Miserável', 'Pobre', 'Modesto', 'Confortável', 'Rico'];
const wealthClass = c => c < 0 ? 0 : c < 300 ? 1 : c < 1200 ? 2 : c < 4000 ? 3 : 4;

// ---------- Recursos ----------
const RES = ['Grãos', 'Madeira', 'Minério', 'Petróleo', 'Alimentos', 'Móveis', 'Metais', 'Plásticos', 'Software',
  'Pecuária', 'Pedra', 'Carvão', 'Bebidas', 'Têxteis', 'Papel', 'Eletrônicos', 'Veículos', 'Químicos', 'Fármacos', 'Combustível', 'Finanças', 'Mídia', 'Telecom'];
const NRES = RES.length;
const RES_COL = ['#d9c24a', '#3f8f3a', '#5f8fc9', '#333333', '#e08a3c', '#9a6b3f', '#8a96a3', '#c45fa8', '#5ad1e0',
  '#b5835a', '#a7a29a', '#4a4a4a', '#c0392b', '#e5a0c0', '#ece3c8', '#2e86de', '#6c7a89', '#27ae60', '#1abc9c', '#f39c12', '#16a085', '#9b59b6', '#3498db'];
const BASE_PRICE = [14, 14, 16, 18, 30, 32, 35, 33, 60, 16, 10, 13, 28, 30, 26, 70, 80, 40, 75, 34, 72, 55, 58];
// tipos de recurso: matéria-prima (extração), indústria e imaterial (escritórios)
const RAW = [0, 1, 2, 3, 9, 10, 11], IND = [4, 5, 6, 7, 12, 13, 14, 15, 16, 17, 18, 19], IMM = [8, 20, 21, 22];
// receitas: insumos por unidade produzida
const RECIPE = { 4: [[0, 0.6], [9, 0.4]], 5: [[1, 1]], 6: [[2, 0.7], [11, 0.3]], 7: [[3, 1]], 12: [[0, 0.8]], 13: [[9, 1]], 14: [[1, 1]], 15: [[6, 0.4], [7, 0.4], [17, 0.2]], 16: [[6, 0.6], [7, 0.2], [15, 0.2]], 17: [[3, 0.6], [11, 0.4]], 18: [[17, 1]], 19: [[3, 1]] };
// consumo do varejo (bens finais) e da construção
const RETAIL_GOODS = [[4, 0.22], [12, 0.1], [5, 0.08], [13, 0.1], [14, 0.04], [15, 0.1], [16, 0.08], [18, 0.08], [19, 0.12], [7, 0.08]];
const EXTRACT_N = ['Fazenda', 'Silvicultura', 'Mineradora', 'Poço de petróleo'];
EXTRACT_N[9] = 'Fazenda de gado'; EXTRACT_N[10] = 'Pedreira'; EXTRACT_N[11] = 'Mina de carvão';
const FACTORY_N = {}; Object.assign(FACTORY_N, { 4: 'Fábrica de alimentos', 5: 'Moveleira', 6: 'Siderúrgica', 7: 'Petroquímica', 12: 'Fábrica de bebidas', 13: 'Tecelagem', 14: 'Fábrica de papel', 15: 'Fábrica de eletrônicos', 16: 'Montadora de veículos', 17: 'Indústria química', 18: 'Laboratório farmacêutico', 19: 'Refinaria' });
const OFFICE_N = { 8: 'Empresa de software', 20: 'Banco', 21: 'Produtora de mídia', 22: 'Operadora de telecom' };
const RETAIL_PRICE = 20;

// ---------- Serviços e edifícios do governo ----------
// c: categoria de orçamento. r: raio. jobs: vagas [0..3]. ms: marco que desbloqueia
const SV = {
  adminctr: { n: 'Centro administrativo', c: 'gov', w: 2, h: 2, cost: 15000, up: 300, jobs: [0, 2, 5, 3], unique: true, msN: 5, col: '#d8cfb8', desc: 'Secretarias da prefeitura: todas as políticas custam 25% menos' },
  cityhall: { n: 'Prefeitura', c: 'gov', w: 2, h: 2, cost: 2500, up: 120, jobs: [0, 1, 3, 1], unique: true, ms: 0, col: '#e9e1cf' },
  coal: { n: 'Usina a carvão', c: 'power', w: 2, h: 2, cost: 7500, up: 260, mw: 45, poll: 9, noise: 4, jobs: [3, 4, 1, 0], ms: 0, col: '#6d6a66' },
  wind: { n: 'Turbina eólica', c: 'power', w: 1, h: 1, cost: 2000, up: 35, mw: 9, wind: true, noise: 2, jobs: [0, 1, 0, 0], ms: 0, noRoad: true, col: '#eef2f4' },
  solar: { n: 'Usina solar', c: 'power', w: 2, h: 2, cost: 9000, up: 110, mw: 24, jobs: [0, 1, 1, 0], ms: 2, col: '#29467a' },
  nuclear: { n: 'Usina nuclear', c: 'power', w: 3, h: 3, cost: 60000, up: 1400, mw: 420, noise: 3, jobs: [2, 6, 8, 4], ms: 4, col: '#c9cfd4' },
  pump: { n: 'Bomba de água', c: 'water', w: 1, h: 1, cost: 1600, up: 55, water: 70, shore: true, jobs: [0, 1, 0, 0], ms: 0, col: '#4aa3df' },
  tower: { n: 'Torre de água', c: 'water', w: 1, h: 1, cost: 2600, up: 90, water: 40, jobs: [0, 1, 0, 0], ms: 1, col: '#7bbbe6' },
  well: { n: 'Poço artesiano', c: 'water', w: 1, h: 1, cost: 1200, up: 40, water: 45, aquifer: true, jobs: [0, 1, 0, 0], ms: 0, col: '#5fb0c9' },
  outlet: { n: 'Saída de esgoto', c: 'water', w: 1, h: 1, cost: 1100, up: 35, sewage: 70, shore: true, wp: 1, jobs: [0, 1, 0, 0], ms: 0, col: '#7a5a3a' },
  treat: { n: 'Estação de tratamento', c: 'water', w: 2, h: 2, cost: 14000, up: 380, sewage: 220, shore: true, wp: 0.12, jobs: [1, 3, 2, 0], ms: 3, col: '#5d8f7e' },
  landfill: { n: 'Aterro sanitário', c: 'garbage', w: 2, h: 2, cost: 3500, up: 110, r: 16, rate: 250, store: 30000, poll: 5, jobs: [3, 2, 0, 0], ms: 0, col: '#8a7350' },
  incin: { n: 'Incinerador', c: 'garbage', w: 2, h: 2, cost: 16000, up: 420, r: 22, rate: 520, mw: 12, poll: 6, jobs: [2, 4, 1, 0], ms: 3, col: '#7d5f5f' },
  clinic: { n: 'Clínica médica', c: 'health', w: 2, h: 2, cost: 5000, up: 180, r: 11, cap: 450, jobs: [0, 2, 2, 2], ms: 1, col: '#f4f4f4' },
  specclinic: { n: 'Centro de especialidades', c: 'health', w: 2, h: 2, cost: 14000, up: 420, r: 16, cap: 900, jobs: [0, 1, 4, 5], msN: 6, col: '#f7d9e0', desc: 'Cardiologia, oncologia e trauma: doenças −10% na cidade por centro (até −30%)' },
  hospital: { n: 'Hospital', c: 'health', w: 3, h: 3, cost: 22000, up: 650, r: 20, cap: 2200, jobs: [1, 4, 6, 6], ms: 3, col: '#ffffff' },
  cemetery: { n: 'Cemitério', c: 'health', w: 2, h: 2, cost: 3000, up: 90, r: 18, graves: 600, rate: 8, death: true, jobs: [1, 2, 0, 0], ms: 1, col: '#7f9a6e' },
  cremat: { n: 'Crematório', c: 'health', w: 2, h: 2, cost: 9000, up: 280, r: 24, rate: 16, death: true, jobs: [1, 2, 1, 0], ms: 3, col: '#8e8a95' },
  police: { n: 'Delegacia', c: 'police', w: 2, h: 2, cost: 4500, up: 180, r: 11, cap: 600, jobs: [0, 2, 3, 0], ms: 1, col: '#3156a8' },
  intel: { n: 'Centro de inteligência policial', c: 'police', w: 2, h: 2, cost: 26000, up: 700, jobs: [0, 1, 4, 5], unique: true, msN: 10, col: '#1d2f5e', desc: 'Investigação e análise de dados: crime −15% em toda a cidade' },
  policehq: { n: 'Quartel-general da polícia', c: 'police', w: 3, h: 3, cost: 20000, up: 650, r: 20, cap: 3000, jobs: [0, 4, 8, 2], ms: 4, col: '#23407e' },
  fire: { n: 'Corpo de bombeiros', c: 'fire', w: 2, h: 2, cost: 4500, up: 180, r: 12, jobs: [1, 4, 1, 0], ms: 1, col: '#d23b2f' },
  school: { n: 'Escola primária', c: 'edu', lv: 0, w: 2, h: 2, cost: 5000, up: 200, r: 13, seats: 300, jobs: [0, 1, 3, 0], ms: 1, col: '#f09a3e' },
  high: { n: 'Escola de ensino médio', c: 'edu', lv: 1, w: 3, h: 2, cost: 12000, up: 420, r: 18, seats: 500, jobs: [0, 1, 4, 2], ms: 2, col: '#e07b2c' },
  daycare: { n: 'Creche', c: 'edu', care: true, w: 1, h: 1, cost: 2500, up: 70, r: 10, kids: 80, jobs: [0, 2, 1, 0], msN: 1, col: '#f6b26b', desc: 'Cuida das crianças pequenas: pais trabalham tranquilos (felicidade +3 nas famílias com crianças)' },
  college: { n: 'Faculdade', c: 'edu', lv: 2, w: 2, h: 2, cost: 16000, up: 520, r: 24, seats: 320, jobs: [0, 1, 3, 4], msN: 6, col: '#c8703a', desc: 'Ensino superior menor e mais barato que a universidade' },
  univ: { n: 'Universidade', c: 'edu', lv: 2, w: 3, h: 3, cost: 32000, up: 1000, r: 34, seats: 800, jobs: [0, 2, 4, 8], ms: 4, col: '#b8562a' },
  park: { n: 'Praça', c: 'parks', w: 1, h: 1, cost: 250, up: 8, r: 5, lv: 6, ms: 0, noRoad: true, col: '#6fbf5a' },
  bigpark: { n: 'Parque', c: 'parks', w: 2, h: 2, cost: 1200, up: 35, r: 8, lv: 12, jobs: [1, 0, 0, 0], ms: 1, col: '#4fa845' },
  court: { n: 'Quadra esportiva', c: 'parks', w: 2, h: 1, cost: 900, up: 25, r: 6, lv: 8, ms: 2, col: '#c86b4a' },
  busdepot: { n: 'Garagem de ônibus', c: 'transport', w: 2, h: 2, cost: 6000, up: 220, buses: 12, jobs: [0, 6, 1, 0], ms: 1, col: '#f2c230' },
  busstop: { n: 'Ponto de ônibus', c: 'transport', w: 1, h: 1, cost: 150, up: 4, ms: 1, col: '#f2c230' },
  parking: { n: 'Estacionamento (lote)', c: 'transport', w: 2, h: 2, cost: 2000, up: 30, spots: 120, ms: 2, col: '#6b7078', desc: 'Vagas pagas pela tarifa de estacionamento' },
  garage: { n: 'Edifício-garagem', c: 'transport', w: 1, h: 1, cost: 6000, up: 70, spots: 300, msN: 6, col: '#5d636b', desc: 'Muitas vagas num lote só; tira carros procurando vaga na rua' },
  theater: { n: 'Teatro municipal', c: 'unique', w: 2, h: 2, cost: 25000, up: 300, r: 18, lv: 14, happy: 3, tour: 25, unique: true, ms: 3, col: '#9b3b5a' },
  stadium: { n: 'Estádio', c: 'unique', w: 3, h: 3, cost: 45000, up: 600, r: 22, lv: 12, happy: 5, tour: 50, noise: 9, unique: true, ms: 4, col: '#d8d8d8' },
  cathedral: { n: 'Catedral', c: 'unique', w: 3, h: 3, cost: 60000, up: 400, r: 24, lv: 18, happy: 5, tour: 60, unique: true, ms: 5, col: '#d9c9a8' },
  fusion: { n: 'Usina de fusão', c: 'monument', w: 3, h: 3, cost: 250000, up: 0, mw: 5000, unique: true, ms: 6, col: '#7fe0ff', desc: 'Energia praticamente infinita' },
  medcenter: { n: 'Centro médico avançado', c: 'monument', w: 3, h: 3, cost: 220000, up: 0, unique: true, ms: 6, col: '#ff8fa3', desc: 'Saúde máxima em toda a cidade' },
  eduhub: { n: 'Polo do conhecimento', c: 'monument', w: 3, h: 3, cost: 240000, up: 0, unique: true, ms: 7, col: '#ffd36e', desc: 'Educação para todos, sem limite de vagas' },
  gas: { n: 'Usina a gás', c: 'power', w: 2, h: 2, cost: 12000, up: 300, mw: 60, poll: 4, noise: 3, jobs: [1, 3, 1, 0], msN: 5, col: '#8a8f96' },
  hydro: { n: 'Hidrelétrica (represa)', c: 'power', w: 2, h: 2, cost: 30000, up: 320, mw: 110, hydro: true, shore: true, jobs: [1, 3, 2, 0], msN: 9, col: '#5b7d99', desc: 'Precisa ficar num rio com correnteza; rende conforme o fluxo' },
  geo: { n: 'Usina geotérmica', c: 'power', w: 2, h: 2, cost: 42000, up: 480, mw: 130, poll: 0.5, jobs: [1, 3, 3, 1], msN: 12, col: '#b5654a' },
  battery: { n: 'Banco de baterias', c: 'power', w: 1, h: 1, cost: 6000, up: 60, batt: 30, jobs: [0, 1, 0, 0], msN: 7, col: '#3d6e5c', desc: 'Guarda sobra de energia e devolve quando falta (até 30 MW)' },
  antenna: { n: 'Torre de celular', c: 'telecom', w: 1, h: 1, cost: 2500, up: 60, r: 9, net: 350, jobs: [0, 1, 0, 0], msN: 3, col: '#7b68ee', desc: 'Sinal cai com a distância e com o número de usuários' },
  datacenter: { n: 'Central de dados', c: 'telecom', w: 2, h: 2, cost: 18000, up: 420, r: 22, net: 3500, jobs: [0, 1, 4, 3], msN: 8, col: '#5a49c9' },
  postoff: { n: 'Agência dos correios', c: 'post', w: 1, h: 1, cost: 3000, up: 90, r: 10, mail: 700, jobs: [0, 2, 1, 0], msN: 3, col: '#e8b923' },
  postsort: { n: 'Centro de triagem postal', c: 'post', w: 3, h: 2, cost: 15000, up: 380, r: 24, mail: 4500, jobs: [2, 5, 2, 0], msN: 9, col: '#c79a12' },
  roaddepot: { n: 'Depósito de manutenção de vias', c: 'roads', w: 2, h: 2, cost: 5000, up: 150, r: 16, jobs: [2, 3, 0, 0], msN: 2, col: '#e07b39', desc: 'Conserta o asfalto por perto e tira neve no inverno' },
  recycle: { n: 'Centro de reciclagem', c: 'garbage', w: 2, h: 2, cost: 9000, up: 260, r: 18, rate: 320, recyc: true, poll: 1.5, jobs: [3, 3, 1, 0], msN: 6, col: '#3f9d5a', desc: 'Processa lixo sem aterro e vende material reciclado' },
  medheli: { n: 'Base de helicóptero-ambulância', c: 'health', w: 2, h: 2, cost: 16000, up: 460, r: 32, heli: 'medheli', jobs: [0, 2, 3, 1], msN: 10, col: '#ff6f8a', desc: 'Helicópteros voam direto, sem trânsito' },
  fireheli: { n: 'Base de helicóptero dos bombeiros', c: 'fire', w: 2, h: 2, cost: 16000, up: 460, r: 32, heli: 'fireheli', jobs: [0, 3, 2, 0], msN: 10, col: '#ff5733', desc: 'Combate incêndios em qualquer ponto, inclusive florestas' },
  prison: { n: 'Presídio', c: 'police', w: 3, h: 3, cost: 30000, up: 700, cells: 900, jobs: [1, 5, 3, 0], msN: 9, col: '#5a5f6b', desc: 'Recebe presos das delegacias; reduz o crime em toda a cidade' },
  farmhq: { n: 'Sede de área agrícola', c: 'industryarea', w: 3, h: 2, cost: 16000, up: 260, onres: 1, jobs: [6, 3, 1, 0], msN: 5, col: '#c9b14a', desc: 'Explora o solo fértil em volta (grãos); anexos ampliam a área. Receita vai para a prefeitura' },
  foresthq: { n: 'Sede de área florestal', c: 'industryarea', w: 3, h: 2, cost: 16000, up: 260, onres: 2, jobs: [6, 3, 1, 0], msN: 5, col: '#5d8a3c', desc: 'Explora a floresta em volta (madeira)' },
  orehq: { n: 'Sede de área de mineração', c: 'industryarea', w: 3, h: 3, cost: 24000, up: 380, onres: 3, noise: 6, jobs: [8, 4, 1, 0], msN: 7, col: '#7a7f88', desc: 'Explora o minério em volta' },
  oilhq: { n: 'Sede de área petrolífera', c: 'industryarea', w: 3, h: 3, cost: 30000, up: 420, onres: 4, noise: 5, jobs: [6, 5, 2, 0], msN: 8, col: '#3d3a36', desc: 'Explora o petróleo em volta' },
  sigR1: { n: 'Vila Jardim', c: 'signature', w: 3, h: 3, cost: 0, up: 60, r: 9, lv: 10, happy: 4, tour: 10, unique: true, msN: 3, col: '#f3c6a5', desc: 'Prédio assinatura residencial: bairro-modelo que valoriza a vizinhança' },
  sigR2: { n: 'Torre Mirante', c: 'signature', w: 2, h: 2, cost: 0, up: 90, r: 10, lv: 14, happy: 3, tour: 20, unique: true, msN: 6, col: '#b9d6f2', desc: 'Prédio assinatura residencial de alta densidade' },
  sigR3: { n: 'Conjunto Esperança', c: 'signature', w: 3, h: 2, cost: 0, up: 50, r: 9, lv: 6, happy: 5, unique: true, msN: 8, col: '#e9b872', desc: 'Prédio assinatura de baixo aluguel: reduz a pressão do aluguel em volta' },
  sigC: { n: 'Galeria Central', c: 'signature', w: 3, h: 2, cost: 0, up: 80, r: 10, lv: 10, happy: 2, tour: 30, unique: true, msN: 4, col: '#f28fb1', desc: 'Prédio assinatura comercial: atrai clientes e turistas' },
  sigI: { n: 'Polo Fabril Modelo', c: 'signature', w: 3, h: 3, cost: 0, up: 80, r: 11, lv: 4, unique: true, msN: 5, col: '#c7a46a', desc: 'Prédio assinatura industrial: fábricas próximas mais produtivas e menos poluentes' },
  sigR4: { n: 'Quarteirão Vivo', c: 'signature', w: 2, h: 2, cost: 0, up: 70, r: 9, lv: 10, happy: 3, tour: 12, unique: true, msN: 9, col: '#9fd6c6', desc: 'Prédio assinatura de uso misto: lojas no térreo e moradias em cima' },
  sigC2: { n: 'Mercado Municipal', c: 'signature', w: 3, h: 2, cost: 0, up: 90, r: 11, lv: 12, happy: 3, tour: 40, unique: true, msN: 11, col: '#e07a5f', desc: 'Prédio assinatura comercial de nível 5: atrai turistas e compradores de toda a cidade' },
  sigI2: { n: 'Parque Tecnológico Industrial', c: 'signature', w: 3, h: 3, cost: 0, up: 110, r: 12, lv: 6, unique: true, msN: 12, col: '#a8b5a2', desc: 'Prédio assinatura industrial de nível 5: fábricas em volta mais produtivas' },
  sigO2: { n: 'Centro Financeiro', c: 'signature', w: 2, h: 2, cost: 0, up: 140, r: 12, lv: 16, tour: 20, unique: true, msN: 13, col: '#5c7fa3', desc: 'Prédio assinatura de escritórios de alta densidade, nível 5' },
  sigO: { n: 'Torre Corporativa', c: 'signature', w: 2, h: 2, cost: 0, up: 100, r: 10, lv: 12, tour: 15, unique: true, msN: 7, col: '#8fb7d9', desc: 'Prédio assinatura de escritórios: sede de grandes empresas' },
  siren: { n: 'Sirene de alerta', c: 'fire', w: 1, h: 1, cost: 1500, up: 15, r: 14, msN: 5, col: '#e74c3c', desc: 'Avisa sobre desastres no raio; moradores avisados vão para os abrigos' },
  shelter: { n: 'Abrigo de emergência', c: 'fire', w: 2, h: 2, cost: 9000, up: 90, r: 10, cap: 120, jobs: [1, 2, 0, 0], msN: 6, col: '#7f8c8d', desc: 'Protege moradores avisados durante desastres' },
  alertcenter: { n: 'Centro de alerta de desastres', c: 'fire', w: 2, h: 2, cost: 30000, up: 300, unique: true, jobs: [0, 2, 4, 2], msN: 9, col: '#2980b9', desc: 'Detecta qualquer desastre com antecedência, em toda a cidade' },
  hostel: { n: 'Pousada', c: 'tourism', w: 1, h: 2, cost: 4000, up: 40, beds: 40, jobs: [2, 2, 0, 0], msN: 3, col: '#e8a87c', desc: 'Leitos baratos para turistas' },
  hotel: { n: 'Hotel', c: 'tourism', w: 2, h: 2, cost: 15000, up: 140, beds: 140, jobs: [4, 6, 2, 0], msN: 6, col: '#c38d9e', desc: 'Hospeda turistas, que gastam no comércio' },
  resort: { n: 'Resort à beira-mar', c: 'tourism', w: 3, h: 3, cost: 42000, up: 360, beds: 320, shore: true, tour: 20, jobs: [6, 10, 4, 1], msN: 10, col: '#41b3a3', desc: 'Atrai turistas e oferece muitos leitos; precisa ficar à beira da água' },
  tramstop: { n: 'Parada de bonde', c: 'transport', w: 1, h: 1, cost: 400, up: 6, msN: 6, col: '#e0533f' },
  tramdepot: { n: 'Garagem de bondes', c: 'transport', w: 3, h: 2, cost: 14000, up: 300, jobs: [0, 6, 2, 0], msN: 6, col: '#c0392b', desc: 'Cada garagem mantém até 8 bondes' },
  metrostation: { n: 'Estação de metrô', c: 'transport', w: 2, h: 2, cost: 18000, up: 260, jobs: [0, 3, 1, 0], msN: 10, col: '#3a7bd5', desc: 'Linhas de metrô andam por baixo da terra, em linha reta' },
  trainstation: { n: 'Estação de trem', c: 'transport', w: 3, h: 2, cost: 22000, up: 380, rail: true, jobs: [0, 4, 2, 0], msN: 8, col: '#8e44ad', desc: 'Precisa ficar junto aos trilhos; ligada à ferrovia externa traz turistas' },
  cargoterm: { n: 'Terminal ferroviário de carga', c: 'transport', w: 3, h: 3, cost: 26000, up: 420, rail: true, noise: 5, jobs: [4, 4, 1, 0], msN: 7, col: '#7a5a3a', desc: 'Indústrias exportam por trem, com frete mais barato' },
  port: { n: 'Porto de carga', c: 'transport', w: 3, h: 3, cost: 38000, up: 600, shore: true, sea: true, noise: 6, jobs: [5, 5, 2, 0], msN: 9, col: '#2c3e50', desc: 'Precisa de água ligada à borda do mapa; carga por navio é a mais barata' },
  ferry: { n: 'Terminal marítimo de passageiros', c: 'transport', w: 2, h: 2, cost: 18000, up: 260, shore: true, sea: true, noise: 3, jobs: [1, 3, 2, 0], msN: 8, col: '#34607e', desc: 'Navios de passageiros para outras cidades: turistas +30%' },
  aircargo: { n: 'Terminal aéreo de carga', c: 'transport', w: 3, h: 2, cost: 40000, up: 520, noise: 7, jobs: [2, 5, 2, 1], msN: 15, col: '#7f8c8d', desc: 'Precisa de um aeroporto; exporta bens caros (eletrônicos, fármacos, imateriais) mais rápido' },
  airport: { n: 'Aeroporto', c: 'transport', w: 4, h: 4, cost: 90000, up: 1400, noise: 9, jobs: [2, 8, 8, 4], msN: 14, col: '#95a5a6', desc: 'Turistas +60% e voos para fora da cidade' },
  taxidepot: { n: 'Central de táxis', c: 'transport', w: 2, h: 2, cost: 5000, up: 120, jobs: [0, 6, 0, 0], msN: 4, col: '#f1c40f', desc: 'Táxis atendem quem não tem carro' },
  hub: { n: 'Terminal intermodal', c: 'transport', w: 3, h: 3, cost: 32000, up: 420, jobs: [0, 6, 3, 0], msN: 12, col: '#16a085', desc: 'Serve de parada para ônibus, bonde, metrô e trem ao mesmo tempo' },
};

const BUDGET_KEYS = { power: 'Energia', water: 'Água e esgoto', garbage: 'Lixo', health: 'Saúde e funerária', police: 'Polícia', fire: 'Bombeiros', edu: 'Educação', transport: 'Transporte', parks: 'Parques', roads: 'Manutenção de vias', telecom: 'Telecomunicações', post: 'Correios', gov: 'Administração' };

// 20 marcos por XP (construir, crescer e felicidade). pts = pontos de desenvolvimento; plots = terrenos extras permitidos no total
// 20 marcos (escala do dossiê: ~750 XP no 1º a ~671.700 XP no 20º); índice 0 = início
const MILESTONES = [
  { xp: 0, n: 'Assentamento', plots: 0, pts: 0 },
  { xp: 750, n: 'Povoado', plots: 1, bonus: 3000, pts: 1 },
  { xp: 1100, n: 'Vilarejo', plots: 1, bonus: 5000, pts: 1 },
  { xp: 1550, n: 'Aldeia próspera', plots: 2, bonus: 6000, pts: 1 },
  { xp: 2200, n: 'Vila', plots: 2, bonus: 8000, pts: 2 },
  { xp: 3150, n: 'Vila grande', plots: 3, bonus: 10000, pts: 2 },
  { xp: 4500, n: 'Cidade pequena', plots: 4, bonus: 12000, pts: 2 },
  { xp: 6400, n: 'Cidade nascente', plots: 5, bonus: 15000, pts: 2 },
  { xp: 9200, n: 'Cidade', plots: 6, bonus: 20000, pts: 3 },
  { xp: 13100, n: 'Cidade movimentada', plots: 7, bonus: 25000, pts: 3 },
  { xp: 18800, n: 'Cidade regional', plots: 8, bonus: 30000, pts: 3 },
  { xp: 26800, n: 'Cidade grande', plots: 9, bonus: 40000, pts: 3 },
  { xp: 38400, n: 'Polo regional', plots: 10, bonus: 50000, pts: 4 },
  { xp: 54900, n: 'Capital regional', plots: 12, bonus: 60000, pts: 4 },
  { xp: 78400, n: 'Metrópole', plots: 13, bonus: 75000, pts: 4 },
  { xp: 112200, n: 'Grande metrópole', plots: 15, bonus: 90000, pts: 4 },
  { xp: 160400, n: 'Megacidade', plots: 17, bonus: 110000, pts: 5 },
  { xp: 229400, n: 'Megalópole', plots: 19, bonus: 130000, pts: 5 },
  { xp: 328000, n: 'Cidade global', plots: 21, bonus: 160000, pts: 5 },
  { xp: 469100, n: 'Capital continental', plots: 23, bonus: 200000, pts: 6 },
  { xp: 671700, n: 'Lenda urbana', plots: 26, bonus: 250000, pts: 8 },
];
// marcos antigos (8) → novos (20), para desbloqueios e saves
const MS_MAP = [0, 2, 4, 6, 8, 11, 14, 17];
const FEATURES = { budget: 1, stats: 1, taxes: 2, districts: 3, loans: 3, policies: 4, production: 5, contracts: 8, ppp: 9 };

const POLICIES = {
  energySave: { n: 'Economia de energia', d: 'Consumo de energia −15%, felicidade −2' },
  waterSave: { n: 'Economia de água', d: 'Consumo de água −15%, felicidade −2' },
  freeTransit: { n: 'Transporte público gratuito', d: 'Passagem zero: mais gente no ônibus, sem receita de tarifas' },
  heavyBan: { n: 'Proibir tráfego pesado no centro', d: 'Caminhões evitam distritos com a regra; frete +20%' },
  eduBoost: { n: 'Incentivo à educação', d: 'Estudantes avançam 50% mais rápido, custo da educação +20%' },
  smokeDet: { n: 'Detectores de fumaça', d: 'Risco de incêndio −50%, custo $1 por prédio/dia' },
  recycling: { n: 'Coleta seletiva', d: 'Lixo gerado −25% (vai para reciclagem), custo do lixo +15%' },
  noSmoking: { n: 'Proibir fumo', d: 'Doenças −15% na cidade; felicidade −1 (fumantes reclamam)', cost: '$0,05 por morador/dia (fiscalização)' },
  morePatrol: { n: 'Mais patrulhas', d: 'Criminalidade −15% em toda a cidade; manutenção das delegacias +25%' },
  smokeCtl: { n: 'Controle de fumaça industrial', d: 'Poluição industrial −40%, lucro industrial −8%' },
};
const DPOL = {
  incentive: { n: 'Zona de incentivo fiscal', d: 'Empresas não pagam imposto por 24 meses' },
  heavyBan: { n: 'Proibir tráfego pesado', d: 'Caminhões evitam as vias deste distrito' },
  tech: { n: 'Polo tecnológico', d: 'Escritórios +20% de produtividade; exige universidade por perto para o bônus total' },
};
const DIST_COLS = ['#ff6b4a', '#a66cff', '#ffcf3f', '#3fd2c7', '#ff5fa2', '#8bd35a', '#4f9dff', '#ff9f43'];

const RATINGS = [
  { k: 'AAA', min: 85, rate: 3, max: 600000 }, { k: 'AA', min: 75, rate: 4, max: 350000 }, { k: 'A', min: 65, rate: 5.5, max: 200000 },
  { k: 'BBB', min: 55, rate: 7, max: 120000 }, { k: 'BB', min: 45, rate: 9, max: 70000 }, { k: 'B', min: 35, rate: 12, max: 40000 },
  { k: 'C', min: 25, rate: 18, max: 20000 }, { k: 'D', min: -1e9, rate: 0, max: 0 },
];

const FIRST = ['Ana', 'Bruno', 'Carla', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Kátia', 'Lucas', 'Marina', 'Nicolas', 'Olívia', 'Pedro', 'Rafaela', 'Samuel', 'Tânia', 'Vitor', 'Yasmin', 'Caio', 'Beatriz', 'Mateus', 'Luana', 'Rodrigo', 'Helena', 'Thiago', 'Sofia', 'André', 'Laura', 'Gustavo', 'Alice', 'Renato', 'Júlia', 'Otávio', 'Clara', 'Davi', 'Lívia', 'Enzo'];
const LAST = ['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Pereira', 'Costa', 'Rodrigues', 'Almeida', 'Nascimento', 'Ferreira', 'Araújo', 'Ribeiro', 'Carvalho', 'Gomes', 'Martins', 'Rocha', 'Barbosa', 'Moura', 'Teixeira', 'Campos', 'Freitas', 'Pinto', 'Cardoso'];

const money = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('pt-BR');
const pct = v => Math.round(v * 100) + '%';
for (const T of [SV, ZONES, ROADS]) for (const k in T) { if (T[k].msN !== undefined) T[k].ms = T[k].msN; else if (T[k].ms) T[k].ms = MS_MAP[T[k].ms]; }

// ---------- Árvore de desenvolvimento: 4 nós por serviço, custos 1/2/4/8, cada um exige o anterior ----------
// ef: eficiência do serviço; up: manutenção; out: produção (energia/água); rad: alcance; e efeitos especiais em fx
const DEVTREE = {
  power: { n: 'Energia', nodes: [['Rede inteligente', 'Consumo de energia −5%', { fx: 'pcons' }], ['Turbinas eficientes', 'Eólica e solar +15%', { fx: 'renew' }], ['Usinas otimizadas', 'Produção de todas as usinas +10%', { out: 0.1 }], ['Matriz limpa', 'Poluição das usinas −40%', { fx: 'cleanp' }]] },
  water: { n: 'Água e esgoto', nodes: [['Medição individual', 'Consumo de água −5%', { fx: 'wcons' }], ['Bombas de alta vazão', 'Bombas e poços +12%', { out: 0.12 }], ['Recarga de aquíferos', 'Aquíferos se recuperam 2× mais rápido', { fx: 'aqrech' }], ['Saneamento avançado', 'Esgoto lançado polui 40% menos', { fx: 'cleanw' }]] },
  garbage: { n: 'Lixo', nodes: [['Rotas otimizadas', 'Manutenção −10%', { up: -0.1 }], ['Compactação', 'Aterros duram 30% mais', { fx: 'compact' }], ['Coleta seletiva', 'Lixo gerado −10%', { fx: 'lessg' }], ['Biogás', 'Aterros geram 2 MW cada', { fx: 'biogas' }]] },
  health: { n: 'Saúde', nodes: [['Atenção básica', 'Eficiência +10%', { ef: 0.1 }], ['Vacinação', 'Doenças −25%', { fx: 'vacc' }], ['Telemedicina', 'Alcance +20%', { rad: 0.2 }], ['Hospital-escola', 'Expectativa de vida +3 anos', { fx: 'life' }]] },
  police: { n: 'Segurança', nodes: [['Policiamento de bairro', 'Eficiência +10%', { ef: 0.1 }], ['Câmeras', 'Crime −15%', { fx: 'cams' }], ['Patrulha integrada', 'Alcance +20%', { rad: 0.2 }], ['Inteligência', 'Ocorrências resolvidas mais rápido', { fx: 'intel' }]] },
  fire: { n: 'Bombeiros', nodes: [['Hidrantes', 'Eficiência +10%', { ef: 0.1 }], ['Brigadas comunitárias', 'Risco de incêndio −20%', { fx: 'firep' }], ['Viaturas rápidas', 'Alcance +20%', { rad: 0.2 }], ['Código de obras', 'Incêndios destroem menos', { fx: 'firecode' }]] },
  edu: { n: 'Educação', nodes: [['Merenda escolar', 'Eficiência +10%', { ef: 0.1 }], ['Bolsas de estudo', 'Estudantes avançam 20% mais rápido', { fx: 'study' }], ['Escolas integrais', 'Alcance +20%', { rad: 0.2 }], ['Pesquisa', 'Escritórios +10% de produtividade', { fx: 'research' }]] },
  parks: { n: 'Lazer', nodes: [['Manutenção verde', 'Manutenção −15%', { up: -0.15 }], ['Eventos', 'Felicidade +2 perto de parques', { fx: 'events' }], ['Arborização', 'Parques reduzem mais o ruído e a poluição', { rad: 0.2 }], ['Turismo', 'Turistas +25%', { fx: 'tour' }]] },
  transport: { n: 'Transporte', nodes: [['Bilhete único', 'Mais gente usa ônibus', { fx: 'ticket' }], ['Frota nova', 'Manutenção −10%', { up: -0.1 }], ['Faixas inteligentes', 'Capacidade das vias +8%', { fx: 'roadcap' }], ['Logística', 'Frete das empresas −10%', { fx: 'freight' }]] },
};
DEVTREE.roads = { n: 'Vias', nodes: [['Asfalto durável', 'Desgaste das vias −20%', { fx: 'durable' }], ['Rodovias', 'Libera rodovias e rampas de acesso', { fx: 'highways' }], ['Obras de arte', 'Pontes, viadutos e túneis 30% mais baratos', { fx: 'bigworks' }], ['Centro de controle de tráfego', 'Semáforos inteligentes: capacidade dos cruzamentos +15%', { fx: 'smartsig' }]] };
DEVTREE.telecom = { n: 'Telecom', nodes: [['Fibra no bairro', 'Sinal de internet +10%', { ef: 0.1 }], ['Torres de alta capacidade', 'Raio das antenas +25%', { rad: 0.25 }], ['Centrais verdes', 'Manutenção −20%', { up: -0.2 }], ['Enlace por satélite', 'Internet mínima de 50% em toda a cidade', { fx: 'satlink' }]] };
const DEV_COST = [1, 2, 4, 8];
// residências por zona: moradias = c0 + c1·nível; aluguel = base + valor do solo·lf + por nível; lvc = custo relativo para subir de nível
// dens: grupo de demanda (L baixa, M média, H alta, A baixo aluguel); st: estilo de desenho
const ZRES = {
  1: { c0: 1, c1: 1, base: 12, lf: 0.5, per: 5, mult: 1, lvc: 1, dens: 'L', st: 'house' },
  8: { c0: 2, c1: 1, base: 14, lf: 0.5, per: 5, mult: 0.9, lvc: 1.5, dens: 'L', st: 'row' },
  7: { c0: 1, c1: 3, base: 24, lf: 1.1, per: 9, mult: 1, lvc: 3, dens: 'M', st: 'mid' },
  9: { c0: 1, c1: 2, base: 24, lf: 1.2, per: 9, mult: 1, lvc: 3, dens: 'M', st: 'mixed' },
  2: { c0: 0, c1: 8, base: 40, lf: 2, per: 15, mult: 1, lvc: 6, dens: 'H', st: 'apt' },
  10: { c0: 0, c1: 5, base: 30, lf: 1, per: 10, mult: 0.55, lvc: 4, dens: 'A', st: 'low' },
};
const DENS_N = { L: 'Baixa', M: 'Média', H: 'Alta', A: 'Baixo aluguel' };
