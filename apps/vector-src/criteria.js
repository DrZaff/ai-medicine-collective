/* criteria: every diagnostic criterion and number Vector uses, with its source.
   The UI shows the source on every lesson; the tests check every preset
   against the criteria it names, using the app's own measurements.

   A criterion: { id, title, rule (plain words), source (key into SOURCES),
   check(m, ctx) -> { pass, value } }, where m is model/measure's output and
   ctx = { sex: 'M' | 'F' }.
   Thresholds marked CLINICIAN REVIEW are teaching thresholds without a single
   guideline number, or where guidelines differ; a physician should confirm
   them. Every source was cited from the authors' knowledge on 2026-12-03 and
   should be checked against the paper before release. CLINICIAN REVIEW */
Vector.define('criteria', [], function () {
  'use strict';

  const SOURCES = {
    mason2007: 'Mason JW, Hancock EW, Gettes LS. Recommendations for the standardization and interpretation of the electrocardiogram, Part II: electrocardiography diagnostic statement list. Circulation 2007;115:1325-32.',
    kligfield2007: 'Kligfield P, Gettes LS, Bailey JJ, et al. Recommendations for the standardization and interpretation of the electrocardiogram, Part I: the electrocardiogram and its technology. Circulation 2007;115:1306-24.',
    surawicz2009: 'Surawicz B, Childers R, Deal BJ, Gettes LS. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram, Part III: intraventricular conduction disturbances. Circulation 2009;119:e235-40.',
    rautaharju2009: 'Rautaharju PM, Surawicz B, Gettes LS. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram, Part IV: the ST segment, T and U waves, and the QT interval. Circulation 2009;119:e241-50.',
    hancock2009: 'Hancock EW, Deal BJ, Mirvis DM, et al. AHA/ACCF/HRS recommendations for the standardization and interpretation of the electrocardiogram, Part V: electrocardiogram changes associated with cardiac chamber hypertrophy. Circulation 2009;119:e251-61.',
    kusumoto2018: 'Kusumoto FM, Schoenfeld MH, Barrett C, et al. 2018 ACC/AHA/HRS guideline on the evaluation and management of patients with bradycardia and cardiac conduction delay. Circulation 2019;140:e382-e482.',
    page2015: 'Page RL, Joglar JA, Caldwell MA, et al. 2015 ACC/AHA/HRS guideline for the management of adult patients with supraventricular tachycardia. Circulation 2016;133:e506-74.',
    joglar2023: 'Joglar JA, Chung MK, Armbruster AL, et al. 2023 ACC/AHA/ACCP/HRS guideline for the diagnosis and management of atrial fibrillation. Circulation 2024;149:e1-e156.',
    alkhatib2017: 'Al-Khatib SM, Stevenson WG, Ackerman MJ, et al. 2017 AHA/ACC/HRS guideline for management of patients with ventricular arrhythmias and the prevention of sudden cardiac death. Circulation 2018;138:e272-e391.',
    vereckei2008: 'Vereckei A, Duray G, Szenasi G, Altemose GT, Miller JM. New algorithm using only lead aVR for differential diagnosis of wide QRS complex tachycardia. Heart Rhythm 2008;5:89-98.',
    thygesen2018: 'Thygesen K, Alpert JS, Jaffe AS, et al. Fourth universal definition of myocardial infarction (2018). Circulation 2018;138:e618-e651.',
    sokolow1949: 'Sokolow M, Lyon TP. The ventricular complex in left ventricular hypertrophy as obtained by unipolar precordial and limb leads. Am Heart J 1949;37:161-86.',
    casale1985: 'Casale PN, Devereux RB, Kligfield P, et al. Electrocardiographic detection of left ventricular hypertrophy: development and prospective validation of improved criteria. J Am Coll Cardiol 1985;6:572-80.',
    strauss2011: 'Strauss DG, Selvester RH, Wagner GS. Defining left bundle branch block in the era of cardiac resynchronization therapy. Am J Cardiol 2011;107:927-34.',
    drew2010: 'Drew BJ, Ackerman MJ, Funk M, et al. Prevention of torsade de pointes in hospital settings: a scientific statement from the AHA and ACCF. Circulation 2010;121:1047-60.',
    diercks2004: 'Diercks DB, Shumaik GM, Harrigan RA, Brady WJ, Chan TC. Electrocardiographic manifestations: electrolyte abnormalities. J Emerg Med 2004;27:153-60.',
    batchvarov2007: 'Batchvarov VN, Malik M, Camm AJ. Incorrect electrode cable connection during electrocardiographic recording. Europace 2007;9:1081-90.',
    bazett1920: 'Bazett HC. An analysis of the time-relations of electrocardiograms. Heart 1920;7:353-70.',
    fridericia1920: 'Fridericia LS. Die Systolendauer im Elektrokardiogramm bei normalen Menschen und bei Herzkranken. Acta Med Scand 1920;53:469-86.',
    panchal2020: 'Panchal AR, Bartos JA, Cabanas JG, et al. Part 3: adult basic and advanced life support. 2020 American Heart Association guidelines for cardiopulmonary resuscitation and emergency cardiovascular care. Circulation 2020;142(suppl 2):S366-S468.',
    topjian2020: 'Topjian AA, Raymond TT, Atkins D, et al. Part 4: pediatric basic and advanced life support. 2020 American Heart Association guidelines for cardiopulmonary resuscitation and emergency cardiovascular care. Circulation 2020;142(suppl 2):S469-S523.',
    drezner2017: 'Drezner JA, Sharma S, Baggish A, et al. International criteria for electrocardiographic interpretation in athletes: consensus statement. Br J Sports Med 2017;51:704-31.',
    macfarlane2015: 'Macfarlane PW, Antzelevitch C, Haissaguerre M, et al. The early repolarization pattern: a consensus paper. J Am Coll Cardiol 2015;66:470-7.',
    brugada1991: 'Brugada P, Brugada J, Mont L, Smeets J, Andries EW. A new approach to the differential diagnosis of a regular tachycardia with a wide QRS complex. Circulation 1991;83:1649-59.',
    rijnbeek2001: 'Rijnbeek PR, Witsenburg M, Schrama E, Hess J, Kors JA. New normal limits for the paediatric electrocardiogram. Eur Heart J 2001;22:702-11.',
    sgarbossa1996: 'Sgarbossa EB, Pinski SL, Barbagelata A, et al. Electrocardiographic diagnosis of evolving acute myocardial infarction in the presence of left bundle-branch block. N Engl J Med 1996;334:481-7.',
    smith2012: 'Smith SW, Dodd KW, Henry TD, Dvorak DM, Pearce LA. Diagnosis of ST-elevation myocardial infarction in the presence of left bundle branch block with the ST-elevation to S-wave ratio in a modified Sgarbossa rule. Ann Emerg Med 2012;60:766-76.',
    dewinter2008: 'de Winter RJ, Verouden NJ, Wellens HJ, Wilde AA. A new ECG sign of proximal LAD occlusion. N Engl J Med 2008;359:2071-3.',
    dezwaan1982: 'de Zwaan C, Bar FW, Wellens HJ. Characteristic electrocardiographic pattern indicating a critical stenosis high in left anterior descending coronary artery in patients admitted because of impending myocardial infarction. Am Heart J 1982;103:730-6.',
    kosuge2010: 'Kosuge M, Ebina T, Hibi K, et al. Simple and accurate electrocardiographic criteria to differentiate takotsubo cardiomyopathy from anterior acute myocardial infarction. J Am Coll Cardiol 2010;55:2514-6.',
    adler2015: 'Adler Y, Charron P, Imazio M, et al. 2015 ESC guidelines for the diagnosis and management of pericardial diseases. Eur Heart J 2015;36:2921-64.',
    smith2005: 'Smith SW. T/QRS ratio best distinguishes ventricular aneurysm from anterior myocardial infarction. Am J Emerg Med 2005;23:279-87.',
    rao2025: 'Rao SV, O\'Donoghue ML, Ruel M, et al. 2025 ACC/AHA/ACEP/NAEMSP/SCAI guideline for the management of patients with acute coronary syndromes. Circulation 2025;151:e771-e862.',
    boehnert1985: 'Boehnert MT, Lovejoy FH Jr. Value of the QRS duration versus the serum drug level in predicting seizures and ventricular arrhythmias after an acute overdose of tricyclic antidepressants. N Engl J Med 1985;313:474-9.',
    liebelt1995: 'Liebelt EL, Francis PD, Woolf AD. ECG lead aVR versus QRS interval in predicting seizures and arrhythmias in acute tricyclic antidepressant toxicity. Ann Emerg Med 1995;26:195-201.',
    ma2001: 'Ma G, Brady WJ, Pollack M, Chan TC. Electrocardiographic manifestations: digitalis toxicity. J Emerg Med 2001;20:145-52.',
    mattu2002: 'Mattu A, Brady WJ, Perron AD. Electrocardiographic manifestations of hypothermia. Am J Emerg Med 2002;20:314-26.',
    priori2013: 'Priori SG, Wilde AA, Horie M, et al. HRS/EHRA/APHRS expert consensus statement on the diagnosis and management of patients with inherited primary arrhythmia syndromes. Heart Rhythm 2013;10:1932-63.',
    marcus2010: 'Marcus FI, McKenna WJ, Sherrill D, et al. Diagnosis of arrhythmogenic right ventricular cardiomyopathy/dysplasia: proposed modification of the Task Force Criteria. Circulation 2010;121:1533-41.',
    ommen2024: 'Ommen SR, Ho CY, Asif IM, et al. 2024 AHA/ACC/AMSSM/HRS/PACES/SCMR guideline for the management of hypertrophic cardiomyopathy. Circulation 2024;149:e1156-e1204.',
    konstantinides2019: 'Konstantinides SV, Meyer G, Becattini C, et al. 2019 ESC guidelines for the diagnosis and management of acute pulmonary embolism. Eur Heart J 2020;41:543-603.',
    rodger2000: 'Rodger M, Makropoulos D, Turek M, et al. Diagnostic value of the electrocardiogram in suspected pulmonary embolism. Am J Cardiol 2000;86:807-9.',
    lindner2020: 'Lindner G, Burdmann EA, Clase CM, et al. Acute hyperkalemia in the emergency department: a summary from a Kidney Disease: Improving Global Outcomes conference. Eur J Emerg Med 2020;27:329-37. CLINICIAN REVIEW: confirm citation.',
    lavonas2023: 'Lavonas EJ, Akpunonu PD, Arens AM, et al. 2023 American Heart Association focused update on the management of patients with cardiac arrest or life-threatening toxicity due to poisoning. Circulation 2023;148:e149-e184. CLINICIAN REVIEW: confirm citation.',
    zeppenfeld2022: 'Zeppenfeld K, Tfelt-Hansen J, de Riva M, et al. 2022 ESC guidelines for the management of patients with ventricular arrhythmias and the prevention of sudden cardiac death. Eur Heart J 2022;43:3997-4126.',
    sandau2017: 'Sandau KE, Funk M, Auerbach A, et al. Update to practice standards for electrocardiographic monitoring in hospital settings: a scientific statement from the American Heart Association. Circulation 2017;136:e273-e344.',
    vector: 'Vector teaching threshold: no single guideline number exists for this feature. CLINICIAN REVIEW'
  };

  const L = function (m, name) { return (m.leads && m.leads[name]) || {}; };
  // Depth of the negative deflection: the S, or the whole QS when there is no R.
  const sDepth = function (l) { return l.s > 0 ? l.s : (l.r ? 0 : (l.q ? l.q.amp : 0)); };
  const res = function (pass, value) { return { pass: !!pass, value: value }; };
  const fmt = function (x, d) { return x == null ? 'n/a' : (Math.round(x * Math.pow(10, d || 0)) / Math.pow(10, d || 0)).toString(); };
  const startsR = function (p) { return /^[rR]/.test(p || ''); };
  const G12 = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
  const CONTIG = [['II', 'aVF'], ['aVF', 'III'], ['I', 'aVL'], ['V4', 'V5'], ['V5', 'V6']];
  const ER_LEADS = ['I', 'II', 'III', 'aVF', 'aVL', 'V4', 'V5', 'V6'];
  // Sinus (non-premature) R-R intervals, the yardstick for premature beats and pauses.
  const sinusRR = function (m) {
    return m.beatInfo.filter(function (b, i) {
      const prev = m.beatInfo[i - 1];
      return b.pre != null && !b.premature && b.qrs < 120 && b.hasP && prev && !prev.premature && prev.qrs < 120;
    }).map(function (b) { return b.pre; });
  };
  const medianOf = function (a) { const s = a.slice().sort(function (x, y) { return x - y; }); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };
  const pvcs = function (m) { return m.beatInfo.filter(function (b) { return b.premature && b.qrs >= 120 && !b.hasP; }); };
  const pacs = function (m) { return m.beatInfo.filter(function (b) { return b.premature && b.qrs < 120; }); };

  const LIST = [
    // ---------- rate and rhythm ----------
    { id: 'rate.normal', title: 'Rate 60-100 bpm', rule: 'Normal resting rate is 60 to 100 beats per minute.', source: 'mason2007',
      check: function (m) { return res(m.rate >= 60 && m.rate <= 100, fmt(m.rate) + ' bpm'); } },
    { id: 'rate.brady', title: 'Rate under 60 bpm', rule: 'Bradycardia: rate below 60 bpm (the 2018 bradycardia guideline uses below 50 for sinus bradycardia). CLINICIAN REVIEW', source: 'mason2007',
      check: function (m) { return res(m.rate < 60, fmt(m.rate) + ' bpm'); } },
    { id: 'rate.tachy', title: 'Rate over 100 bpm', rule: 'Tachycardia: rate above 100 bpm.', source: 'mason2007',
      check: function (m) { return res(m.rate > 100, fmt(m.rate) + ' bpm'); } },
    { id: 'rhythm.regular', title: 'Regular R-R', rule: 'R-R intervals vary by less than 5% (coefficient of variation). CLINICIAN REVIEW', source: 'vector',
      check: function (m) { return res(m.rhythm.rrCV < 0.05, fmt(m.rhythm.rrCV * 100, 1) + '%'); } },
    { id: 'p.sinus', title: 'Sinus P wave', rule: 'A P wave before every QRS, upright in I and II and inverted in aVR (frontal P axis 0 to +75 deg).', source: 'mason2007',
      check: function (m) {
        const ok = m.pr != null && L(m, 'I').p > 0 && L(m, 'II').p > 0 && L(m, 'aVR').p < 0 && m.pAxis >= 0 && m.pAxis <= 75;
        return res(ok, 'P axis ' + fmt(m.pAxis) + ' deg');
      } },
    { id: 'pr.normal', title: 'PR 120-200 ms', rule: 'Normal PR interval is 120 to 200 ms.', source: 'kusumoto2018',
      check: function (m) { return res(m.pr >= 120 && m.pr <= 200, fmt(m.pr) + ' ms'); } },
    { id: 'pr.long', title: 'PR over 200 ms', rule: 'First-degree AV block: PR over 200 ms with every P conducted.', source: 'kusumoto2018',
      check: function (m) { return res(m.pr > 200 && m.rhythm.blockedP === 0, fmt(m.pr) + ' ms'); } },
    { id: 'qrs.narrow', title: 'QRS under 110 ms', rule: 'Normal adult QRS duration is under 110 ms (110-119 ms: incomplete block or nonspecific delay).', source: 'surawicz2009',
      check: function (m) { return res(m.qrs < 110, fmt(m.qrs) + ' ms'); } },
    { id: 'qrs.wide', title: 'QRS 120 ms or more', rule: 'Complete bundle branch block and other wide complexes: QRS 120 ms or more.', source: 'surawicz2009',
      check: function (m) { return res(m.qrs >= 120, fmt(m.qrs) + ' ms'); } },
    { id: 'axis.normal', title: 'Axis -30 to +90 deg', rule: 'Normal adult frontal QRS axis is -30 to +90 degrees.', source: 'surawicz2009',
      check: function (m) { return res(m.axis >= -30 && m.axis <= 90, fmt(m.axis) + ' deg'); } },
    { id: 'axis.lafb', title: 'Axis -45 to -90 deg', rule: 'Left anterior fascicular block: frontal axis between -45 and -90 degrees.', source: 'surawicz2009',
      check: function (m) { return res(m.axis <= -45 && m.axis >= -90, fmt(m.axis) + ' deg'); } },
    { id: 'axis.lpfb', title: 'Axis +90 to +180 deg', rule: 'Left posterior fascicular block: frontal axis between +90 and +180 degrees.', source: 'surawicz2009',
      check: function (m) { return res(m.axis >= 90 && m.axis <= 180, fmt(m.axis) + ' deg'); } },
    { id: 'axis.rvh', title: 'Axis +110 deg or more', rule: 'Right ventricular hypertrophy (adults): right axis deviation, +110 degrees or more.', source: 'hancock2009',
      check: function (m) { return res(m.axis >= 110 || m.axis <= -150, fmt(m.axis) + ' deg'); } },

    // ---------- bundle branch and fascicular blocks ----------
    { id: 'rbbb.v1', title: "rsR' in V1", rule: "RBBB: rsr', rsR' or rSR' in V1 or V2 (the R' usually wider than the first R).", source: 'surawicz2009',
      check: function (m) { const p = L(m, 'V1').pattern; return res(/R'|r'/.test(p) && L(m, 'V1').rPrime > L(m, 'V1').r, 'V1 ' + p); } },
    { id: 'rbbb.s', title: 'Wide S in I and V6', rule: 'RBBB: S wave in I and V6 longer than the R wave or longer than 40 ms.', source: 'surawicz2009',
      check: function (m) {
        const ok = ['I', 'V6'].every(function (k) { const l = L(m, k); return l.sDur > 40 || l.sDur > l.rDur; });
        return res(ok, 'S in I ' + fmt(L(m, 'I').sDur) + ' ms, V6 ' + fmt(L(m, 'V6').sDur) + ' ms');
      } },
    { id: 'rbbb.rpt', title: 'R-peak time V1 over 50 ms', rule: 'RBBB: R peak time in V1 over 50 ms.', source: 'surawicz2009',
      check: function (m) { return res(L(m, 'V1').rPeakTime > 50, fmt(L(m, 'V1').rPeakTime) + ' ms'); } },
    { id: 'lbbb.lateral', title: 'Broad R in I, aVL, V5, V6', rule: 'LBBB: broad notched or slurred R wave in I, aVL, V5 and V6, with no q wave in I, V5 and V6.', source: 'surawicz2009',
      check: function (m) {
        const broad = ['I', 'aVL', 'V5', 'V6'].every(function (k) { return startsR(L(m, k).pattern) && L(m, k).rDur >= 60; });
        const noQ = ['I', 'V5', 'V6'].every(function (k) { return !L(m, k).q; });
        return res(broad && noQ, ['I', 'aVL', 'V5', 'V6'].map(function (k) { return k + ' ' + L(m, k).pattern; }).join(', '));
      } },
    { id: 'lbbb.rpt', title: 'R-peak time V5-V6 over 60 ms', rule: 'LBBB: R peak time over 60 ms in V5 and V6.', source: 'surawicz2009',
      check: function (m) { return res(L(m, 'V5').rPeakTime > 60 && L(m, 'V6').rPeakTime > 60, 'V5 ' + fmt(L(m, 'V5').rPeakTime) + ', V6 ' + fmt(L(m, 'V6').rPeakTime) + ' ms'); } },
    { id: 'lbbb.v1', title: 'QS or rS in V1-V2', rule: 'LBBB (strict): QS or rS in V1 and V2.', source: 'strauss2011',
      check: function (m) { const ok = ['V1', 'V2'].every(function (k) { return /^(QS|rS|rs|qs)$/.test(L(m, k).pattern); }); return res(ok, 'V1 ' + L(m, 'V1').pattern + ', V2 ' + L(m, 'V2').pattern); } },
    { id: 'lbbb.strict', title: 'QRS 140 ms (men) / 130 ms (women)', rule: 'Strict LBBB: QRS at least 140 ms in men or 130 ms in women.', source: 'strauss2011',
      check: function (m, c) { return res(m.qrs >= (c.sex === 'F' ? 130 : 140), fmt(m.qrs) + ' ms'); } },
    { id: 'lafb.morph', title: 'qR in aVL, rS inferior', rule: 'LAFB: qR in aVL with R peak time 45 ms or more; rS in II, III and aVF.', source: 'surawicz2009',
      check: function (m) {
        const ok = /^qR/.test(L(m, 'aVL').pattern) && L(m, 'aVL').rPeakTime >= 45 && ['II', 'III', 'aVF'].every(function (k) { return /^r[sS]/.test(L(m, k).pattern); });
        return res(ok, 'aVL ' + L(m, 'aVL').pattern + ' (' + fmt(L(m, 'aVL').rPeakTime) + ' ms), III ' + L(m, 'III').pattern);
      } },
    { id: 'lpfb.morph', title: 'rS in I and aVL, qR in III and aVF', rule: 'LPFB: rS in I and aVL; qR in III and aVF.', source: 'surawicz2009',
      check: function (m) {
        const ok = ['I', 'aVL'].every(function (k) { return /^r[sS]/.test(L(m, k).pattern); }) && ['III', 'aVF'].every(function (k) { return /^qR/.test(L(m, k).pattern); });
        return res(ok, 'I ' + L(m, 'I').pattern + ', III ' + L(m, 'III').pattern);
      } },

    // ---------- AV conduction ----------
    { id: 'avb.mobitz1', title: 'PR lengthens, then a P is blocked', rule: 'Mobitz I (Wenckebach): the PR lengthens beat by beat until a P wave is not conducted; the PR after the pause is shorter.', source: 'kusumoto2018',
      check: function (m) {
        const ok = m.mobitz.length > 0 && m.mobitz.every(function (x) { return x.before - x.after >= 40; }) && m.rhythm.prSD > 15;
        return res(ok, m.mobitz.map(function (x) { return fmt(x.before) + '->' + fmt(x.after); }).join(', ') || 'no blocked P');
      } },
    { id: 'avb.mobitz2', title: 'Constant PR, then a P is blocked', rule: 'Mobitz II: constant PR before and after a single non-conducted P wave.', source: 'kusumoto2018',
      check: function (m) {
        const ok = m.mobitz.length > 0 && m.mobitz.every(function (x) { return Math.abs(x.before - x.after) <= 10; }) && m.rhythm.prSD < 10;
        return res(ok, m.mobitz.map(function (x) { return fmt(x.before) + '/' + fmt(x.after); }).join(', ') || 'no blocked P');
      } },
    { id: 'avb.2to1', title: 'Two P waves per QRS', rule: '2:1 AV block: every other P wave is not conducted; the PR of conducted beats is constant.', source: 'kusumoto2018',
      check: function (m) {
        const ok = m.rhythm.blockedP >= m.rhythm.qrsCount - 2 && m.rhythm.prSD < 10 && m.atrialRate > 1.8 * m.rate;
        return res(ok, fmt(m.atrialRate) + ' P/min, ' + fmt(m.rate) + ' QRS/min');
      } },
    { id: 'avb.complete', title: 'P and QRS independent', rule: 'Complete (third-degree) AV block: atrial rate faster than the ventricular rate and no consistent PR (AV dissociation).', source: 'kusumoto2018',
      check: function (m) { return res(m.atrialRate > m.rate + 10 && m.rhythm.prSD > 40, 'atrial ' + fmt(m.atrialRate) + ', ventricular ' + fmt(m.rate) + ', PR SD ' + fmt(m.rhythm.prSD) + ' ms'); } },

    // ---------- atrial arrhythmias, junctional, ventricular, paced ----------
    { id: 'af.pattern', title: 'Irregular, no P waves', rule: 'Atrial fibrillation: irregularly irregular R-R intervals and no discernible, repeating P waves.', source: 'joglar2023',
      check: function (m) { return res(m.rhythm.rrCV > 0.08 && m.rhythm.pCount <= 1, 'R-R variation ' + fmt(m.rhythm.rrCV * 100) + '%, P waves found ' + m.rhythm.pCount); } },
    { id: 'flutter.rate', title: 'Atrial rate 240-350/min', rule: 'Typical atrial flutter: regular atrial activity at about 240 to 350 per minute with no isoelectric baseline between flutter waves.', source: 'page2015',
      check: function (m) { const r = m.atrialCycle ? 60000 / m.atrialCycle : null; return res(r >= 240 && r <= 350 && m.rhythm.pCount <= 1, fmt(r) + '/min'); } },
    { id: 'junctional.p', title: 'No sinus P before the QRS', rule: 'Junctional rhythm: narrow QRS with no P wave before it, or a retrograde P (inverted in II, III, aVF) with PR under 120 ms.', source: 'mason2007',
      check: function (m) {
        const ok = m.pr == null || (m.pr < 120 && L(m, 'II').p < 0);
        return res(ok, m.pr == null ? 'no P before QRS' : 'PR ' + fmt(m.pr) + ' ms');
      } },
    { id: 'vt.rate', title: 'Wide and over 100 bpm', rule: 'Ventricular tachycardia: wide-complex rhythm over 100 bpm (3 or more beats).', source: 'alkhatib2017',
      check: function (m) { return res(m.qrs >= 120 && m.rate > 100, fmt(m.qrs) + ' ms at ' + fmt(m.rate) + ' bpm'); } },
    { id: 'vt.avr', title: 'Initial R in aVR', rule: 'Vereckei aVR algorithm, step 1: an initial R wave in aVR favours VT.', source: 'vereckei2008',
      check: function (m) { return res(startsR(L(m, 'aVR').pattern), 'aVR ' + L(m, 'aVR').pattern); } },
    { id: 'sinus.arrhythmia', title: 'Sinus rate varies with breathing', rule: 'Sinus arrhythmia: identical sinus P waves and PR, with the P-P (and R-R) interval varying by more than 120 ms. CLINICIAN REVIEW', source: 'mason2007',
      check: function (m) {
        const rr = m.rr || [];
        const swing = rr.length ? Math.max.apply(null, rr) - Math.min.apply(null, rr) : 0;
        return res(swing > 120 && m.pShapes === 1 && m.rhythm.prSD < 10 && m.rhythm.pCount >= m.rhythm.qrsCount - 1, 'R-R swing ' + fmt(swing) + ' ms, ' + m.pShapes + ' P shape');
      } },
    { id: 'mat.p', title: 'Three or more P-wave shapes', rule: 'Multifocal atrial tachycardia: rate over 100 bpm with at least three distinct P-wave morphologies and irregular P-P, P-R and R-R intervals.', source: 'page2015',
      check: function (m) { return res(m.pShapes >= 3 && m.rate > 100 && m.rhythm.rrCV > 0.05, m.pShapes + ' P shapes at ' + fmt(m.rate) + ' bpm'); } },
    { id: 'svt.narrow', title: 'Regular, narrow, 150-250 bpm, no P before the QRS', rule: 'Re-entrant SVT (AVNRT or AVRT): a regular narrow-complex tachycardia, usually 150 to 250 bpm, with no P wave before the QRS (the retrograde P is hidden in or just after it).', source: 'page2015',
      check: function (m) {
        const withP = m.prs.length;
        return res(m.rhythm.rrCV < 0.05 && m.rate >= 150 && m.rate <= 250 && m.qrs < 120 && withP <= 0.1 * m.rhythm.qrsCount, fmt(m.rate) + ' bpm, QRS ' + fmt(m.qrs) + ' ms, P before ' + withP + ' of ' + m.rhythm.qrsCount + ' QRS');
      } },
    { id: 'wpw.pr', title: 'PR under 120 ms', rule: 'Pre-excitation: short PR interval, under 120 ms.', source: 'page2015',
      check: function (m) { return res(m.pr < 120, fmt(m.pr) + ' ms'); } },
    { id: 'wpw.qrs', title: 'QRS over 110 ms', rule: 'Pre-excitation: QRS widened (over 110 ms) by the delta wave; the PR shortens by as much as the QRS lengthens. CLINICIAN REVIEW', source: 'surawicz2009',
      check: function (m) { return res(m.qrs > 110, fmt(m.qrs) + ' ms'); } },
    { id: 'wpw.delta', title: 'Slurred QRS upstroke (delta wave)', rule: 'Delta wave: a slow initial QRS. Here: 40 ms or more from QRS onset until the spatial QRS velocity reaches half its peak (a normal QRS gets there in about 20 ms). CLINICIAN REVIEW', source: 'vector',
      check: function (m) { return res(m.initialSlur >= 40, fmt(m.initialSlur) + ' ms'); } },
    { id: 'pvc.present', title: 'Premature wide beat, no P', rule: 'Premature ventricular complex: an early QRS of 120 ms or more with no P wave before it, among narrow sinus beats.', source: 'alkhatib2017',
      check: function (m) { const p = pvcs(m); return res(p.length >= 1 && m.qrs < 120, p.length + ' premature wide beat' + (p.length === 1 ? '' : 's')); } },
    { id: 'pvc.compensatory', title: 'Full compensatory pause', rule: 'After a PVC the sinus node is not reset: the R-R before plus the R-R after the PVC equal two sinus cycles (here within 6%). CLINICIAN REVIEW', source: 'vector',
      check: function (m) {
        const base = medianOf(sinusRR(m)), p = pvcs(m).filter(function (b) { return b.post != null; });
        const ok = base && p.length && p.every(function (b) { return Math.abs(b.pre + b.post - 2 * base) <= 0.06 * 2 * base; });
        return res(ok, p.length ? fmt(p[0].pre + p[0].post) + ' ms vs 2 x ' + fmt(base) + ' ms' : 'no PVC');
      } },
    { id: 'pac.present', title: 'Premature narrow beat, different P', rule: 'Premature atrial complex: an early, narrow QRS preceded by a P wave whose shape differs from the sinus P.', source: 'page2015',
      check: function (m) { const p = pacs(m); return res(p.length >= 1 && p.every(function (b) { return b.hasP; }) && m.pShapes >= 2, p.length + ' premature narrow beat' + (p.length === 1 ? '' : 's') + ', ' + m.pShapes + ' P shapes'); } },
    { id: 'pac.noncomp', title: 'Pause less than compensatory', rule: 'A PAC usually resets the sinus node: the R-R before plus after it is shorter than two sinus cycles. CLINICIAN REVIEW', source: 'vector',
      check: function (m) {
        const base = medianOf(sinusRR(m)), p = pacs(m).filter(function (b) { return b.post != null; });
        const ok = base && p.length && p.every(function (b) { return b.pre + b.post < 2 * base - 60; });
        return res(ok, p.length ? fmt(p[0].pre + p[0].post) + ' ms vs 2 x ' + fmt(base) + ' ms' : 'no PAC');
      } },
    { id: 'wct.brugada.vt', title: 'Brugada: no RS, or RS over 100 ms', rule: 'Brugada algorithm, steps 1-2: no RS complex in any precordial lead, or an R-onset-to-S-nadir interval over 100 ms in any precordial lead, means VT.', source: 'brugada1991',
      check: function (m) {
        const rs = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].map(function (k) { return L(m, k).rsInterval; }).filter(function (x) { return x != null; });
        return res(rs.length === 0 || Math.max.apply(null, rs) > 100, rs.length ? 'longest RS ' + fmt(Math.max.apply(null, rs)) + ' ms' : 'no RS complex in V1-V6');
      } },
    { id: 'wct.brugada.svt', title: 'Brugada: RS present, all 100 ms or less', rule: 'Brugada algorithm, steps 1-2 not met: an RS complex is present and every RS interval is 100 ms or less (then check AV dissociation and morphology before calling it SVT with aberrancy).', source: 'brugada1991',
      check: function (m) {
        const rs = ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].map(function (k) { return L(m, k).rsInterval; }).filter(function (x) { return x != null; });
        return res(rs.length > 0 && Math.max.apply(null, rs) <= 100, rs.length ? 'longest RS ' + fmt(Math.max.apply(null, rs)) + ' ms' : 'no RS complex');
      } },
    { id: 'wct.vereckei.svt', title: 'aVR: no initial R, vi/vt over 1', rule: 'Vereckei aVR algorithm: no initial R in aVR and an initial 40 ms voltage change (vi) greater than the terminal 40 ms change (vt) favour SVT with aberrancy.', source: 'vereckei2008',
      check: function (m) { const v = m.vereckei; return res(v && !startsR(L(m, 'aVR').pattern) && v.vi / v.vt > 1, v ? 'aVR ' + L(m, 'aVR').pattern + ', vi/vt ' + fmt(v.vi / v.vt, 2) : 'n/a'); } },
    { id: 'tdp.pattern', title: 'Polymorphic, twisting, 160-300/min', rule: 'Torsades de pointes: polymorphic VT whose QRS amplitude waxes and wanes so the complexes seem to twist around the baseline, at about 160 to 300 per minute, typically with a long QT before it. Here: no flat baseline and complex size swinging at least 3-fold. CLINICIAN REVIEW', source: 'drew2010',
      check: function (m) { const c = m.chaos; return res(m.chaotic && c.regularity >= 0.6 && c.swing >= 3 && m.rate >= 160 && m.rate <= 300, fmt(m.rate) + '/min, size swing ' + fmt(c.swing, 1) + 'x'); } },
    { id: 'vf.pattern', title: 'No QRS, chaotic undulation', rule: 'Ventricular fibrillation: no identifiable P, QRS or T, only irregular undulations of varying size and shape (here: no flat baseline and no repeating cycle). CLINICIAN REVIEW', source: 'panchal2020',
      check: function (m) { const c = m.chaos; return res(m.chaotic && c.regularity < 0.5, 'cycle regularity ' + fmt(c.regularity, 2)); } },
    { id: 'asystole', title: 'No ventricular activity', rule: 'Asystole: no QRS complexes; confirm in a second lead and check gain and connections (a flat line can be a loose lead).', source: 'panchal2020',
      check: function (m) { return res(m.rhythm.qrsCount === 0 && !m.chaotic && m.chaos.peakMv < 0.4, m.rhythm.qrsCount + ' QRS, ' + m.rhythm.pCount + ' P waves'); } },
    { id: 'paced.av', title: 'Atrial and ventricular spikes', rule: 'Dual-chamber (DDD) pacing: an atrial spike before each P wave and a ventricular spike before each wide QRS, an AV delay apart.', source: 'kusumoto2018',
      check: function (m) { return res(m.rhythm.pacedFraction >= 0.9 && m.rhythm.spikes >= 1.8 * m.rhythm.qrsCount && m.qrs >= 120, m.rhythm.spikes + ' spikes for ' + m.rhythm.qrsCount + ' QRS'); } },
    { id: 'paced.v', title: 'Spike before every wide QRS', rule: 'Ventricular pacing: a pacing spike just before each QRS, which is wide (120 ms or more).', source: 'kusumoto2018',
      check: function (m) { return res(m.rhythm.pacedFraction >= 0.9 && m.qrs >= 120, Math.round(m.rhythm.pacedFraction * 100) + '% paced, QRS ' + fmt(m.qrs) + ' ms'); } },

    // ---------- normal variants ----------
    { id: 'er.j', title: 'J-point elevation, inferior or lateral', rule: 'Early repolarisation pattern: J-point elevation of 0.1 mV or more in two contiguous inferior and/or lateral leads (V1-V3 excluded).', source: 'macfarlane2015',
      check: function (m) { const hit = CONTIG.filter(function (g) { return g.every(function (k) { return L(m, k).stJ >= 0.1; }); }); return res(hit.length > 0, hit.map(function (g) { return g.join('-'); }).join(', ') || 'none'); } },
    { id: 'er.notch', title: 'Notched or slurred terminal QRS', rule: 'Early repolarisation pattern: a notch or slur on the end of the QRS in a lead with J-point elevation.', source: 'macfarlane2015',
      check: function (m) { const n = ER_LEADS.filter(function (k) { return L(m, k).notched && L(m, k).stJ >= 0.05; }); return res(n.length > 0, n.join(', ') || 'none'); } },
    { id: 'st.noDepression', title: 'No ST depression', rule: 'No ST depression of 0.05 mV or more outside aVR and V1; ST depression is never a training effect in athletes and needs work-up.', source: 'drezner2017',
      check: function (m) { const d = ['I', 'II', 'III', 'aVL', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(function (k) { return L(m, k).stJ <= -0.05; }); return res(d.length === 0, d.join(', ') || 'none'); } },
    { id: 'juvenile.t', title: 'T inverted V1-V3, upright V4-V6', rule: 'Juvenile T-wave pattern: T inversion in V1 to V3, with upright T from V4, is normal under age 16 (international athlete criteria). Beyond V3, or after age 16, it needs evaluation.', source: 'drezner2017',
      check: function (m) {
        const ok = ['V1', 'V2', 'V3'].every(function (k) { return L(m, k).t < -0.02; }) && ['V4', 'V5', 'V6'].every(function (k) { return L(m, k).t > 0.05; });
        return res(ok, ['V1', 'V2', 'V3', 'V4'].map(function (k) { return k + ' ' + fmt(L(m, k).t, 2); }).join(', ') + ' mV');
      } },

    // ---------- chambers ----------
    { id: 'lvh.sokolow', title: 'Sokolow-Lyon: SV1 + RV5/6 >= 3.5 mV', rule: 'LVH voltage: S in V1 plus the taller R in V5 or V6 is 3.5 mV (35 mm) or more.', source: 'sokolow1949',
      check: function (m) { const v = L(m, 'V1').s + Math.max(L(m, 'V5').r, L(m, 'V6').r); return res(v >= 3.5, fmt(v, 2) + ' mV'); } },
    { id: 'lvh.cornell', title: 'Cornell: RaVL + SV3 > 2.8 mV (men) / 2.0 mV (women)', rule: 'LVH voltage (Cornell): R in aVL plus S in V3 over 2.8 mV in men or 2.0 mV in women.', source: 'casale1985',
      check: function (m, c) { const v = L(m, 'aVL').r + L(m, 'V3').s; return res(v > (c.sex === 'F' ? 2.0 : 2.8), fmt(v, 2) + ' mV'); } },
    { id: 'rvh.v1', title: 'Tall R in V1', rule: 'RVH: R in V1 of 0.7 mV or more, with R taller than S in V1.', source: 'hancock2009',
      check: function (m) { const l = L(m, 'V1'); return res(l.r >= 0.7 && l.r > l.s, 'R ' + fmt(l.r, 2) + ' / S ' + fmt(l.s, 2) + ' mV'); } },
    { id: 'rae.p', title: 'P in II 0.25 mV or more', rule: 'Right atrial abnormality: P wave amplitude in II of 0.25 mV (2.5 mm) or more.', source: 'hancock2009',
      check: function (m) { return res(L(m, 'II').p >= 0.25, fmt(L(m, 'II').p, 2) + ' mV'); } },
    { id: 'lae.p', title: 'Wide P, deep terminal V1', rule: 'Left atrial abnormality: P duration 120 ms or more, and a terminal negative P in V1 of at least 1 mm x 40 ms (0.004 mV*s).', source: 'hancock2009',
      check: function (m) { const v = L(m, 'V1').pTerminalNeg; return res(m.pDur >= 120 && v >= 0.004, 'P ' + fmt(m.pDur) + ' ms, V1 terminal ' + fmt(v * 1000, 1) + ' mV*ms'); } },

    // ---------- QT ----------
    { id: 'qtc.normal', title: 'QTc normal (Bazett)', rule: 'QTc (Bazett) over 390 ms and under 450 ms (men) or 460 ms (women).', source: 'rautaharju2009',
      check: function (m, c) { return res(m.qtcB > 390 && m.qtcB < (c.sex === 'F' ? 460 : 450), fmt(m.qtcB) + ' ms'); } },
    { id: 'qtc.long', title: 'QTc long (Bazett)', rule: 'Prolonged QTc: 450 ms or more in men, 460 ms or more in women.', source: 'rautaharju2009',
      check: function (m, c) { return res(m.qtcB >= (c.sex === 'F' ? 460 : 450), fmt(m.qtcB) + ' ms'); } },
    { id: 'qtc.500', title: 'QTc over 500 ms', rule: 'QTc over 500 ms carries a high risk of torsades de pointes.', source: 'drew2010',
      check: function (m) { return res(m.qtcB > 500, fmt(m.qtcB) + ' ms'); } },
    { id: 'qtc.short', title: 'QTc 390 ms or less', rule: 'Short QT: QTc 390 ms or less.', source: 'rautaharju2009',
      check: function (m) { return res(m.qtcB <= 390, fmt(m.qtcB) + ' ms'); } },

    // ---------- ischaemia ----------
    { id: 'stemi.inferior', title: 'ST elevation in II, III, aVF', rule: 'New ST elevation at the J point of 0.1 mV or more in two contiguous leads (here II, III, aVF).', source: 'thygesen2018',
      check: function (m) { const v = ['II', 'III', 'aVF'].filter(function (k) { return L(m, k).stJ >= 0.1; }); return res(v.length >= 2, v.join(', ') || 'none'); } },
    { id: 'stemi.anterior', title: 'ST elevation in V2-V3', rule: 'ST elevation at the J point in V2-V3 of 0.2 mV or more in men 40 or older (0.25 mV under 40; 0.15 mV in women).', source: 'thygesen2018',
      check: function (m, c) { const t = c.sex === 'F' ? 0.15 : 0.2; return res(L(m, 'V2').stJ >= t && L(m, 'V3').stJ >= t, 'V2 ' + fmt(L(m, 'V2').stJ, 2) + ', V3 ' + fmt(L(m, 'V3').stJ, 2) + ' mV'); } },
    { id: 'st.recip.avl', title: 'Reciprocal ST depression in aVL', rule: 'ST depression of 0.05 mV or more in aVL, reciprocal to inferior injury.', source: 'thygesen2018',
      check: function (m) { return res(L(m, 'aVL').stJ <= -0.05, fmt(L(m, 'aVL').stJ, 2) + ' mV'); } },
    { id: 'st.recip.inferior', title: 'Reciprocal ST depression inferiorly', rule: 'ST depression of 0.05 mV or more in III and aVF, reciprocal to anterior injury.', source: 'thygesen2018',
      check: function (m) { return res(L(m, 'III').stJ <= -0.05 && L(m, 'aVF').stJ <= -0.03, 'III ' + fmt(L(m, 'III').stJ, 2) + ' mV'); } },

    // ---------- Tier 4: ischaemia ----------
    { id: 'stemi.lateral', title: 'ST elevation in I and aVL', rule: 'New ST elevation at the J point of 0.1 mV or more in two contiguous lateral leads (here I and aVL).', source: 'thygesen2018',
      check: function (m) { return res(L(m, 'I').stJ >= 0.1 && L(m, 'aVL').stJ >= 0.1, 'I ' + fmt(L(m, 'I').stJ, 2) + ', aVL ' + fmt(L(m, 'aVL').stJ, 2) + ' mV'); } },
    { id: 'post.v13', title: 'ST depression in V1-V3', rule: 'Posterior injury shows from the front as ST depression in V1-V3 (here 0.1 mV or more in two of them): the mirror image of posterior elevation.', source: 'thygesen2018',
      check: function (m) { const v = ['V1', 'V2', 'V3'].filter(function (k) { return L(m, k).stJ <= -0.1; }); return res(v.length >= 2, v.join(', ') || 'none'); } },
    { id: 'post.v79', title: 'ST elevation in V7-V9', rule: 'Posterior leads V7-V9: ST elevation of 0.05 mV or more (0.1 mV in men under 40).', source: 'thygesen2018',
      check: function (m) { const v = ['V7', 'V8', 'V9'].filter(function (k) { return L(m, k).stJ >= 0.05; }); return res(v.length >= 2, v.join(', ') || 'none'); } },
    { id: 'rv.v4r', title: 'ST elevation in V3R and V4R', rule: 'Right ventricular involvement: ST elevation of 0.05 mV or more in V3R and V4R (0.1 mV in men under 30).', source: 'thygesen2018',
      check: function (m) { return res(L(m, 'V3R').stJ >= 0.05 && L(m, 'V4R').stJ >= 0.05, 'V3R ' + fmt(L(m, 'V3R').stJ, 2) + ', V4R ' + fmt(L(m, 'V4R').stJ, 2) + ' mV'); } },
    { id: 'rv.iii', title: 'ST elevation III more than II', rule: 'Right coronary occlusion: the injury current points right as well as down, so ST elevation in III exceeds II.', source: 'thygesen2018',
      check: function (m) { return res(L(m, 'III').stJ > L(m, 'II').stJ && L(m, 'III').stJ >= 0.1, 'III ' + fmt(L(m, 'III').stJ, 2) + ', II ' + fmt(L(m, 'II').stJ, 2) + ' mV'); } },
    { id: 'q.anterior', title: 'Q waves or QS in V2-V3', rule: 'Prior or evolving anterior infarction: any Q wave of 20 ms or more, or a QS complex, in V2 and V3.', source: 'thygesen2018',
      check: function (m) { const ok = ['V2', 'V3'].every(function (k) { const l = L(m, k); return l.pattern === 'QS' || (l.q && l.q.dur >= 20); }); return res(ok, 'V2 ' + L(m, 'V2').pattern + ', V3 ' + L(m, 'V3').pattern); } },
    { id: 'wellens.noste', title: 'Little or no ST elevation, R waves kept', rule: 'Wellens: ST elevation under 0.1 mV in V1-V4 and no Q waves (V2-V3 start with an R).', source: 'dezwaan1982',
      check: function (m) { const ste = Math.max(L(m, 'V1').stJ, L(m, 'V2').stJ, L(m, 'V3').stJ, L(m, 'V4').stJ); const r = startsR(L(m, 'V2').pattern) && startsR(L(m, 'V3').pattern); return res(ste < 0.1 && r, 'max STE ' + fmt(ste, 2) + ' mV, V2 ' + L(m, 'V2').pattern + ', V3 ' + L(m, 'V3').pattern); } },
    { id: 'wellens.a', title: 'Biphasic T in V2-V3', rule: 'Wellens type A: the T wave in V2 or V3 rises, then ends below the baseline (each part 0.05 mV or more).', source: 'dezwaan1982',
      check: function (m) { const ok = ['V2', 'V3'].some(function (k) { const l = L(m, k); return l.tMax >= 0.05 && l.tMin <= -0.05 && l.tUpFirst; }); return res(ok, 'V2 T +' + fmt(L(m, 'V2').tMax, 2) + ' / ' + fmt(L(m, 'V2').tMin, 2) + ' mV'); } },
    { id: 'wellens.b', title: 'Deep T inversion in V2-V3', rule: 'Wellens type B: deep, symmetric T inversion in V2 and V3 (here 0.2 mV or more). CLINICIAN REVIEW: the paper gives no depth.', source: 'dezwaan1982',
      check: function (m) { return res(L(m, 'V2').tMin <= -0.2 && L(m, 'V3').tMin <= -0.2 && L(m, 'V2').tMax < 0.05, 'V2 ' + fmt(L(m, 'V2').tMin, 2) + ', V3 ' + fmt(L(m, 'V3').tMin, 2) + ' mV'); } },
    { id: 'dewinter.j', title: 'Upsloping J depression V2-V6', rule: 'de Winter: J-point depression of 0.1-0.3 mV in the precordial leads (here 3 or more of V2-V6), sloping up into the T.', source: 'dewinter2008',
      check: function (m) { const v = ['V2', 'V3', 'V4', 'V5', 'V6'].filter(function (k) { const l = L(m, k); return l.stJ <= -0.1 && l.stJ >= -0.3 && l.st60 > l.stJ; }); return res(v.length >= 3, v.join(', ') || 'none'); } },
    { id: 'dewinter.t', title: 'Tall, symmetric precordial T', rule: 'de Winter: tall, prominent T waves in the precordial leads (here 0.6 mV or more in V2-V4). CLINICIAN REVIEW: teaching threshold.', source: 'dewinter2008',
      check: function (m) { const t = Math.max(L(m, 'V2').t, L(m, 'V3').t, L(m, 'V4').t); return res(t >= 0.6, fmt(t, 2) + ' mV'); } },
    { id: 'dewinter.avr', title: 'Slight ST elevation in aVR', rule: 'de Winter: ST elevation of about 0.05-0.2 mV in aVR.', source: 'dewinter2008',
      check: function (m) { const v = L(m, 'aVR').stJ; return res(v >= 0.05 && v <= 0.25, fmt(v, 2) + ' mV'); } },
    { id: 'sgarbossa.concordant', title: 'Concordant ST elevation (Sgarbossa 5 points)', rule: 'In LBBB: ST elevation of 0.1 mV or more in a lead whose QRS is mainly positive.', source: 'sgarbossa1996',
      check: function (m) { const v = G12.filter(function (k) { return L(m, k).area > 0 && L(m, k).stJ >= 0.1; }); return res(v.length >= 1, v.join(', ') || 'none'); } },
    { id: 'sgarbossa.v13', title: 'Concordant ST depression V1-V3 (3 points)', rule: 'In LBBB: ST depression of 0.1 mV or more in V1, V2 or V3, where the QRS is negative.', source: 'sgarbossa1996',
      check: function (m) { const v = ['V1', 'V2', 'V3'].filter(function (k) { return L(m, k).area < 0 && L(m, k).stJ <= -0.1; }); return res(v.length >= 1, v.join(', ') || 'none'); } },
    { id: 'smith.ratio', title: 'Excessively discordant ST (modified Sgarbossa)', rule: 'In LBBB: in a lead with a negative QRS, ST elevation of 0.1 mV or more that is 25% or more of the depth of the S wave (of the whole QS when there is no R).', source: 'smith2012',
      check: function (m) { let best = 0, at = ''; G12.forEach(function (k) { const l = L(m, k); const d = sDepth(l); if (l.area < 0 && l.stJ >= 0.1 && d > 0) { const q = l.stJ / d; if (q > best) { best = q; at = k; } } }); return res(best >= 0.25, best ? at + ' ST/S ' + fmt(best, 2) : 'none'); } },
    { id: 'smith.none', title: 'No excessive discordance', rule: 'Uncomplicated LBBB: discordant ST elevation stays under 25% of the S wave in every lead.', source: 'smith2012',
      check: function (m) { let best = 0; G12.forEach(function (k) { const l = L(m, k); const d = sDepth(l); if (l.area < 0 && d > 0 && l.stJ > 0) best = Math.max(best, l.stJ / d); }); return res(best < 0.25, 'largest ST/S ' + fmt(best, 2)); } },
    { id: 'peri.diffuse', title: 'Diffuse ST elevation, depressed in aVR', rule: 'Pericarditis: widespread ST elevation (here 0.05 mV or more in 6 or more of I, II, aVL, aVF, V2-V6) with ST depression in aVR.', source: 'adler2015',
      check: function (m) { const v = ['I', 'II', 'aVL', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(function (k) { return L(m, k).stJ >= 0.05; }); return res(v.length >= 6 && L(m, 'aVR').stJ <= -0.05, v.length + ' leads elevated, aVR ' + fmt(L(m, 'aVR').stJ, 2) + ' mV'); } },
    { id: 'peri.pr', title: 'PR depression (PR elevated in aVR)', rule: 'Pericarditis: the PR segment sits below the T-P baseline in II (here 0.04 mV or more) and above it in aVR. CLINICIAN REVIEW: teaching threshold.', source: 'adler2015',
      check: function (m) { return res(L(m, 'II').prSeg <= -0.04 && L(m, 'aVR').prSeg > 0.02, 'II ' + fmt(L(m, 'II').prSeg, 2) + ', aVR ' + fmt(L(m, 'aVR').prSeg, 2) + ' mV'); } },
    { id: 'peri.norecip', title: 'No reciprocal depression; II above III', rule: 'Pericarditis: no ST depression outside aVR and V1, and ST elevation in II at least as high as in III (in inferior STEMI, III leads).', source: 'adler2015',
      check: function (m) { const dep = ['I', 'II', 'III', 'aVL', 'aVF', 'V2', 'V3', 'V4', 'V5', 'V6'].filter(function (k) { return L(m, k).stJ <= -0.05; }); return res(!dep.length && L(m, 'II').stJ >= L(m, 'III').stJ, dep.length ? 'depressed: ' + dep.join(', ') : 'II ' + fmt(L(m, 'II').stJ, 2) + ' vs III ' + fmt(L(m, 'III').stJ, 2)); } },
    { id: 'aneurysm.ratio', title: 'T/QRS ratio low in V1-V4', rule: 'Old anterior infarct with aneurysm: ST elevation with small T waves; in every lead V1-V4 the T amplitude is less than 0.36 of the QRS (the larger of R or S). A ratio over 0.36 in any of them favours acute STEMI.', source: 'smith2005',
      check: function (m) { let worst = 0; ['V1', 'V2', 'V3', 'V4'].forEach(function (k) { const l = L(m, k); const q = Math.max(l.r || 0, l.s || 0, l.q ? l.q.amp : 0); if (q > 0) worst = Math.max(worst, (l.t || 0) / q); }); return res(worst < 0.36, 'largest T/QRS ' + fmt(worst, 2)); } },
    { id: 'aneurysm.ste', title: 'Persistent ST elevation in V1-V4', rule: 'ST elevation of 0.1 mV or more in two or more of V1-V4, with Q waves.', source: 'smith2005',
      check: function (m) { const v = ['V1', 'V2', 'V3', 'V4'].filter(function (k) { return L(m, k).stJ >= 0.1; }); return res(v.length >= 2, v.join(', ') || 'none'); } },
    { id: 'acute.ratio', title: 'T/QRS ratio high (acute)', rule: 'Acute anterior STEMI: at least one lead in V1-V4 with T/QRS over 0.36.', source: 'smith2005',
      check: function (m) { let worst = 0; ['V1', 'V2', 'V3', 'V4'].forEach(function (k) { const l = L(m, k); const q = Math.max(l.r || 0, l.s || 0, l.q ? l.q.amp : 0); if (q > 0) worst = Math.max(worst, (l.t || 0) / q); }); return res(worst > 0.36, 'largest T/QRS ' + fmt(worst, 2)); } },
    { id: 'tako.kosuge', title: 'ST depression in aVR, none elevated in V1', rule: 'Takotsubo rather than anterior STEMI: ST depression in aVR with no ST elevation in V1 (91% sensitive, 96% specific in the derivation study, less in later ones).', source: 'kosuge2010',
      check: function (m) { return res(L(m, 'aVR').stJ <= -0.05 && L(m, 'V1').stJ < 0.05, 'aVR ' + fmt(L(m, 'aVR').stJ, 2) + ', V1 ' + fmt(L(m, 'V1').stJ, 2) + ' mV'); } },
    { id: 'tako.ste', title: 'Precordial ST elevation', rule: 'ST elevation of 0.1 mV or more in two or more of V2-V5.', source: 'kosuge2010',
      check: function (m) { const v = ['V2', 'V3', 'V4', 'V5'].filter(function (k) { return L(m, k).stJ >= 0.1; }); return res(v.length >= 2, v.join(', ') || 'none'); } },

    // ---------- Tier 5 ----------
    { id: 'dig.scoop', title: 'Scooped ST depression laterally, small T', rule: 'Digoxin effect: sagging, concave-up ST depression with a flattened T (here 0.05 mV or more of ST depression in V5 or V6, with a T under 0.25 mV). Effect, not toxicity: it says nothing about the level. CLINICIAN REVIEW: teaching threshold.', source: 'ma2001',
      check: function (m) { const ok = ['V5', 'V6'].some(function (k) { const l = L(m, k); return Math.min(l.stJ, l.st60) <= -0.05 && l.t < 0.25; }); return res(ok, 'V5 J ' + fmt(L(m, 'V5').stJ, 2) + ', J+60 ' + fmt(L(m, 'V5').st60, 2) + ', T ' + fmt(L(m, 'V5').t, 2) + ' mV'); } },
    { id: 'tca.qrs', title: 'QRS 100 ms or more', rule: 'Tricyclic overdose: QRS of 100 ms or more predicted seizures (160 ms or more, ventricular arrhythmias).', source: 'boehnert1985',
      check: function (m) { return res(m.qrs >= 100, fmt(m.qrs) + ' ms'); } },
    { id: 'tca.avr', title: 'Terminal R in aVR 0.3 mV or more', rule: 'Tricyclic overdose: a terminal R wave of 0.3 mV (3 mm) or more in aVR.', source: 'liebelt1995',
      check: function (m) { const v = L(m, 'aVR').termR; return res(v >= 0.3, fmt(v, 2) + ' mV'); } },
    { id: 'osborn.j', title: 'Osborn (J) wave', rule: 'Hypothermia: a positive hump at the J point (here 0.1 mV or more, standing 0.05 mV above the dip before it) in II or V4-V6. CLINICIAN REVIEW: teaching threshold.', source: 'mattu2002',
      check: function (m) { const v = ['II', 'V4', 'V5', 'V6'].filter(function (k) { const h = L(m, k).hump || {}; return h.height >= 0.1 && h.prom >= 0.05; }); return res(v.length >= 1, v.join(', ') || 'none'); } },
    { id: 'brugada.type1', title: 'Coved ST elevation V1-V2', rule: 'Brugada type 1: ST elevation of 0.2 mV (2 mm) or more at the J point in V1 or V2, sloping down (coved) into a negative T.', source: 'priori2013',
      check: function (m) { const ok = ['V1', 'V2'].some(function (k) { const l = L(m, k); return l.stJ >= 0.2 && l.st60 < l.stJ && l.tMin <= -0.05; }); return res(ok, 'V1 J ' + fmt(L(m, 'V1').stJ, 2) + ', T ' + fmt(L(m, 'V1').tMin, 2) + ' mV'); } },
    { id: 'brugada.local', title: 'Left precordial leads spared', rule: 'The coving belongs to the right precordial leads: no ST elevation of 0.1 mV or more in V5-V6.', source: 'priori2013',
      check: function (m) { return res(L(m, 'V5').stJ < 0.1 && L(m, 'V6').stJ < 0.1, 'V5 ' + fmt(L(m, 'V5').stJ, 2) + ' mV'); } },
    { id: 'arvc.t', title: 'T inverted V1-V3, QRS under 120 ms', rule: 'ARVC major criterion: inverted T waves in V1, V2 and V3 in someone over 14, without complete RBBB (here: no wide QRS with an S wave in I and V6; the epsilon wave itself can lengthen the measured QRS).', source: 'marcus2010',
      check: function (m) { const ok = ['V1', 'V2', 'V3'].every(function (k) { return L(m, k).tMin < -0.05 && L(m, k).tMax < 0.05; }); const rbbb = m.qrs >= 120 && L(m, 'I').s >= 0.1 && L(m, 'V6').s >= 0.1; return res(ok && !rbbb, 'V1-V3 T ' + ['V1', 'V2', 'V3'].map(function (k) { return fmt(L(m, k).tMin, 2); }).join(', ') + ' mV'); } },
    { id: 'arvc.epsilon', title: 'Epsilon wave in V1-V2', rule: 'ARVC major criterion: a small, reproducible wave between the end of the QRS and the start of the T in V1-V3 (here a hump standing 0.04 mV or more in V1 or V2). CLINICIAN REVIEW', source: 'marcus2010',
      check: function (m) { const v = ['V1', 'V2'].filter(function (k) { return (L(m, k).hump || {}).prom >= 0.04; }); return res(v.length >= 1, v.join(', ') || 'none'); } },
    { id: 'hcm.q', title: 'Deep narrow Q waves laterally', rule: 'Pathological Q waves: Q/R ratio of 0.25 or more, or 40 ms or more, in two contiguous leads (here I-aVL or V5-V6). In HCM they are deep and narrow (septal hypertrophy).', source: 'drezner2017',
      check: function (m) { const qr = function (k) { const l = L(m, k); return l.q && l.r > 0 ? l.q.amp / l.r : 0; }; const pairs = [['I', 'aVL'], ['V5', 'V6']].filter(function (p) { return qr(p[0]) >= 0.25 && qr(p[1]) >= 0.25; }); return res(pairs.length >= 1, 'Q/R I ' + fmt(qr('I'), 2) + ', aVL ' + fmt(qr('aVL'), 2) + ', V5 ' + fmt(qr('V5'), 2) + ', V6 ' + fmt(qr('V6'), 2)); } },
    { id: 'pe.s1q3t3', title: 'S1 Q3 T3', rule: 'Acute right heart strain: an S wave in I (here 0.15 mV or more), a Q wave in III and an inverted T in III. Insensitive and non-specific: its absence does not exclude pulmonary embolism.', source: 'konstantinides2019',
      check: function (m) { const ok = L(m, 'I').s >= 0.15 && /^[qQ]/.test(L(m, 'III').pattern || '') && L(m, 'III').t < 0; return res(ok, 'S in I ' + fmt(L(m, 'I').s, 2) + ' mV, III ' + L(m, 'III').pattern + ', T III ' + fmt(L(m, 'III').t, 2)); } },
    { id: 'pe.tv13', title: 'T inverted V1-V3', rule: 'Right ventricular strain: T-wave inversion in V1-V3 (or beyond).', source: 'konstantinides2019',
      check: function (m) { const ok = ['V1', 'V2', 'V3'].every(function (k) { return L(m, k).t < 0; }); return res(ok, ['V1', 'V2', 'V3'].map(function (k) { return fmt(L(m, k).t, 2); }).join(', ') + ' mV'); } },
    { id: 'peds.newborn', title: 'Newborn: right axis, R dominant in V1', rule: 'Newborn: right ventricle dominant, so the axis is rightward (here +90 to +180) and R exceeds S in V1. CLINICIAN REVIEW: limits vary by age in days.', source: 'rijnbeek2001',
      check: function (m) { return res(m.axis >= 90 && m.axis <= 180 && L(m, 'V1').r > L(m, 'V1').s, 'axis ' + fmt(m.axis) + ', V1 R ' + fmt(L(m, 'V1').r, 2) + ' / S ' + fmt(L(m, 'V1').s, 2)); } },
    { id: 'peds.newbornRate', title: 'Newborn rate 110-180 bpm', rule: 'A healthy newborn’s heart rate sits roughly between 110 and 180 per minute. CLINICIAN REVIEW: approximate limits.', source: 'rijnbeek2001',
      check: function (m) { return res(m.rate >= 110 && m.rate <= 180, fmt(m.rate) + ' bpm'); } },
    { id: 'peds.childRate', title: 'Child rate 75-130 bpm', rule: 'A healthy young child (about 3-5 years): heart rate roughly 75-130 per minute, axis roughly 0 to +110. CLINICIAN REVIEW: approximate limits.', source: 'rijnbeek2001',
      check: function (m) { return res(m.rate >= 75 && m.rate <= 130 && m.axis >= 0 && m.axis <= 110, fmt(m.rate) + ' bpm, axis ' + fmt(m.axis)); } },

    // ---------- electrolytes ----------
    { id: 'k.peaked', title: 'Tall, narrow T', rule: 'Hyperkalaemia: tall, narrow, peaked T waves; here T of 1.0 mV (10 mm) or more in a precordial lead. CLINICIAN REVIEW', source: 'diercks2004',
      check: function (m) { const t = Math.max(L(m, 'V2').t, L(m, 'V3').t, L(m, 'V4').t); return res(t >= 1.0, fmt(t, 2) + ' mV'); } },
    { id: 'k.wide', title: 'QRS widens', rule: 'Worsening hyperkalaemia: P flattens and the QRS widens to 120 ms or more.', source: 'diercks2004',
      check: function (m) { return res(m.qrs >= 120, fmt(m.qrs) + ' ms'); } },
    { id: 'k.sine', title: 'Sine wave', rule: 'Severe hyperkalaemia: no P waves and a very wide QRS (here 160 ms or more) merging into the T wave. CLINICIAN REVIEW', source: 'diercks2004',
      check: function (m) { return res(m.qrs >= 160 && m.rhythm.pCount === 0, fmt(m.qrs) + ' ms, P waves ' + m.rhythm.pCount); } },
    { id: 'k.u', title: 'U wave taller than T', rule: 'Hypokalaemia: U wave of 0.1 mV (1 mm) or more in V2 or V3, taller than the T wave in the same lead.', source: 'diercks2004',
      check: function (m) { const ok = ['V2', 'V3'].some(function (k) { return L(m, k).u >= 0.1 && L(m, k).u > L(m, k).t; }); return res(ok, 'V2 U ' + fmt(L(m, 'V2').u, 2) + ' / T ' + fmt(L(m, 'V2').t, 2) + ' mV'); } },
    { id: 'ca.longST', title: 'Long ST, normal T', rule: 'Hypocalcaemia: the QT lengthens through a longer ST segment while the T wave itself stays normal width (here T peak to end under 120 ms). CLINICIAN REVIEW', source: 'diercks2004',
      check: function (m) { return res(m.tPeakToEnd < 120 && m.jtPeak > 250, 'J to T peak ' + fmt(m.jtPeak) + ' ms, T peak to end ' + fmt(m.tPeakToEnd) + ' ms'); } },
    { id: 'ca.shortST', title: 'Short ST segment', rule: 'Hypercalcaemia: the ST segment shortens or disappears, so the T wave starts almost at the J point (here J to T peak under 150 ms). CLINICIAN REVIEW', source: 'diercks2004',
      check: function (m) { return res(m.jtPeak < 150, 'J to T peak ' + fmt(m.jtPeak) + ' ms'); } },

    // ---------- technique ----------
    { id: 'reversal.lara', title: 'Lead I upside down', rule: 'Left/right arm cable reversal: P, QRS and T all inverted in lead I, with an upright P in aVR.', source: 'batchvarov2007',
      check: function (m) { return res(L(m, 'I').p < 0 && L(m, 'I').area < 0 && L(m, 'I').t < 0 && L(m, 'aVR').p > 0, 'I: P ' + fmt(L(m, 'I').p, 2) + ', aVR P ' + fmt(L(m, 'aVR').p, 2) + ' mV'); } }
  ];

  const BY_ID = {};
  LIST.forEach(function (c) { if (BY_ID[c.id]) throw new Error('Duplicate criterion ' + c.id); BY_ID[c.id] = c; });

  // Interval formulas shown in the UI.
  const QTC = {
    bazett: { label: 'Bazett', formula: 'QT / sqrt(RR in s)', source: 'bazett1920' },
    fridericia: { label: 'Fridericia', formula: 'QT / cube root(RR in s)', source: 'fridericia1920' }
  };

  function evaluate(ids, m, ctx) {
    return ids.map(function (id) {
      const c = BY_ID[id];
      if (!c) throw new Error('Unknown criterion ' + id);
      let r;
      try { r = c.check(m, ctx || {}); } catch (e) { r = { pass: false, value: 'could not measure' }; }
      return { id: id, title: c.title, rule: c.rule, source: c.source, sourceText: SOURCES[c.source], pass: r.pass, value: r.value };
    });
  }

  return { SOURCES: SOURCES, LIST: LIST, BY_ID: BY_ID, QTC: QTC, evaluate: evaluate };
});
