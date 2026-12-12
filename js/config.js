// ===== Configurações globais =====
export const PIX_KEY = '';
export const PLANILHA_URL = 'https://script.google.com/macros/s/AKfycbycbmKvpRLk1vJzCMoK-qhK01qYxc7aw-2l0WKi6MjPDyuXGgofdX4XVKvmuIiYGRqi/exec'; // URL do Apps Script da planilha automática
export const CHANGELOG_URL = 'https://raw.githubusercontent.com/albertinosesc/nbmaplicativos.github.oi/main/aplicativos/01/musicatrilha/atualizacoes.txt';
export const IS_PRO_KEY = 'clave.isPro';
export const LS = 'clave.v3';
export const MUSIC_DIR = 'musicas/';
export const DIFF_LABEL = ['', 'Iniciante', 'Básico', 'Intermediário', 'Avançado', 'Mestre'];
export const TIPS = [
  'Pratique 10 minutos por dia — constância vence intensidade. 🎯',
  'Cante as notas em voz alta enquanto toca: dó, ré, mi… 🎤',
  'Ouça a música antes de tocar. 👂',
  'Errou? Cada erro mostra exatamente o que revisar. 🔁',
  'Desligue a ajuda quando se sentir confiante. 🎼'
];
export const DEF = {
  xp: 0, gems: 0, streak: 0, lastDay: null,
  today: { day: null, xp: 0 },
  completed: {}, custom: [], seq: 1,
  compras: [],
  diasEstudados: {},
  ranges: {},
  settings: { sound: true, names: true, assist: true, tipSeen: false, metronome: false, metLight: false },
  libView: 'list',
  conta: null,
  alunoSessao: null
};
