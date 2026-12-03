/* model/tangent: the tangent method for the end of the T wave: the point
   where the tangent to the steepest part of the T wave's downslope crosses
   the baseline (Lepeschkin E, Surawicz B. The measurement of the Q-T
   interval of the electrocardiogram. Circulation 1952;6:378-88; the method
   the AHA 2009 recommendations, Part IV, describe as the usual manual one).
   Used by the measurement code (on the strip) and by the model (to place a
   T wave so the measured QT equals the QT asked for). */
Vector.define('model/tangent', [], function () {
  'use strict';
  // y: non-negative curve (e.g. RMS across leads), baseline 0, sampled every dt.
  // from/to: index range to search. Returns { peak, steep, end } as fractional indices, or null.
  // peakAt (optional): use this index as the T peak instead of the window's maximum.
  function tangentEnd(y, from, to, dt, peakAt) {
    from = Math.max(1, from | 0);
    to = Math.min(y.length - 2, to | 0);
    if (to - from < 4) return null;
    let peak = from;
    if (peakAt != null) peak = peakAt;
    else for (let i = from; i <= to; i++) if (y[i] > y[peak]) peak = i;
    if (y[peak] <= 0) return null;
    // Follow the downslope until it stops falling (a U wave or the next P may follow).
    let stop = peak;
    while (stop < to && y[stop + 1] <= y[stop] + 1e-9) stop++;
    let steep = -1, slope = 0;
    for (let i = peak + 1; i < stop; i++) {
      const s = (y[i + 1] - y[i - 1]) / (2 * dt);
      if (s < slope) { slope = s; steep = i; }
    }
    if (steep < 0 || slope >= 0) return { peak: peak, steep: stop, end: stop };
    const endIdx = steep + (-y[steep] / slope) / dt;
    return { peak: peak, steep: steep, end: endIdx };
  }
  return { tangentEnd: tangentEnd };
});
