/* model/kernels: each wave (P, QRS, T, U, flutter wave) is a short trajectory
   of the dipole, written as a sum of Gaussian kernels per axis, in the spirit
   of the ECGSYN dynamical model (McSharry PE, Clifford GD, Tarassenko L,
   Smith LA. A dynamical model for generating synthetic electrocardiogram
   signals. IEEE Trans Biomed Eng 2003;50:289-94). Unlike ECGSYN, each kernel
   carries a 3D vector, so one change moves all 12 leads consistently.

   A kernel is { t, w, v }: centre and width as fractions of the wave's
   duration, and a vector in mV. The bump is a Gaussian cut at +/-3 sigma and
   lowered by its edge value so it starts and ends at exactly zero: every wave
   has a true onset and offset, which keeps the intervals honest. */
Vector.define('model/kernels', [], function () {
  'use strict';
  const EDGE = Math.exp(-4.5);
  const NORM = 1 / (1 - EDGE);

  function bump(u) {
    if (u <= -3 || u >= 3) return 0;
    return (Math.exp(-0.5 * u * u) - EDGE) * NORM;
  }

  // Buffer of dipole samples: { start (s), fs, n, x, y, z }.
  function buffer(start, end, fs) {
    const n = Math.round((end - start) * fs);
    return { start: start, fs: fs, n: n, x: new Float64Array(n), y: new Float64Array(n), z: new Float64Array(n) };
  }

  function addKernel(buf, mu, sigma, v, gain) {
    if (!(sigma > 0)) return;
    const fs = buf.fs;
    const a = Math.max(0, Math.ceil((mu - 3 * sigma - buf.start) * fs));
    const b = Math.min(buf.n - 1, Math.floor((mu + 3 * sigma - buf.start) * fs));
    const g = gain == null ? 1 : gain;
    for (let i = a; i <= b; i++) {
      const k = bump((buf.start + i / fs - mu) / sigma) * g;
      buf.x[i] += v[0] * k; buf.y[i] += v[1] * k; buf.z[i] += v[2] * k;
    }
  }

  // wave = { dur (s), kernels: [{t, w, v}] }, placed with its onset at `onset` (s).
  function addWave(buf, wave, onset, gain) {
    const d = wave.dur;
    for (let i = 0; i < wave.kernels.length; i++) {
      const k = wave.kernels[i];
      addKernel(buf, onset + k.t * d, k.w * d, k.v, gain);
    }
  }

  // Scalar shape of a wave along a direction, sampled on [0, 1] (n points).
  function scalarShape(kernels, dir, n) {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      let s = 0;
      for (let j = 0; j < kernels.length; j++) {
        const k = kernels[j];
        const a = k.v[0] * dir[0] + k.v[1] * dir[1] + k.v[2] * dir[2];
        s += a * bump((u - k.t) / k.w);
      }
      out[i] = s;
    }
    return out;
  }

  // Area-weighted mean vector of a wave (the "mean QRS vector"): each bump's
  // area is proportional to its width, so the mean is sum(v * w).
  function meanVector(kernels) {
    const m = [0, 0, 0];
    kernels.forEach(function (k) { m[0] += k.v[0] * k.w; m[1] += k.v[1] * k.w; m[2] += k.v[2] * k.w; });
    return m;
  }

  function smoothstep(e0, e1, x) {
    if (x <= e0) return 0;
    if (x >= e1) return 1;
    const t = (x - e0) / (e1 - e0);
    return t * t * (3 - 2 * t);
  }

  return { bump: bump, buffer: buffer, addKernel: addKernel, addWave: addWave, scalarShape: scalarShape, meanVector: meanVector, smoothstep: smoothstep };
});
