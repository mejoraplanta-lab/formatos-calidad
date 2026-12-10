/**
 * Puente entre las páginas de captura y el servidor.
 * Las páginas se escribieron para Apps Script (google.script.run); aquí se reemplaza
 * google.script.run por llamadas a la API con la clave de la planta, para que el mismo
 * código funcione en la app instalable (GitHub Pages) que abre sin internet.
 */
(function () {
  const CFG = window.APP_CONFIG || {};
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };

  window.FC = {
    ajustes() { return { clave: ls.get('fc_clave') || '', tableta: ls.get('fc_tableta') || '' }; },
    guardarAjustes(clave, tableta) { ls.set('fc_clave', String(clave || '').trim()); ls.set('fc_tableta', String(tableta || '').trim()); },
    apiConfigurada() { return !!CFG.apiUrl && CFG.apiUrl.indexOf('PEGA_AQUI') !== 0; },
    configurado() { return this.apiConfigurada() && !!this.ajustes().clave; },
    api: llamarApi
  };

  // Funciones de solo lectura cuyo último resultado se guarda para usarse sin internet (catálogos)
  const EN_CACHE = /(_inicio|_configuracion)$/;

  async function llamarApi(fn, args) {
    const a = FC.ajustes();
    let resp;
    try {
      resp = await fetch(CFG.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },   // evita la verificación previa (CORS)
        body: JSON.stringify({ clave: a.clave, fn, args: args || [], capturista: a.tableta }),
        redirect: 'follow'
      });
    } catch (e) {
      throw new Error('Failed to fetch: sin conexión con el servidor');
    }
    if (resp.status >= 500 || resp.status === 0) throw new Error('Failed to fetch: el servidor no respondió (HTTP ' + resp.status + ')');
    let j;
    try { j = await resp.json(); }
    catch (e) { throw new Error('El servidor no respondió como API. Revisa que la implementación de la API sea "Cualquier usuario".'); }
    if (!j || !j.ok) throw new Error((j && j.error) || 'Error del servidor');
    if (EN_CACHE.test(fn)) ls.set('fc_cache:' + fn + ':' + JSON.stringify(args || []), JSON.stringify(j.r));
    return j.r;
  }

  async function llamarConCache(fn, args) {
    try {
      return await llamarApi(fn, args);
    } catch (e) {
      if (EN_CACHE.test(fn) && /failed to fetch/i.test(e.message)) {
        const c = ls.get('fc_cache:' + fn + ':' + JSON.stringify(args || []));
        if (c !== null) return JSON.parse(c);
      }
      throw e;
    }
  }

  // Reemplazo de google.script.run: withSuccessHandler / withFailureHandler / cualquier función
  function nuevoRun() {
    let ok = null, fail = null;
    const p = new Proxy({}, {
      get(t, k) {
        if (k === 'withSuccessHandler') return f => { ok = f; return p; };
        if (k === 'withFailureHandler') return f => { fail = f; return p; };
        if (k === 'withUserObject') return () => p;
        return (...args) => {
          llamarConCache(String(k), args).then(r => { if (ok) ok(r); }, e => { if (fail) fail(e); });
        };
      }
    });
    return p;
  }
  window.google = { script: { get run() { return nuevoRun(); } } };

  // Sin configurar → a la pantalla de configuración
  const enInicio = /\/(index\.html)?$/.test(location.pathname);
  if (!FC.configurado() && !enInicio) location.replace('./index.html?config=1');

  // Que el navegador no borre lo guardado en la tableta, y la app funcione sin internet
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
})();
