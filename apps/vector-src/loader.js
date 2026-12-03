/* Vector module registry.
   A tiny define/require so the app's modules (model/, ecgpaper/, curriculum/,
   game/, storage/, ui/) stay separate inside one HTML file and load the same
   way in the Node tests (tests/run.mjs). No outside code. */
var Vector = (function () {
  'use strict';
  var defs = {};
  var cache = {};
  function define(name, deps, factory) {
    if (defs[name]) throw new Error('Module defined twice: ' + name);
    defs[name] = { deps: deps, factory: factory };
  }
  function require(name) {
    if (Object.prototype.hasOwnProperty.call(cache, name)) return cache[name];
    var d = defs[name];
    if (!d) throw new Error('Unknown module: ' + name);
    var mod = d.factory.apply(null, d.deps.map(require));
    cache[name] = mod;
    return mod;
  }
  return { define: define, require: require, modules: function () { return Object.keys(defs); } };
})();
