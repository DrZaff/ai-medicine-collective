// Builds apps/vector.html: one self-contained page with every module and the
// stylesheet inline (fonts come from the site's own fonts/ folder; no outside
// requests). Run: node apps/vector-src/build.mjs   (--check: fail if out of date)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const SRC = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(SRC, '..', 'vector.html');
const order = JSON.parse(fs.readFileSync(path.join(SRC, 'modules.json'), 'utf8'));
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8').trimEnd();
const scriptSafe = (s) => s.replace(/<\/script/gi, '<\\/script');

// Three.js is a pinned local copy (MIT; licence beside it), loaded only when the
// 3D heart comes into view. Its hash is checked so a changed file is noticed.
const THREE_FILE = 'vector-lib/three-0.170.0.module.min.js';
const THREE_SHA256 = '08fd7545d13d2c7fb65ab691530a802dafefd638596501854f267d0fb13c39e7';
const threeHash = crypto.createHash('sha256').update(fs.readFileSync(path.resolve(SRC, '..', THREE_FILE))).digest('hex');
if (threeHash !== THREE_SHA256) { console.error(`${THREE_FILE} does not match its pinned hash`); process.exit(1); }

const js = [read('loader.js'), `Vector.THREE_URL = './${THREE_FILE}';`].concat(order.map((f) => `// ---- ${f} ----\n${read(f)}`)).join('\n\n');
const css = read('styles.css');
const html = `<!DOCTYPE html>
<html lang="en" data-theme="modern">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vector: 12-lead ECG from one heart vector – AI Medicine Collective</title>
<meta name="description" content="Learn the 12-lead ECG from one model of the heart's electrical vector: change the rate, axis, conduction or potassium and every lead changes together. Measure with calipers and check yourself.">
<meta name="theme-color" content="#0d2a1d">
<link rel="icon" href="../images/logo.svg" type="image/svg+xml">
<meta property="og:site_name" content="AI Medicine Collective">
<meta property="og:type" content="website">
<meta property="og:title" content="Vector: 12-lead ECG from one heart vector">
<meta property="og:description" content="An interactive ECG learning hub: one physiologic model drives all twelve leads, with calipers and graded challenges. Every tracing is synthetic.">
<meta property="og:image" content="https://www.aimedicinecollective.com/images/share-card.png">
<meta name="twitter:card" content="summary_large_image">
<!-- Built by apps/vector-src/build.mjs from the files in apps/vector-src/. Edit those, then rebuild. -->
<script>try{if(localStorage.getItem("amc-theme")==="terminal")document.documentElement.setAttribute("data-theme","terminal")}catch(e){}</script>
<style>
${css}
</style>
</head>
<body>
<div id="app"><noscript><p style="padding:24px">Vector needs JavaScript to draw the ECG.</p></noscript></div>
<script>
${scriptSafe(js)}

Vector.require('ui/app').start(document.getElementById('app'));
</script>
</body>
</html>
`;

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== html) { console.error('apps/vector.html is out of date: run node apps/vector-src/build.mjs'); process.exit(1); }
  console.log('apps/vector.html is up to date');
} else {
  fs.writeFileSync(OUT, html);
  console.log(`wrote ${path.relative(process.cwd(), OUT)} (${(html.length / 1024).toFixed(0)} KB)`);
}
