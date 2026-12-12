// ===== Músicas: SEEDS, loadRemoteSongs, metaCache, pitch, extractNotes =====
// Depende de: state.js (S, save), ui.js (toast)

import { S, save } from './state.js?v=20261212k';
import { toast } from './ui.js?v=20261212k';
import { MUSIC_DIR } from './config.js?v=20261212k';

export const SEEDS = [];

// Só o pentagrama: remove campos de texto do cabeçalho (T:, C:, Z:, O:, A:, etc.)
// e letras (W:/w:), mantendo o necessário para desenhar/tocar (X, M, L, Q, K, V).
export function abcSoPartitura(abc){
  const manter = new Set(['X','M','L','K','V']); // sem Q: (tempo)
  return String(abc || '').split('\n').filter(linha => {
    const m = linha.match(/^([A-Za-z]):/);
    if(m) return manter.has(m[1]);
    if(/^%%(title|composer|subtitle|text|begintext|tempo)/i.test(linha)) return false;
    return true;
  }).join('\n').replace(/\[Q:[^\]]*\]/g, '');
}
export const metaCache = new Map();

const DIATONIC_SEMITONES = [0,2,4,5,7,9,11];

const ACC_VALUES = { sharp: 1, flat: -1, natural: 0, dblsharp: 2, dblflat: -2, quartersharp: 0.25, quarterflat: -0.25 };
export function accidentalValue(a){
  if(typeof a === 'number') return a;
  return Object.prototype.hasOwnProperty.call(ACC_VALUES, a) ? ACC_VALUES[a] : undefined;
}

