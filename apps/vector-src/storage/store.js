/* storage/store: a small key-value interface (get / set / export / import as
   a JSON file). Today it keeps everything in this browser's localStorage under
   one key; a Supabase backend can replace `backend` later without touching
   game code. Every access is wrapped: private windows and blocked storage
   simply mean nothing is remembered. The theme lives separately in
   localStorage["amc-theme"], shared with the rest of the site. */
Vector.define('storage/store', [], function () {
  'use strict';
  const KEY = 'vector-v1';
  const VERSION = 1;

  const localBackend = {
    load: function () {
      try { const s = window.localStorage.getItem(KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
    },
    save: function (data) {
      try { window.localStorage.setItem(KEY, JSON.stringify(data)); return true; } catch (e) { return false; }
    }
  };

  function create(backend) {
    backend = backend || localBackend;
    let data = backend.load();
    if (!data || typeof data !== 'object' || data.version !== VERSION) data = { version: VERSION, values: {} };
    return {
      get: function (key, fallback) { return Object.prototype.hasOwnProperty.call(data.values, key) ? data.values[key] : fallback; },
      set: function (key, value) { data.values[key] = value; backend.save(data); },
      exportJSON: function () { return JSON.stringify({ app: 'vector', exported: new Date().toISOString(), data: data }, null, 2); },
      importJSON: function (text) {
        const parsed = JSON.parse(text);
        const d = parsed && parsed.app === 'vector' ? parsed.data : null;
        if (!d || d.version !== VERSION || typeof d.values !== 'object') throw new Error('This file is not a Vector backup.');
        data = d;
        backend.save(data);
      }
    };
  }

  function getTheme() {
    try { return window.localStorage.getItem('amc-theme') === 'terminal' ? 'terminal' : 'modern'; } catch (e) { return 'modern'; }
  }
  function setTheme(t) {
    try { window.localStorage.setItem('amc-theme', t === 'terminal' ? 'terminal' : 'modern'); } catch (e) { /* not remembered */ }
  }

  return { create: create, getTheme: getTheme, setTheme: setTheme };
});
