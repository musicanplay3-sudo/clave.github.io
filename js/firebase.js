// ===== Firestore wrapper =====
// Depende de: nenhum

export const DB = { turmas: [], alunos: {}, contasGlobais: {}, compras: [], uso: { dispositivos: {} }, loaded: false };

export const FB = {
  _ready: null,
  async init(){
    if(this._ready) return this._ready;
    this._ready = (async () => {
      const svc = window.FirebaseService;
      if(!svc) throw new Error('FirebaseService não carregou');
      const { auth, signInAnonymously, onAuthStateChanged } = svc;
      await new Promise(resolve => {
        if(auth.currentUser){ resolve(); return; }
        const unsub = onAuthStateChanged(auth, user => { if(user){ unsub(); resolve(); } });
        signInAnonymously(auth).catch(() => {});
      });
    })();
    return this._ready;
  },
  async read(){
    await this.init();
    const { db, doc, getDoc } = window.FirebaseService;
    const snap = await getDoc(doc(db, 'clave', 'dados'));
    return snap.exists() ? snap.data() : null;
  },
  async write(obj){
  await this.init();
  const { db, doc, setDoc } = window.FirebaseService;
  await setDoc(doc(db, 'clave', 'dados'), obj, { merge: true });
}
};

export async function dbLoad(){
  try{
    const data = await FB.read();
    DB.turmas        = (data && data.turmas)        || [];
    DB.alunos        = (data && data.alunos)        || {};
    DB.contasGlobais = (data && data.contasGlobais && !Array.isArray(data.contasGlobais)) ? data.contasGlobais : {};
    DB.compras       = (data && data.compras)       || [];
    DB.loaded = true;
  }catch(e){
    DB.loaded = true;
    console.warn('dbLoad:', e);
  }
}

export async function dbSave(msg){
  const payload = {
    turmas: DB.turmas,
    alunos: DB.alunos,
    contasGlobais: DB.contasGlobais,
    compras: DB.compras
  };
  await FB.write(payload);
  if(msg) console.log('dbSave:', msg);
}

let dbSaveTimer = 0;
export function scheduleDbSave(msg){
  clearTimeout(dbSaveTimer);
  dbSaveTimer = setTimeout(async () => {
    try{ await dbSave(msg); }
    catch(e){ console.warn('dbSave:', e.message); }
  }, 1500);
}

window.DB = DB;
window.FB = FB;
window.dbLoad = dbLoad;
window.dbSave = dbSave;
window.scheduleDbSave = scheduleDbSave;

// ===== Uso do aplicativo (anônimo, por aparelho) =====
export function idAparelho(){
  let id = localStorage.getItem('clave.aparelho');
  if(!id){ id = 'd' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem('clave.aparelho', id); }
  return id;
}
async function escreverUso(parcial){
  await FB.init();
  const { db, doc, setDoc } = window.FirebaseService;
  await setDoc(doc(db, 'clave', 'uso'), parcial, { merge: true });
}
export async function registrarUso(concluiu){
  try{
    const id = idAparelho(), agora = Date.now();
    const atual = (DB.uso.dispositivos && DB.uso.dispositivos[id]) || {};
    const novo = {
      primeiro: atual.primeiro || agora,
      ultimo: agora,
      visitas: (atual.visitas || 0) + (concluiu ? 0 : 1),
      concluidas: (atual.concluidas || 0) + (concluiu ? 1 : 0)
    };
    DB.uso.dispositivos[id] = novo;
    await escreverUso({ dispositivos: { [id]: novo } });
  }catch(e){ console.warn('uso:', e); }
}
export async function carregarUso(){
  try{
    await FB.init();
    const { db, doc, getDoc } = window.FirebaseService;
    const snap = await getDoc(doc(db, 'clave', 'uso'));
    if(snap.exists()) DB.uso = { dispositivos: (snap.data().dispositivos || {}) };
  }catch(e){ console.warn('uso:', e); }
  return DB.uso;
}
window.registrarUso = registrarUso;
export function enviarPlanilha(dados){
  import('./config.js?v=20261212j').then(m => {
    if(!m.PLANILHA_URL) return;
    fetch(m.PLANILHA_URL, { method:'POST', mode:'no-cors', headers:{'Content-Type':'text/plain'}, body: JSON.stringify(dados) }).catch(()=>{});
  }).catch(()=>{});
}
window.enviarPlanilha = enviarPlanilha;
window.carregarUso = carregarUso;
