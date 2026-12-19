/* Sincronización con Google Drive (sin servidor).
   - Inicio de sesión: Google Identity Services (token de acceso en memoria).
   - Permiso: solo drive.file (la app ve únicamente los archivos que ella misma crea).
   - Guarda una carpeta visible "FitnesApp" con un archivo "fitnesapp-datos.json" en el Drive de cada persona. */
(function (root) {
  'use strict';
  const FA = (root.FA = root.FA || {});

  FA.CONFIG = {
    googleClientId: '873075600135-9m7t8qbghd2ugmm8g6ikbtem4hkc34bj.apps.googleusercontent.com',
    scopes: 'https://www.googleapis.com/auth/drive.file openid email',
    folderName: 'FitnesApp',
    fileName: 'fitnesapp-datos.json',
  };

  const META_KEY = 'fitnesapp.sync';
  const API = 'https://www.googleapis.com/drive/v3/files';
  const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

  /** Decisión pura (testeable): qué hacer según quién cambió desde la última sincronización. */
  function decide(localAt, remoteAt, lastSynced) {
    if (remoteAt == null) return 'push'; // aún no hay archivo en Drive
    if (localAt === remoteAt) return 'none';
    const localChanged = localAt > lastSynced;
    const remoteChanged = remoteAt > lastSynced;
    if (remoteChanged && !localChanged) return 'pull';
    if (localChanged && !remoteChanged) return 'push';
    if (localChanged && remoteChanged) return 'conflict';
    return 'none';
  }

  const Sync = (FA.Sync = {
    decide,
    status: 'off', // off | idle | syncing | ok | error | needsLogin | conflict
    message: '',
    meta: { connected: false, email: '', folderId: '', fileId: '', lastSynced: 0, lastAt: 0 },
    token: null, // { value, exp }
    host: null,
    timer: null,
    tokenClient: null,
  });

  /* ---------- Estado persistente ---------- */
  function loadMeta() {
    try { Object.assign(Sync.meta, JSON.parse(root.localStorage.getItem(META_KEY) || '{}')); } catch (e) { /* noop */ }
  }
  function saveMeta() {
    try { root.localStorage.setItem(META_KEY, JSON.stringify(Sync.meta)); } catch (e) { /* noop */ }
  }
  function setStatus(status, message) {
    Sync.status = status;
    Sync.message = message || '';
    if (Sync.host && Sync.host.onChange) Sync.host.onChange();
  }

  /* ---------- Token de Google ---------- */
  const gisReady = () => !!(root.google && root.google.accounts && root.google.accounts.oauth2);

  function getToken(interactive) {
    if (Sync.token && Sync.token.exp > Date.now() + 30000) return Promise.resolve(Sync.token.value);
    return new Promise((resolve, reject) => {
      if (!gisReady()) return reject(new Error('No se pudo cargar Google. Revisa tu conexión.'));
      if (!Sync.tokenClient) {
        Sync.tokenClient = root.google.accounts.oauth2.initTokenClient({
          client_id: FA.CONFIG.googleClientId,
          scope: FA.CONFIG.scopes,
          callback: () => {},
        });
      }
      Sync.tokenClient.callback = (resp) => {
        if (resp.error) return reject(new Error(resp.error_description || resp.error));
        Sync.token = { value: resp.access_token, exp: Date.now() + (Number(resp.expires_in) || 3600) * 1000 };
        resolve(Sync.token.value);
      };
      Sync.tokenClient.error_callback = (err) => reject(new Error((err && err.type) || 'popup_closed'));
      Sync.tokenClient.requestAccessToken({ prompt: interactive ? 'consent select_account' : '' });
    });
  }

  async function api(url, opts, retry) {
    const token = await getToken(false);
    const res = await fetch(url, { ...opts, headers: { ...(opts && opts.headers), Authorization: 'Bearer ' + token } });
    if (res.status === 401 && !retry) { Sync.token = null; return api(url, opts, true); }
    return res;
  }

  /* ---------- Drive ---------- */
  async function findOne(q) {
    const r = await api(API + '?spaces=drive&fields=files(id,name)&q=' + encodeURIComponent(q));
    if (!r.ok) throw new Error('Drive respondió ' + r.status);
    const j = await r.json();
    return j.files && j.files[0] ? j.files[0].id : '';
  }

  async function ensureFolder() {
    if (Sync.meta.folderId) return Sync.meta.folderId;
    let id = await findOne(`name='${FA.CONFIG.folderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    if (!id) {
      const r = await api(API + '?fields=id', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: FA.CONFIG.folderName, mimeType: 'application/vnd.google-apps.folder' }),
      });
      if (!r.ok) throw new Error('No se pudo crear la carpeta (' + r.status + ')');
      id = (await r.json()).id;
    }
    Sync.meta.folderId = id; saveMeta();
    return id;
  }

  async function ensureFile(folderId) {
    if (Sync.meta.fileId) return Sync.meta.fileId;
    const id = await findOne(`name='${FA.CONFIG.fileName}' and '${folderId}' in parents and trashed=false`);
    if (id) { Sync.meta.fileId = id; saveMeta(); }
    return id;
  }

  async function download(fileId) {
    const r = await api(API + '/' + fileId + '?alt=media');
    if (r.status === 404) return { missing: true };
    if (!r.ok) throw new Error('No se pudo leer Drive (' + r.status + ')');
    const j = await r.json();
    if (!j || j.app !== 'fitnesapp' || !j.data) throw new Error('El archivo de Drive no tiene el formato esperado');
    return j;
  }

  async function upload(folderId, fileId, payload) {
    const body = JSON.stringify(payload);
    if (fileId) {
      const r = await api(UPLOAD + '/' + fileId + '?uploadType=media&fields=id', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body,
      });
      if (r.status === 404) return { missing: true };
      if (!r.ok) throw new Error('No se pudo guardar en Drive (' + r.status + ')');
      return { id: fileId };
    }
    const b = 'fa' + Date.now().toString(36);
    const meta = JSON.stringify({ name: FA.CONFIG.fileName, parents: [folderId], mimeType: 'application/json' });
    const multi = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${b}--`;
    const r = await api(UPLOAD + '?uploadType=multipart&fields=id', {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: multi,
    });
    if (!r.ok) throw new Error('No se pudo crear el archivo en Drive (' + r.status + ')');
    return { id: (await r.json()).id };
  }

  /* ---------- Sincronizar ---------- */
  let running = false;
  async function syncNow(opts) {
    const interactive = !opts || opts.interactive !== false;
    if (running || !Sync.meta.connected) return;
    running = true;
    setStatus('syncing', 'Sincronizando…');
    try {
      const S = Sync.host.get();
      const folderId = await ensureFolder();
      let fileId = await ensureFile(folderId);
      let remote = null;
      if (fileId) {
        remote = await download(fileId);
        if (remote.missing) { Sync.meta.fileId = ''; fileId = ''; remote = null; }
      }
      const localAt = S.updatedAt || 0;
      let action = decide(localAt, remote ? remote.updatedAt || 0 : null, Sync.meta.lastSynced || 0);
      if (action === 'conflict') {
        if (!interactive) { setStatus('conflict', 'Hay cambios aquí y en Drive. Toca "Sincronizar ahora" para elegir.'); return; }
        action = root.confirm(
          'Hay cambios en este dispositivo y también en tu Drive.\n\nAceptar = usar los datos de Drive (se pierden los cambios de este dispositivo).\nCancelar = usar los de este dispositivo (se reemplaza lo de Drive).'
        ) ? 'pull' : 'push';
      }
      if (action === 'pull') {
        Sync.host.apply(remote.data, remote.updatedAt || 0);
        Sync.meta.lastSynced = remote.updatedAt || 0;
      } else if (action === 'push') {
        const at = localAt || Date.now();
        const res = await upload(folderId, fileId, { app: 'fitnesapp', v: 1, updatedAt: at, data: Sync.host.get() });
        if (res.missing) { Sync.meta.fileId = ''; saveMeta(); throw new Error('Se borró el archivo en Drive; vuelve a sincronizar.'); }
        Sync.meta.fileId = res.id;
        Sync.meta.lastSynced = at;
      } else {
        Sync.meta.lastSynced = localAt;
      }
      Sync.meta.lastAt = Date.now();
      saveMeta();
      setStatus('ok', '');
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (/popup|access_denied|interaction|immediate|login|consent/i.test(msg)) setStatus('needsLogin', 'Toca "Reconectar" para volver a entrar con Google.');
      else setStatus('error', msg);
    } finally {
      running = false;
    }
  }

  /* ---------- API pública ---------- */
  Object.assign(Sync, {
    init(host) {
      Sync.host = host;
      loadMeta();
      if (Sync.meta.connected) {
        setStatus('needsLogin', 'Toca "Reconectar" para sincronizar.');
        // Intento silencioso al abrir (puede no funcionar en Safari; entonces queda "Reconectar").
        const tryOpen = () => getToken(false).then(() => syncNow({ interactive: false })).catch(() => {});
        if (gisReady()) tryOpen(); else root.addEventListener('load', () => setTimeout(tryOpen, 800));
      }
    },
    async signIn() {
      try {
        setStatus('syncing', 'Abriendo Google…');
        await getToken(true);
        const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + Sync.token.value } });
        const u = r.ok ? await r.json() : {};
        Sync.meta.connected = true;
        Sync.meta.email = u.email || '';
        saveMeta();
        await syncNow({ interactive: true });
      } catch (e) {
        setStatus(Sync.meta.connected ? 'needsLogin' : 'off', 'No se pudo iniciar sesión: ' + ((e && e.message) || e));
      }
    },
    syncNow(o) { return syncNow(o); },
    /** Llamar tras cada cambio hecho por el usuario: sincroniza en unos segundos. */
    changed() {
      if (!Sync.meta.connected) return;
      clearTimeout(Sync.timer);
      Sync.timer = setTimeout(() => {
        if (Sync.token && Sync.token.exp > Date.now()) syncNow({ interactive: false });
        else getToken(false).then(() => syncNow({ interactive: false })).catch(() => setStatus('needsLogin', 'Toca "Reconectar" para sincronizar.'));
      }, 4000);
    },
    signOut() {
      if (Sync.token && gisReady()) { try { root.google.accounts.oauth2.revoke(Sync.token.value, () => {}); } catch (e) { /* noop */ } }
      Sync.token = null;
      Sync.meta = { connected: false, email: '', folderId: '', fileId: '', lastSynced: 0, lastAt: 0 };
      saveMeta();
      setStatus('off', '');
    },
    /** Tarjeta HTML para Ajustes. */
    card() {
      const m = Sync.meta, esc = FA.esc || ((s) => s);
      const when = m.lastAt ? new Date(m.lastAt).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
      let body;
      if (!m.connected) {
        body = `<p class="muted">Inicia sesión con tu cuenta de Google y tus datos se guardan solos en una carpeta <b>FitnesApp</b> de tu Drive. Así los tienes en cualquier dispositivo.</p>
          ${Sync.message ? `<p class="warn-text">${esc(Sync.message)}</p>` : ''}
          <button class="btn primary" data-action="sync-login">Iniciar sesión con Google</button>
          <p class="foot">Solo se pide permiso para los archivos que crea esta app. No puede ver el resto de tu Drive. <a class="link" href="privacy.html">Privacidad</a></p>`;
      } else {
        const st = { syncing: 'Sincronizando…', ok: 'Sincronizado' + (when ? ' · ' + when : ''), error: 'Error', needsLogin: 'Sesión por reconectar', conflict: 'Conflicto por resolver', idle: '' }[Sync.status] || (when ? 'Última sincronización: ' + when : '');
        const cls = Sync.status === 'ok' ? 'up' : Sync.status === 'error' || Sync.status === 'conflict' ? 'down' : 'flat';
        body = `<p>Conectado como <b>${esc(m.email || 'tu cuenta')}</b></p>
          <p><span class="chip ${cls}">${esc(st)}</span></p>
          ${Sync.message ? `<p class="${Sync.status === 'error' ? 'warn-text' : 'muted'}">${esc(Sync.message)}</p>` : ''}
          <div class="row"><button class="btn primary" data-action="${Sync.status === 'needsLogin' ? 'sync-login' : 'sync-now'}">${Sync.status === 'needsLogin' ? 'Reconectar' : 'Sincronizar ahora'}</button>
          <button class="btn" data-action="sync-logout">Cerrar sesión</button></div>
          <p class="foot">Los cambios se envían solos unos segundos después de guardarlos. Tu archivo está en Drive → carpeta FitnesApp.</p>`;
      }
      return `<section class="card"><div class="card-head"><h2>Sincronizar con Google Drive</h2></div>${body}</section>`;
    },
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = FA;
})(typeof window !== 'undefined' ? window : globalThis);