export function pitchToMidi(p, keyAcc){
  if(!p) return null;
  // Atenção: no ABCJS, p.pitch é a posição diatônica (C=0, c=7, a=12...),
  // NÃO é MIDI. Tratar pitch>=12 como MIDI quebrava notas de lá agudo para cima.
  if(typeof p.verticalPos === 'number'){
    const vp = p.verticalPos, octv = 4 + Math.floor(vp / 7), diat = ((vp % 7) + 7) % 7;
    let acc = accidentalValue(p.accidental);
    if(acc === undefined && p.name && /#/.test(String(p.name))) acc = 1;
    if(acc === undefined && p.name && /b/.test(String(p.name))) acc = -1;
    if(acc === undefined) acc = keyAcc ? (keyAcc['CDEFGAB'[diat]] || 0) : 0; // armadura (ex.: Lá maior = F#, C#, G#)
    return (octv + 1) * 12 + DIATONIC_SEMITONES[diat] + acc;
  }
  if(p.name){
    const m = /^([A-Ga-g])([#b]?)(-?\d+)?$/.exec(String(p.name).trim());
    if(m){
      const idx = 'CDEFGAB'.indexOf(m[1].toUpperCase());
      const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
      let octv = m[3] != null ? parseInt(m[3], 10) : 4;
      if(m[1] === m[1].toLowerCase() && m[3] == null) octv = 5;
      return (octv + 1) * 12 + DIATONIC_SEMITONES[idx] + acc;
    }
  }
  if(typeof p.pitch === 'number' && p.pitch >= 0 && p.pitch <= 7) return 60 + DIATONIC_SEMITONES[p.pitch];
  return null;
}

// Expande sinais de repetição e casas 1/2 na ordem em que a música é tocada.
// O ABCJS entrega os elementos como escritos: sem isto, :| é ignorado e as
// casas 1 e 2 são tocadas uma depois da outra.
export function expandRepeats(voice){
  const out = [];
  let pc = 0, repeatStart = 0, pass = 1, skipping = false;
  const doneRepeats = new Set();
  let guard = 0;
  while(pc < voice.length && guard++ < 20000 && out.length < 10000){
    const el = voice[pc];
    if(el.el_type === 'bar'){
      const type = el.type || '';
      const ending = el.startEnding != null ? parseInt(el.startEnding, 10) : null;
      if(skipping){
        if(ending != null){
          skipping = false;
          if(ending === pass){ out.push(el); pc++; }
          else { skipping = true; pc++; }
          continue;
        }
        if(el.endEnding){ skipping = false; pass = 1; repeatStart = pc + 1; out.push(el); pc++; continue; }
        pc++; continue;
      }
      if(ending != null && type !== 'bar_right_repeat' && type !== 'bar_dbl_repeat'){
        if(ending !== pass){ skipping = true; pc++; continue; }
        out.push(el); pc++; continue;
      }
      if(type === 'bar_right_repeat' || type === 'bar_dbl_repeat'){
        out.push(el);
        if(!doneRepeats.has(pc)){
          doneRepeats.add(pc); pass = 2; pc = repeatStart; continue;
        }
        pass = 1; repeatStart = pc + 1; pc++; continue;
      }
      if(type === 'bar_left_repeat'){
        out.push(el); repeatStart = pc + 1; pass = 1; pc++; continue;
      }
      out.push(el);
      if(el.endEnding && pass === 2){ pass = 1; repeatStart = pc + 1; }
      pc++; continue;
    }
    if(!skipping) out.push(el);
    pc++;
  }
  return out;
}

export function extractNotes(tune){
  const events = [];
  let beat = 0;
  ((tune && tune.lines) || []).forEach(line => {
    if(!line.staff) return;
    const st = line.staff[0];
    const voice = st && st.voices && st.voices[0];
    if(!voice) return;
    const keyAcc = {};
    const accs = (st.key && st.key.accidentals) || [];
    accs.forEach(a => {
      const nota = String(a.note || '').toUpperCase();
      if(nota) keyAcc[nota] = a.acc === 'sharp' ? 1 : a.acc === 'flat' ? -1 : 0;
    });
    const barAcc = {};
    let tiePending = false;
    const vistos = new Set();
    expandRepeats(voice).forEach(el => {
      const repetida = vistos.has(el); vistos.add(el);
      if(el.el_type === 'bar'){ Object.keys(barAcc).forEach(k => delete barAcc[k]); return; }
      if(el.el_type !== 'note'){ beat += el.duration || 0; return; }
      const dur = el.duration || 0.25;
      if(el.pitches && el.pitches.length){
        const midis = el.pitches.map(p => {
          const diat = ((p.verticalPos % 7) + 7) % 7;
          const letra = 'CDEFGAB'[diat];
          const chave = letra + ':' + p.verticalPos;
          const acc = accidentalValue(p.accidental);
          if(acc !== undefined) barAcc[chave] = acc;
          const efetivo = acc !== undefined ? acc : (chave in barAcc ? barAcc[chave] : (keyAcc[letra] || 0));
          return pitchToMidi(p, { [letra]: efetivo });
        }).filter(v => v != null);
        const midi = midis.length ? Math.max(...midis) : null;
        const elems = ((el.abselem && el.abselem.elemset) || []).flat().filter(e => e && e.classList);
        // Ligadura de prolongamento: no ABCJS quem marca é a nota (pitch):
        // startTie na primeira, endTie na continuação. A continuação não é
        // novo alvo; ligadura de expressão (slur) conta todas as notas.
        const tied = tiePending || el.endTie || el.pitches.some(p => p && (p.endTie || (p.abselem && p.abselem.endTie)));
        const isTarget = midi != null && !tied;
        events.push({ midi, dur, start: beat, elems, target: isTarget, tied: !!tied, repetida });
        tiePending = !!(el.startTie || el.pitches.some(p => p && (p.startTie || (p.abselem && p.abselem.startTie))));
      } else {
        events.push({ midi: null, dur, start: beat, elems: [], target: false });
      }
      beat += dur;
    });
  });
  return { events, total: beat, targets: events.filter(e => e.target) };
}

export function getTempo(tune){
  const t = tune && tune.metaText && tune.metaText.tempo;
  if(t){
    let bpm = (typeof t.bpm === 'number' && t.bpm > 0) ? t.bpm : ((typeof t.qpm === 'number' && t.qpm > 0) ? t.qpm : 0);
    if(bpm > 0){
      let q = (t.duration && t.duration[0]) || 0.25;
      if(q > 1) q = 1 / q;
      return { bpm, q };
    }
  }
  return { bpm: 100, q: 0.25 };
}

export function songMeta(s){
  if(metaCache.has(s.id)) return metaCache.get(s.id);
  const m = { count: 0, min: 0, max: 0, meter: '4/4', bpm: 100, key: 'C' };
  try{
    if(window.ABCJS && ABCJS.parseOnly){
      const t = ABCJS.parseOnly(s.abc)[0];
      const ex = extractNotes(t);
      const ms = ex.targets.map(x => x.midi);
      m.count = ms.length;
      if(ms.length){ m.min = Math.min(...ms); m.max = Math.max(...ms); }
      m.bpm = getTempo(t).bpm;
    } else {
      m.count = (s.abc.split('\n').filter(l => !/^[A-Za-z]:/.test(l)).join('').match(/[A-Ga-g]/g) || []).length;
    }
  }catch(e){}
  const mm = s.abc.match(/^M:\s*(.+)$/m); if(mm) m.meter = mm[1].trim();
  const kk = s.abc.match(/^K:\s*(.+)$/m); if(kk) m.key   = kk[1].trim();
  metaCache.set(s.id, m);
  return m;
}

const slug = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'') || 'item';
const absUrl = path => { try{ return new URL(path, document.baseURI).href; }catch(e){ return path; } };

let remoteLoaded = false;

export async function loadRemoteSongs(){
  if(remoteLoaded) return;
  remoteLoaded = true;
  const CACHE_KEY = 'clave.songsCache.v9';
  const CACHE_TTL_MS = 1000 * 60 * 60 * 12;
  try{
    const raw = localStorage.getItem(CACHE_KEY);
    if(raw){
      const cached = JSON.parse(raw);
      if(cached && Array.isArray(cached.songs) && cached.songs.length && (Date.now() - (cached.savedAt || 0)) < CACHE_TTL_MS){
        SEEDS.length = 0;
        cached.songs.forEach(s => SEEDS.push(s));
        metaCache.clear();
        return;
      }
    }
  }catch(e){}
  try{
    const res = await fetch(absUrl(MUSIC_DIR + 'manifest.json'), { cache: 'no-cache' });
    if(!res.ok) throw new Error('manifest ' + res.status);
    const man = await res.json();
    const list = Array.isArray(man.songs) ? man.songs : (Array.isArray(man) ? man : []);
    // Busca todas em paralelo (antes era uma por vez: 75 idas ao servidor)
    const resultados = await Promise.all(list.map(async (item, idx) => {
      const file = typeof item === 'string' ? item : item.file;
      if(!file) return null;
      const diff = typeof item === 'object' && item.difficulty ? +item.difficulty : 1;
      const id = 'r' + slug(file.replace(/\.abc$/i, ''));
      if(SEEDS.some(s => s.id === id)) return null;
      try{
        const r = await fetch(absUrl(MUSIC_DIR + file));
        if(!r.ok) return null;
        const abc = await r.text();
        if(!abc.trim()) return null;
        const tM = abc.match(/^T:\s*(.+)$/m), cM = abc.match(/^C:\s*(.+)$/m);
        return { idx, item, id, song: {
          id, seed: true, order: 1000 + idx,
          difficulty: Math.min(5, Math.max(1, diff || 1)),
          title: (typeof item === 'object' && item.title) || (tM ? tM[1].trim() : '') || file.replace(/\.abc$/i, ''),
          composer: (typeof item === 'object' && item.composer !== undefined)
            ? String(item.composer || '').trim()
            : (cM ? cM[1].trim() : ''),
          abc,
          linha: (typeof item === 'object' && item.linha) || parseInt(file, 10) || null,
          modalidade: (typeof item === 'object' && item.modalidade) || null,
          dificuldadeAbc: (typeof item === 'object' && item.dificuldadeAbc != null) ? item.dificuldadeAbc : null
        }};
      }catch(e){ return null; }
    }));
    let added = 0;
    resultados.filter(Boolean).sort((a,b) => a.idx - b.idx).forEach(({ item, id, song }) => {
      SEEDS.push(song);
      if(typeof item === 'object' && item.defaultRange && item.defaultRange.from && item.defaultRange.to){
        const dr = item.defaultRange;
        if(!S.ranges) S.ranges = {};
        const atual = S.ranges[id];
        const manifestMudou = !atual || atual.from !== dr.from || atual.to !== dr.to;
        if(manifestMudou && !(atual && atual._custom)){ S.ranges[id] = { from: dr.from, to: dr.to, _fromManifest: true }; }
      }
      added++;
    });
    if(added) save();
    if(added){
      metaCache.clear();
      try{ localStorage.setItem(CACHE_KEY, JSON.stringify({ songs: SEEDS, savedAt: Date.now() })); }catch(e){}
      save();
    }
  }catch(e){ console.warn('Músicas remotas não carregadas:', e); }
}

// Expor no window
window.SEEDS = SEEDS;
window.metaCache = metaCache;
window.pitchToMidi = pitchToMidi;
window.extractNotes = extractNotes;
window.expandRepeats = expandRepeats;
window.getTempo = getTempo;
window.songMeta = songMeta;
window.abcSoPartitura = abcSoPartitura;
window.loadRemoteSongs = loadRemoteSongs;
