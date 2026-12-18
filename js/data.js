'use strict';
// ---------- Constantes do mundo ----------
let W = 64, H = 64, N = W * H, PW = 4;
const PLOT = 16;
function setMapSize(s) { W = H = s; N = W * H; PW = Math.round(s / PLOT); }
const MONTH_DAYS = 30;
const DAY_MS = 4000;            // ms reais por dia de jogo na velocidade 1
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
  1: { n: 'Rua local', lanes: 2, cap: 40, speed: 1, cost: 20, up: 0.4, noise: 1.2, ms: 0 },
  2: { n: 'Avenida', lanes: 4, cap: 100, speed: 1.35, cost: 50, up: 0.9, noise: 2.5, ms: 0 },
  3: { n: 'Grande avenida', lanes: 6, cap: 170, speed: 1.6, cost: 90, up: 1.5, noise: 3.5, ms: 2 },
  4: { n: 'Rodovia', lanes: 6, cap: 260, speed: 2.4, cost: 140, up: 2.2, noise: 5, ms: 2, noAccess: true },
};

// ---------- Zonas ----------
const ZONES = {
  1: { k: 'RL', n: 'Residencial baixa', kind: 'R', col: '#5cb85c', maxL: 5, ms: 0 },
  2: { k: 'RH', n: 'Residencial alta', kind: 'R', col: '#2e8b3e', maxL: 5, ms: 2 },
  3: { k: 'CL', n: 'Comercial baixa', kind: 'C', col: '#4a8ef0', maxL: 3, ms: 0 },
  4: { k: 'CH', n: 'Comercial alta', kind: 'C', col: '#2463c9', maxL: 3, ms: 2 },
  5: { k: 'I', n: 'Industrial', kind: 'I', col: '#e3b21f', maxL: 3, ms: 0 },
  6: { k: 'O', n: 'Escritórios', kind: 'O', col: '#43c6d9', maxL: 3, ms: 2 },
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
const RES = ['Grãos', 'Madeira', 'Minério', 'Petróleo', 'Alimentos', 'Móveis', 'Aço', 'Plásticos', 'Software'];
const RES_COL = ['#d9c24a', '#3f8f3a', '#5f8fc9', '#333333', '#e08a3c', '#9a6b3f', '#8a96a3', '#c45fa8', '#5ad1e0'];
const BASE_PRICE = [14, 14, 16, 18, 30, 32, 35, 33, 60];
const EXTRACT_N = ['Fazenda', 'Silvicultura', 'Mineradora', 'Poço de petróleo'];
const FACTORY_N = ['Fábrica de alimentos', 'Moveleira', 'Siderúrgica', 'Petroquímica'];
const RETAIL_PRICE = 20;

// ---------- Serviços e edifícios do governo ----------
// c: categoria de orçamento. r: raio. jobs: vagas [0..3]. ms: marco que desbloqueia
const SV = {
  cityhall: { n: 'Prefeitura', c: 'gov', w: 2, h: 2, cost: 2500, up: 120, jobs: [0, 1, 3, 1], unique: true, ms: 0, col: '#e9e1cf' },
  coal: { n: 'Usina a carvão', c: 'power', w: 2, h: 2, cost: 7500, up: 260, mw: 45, poll: 9, noise: 4, jobs: [3, 4, 1, 0], ms: 0, col: '#6d6a66' },
  wind: { n: 'Turbina eólica', c: 'power', w: 1, h: 1, cost: 2000, up: 35, mw: 9, wind: true, noise: 2, jobs: [0, 1, 0, 0], ms: 0, noRoad: true, col: '#eef2f4' },
  solar: { n: 'Usina solar', c: 'power', w: 2, h: 2, cost: 9000, up: 110, mw: 24, jobs: [0, 1, 1, 0], ms: 2, col: '#29467a' },
  nuclear: { n: 'Usina nuclear', c: 'power', w: 3, h: 3, cost: 60000, up: 1400, mw: 420, noise: 3, jobs: [2, 6, 8, 4], ms: 4, col: '#c9cfd4' },
  pump: { n: 'Bomba de água', c: 'water', w: 1, h: 1, cost: 1600, up: 55, water: 70, shore: true, jobs: [0, 1, 0, 0], ms: 0, col: '#4aa3df' },
  tower: { n: 'Torre de água', c: 'water', w: 1, h: 1, cost: 2600, up: 90, water: 40, jobs: [0, 1, 0, 0], ms: 1, col: '#7bbbe6' },
  outlet: { n: 'Saída de esgoto', c: 'water', w: 1, h: 1, cost: 1100, up: 35, sewage: 70, shore: true, wp: 1, jobs: [0, 1, 0, 0], ms: 0, col: '#7a5a3a' },
  treat: { n: 'Estação de tratamento', c: 'water', w: 2, h: 2, cost: 14000, up: 380, sewage: 220, shore: true, wp: 0.12, jobs: [1, 3, 2, 0], ms: 3, col: '#5d8f7e' },
  landfill: { n: 'Aterro sanitário', c: 'garbage', w: 2, h: 2, cost: 3500, up: 110, r: 16, rate: 250, store: 30000, poll: 5, jobs: [3, 2, 0, 0], ms: 0, col: '#8a7350' },
  incin: { n: 'Incinerador', c: 'garbage', w: 2, h: 2, cost: 16000, up: 420, r: 22, rate: 520, mw: 12, poll: 6, jobs: [2, 4, 1, 0], ms: 3, col: '#7d5f5f' },
  clinic: { n: 'Clínica médica', c: 'health', w: 2, h: 2, cost: 5000, up: 180, r: 11, cap: 450, jobs: [0, 2, 2, 2], ms: 1, col: '#f4f4f4' },
  hospital: { n: 'Hospital', c: 'health', w: 3, h: 3, cost: 22000, up: 650, r: 20, cap: 2200, jobs: [1, 4, 6, 6], ms: 3, col: '#ffffff' },
  cemetery: { n: 'Cemitério', c: 'health', w: 2, h: 2, cost: 3000, up: 90, r: 18, graves: 600, rate: 8, death: true, jobs: [1, 2, 0, 0], ms: 1, col: '#7f9a6e' },
  cremat: { n: 'Crematório', c: 'health', w: 2, h: 2, cost: 9000, up: 280, r: 24, rate: 16, death: true, jobs: [1, 2, 1, 0], ms: 3, col: '#8e8a95' },
  police: { n: 'Delegacia', c: 'police', w: 2, h: 2, cost: 4500, up: 180, r: 11, cap: 600, jobs: [0, 2, 3, 0], ms: 1, col: '#3156a8' },
  policehq: { n: 'Quartel-general da polícia', c: 'police', w: 3, h: 3, cost: 20000, up: 650, r: 20, cap: 3000, jobs: [0, 4, 8, 2], ms: 4, col: '#23407e' },
  fire: { n: 'Corpo de bombeiros', c: 'fire', w: 2, h: 2, cost: 4500, up: 180, r: 12, jobs: [1, 4, 1, 0], ms: 1, col: '#d23b2f' },
  school: { n: 'Escola primária', c: 'edu', lv: 0, w: 2, h: 2, cost: 5000, up: 200, r: 13, seats: 300, jobs: [0, 1, 3, 0], ms: 1, col: '#f09a3e' },
  high: { n: 'Escola de ensino médio', c: 'edu', lv: 1, w: 3, h: 2, cost: 12000, up: 420, r: 18, seats: 500, jobs: [0, 1, 4, 2], ms: 2, col: '#e07b2c' },
  univ: { n: 'Universidade', c: 'edu', lv: 2, w: 3, h: 3, cost: 32000, up: 1000, r: 34, seats: 800, jobs: [0, 2, 4, 8], ms: 4, col: '#b8562a' },
  park: { n: 'Praça', c: 'parks', w: 1, h: 1, cost: 250, up: 8, r: 5, lv: 6, ms: 0, noRoad: true, col: '#6fbf5a' },
  bigpark: { n: 'Parque', c: 'parks', w: 2, h: 2, cost: 1200, up: 35, r: 8, lv: 12, jobs: [1, 0, 0, 0], ms: 1, col: '#4fa845' },
  court: { n: 'Quadra esportiva', c: 'parks', w: 2, h: 1, cost: 900, up: 25, r: 6, lv: 8, ms: 2, col: '#c86b4a' },
  busdepot: { n: 'Garagem de ônibus', c: 'transport', w: 2, h: 2, cost: 6000, up: 220, buses: 12, jobs: [0, 6, 1, 0], ms: 1, col: '#f2c230' },
  busstop: { n: 'Ponto de ônibus', c: 'transport', w: 1, h: 1, cost: 150, up: 4, ms: 1, col: '#f2c230' },
  parking: { n: 'Estacionamento', c: 'transport', w: 2, h: 2, cost: 2000, up: 30, spots: 120, ms: 2, col: '#6b7078' },
  theater: { n: 'Teatro municipal', c: 'unique', w: 2, h: 2, cost: 25000, up: 300, r: 18, lv: 14, happy: 3, tour: 25, unique: true, ms: 3, col: '#9b3b5a' },
  stadium: { n: 'Estádio', c: 'unique', w: 3, h: 3, cost: 45000, up: 600, r: 22, lv: 12, happy: 5, tour: 50, noise: 9, unique: true, ms: 4, col: '#d8d8d8' },
  cathedral: { n: 'Catedral', c: 'unique', w: 3, h: 3, cost: 60000, up: 400, r: 24, lv: 18, happy: 5, tour: 60, unique: true, ms: 5, col: '#d9c9a8' },
  fusion: { n: 'Usina de fusão', c: 'monument', w: 3, h: 3, cost: 250000, up: 0, mw: 5000, unique: true, ms: 6, col: '#7fe0ff', desc: 'Energia praticamente infinita' },
  medcenter: { n: 'Centro médico avançado', c: 'monument', w: 3, h: 3, cost: 220000, up: 0, unique: true, ms: 6, col: '#ff8fa3', desc: 'Saúde máxima em toda a cidade' },
  eduhub: { n: 'Polo do conhecimento', c: 'monument', w: 3, h: 3, cost: 240000, up: 0, unique: true, ms: 7, col: '#ffd36e', desc: 'Educação para todos, sem limite de vagas' },
};

const BUDGET_KEYS = { power: 'Energia', water: 'Água e esgoto', garbage: 'Lixo', health: 'Saúde e funerária', police: 'Polícia', fire: 'Bombeiros', edu: 'Educação', transport: 'Transporte', parks: 'Parques', roads: 'Manutenção de vias', gov: 'Administração' };

const MILESTONES = [
  { pop: 0, n: 'Assentamento', plots: 0 },
  { pop: 120, n: 'Vilarejo', plots: 0, bonus: 5000 },
  { pop: 400, n: 'Vila', plots: 1, bonus: 10000 },
  { pop: 1000, n: 'Cidade pequena', plots: 2, bonus: 15000 },
  { pop: 2200, n: 'Cidade', plots: 4, bonus: 25000 },
  { pop: 4500, n: 'Cidade grande', plots: 6, bonus: 40000 },
  { pop: 8000, n: 'Metrópole', plots: 9, bonus: 60000 },
  { pop: 14000, n: 'Megalópole', plots: 12, bonus: 100000 },
];
const FEATURES = { districts: 1, loans: 1, policies: 2, contracts: 4, ppp: 4 };

const POLICIES = {
  energySave: { n: 'Economia de energia', d: 'Consumo de energia −15%, felicidade −2' },
  waterSave: { n: 'Economia de água', d: 'Consumo de água −15%, felicidade −2' },
  freeTransit: { n: 'Transporte público gratuito', d: 'Passagem zero: mais gente no ônibus, sem receita de tarifas' },
  heavyBan: { n: 'Proibir tráfego pesado no centro', d: 'Caminhões evitam distritos com a regra; frete +20%' },
  eduBoost: { n: 'Incentivo à educação', d: 'Estudantes avançam 50% mais rápido, custo da educação +20%' },
  smokeDet: { n: 'Detectores de fumaça', d: 'Risco de incêndio −50%, custo $1 por prédio/dia' },
  recycling: { n: 'Reciclagem', d: 'Lixo gerado −25%, custo do lixo +15%' },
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
