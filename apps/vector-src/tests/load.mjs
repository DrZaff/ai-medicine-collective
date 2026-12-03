// Loads the Vector modules into one Node vm context, in build order.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
export const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ORDER = JSON.parse(fs.readFileSync(path.join(SRC, 'modules.json'), 'utf8'));
export function load(only) {
  const ctx = vm.createContext({ console, Math, Float32Array, Float64Array, Uint8Array, Array, Object, JSON });
  const files = ['loader.js'].concat(ORDER.filter((f) => !only || only(f)));
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
  return ctx.Vector;
}
