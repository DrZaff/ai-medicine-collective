/* curriculum/topics: the lessons of Tiers 1-5.

   Each topic: { id, tier, title, short, presets (strips to study, first is the
   main one), focus { lead, phase, note } (where the vector view explains it),
   teach (paragraphs), criteria (ids in criteria.js, shown with their sources),
   vignette (an invented case: no real patient is behind any of them),
   next { points, sources } ("What would you do next?": a pointer, not a
   protocol), confusers (presets offered as wrong answers), concepts (written
   questions, each with the reason and where to look) }.

   Management pointers summarise the cited guidelines from the authors'
   knowledge on 2026-12-03; doses and thresholds must be checked against the
   current guideline by a physician before release. CLINICIAN REVIEW */
Vector.define('curriculum/topics', [], function () {
  'use strict';

  // Short answer labels for diagnosis questions (the preset titles give too much away).
  const LABELS = {
    'normal': 'Normal sinus rhythm', 'sinus-brady': 'Sinus bradycardia', 'sinus-tachy': 'Sinus tachycardia',
    'sinus-arrhythmia': 'Sinus arrhythmia', 'early-repol': 'Early repolarisation pattern', 'athlete': "Athlete's heart",
    'juvenile-t': 'Juvenile T-wave pattern', 'avb1': 'First-degree AV block', 'mobitz1': 'Mobitz I (Wenckebach)',
    'mobitz2': 'Mobitz II', 'avb-2to1': '2:1 AV block', 'chb': 'Complete heart block', 'chb-junctional': 'Complete heart block',
    'rbbb': 'Right bundle branch block', 'lbbb': 'Left bundle branch block', 'lafb': 'Left anterior fascicular block',
    'lpfb': 'Left posterior fascicular block', 'bifascicular': 'Bifascicular block', 'trifascicular': "Bifascicular block with first-degree AV block",
    'af': 'Atrial fibrillation', 'flutter': 'Atrial flutter', 'mat': 'Multifocal atrial tachycardia', 'avnrt': 'AVNRT',
    'avrt': 'Orthodromic AVRT', 'wpw': 'Wolff-Parkinson-White pattern', 'pac': 'Premature atrial complexes',
    'pvc': 'Premature ventricular complexes', 'junctional': 'Junctional rhythm', 'vt': 'Ventricular tachycardia',
    'svt-aberrant': 'SVT with aberrancy', 'torsades': 'Torsades de pointes', 'vf': 'Ventricular fibrillation',
    'asystole': 'Asystole', 'paced': 'Ventricular pacing', 'paced-ddd': 'Dual-chamber pacing', 'lvh': 'Left ventricular hypertrophy',
    'rvh': 'Right ventricular hypertrophy', 'long-qt': 'Long QT', 'stemi-inferior': 'Inferior STEMI', 'stemi-anterior': 'Anterior STEMI',
    'stemi-lateral': 'Lateral STEMI', 'stemi-posterior': 'Posterior STEMI', 'stemi-rv': 'Inferior STEMI with right ventricular infarct',
    'wellens-a': 'Wellens pattern (type A)', 'wellens-b': 'Wellens pattern (type B)', 'dewinter': 'de Winter T waves',
    'lbbb-concordant': 'LBBB with concordant ST elevation', 'lbbb-smith': 'LBBB with excessive discordant ST elevation',
    'pericarditis': 'Acute pericarditis', 'lv-aneurysm': 'LV aneurysm (old anterior infarct)', 'takotsubo': 'Takotsubo cardiomyopathy',
    'hyperk-peaked': 'Hyperkalaemia', 'hyperk-wide': 'Hyperkalaemia', 'hyperk-sine': 'Severe hyperkalaemia (sine wave)',
    'hypok': 'Hypokalaemia', 'hypoca': 'Hypocalcaemia', 'hyperca': 'Hypercalcaemia', 'lae': 'Left atrial abnormality',
    'digoxin': 'Digoxin effect', 'tca': 'Sodium-channel blocker toxicity (tricyclic)', 'hypothermia': 'Hypothermia',
    'brugada': 'Brugada pattern (type 1)', 'arvc': 'Arrhythmogenic RV cardiomyopathy', 'hcm': 'Hypertrophic cardiomyopathy',
    'pe': 'Acute right heart strain (PE)', 'peds-newborn': 'Normal newborn ECG', 'peds-child': 'Normal young child ECG'
  };

  const TIERS = [
    { n: 1, title: 'Foundations', blurb: 'How to read any ECG, where each lead looks from, and the normal patterns that are not disease.' },
    { n: 2, title: 'Rhythms', blurb: 'Fast, slow, early and chaotic: from sinus variants to cardiac arrest.' },
    { n: 3, title: 'Conduction', blurb: 'Where the signal is delayed or stopped, and what that means for the patient.' },
    { n: 4, title: 'Ischaemia', blurb: 'STEMI by territory, the walls the 12 leads miss, occlusions without ST elevation, infarction in LBBB, and the mimics.' },
    { n: 5, title: 'Everything else', blurb: 'Electrolytes, drugs and toxins, cold, inherited and structural disease, pulmonary embolism and children by age.' }
  ];

  const T = [
    // ======================= TIER 1: FOUNDATIONS =======================
    { id: 'systematic-read', tier: 1, title: 'The systematic read', short: 'Rate, rhythm, axis, intervals, P, QRS, ST, T: every time, in order.',
      presets: ['normal', 'sinus-brady', 'sinus-tachy'],
      focus: { lead: 'II', phase: 'qrs', note: 'Lead II runs along the normal mean QRS direction, so the QRS loop points almost straight at it.' },
      teach: [
        'Read every ECG in the same order, even when one finding jumps out: the first abnormality you see is rarely the only one. Rate, rhythm, axis, intervals (PR, QRS, QT), then P waves, QRS complexes, ST segments and T waves.',
        'Rate: at 25 mm/s, 300 divided by the number of large squares between two R waves, or the number of QRS complexes in the 10-second strip times 6 when the rhythm is irregular. Rhythm: is there a P before every QRS, a QRS after every P, and is the R-R regular?',
        'Intervals: PR 120-200 ms (3-5 small squares), QRS under 110 ms, QTc under about 450 ms in men and 460 ms in women. Measure the QT in the lead with the longest one, usually II or V2-V3.',
        'All of it is one vector in time. The P loop is the atria, the QRS loop the ventricles depolarising, the T loop the ventricles recovering. Each lead is a shadow of that vector on its own axis: positive when the vector points toward the lead, negative when it points away.'
      ],
      criteria: ['rate.normal', 'rhythm.regular', 'p.sinus', 'pr.normal', 'qrs.narrow', 'axis.normal', 'qtc.normal'],
      vignette: 'Invented case: a 34-year-old has a pre-operative ECG before a knee operation. They feel well. The resident on the ward has 60 seconds and wants to be sure nothing is missed.',
      next: { points: [
        'Compare with a previous ECG whenever one exists: "new" changes the meaning of almost every finding.',
        'Interpret the ECG with the clinical question in mind; a normal ECG does not rule out acute coronary syndrome, and serial ECGs are part of chest pain work-up.'
      ], sources: ['kligfield2007', 'mason2007'] },
      confusers: ['sinus-brady', 'sinus-tachy', 'avb1', 'sinus-arrhythmia'],
      concepts: [
        { q: 'The R-R interval is 4 large squares at 25 mm/s. What is the rate?', options: ['75 bpm', '60 bpm', '100 bpm', '50 bpm'], answer: 0,
          why: '300 / 4 = 75. One large square is 200 ms, so 4 squares is 800 ms, and 60 / 0.8 s = 75 per minute.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'Which interval is measured from the start of the P wave to the start of the QRS?', options: ['PR interval', 'PR segment', 'QT interval', 'RR interval'], answer: 0,
          why: 'The PR interval includes the P wave itself: atrial depolarisation plus the AV node delay. The PR segment is only the flat part after the P.', focus: { lead: 'II', phase: 'p' } },
        { q: 'A lead records a positive deflection when the heart vector points...', options: ['toward that lead\'s positive pole', 'away from that lead', 'at right angles to that lead', 'toward the right arm'], answer: 0,
          why: 'Each lead is the projection (dot product) of the heart vector on the lead\'s axis. Pointing toward the positive pole gives a positive deflection; at right angles gives none.', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    { id: 'lead-geometry', tier: 1, title: 'Lead geometry', short: 'Six limb leads in the frontal plane, six chest leads in the horizontal plane.',
      presets: ['normal'],
      focus: { lead: 'aVL', phase: 'qrs', note: 'Watch the QRS loop sweep past aVL at -30 degrees: early forces point toward it, later ones away.' },
      teach: [
        'The limb leads look at the heart in the frontal plane from six angles 30 degrees apart (the hexaxial system): I at 0, II at +60, III at +120, aVF at +90, aVL at -30 and aVR at -150 degrees.',
        'The chest leads look in the horizontal plane, from V1 at the right sternal edge round to V6 in the left mid-axillary line. Normally the QRS is mostly negative in V1 and mostly positive in V6; the lead where it turns from mostly negative to mostly positive is the transition, usually V3 or V4.',
        'Contiguous leads look at the same territory: II, III and aVF (inferior), I, aVL, V5 and V6 (lateral), V1 to V4 (septal and anterior). aVR looks into the cavity from the right shoulder, so in a normal ECG everything in it is negative.',
        'Lead I = LA - RA, II = LL - RA, III = LL - LA, so II = I + III (Einthoven). Swapping two cables does not change the heart; it changes which projection you are reading.'
      ],
      criteria: ['axis.normal'],
      vignette: 'Invented case: a medical student asks why aVR is "always upside down" on a normal tracing. The resident turns the vector view to the frontal plane to show them.',
      next: { points: [
        'When a finding fits no anatomy (for example, lead I completely inverted with an upright P in aVR), suspect cable reversal and repeat the ECG before diagnosing disease.'
      ], sources: ['batchvarov2007', 'kligfield2007'] },
      confusers: ['reversal', 'lafb', 'lpfb', 'rvh'],
      concepts: [
        { q: 'Which three leads look at the inferior wall?', options: ['II, III and aVF', 'I, aVL and V6', 'V1, V2 and V3', 'aVR, V1 and III'], answer: 0,
          why: 'II (+60), III (+120) and aVF (+90) all point downward toward the diaphragmatic surface of the heart.', focus: { lead: 'aVF', phase: 'qrs' } },
        { q: 'In a normal ECG, the QRS in aVR is...', options: ['mostly negative', 'mostly positive', 'isoelectric', 'absent'], answer: 0,
          why: 'aVR sits at -150 degrees, almost opposite the normal mean QRS at about +60, so the QRS points away from it.', focus: { lead: 'aVR', phase: 'qrs' } },
        { q: 'Lead I measures +0.4 mV and lead III +0.6 mV at the same instant. Lead II is...', options: ['+1.0 mV', '+0.2 mV', '-0.2 mV', '+0.5 mV'], answer: 0,
          why: 'Einthoven\'s law: II = I + III at every instant, because (LL - RA) = (LA - RA) + (LL - LA).', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    { id: 'axis', tier: 1, title: 'Axis from I and aVF', short: 'Two leads give the quadrant; the most isoelectric lead gives the angle.',
      presets: ['normal', 'lafb', 'lpfb', 'rvh'],
      focus: { lead: 'I', phase: 'qrs', note: 'Lead I says left or right, aVF says up or down. Drag the arrow in the frontal plane and watch both change sign.' },
      teach: [
        'Lead I is horizontal (0 degrees) and aVF vertical (+90). A positive QRS in both puts the axis between 0 and +90: normal. Positive in I and negative in aVF: between 0 and -90, so look at II; if II is also mostly negative, the axis is beyond -30 and that is left axis deviation.',
        'Negative in I and positive in aVF: right axis deviation (+90 to +180). Negative in both: extreme axis (northwest), which in an adult suggests ventricular rhythm or cable reversal.',
        'For the exact angle, find the limb lead whose QRS is most isoelectric (as much up as down): the axis is at right angles to it, on the side of the leads where the QRS is positive.',
        'Causes of left axis deviation: left anterior fascicular block, inferior myocardial infarction, ventricular pacing and some LVH. Right axis deviation: RV hypertrophy or strain, left posterior fascicular block, lateral infarction, and it is normal in infants and young children.'
      ],
      criteria: ['axis.normal', 'axis.lafb', 'axis.lpfb', 'axis.rvh'],
      vignette: 'Invented case: a 61-year-old with hypertension has a routine ECG. The QRS is positive in I and negative in II, III and aVF. Their old ECG from three years ago looked the same.',
      next: { points: [
        'Isolated left anterior fascicular block needs no treatment; look for the company it keeps (bundle branch block, long PR, structural heart disease).',
        'New right axis deviation with tachycardia and dyspnoea should make you think of acute right heart strain, such as pulmonary embolism.',
        'Before calling left posterior fascicular block, exclude right ventricular hypertrophy and lateral infarction.'
      ], sources: ['surawicz2009', 'hancock2009'] },
      confusers: ['normal', 'lafb', 'lpfb', 'rvh'],
      concepts: [
        { q: 'QRS positive in I, negative in aVF and negative in II. The axis is...', options: ['Left axis deviation (beyond -30)', 'Normal', 'Right axis deviation', 'Extreme (northwest) axis'], answer: 0,
          why: 'Positive I and negative aVF put the axis between 0 and -90. Negative II (axis +60, perpendicular at -30) places it beyond -30: left axis deviation.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'The QRS is isoelectric in aVL (-30) and positive in II. The axis is about...', options: ['+60', '-30', '+150', '-120'], answer: 0,
          why: 'The axis is perpendicular to the isoelectric lead: -30 + 90 = +60, on the side where II is positive.', focus: { lead: 'aVL', phase: 'qrs' } },
        { q: 'Which of these does NOT cause right axis deviation?', options: ['Left anterior fascicular block', 'RV hypertrophy', 'Left posterior fascicular block', 'Normal infant ECG'], answer: 0,
          why: 'LAFB pushes the late forces up and to the left, giving left axis deviation (-45 to -90).', focus: { lead: 'aVF', phase: 'qrs' } }
      ] },

    { id: 'adult-variants', tier: 1, title: "Early repolarisation and athlete's heart", short: 'Findings in healthy, fit hearts that should not start a work-up on their own.',
      presets: ['early-repol', 'athlete'],
      focus: { lead: 'V4', phase: 'st', note: 'In early repolarisation the ST vector points the same way as the QRS and T: compare it with the injury vector of a STEMI.' },
      teach: [
        'The early repolarisation pattern is J-point elevation of 0.1 mV or more in two contiguous inferior or lateral leads, with a notch or slur at the end of the QRS. It is common in young, fit people, especially men, and usually comes with tall, concordant T waves and a slow sinus rate.',
        'What it is not: ST elevation with reciprocal depression (other than in aVR and V1), dynamic change over minutes, or ST elevation that is convex and territorial. Those point to injury.',
        'Regular endurance training changes the ECG. The international athlete criteria list as normal: sinus bradycardia (30 bpm or more), sinus arrhythmia, first-degree AV block (PR up to 400 ms), Mobitz I, isolated QRS voltage for LVH, incomplete RBBB, early repolarisation and juvenile T waves under 16.',
        'They list as abnormal, needing work-up even in an athlete: T inversion beyond V2 in adults (except V1-V4 inversion after J-point elevation and convex ST elevation, a normal pattern in some Black athletes), ST depression, pathological Q waves, complete LBBB, QRS of 140 ms or more, Mobitz II or complete heart block, pre-excitation, long QT, and Brugada type 1.'
      ],
      criteria: ['er.j', 'er.notch', 'st.noDepression', 'lvh.sokolow', 'pr.long'],
      vignette: 'Invented case: a 22-year-old college rower has a screening ECG. Rate 46, PR 214 ms, tall QRS voltage and J-point notching in V4-V6. They have no symptoms and no family history of sudden death.',
      next: { points: [
        'Isolated training-related findings in an asymptomatic athlete need no further tests.',
        'Any abnormal finding from the international criteria, symptoms such as exertional syncope or chest pain, or a family history of sudden cardiac death, needs evaluation (often echocardiography and cardiology review).',
        'Early repolarisation with unexplained syncope or a family history of sudden death deserves specialist review; the pattern alone in an asymptomatic person does not.'
      ], sources: ['drezner2017', 'macfarlane2015'] },
      confusers: ['stemi-inferior', 'stemi-anterior', 'lvh', 'normal'],
      concepts: [
        { q: 'Which finding in an athlete is NOT a normal training effect?', options: ['ST depression in V5-V6', 'Sinus bradycardia at 44 bpm', 'First-degree AV block (PR 230 ms)', 'Isolated Sokolow-Lyon LVH voltage'], answer: 0,
          why: 'ST depression is never a training effect: it needs evaluation. The others are on the list of normal training-related findings.', focus: { lead: 'V5', phase: 'st' } },
        { q: 'Early repolarisation is defined by J-point elevation in...', options: ['two contiguous inferior or lateral leads', 'V1 and V2 only', 'aVR only', 'any single lead'], answer: 0,
          why: 'The 2015 consensus definition uses the inferior and lateral leads and excludes V1-V3, where J elevation has other meanings (Brugada pattern, normal male pattern).', focus: { lead: 'II', phase: 'st' } }
      ] },

    { id: 'peds-variants', tier: 1, title: "Children's ECGs: juvenile T waves and sinus arrhythmia", short: 'For Med/Peds: what changes with age and is still normal.',
      presets: ['juvenile-t', 'sinus-arrhythmia'],
      focus: { lead: 'V2', phase: 't', note: 'In the juvenile pattern the T loop points backward, so the right chest leads see it moving away.' },
      teach: [
        'Normal values change with age. Heart rate is faster in children; the axis starts rightward in the newborn (right ventricular dominance) and moves left through childhood; intervals are shorter. Use age-specific limits (for example Rijnbeek 2001) rather than adult numbers.',
        'In children the T wave is normally inverted in V1 and often in V2 and V3 (the juvenile pattern). An upright T in V1 after the first week of life until adolescence can be a sign of right ventricular hypertrophy.',
        'The juvenile pattern usually fades during adolescence. In athletes under 16, T inversion in V1 to V3 is regarded as normal; beyond V3, or after 16, it needs evaluation.',
        'Sinus arrhythmia is the normal rise in heart rate with each breath in and fall with each breath out. It is most marked in children and young adults; the P waves and PR stay identical, which separates it from wandering atrial pacemakers and atrial ectopy.'
      ],
      criteria: ['juvenile.t', 'sinus.arrhythmia', 'p.sinus'],
      vignette: 'Invented case: a 9-year-old has an ECG before starting a stimulant for ADHD. The family is worried by the computer report "T wave abnormality, consider anterior ischaemia". The rhythm also speeds and slows with breathing.',
      next: { points: [
        'An isolated juvenile T pattern and sinus arrhythmia in a well child need no further tests. Read the ECG yourself: computer statements often use adult criteria.',
        'Refer when T inversion extends beyond V3, appears with symptoms (exertional syncope, chest pain), a murmur, or a family history of cardiomyopathy or sudden death.'
      ], sources: ['rijnbeek2001', 'drezner2017'] },
      confusers: ['stemi-anterior', 'rvh', 'normal', 'sinus-brady'],
      concepts: [
        { q: 'In a healthy 8-year-old, the T wave in V1 is usually...', options: ['inverted', 'upright and tall', 'absent', 'peaked'], answer: 0,
          why: 'The T in V1 is inverted from the first week of life through childhood. An upright T in V1 in that window can point to RV hypertrophy.', focus: { lead: 'V1', phase: 't' } },
        { q: 'What separates sinus arrhythmia from a wandering atrial pacemaker?', options: ['The P waves keep one shape', 'The rate varies', 'The QRS is narrow', 'It is faster on inspiration'], answer: 0,
          why: 'In sinus arrhythmia every P comes from the sinus node, so its shape and the PR stay the same; only the timing varies.', focus: { lead: 'II', phase: 'p' } }
      ] },

    // ======================= TIER 2: RHYTHMS =======================
    { id: 'sinus-variants', tier: 2, title: 'Sinus rhythm and its variants', short: 'Sinus bradycardia, sinus tachycardia and sinus arrhythmia.',
      presets: ['sinus-tachy', 'sinus-brady', 'sinus-arrhythmia'],
      focus: { lead: 'II', phase: 'p', note: 'The sinus P loop points down and to the left, so P is upright in I and II and inverted in aVR.' },
      teach: [
        'Sinus rhythm means each beat starts in the sinus node: a P wave upright in I and II and inverted in aVR (P axis 0 to +75), before every QRS, with a constant PR.',
        'Sinus tachycardia (over 100) is almost always a response: pain, fever, hypovolaemia, anaemia, hypoxia, sepsis, pulmonary embolism, thyrotoxicosis, drugs or withdrawal. The rate rises and falls gradually, and rarely exceeds 220 minus the age.',
        'Sinus bradycardia is normal in sleep and in trained people; otherwise think of drugs (beta-blockers, calcium-channel blockers, digoxin), hypothyroidism, raised intracranial pressure, hypothermia and sinus node disease.',
        'At fast rates the P can sit on the preceding T wave; at very fast rates sinus tachycardia can look like SVT. A sudden start and stop, or a rate that does not change at all, favour re-entry.'
      ],
      criteria: ['p.sinus', 'rate.tachy', 'rate.brady', 'sinus.arrhythmia'],
      vignette: 'Invented case: a 72-year-old on day 2 after a hip replacement has a heart rate of 122. They are short of breath and their oxygen saturation has dropped. The ECG shows upright P waves in II before every QRS.',
      next: { points: [
        'Sinus tachycardia: treat the cause, not the rate. Look for hypovolaemia, bleeding, sepsis, pain, hypoxia and pulmonary embolism.',
        'Symptomatic bradycardia (hypotension, altered mental state, signs of shock, ischaemic chest pain, acute heart failure): atropine first, then transcutaneous pacing or an adrenaline or dopamine infusion if it fails (ACLS bradycardia algorithm).',
        'Asymptomatic sinus bradycardia needs no treatment; review the drug list.'
      ], sources: ['panchal2020', 'kusumoto2018'] },
      confusers: ['avnrt', 'flutter', 'junctional', 'mat'],
      concepts: [
        { q: 'A 70-year-old has a regular narrow tachycardia at 150 after surgery. Why should atrial flutter cross your mind?', options: ['Flutter at 300 with 2:1 block runs at 150', 'Flutter is always irregular', 'Flutter only occurs in the young', 'Sinus tachycardia never reaches 150'], answer: 0,
          why: 'Typical flutter has an atrial rate near 300; with 2:1 conduction the ventricles beat at 150. One flutter wave can hide in the T wave, so look for a second one.', focus: { lead: 'II', phase: 'p' } },
        { q: 'Which is NOT a usual cause of sinus bradycardia?', options: ['Hyperthyroidism', 'Beta-blockers', 'Hypothermia', 'Raised intracranial pressure'], answer: 0,
          why: 'Hyperthyroidism speeds the sinus node. Hypothyroidism slows it.', focus: { lead: 'II', phase: 'p' } }
      ] },

    { id: 'af', tier: 2, title: 'Atrial fibrillation', short: 'Irregularly irregular, with no organised P waves.',
      presets: ['af'],
      focus: { lead: 'V1', phase: 'p', note: 'Between beats the vector wanders in small, shapeless loops: fibrillation waves, not P waves.' },
      teach: [
        'In atrial fibrillation the atria are activated by many wandering wavelets at 350-600 per minute. There are no P waves, only a fine or coarse wavy baseline best seen in V1 and II.',
        'The AV node lets through an unpredictable share of these impulses, so the R-R intervals are irregularly irregular: no two in a row are reliably the same. The QRS itself is normal unless there is bundle branch block or pre-excitation.',
        'A very fast, irregular, wide and bizarre AF (rates over 250 in places, changing QRS width) suggests pre-excitation: AF conducting down an accessory pathway.',
        'Irregularly irregular rhythms that are not AF: multifocal atrial tachycardia (distinct P waves) and sinus rhythm with frequent ectopics.'
      ],
      criteria: ['af.pattern', 'qrs.narrow'],
      vignette: 'Invented case: a 78-year-old presents with palpitations for two days. BP 128/76. Heart rate about 112 and irregular. They have hypertension and diabetes.',
      next: { points: [
        'Unstable (hypotension, ischaemia, acute heart failure, shock): synchronised cardioversion.',
        'Stable: rate control with a beta-blocker or a non-dihydropyridine calcium-channel blocker (avoid the latter in heart failure with reduced ejection fraction); consider rhythm control, especially early in the illness.',
        'Assess stroke risk (CHA2DS2-VASc is still the common tool) and bleeding risk; anticoagulate when the annual stroke risk is high enough, usually with a DOAC.',
        'Pre-excited AF: avoid AV-nodal blockers (adenosine, beta-blockers, calcium-channel blockers, digoxin); use cardioversion or procainamide or ibutilide.'
      ], sources: ['joglar2023', 'page2015'] },
      confusers: ['mat', 'flutter', 'pac', 'sinus-arrhythmia'],
      concepts: [
        { q: 'Which lead usually shows fibrillation waves best?', options: ['V1', 'aVL', 'V6', 'I'], answer: 0,
          why: 'V1 sits close to the right atrium and looks along the axis of much atrial activity, so f waves are often clearest there (and in II).', focus: { lead: 'V1', phase: 'p' } },
        { q: 'AF with a very fast, irregular, wide and changing QRS. Which drug should you avoid?', options: ['Any AV-nodal blocker, e.g. diltiazem', 'Procainamide', 'Synchronised cardioversion', 'Ibutilide'], answer: 0,
          why: 'This is pre-excited AF. Blocking the AV node pushes more impulses down the accessory pathway and can cause VF.', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    { id: 'flutter', tier: 2, title: 'Atrial flutter', short: 'A sawtooth at about 300 per minute, conducted in a ratio.',
      presets: ['flutter'],
      focus: { lead: 'II', phase: 'p', note: 'Typical flutter turns counter-clockwise round the tricuspid valve: the wave runs up the septum, so inferior leads see it moving away.' },
      teach: [
        'Typical (cavotricuspid isthmus-dependent) flutter is one large re-entrant circuit around the tricuspid valve. The atria fire at about 240-350 per minute, usually near 300.',
        'Counter-clockwise flutter, the common form, gives negative sawtooth waves in II, III and aVF with no flat baseline between them, and positive flutter waves in V1.',
        'The AV node conducts in a ratio: 2:1 (ventricular rate about 150), 3:1, 4:1 (about 75), or variably, which makes the rhythm irregular in a patterned way. A regular narrow tachycardia at 150 is flutter until proven otherwise.',
        'Turn the ECG upside down or look at the inferior leads to see the sawtooth; adenosine or vagal manoeuvres slow the ventricular response briefly and unmask the waves without stopping the flutter.'
      ],
      criteria: ['flutter.rate', 'qrs.narrow'],
      vignette: 'Invented case: a 66-year-old with COPD notices palpitations. The ECG shows narrow complexes at a varying rate and a sawtooth baseline in II, III and aVF.',
      next: { points: [
        'Unstable: synchronised cardioversion (flutter often converts at lower energy than AF).',
        'Stable: rate control (beta-blocker or non-dihydropyridine calcium-channel blocker) is often harder than in AF; cardioversion is effective.',
        'Anticoagulation follows the same rules as atrial fibrillation.',
        'Recurrent typical flutter: catheter ablation of the cavotricuspid isthmus is first-line and usually curative.'
      ], sources: ['page2015', 'joglar2023'] },
      confusers: ['af', 'sinus-tachy', 'mat', 'avnrt'],
      concepts: [
        { q: 'Typical flutter at 300 per minute with 2:1 block. The ventricular rate is...', options: ['150', '300', '100', '75'], answer: 0,
          why: 'Every second flutter wave conducts: 300 / 2 = 150 per minute.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'In typical counter-clockwise flutter, the flutter waves in II, III and aVF are...', options: ['negative, sawtooth', 'positive and rounded', 'absent', 'only seen in aVL'], answer: 0,
          why: 'The wavefront runs up the interatrial septum, away from the inferior leads, so they record negative flutter waves.', focus: { lead: 'III', phase: 'p' } }
      ] },

    { id: 'mat', tier: 2, title: 'Multifocal atrial tachycardia', short: 'Three or more P-wave shapes at over 100 per minute.',
      presets: ['mat'],
      focus: { lead: 'II', phase: 'p', note: 'Step through the beats: each P loop points a different way because each comes from a different focus.' },
      teach: [
        'Several atrial foci fire in turn. Each makes its own P-wave shape and its own PR interval, and the rate is over 100. The rhythm is irregular, which makes it easy to mistake for AF.',
        'The key: every QRS has a P wave in front of it, there is an isoelectric baseline between them, and you can count at least three distinct P morphologies in one lead.',
        'MAT is a marker of illness: classically decompensated COPD or other lung disease, but also hypoxia, heart failure, sepsis, hypomagnesaemia, hypokalaemia and theophylline toxicity.',
        'With a rate under 100 the same pattern is called wandering atrial pacemaker (multifocal atrial rhythm).'
      ],
      criteria: ['mat.p', 'rate.tachy'],
      vignette: 'Invented case: a 74-year-old with a COPD exacerbation is tachycardic at 115 on the respiratory ward. The monitor calls it "AF", but the 12-lead shows P waves of several shapes.',
      next: { points: [
        'Treat the underlying illness: oxygen, bronchodilators, infection, and correct potassium and magnesium.',
        'Cardioversion does not work and AV-nodal ablation is rarely needed.',
        'If rate control is needed, a non-dihydropyridine calcium-channel blocker, or a beta-blocker when there is no bronchospasm, may help.'
      ], sources: ['page2015'] },
      confusers: ['af', 'sinus-tachy', 'flutter', 'pac'],
      concepts: [
        { q: 'What separates MAT from atrial fibrillation?', options: ['Distinct P waves of at least three shapes before each QRS', 'An irregular rhythm', 'A rate over 100', 'A narrow QRS'], answer: 0,
          why: 'Both are irregular, fast and narrow. Only MAT has true P waves, each followed by a QRS, with a flat baseline between them.', focus: { lead: 'II', phase: 'p' } }
      ] },

    { id: 'svt', tier: 2, title: 'SVT: AVNRT and AVRT', short: 'Regular, narrow, sudden: re-entry through the AV node.',
      presets: ['avnrt', 'avrt'],
      focus: { lead: 'II', phase: 'qrs', note: 'In AVNRT atria and ventricles activate almost together, so the retrograde P loop hides inside the QRS loop.' },
      teach: [
        'Re-entrant SVT starts and stops suddenly and is strikingly regular, usually 150-250 per minute, with a narrow QRS unless there is bundle branch block.',
        'AVNRT, the commonest, uses two pathways inside the AV node. Atria and ventricles are activated almost simultaneously, so the retrograde P is hidden in the QRS or peeks out at its end as a pseudo-r\' in V1 or pseudo-S in the inferior leads.',
        'Orthodromic AVRT goes down the AV node and back up an accessory pathway. The retrograde P comes later, usually in the ST segment about 70 ms or more after the QRS (a short RP tachycardia with a visible P).',
        'In sinus rhythm the same patient may show pre-excitation (WPW pattern) if the pathway also conducts forward, or nothing at all if it conducts only backward (a concealed pathway).'
      ],
      criteria: ['svt.narrow', 'rate.tachy'],
      vignette: 'Invented case: a 27-year-old feels their heart "switch on" while lifting a box. Rate 180, regular, narrow QRS, BP 118/70. They have had shorter episodes before that stopped by themselves.',
      next: { points: [
        'Unstable: synchronised cardioversion.',
        'Stable: vagal manoeuvres first (the modified Valsalva with leg raise works best), then adenosine 6 mg rapid IV push with a flush, then 12 mg if needed. Record a rhythm strip while giving it.',
        'Children: vagal manoeuvres (ice to the face in infants), then adenosine 0.1 mg/kg (max 6 mg), then 0.2 mg/kg (max 12 mg).',
        'If adenosine fails or the SVT recurs: a non-dihydropyridine calcium-channel blocker or beta-blocker. Recurrent SVT: catheter ablation is first-line.'
      ], sources: ['page2015', 'panchal2020', 'topjian2020'] },
      confusers: ['sinus-tachy', 'flutter', 'af', 'vt'],
      concepts: [
        { q: 'Where is the retrograde P wave in typical AVNRT?', options: ['Hidden in or at the end of the QRS', 'Well before the QRS', 'In the middle of the T wave, 300 ms after the QRS', 'There is no atrial activation'], answer: 0,
          why: 'In typical (slow-fast) AVNRT the atria and ventricles are activated at nearly the same time, so the P falls inside the QRS.', focus: { lead: 'V1', phase: 'qrs' } },
        { q: 'A regular narrow tachycardia stops abruptly with adenosine. This makes which diagnosis likely?', options: ['AV-node-dependent re-entry (AVNRT or AVRT)', 'Atrial flutter', 'Sinus tachycardia', 'Atrial fibrillation'], answer: 0,
          why: 'Adenosine blocks the AV node for a few seconds. Re-entry that needs the AV node stops; flutter and atrial tachycardias only slow briefly; sinus tachycardia slows then returns.', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    { id: 'wpw', tier: 2, title: 'Wolff-Parkinson-White', short: 'Short PR, delta wave, wide QRS: the ventricles start early.',
      presets: ['wpw'],
      focus: { lead: 'V4', phase: 'qrs', note: 'The QRS loop starts with a slow, early segment pointing along the accessory pathway: the delta wave.' },
      teach: [
        'An accessory pathway (bundle of Kent) bypasses the AV node. The ventricle near it starts depolarising early and slowly, muscle to muscle: a short PR (under 120 ms) and a slurred upstroke, the delta wave.',
        'The rest of the ventricles are then activated normally through the His-Purkinje system, so the QRS is a fusion beat: wide (often over 110-120 ms) but with a normal end. The ST-T changes are secondary, pointing away from the delta wave.',
        'The delta wave direction tells you roughly where the pathway lies. A positive delta and R wave in V1 suggest a left-sided pathway; negative suggests right-sided.',
        'WPW pattern is the ECG finding; WPW syndrome is the pattern plus tachycardia. The danger is atrial fibrillation conducting rapidly down the pathway, which can degenerate into VF.'
      ],
      criteria: ['wpw.pr', 'wpw.delta', 'wpw.qrs'],
      vignette: 'Invented case: a 19-year-old has an ECG at a sports physical. PR 114 ms, QRS 142 ms with a slurred upstroke in most leads. They have never had palpitations.',
      next: { points: [
        'Symptomatic WPW: refer for electrophysiology study and catheter ablation.',
        'Asymptomatic pre-excitation: risk stratification (exercise test for abrupt loss of pre-excitation, or EP study) is reasonable, especially in athletes and high-risk occupations.',
        'Pre-excited AF: avoid AV-nodal blockers; cardioversion if unstable, procainamide or ibutilide if stable. Orthodromic AVRT can be treated like other SVT.'
      ], sources: ['page2015'] },
      confusers: ['lbbb', 'avb1', 'normal', 'rbbb'],
      concepts: [
        { q: 'In WPW, the PR shortens and the QRS widens. Why by about the same amount?', options: ['The delta wave takes the time the AV node delay would have', 'The QT lengthens', 'The P wave gets wider', 'The atria conduct faster'], answer: 0,
          why: 'Ventricular activation starts early through the pathway, during what would have been the PR segment, and that slow early part becomes the start of the QRS.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'Which drug is dangerous in pre-excited atrial fibrillation?', options: ['Verapamil', 'Procainamide', 'Ibutilide', 'Synchronised cardioversion'], answer: 0,
          why: 'Verapamil (and other AV-nodal blockers) can speed conduction down the accessory pathway and precipitate VF.', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    { id: 'junctional', tier: 2, title: 'Junctional rhythm', short: 'A narrow escape from the AV junction, with no P before it.',
      presets: ['junctional'],
      focus: { lead: 'II', phase: 'st', note: 'After the QRS a small loop points up and to the right: the atria activated backward from the junction.' },
      teach: [
        'When the sinus node slows or fails, the AV junction takes over at its intrinsic rate of 40-60 per minute. The QRS is narrow because the ventricles are activated normally from above.',
        'The atria are activated backward (retrograde), giving a P inverted in II, III and aVF. It can come just before the QRS with a short PR (under 120 ms), be hidden in the QRS, or follow it.',
        'An accelerated junctional rhythm (60-100) or junctional tachycardia (over 100) suggests a trigger: digoxin toxicity, myocarditis, cardiac surgery, inferior MI, or catecholamines.',
        'Junctional rhythm is a symptom of something else: the question is always why the sinus node is quiet.'
      ],
      criteria: ['junctional.p', 'qrs.narrow', 'rate.brady'],
      vignette: 'Invented case: an 81-year-old on digoxin and metoprolol is found to have a regular pulse of 48. The ECG shows narrow complexes with an inverted P just after each QRS in II.',
      next: { points: [
        'Look for the cause: AV-nodal and sinus-slowing drugs (beta-blockers, calcium-channel blockers, digoxin), inferior ischaemia, hyperkalaemia, sinus node disease.',
        'Symptomatic and unstable: follow the ACLS bradycardia algorithm (atropine, then pacing or an adrenaline or dopamine infusion).',
        'Suspected digoxin toxicity: check level and potassium; digoxin-specific antibody fragments for life-threatening toxicity.'
      ], sources: ['panchal2020', 'kusumoto2018'] },
      confusers: ['sinus-brady', 'chb', 'avnrt', 'avb-2to1'],
      concepts: [
        { q: 'A retrograde P wave in junctional rhythm is...', options: ['inverted in II, III and aVF', 'upright in II, III and aVF', 'always before the QRS with PR 160 ms', 'twice as wide as a sinus P'], answer: 0,
          why: 'The atria are activated from below, so the P vector points upward, away from the inferior leads.', focus: { lead: 'II', phase: 'st' } }
      ] },

    { id: 'ectopy', tier: 2, title: 'Premature beats: PACs and PVCs', short: 'Early beats, and what the pause after them tells you.',
      presets: ['pvc', 'pac'],
      focus: { lead: 'V1', phase: 'qrs', note: 'A PVC\'s QRS loop is large and slow and points away from its origin; its T loop points the opposite way.' },
      teach: [
        'A premature atrial complex (PAC) is an early P wave of a different shape, followed by a normal QRS. Because it usually resets the sinus node, the pause after it is less than compensatory. A very early PAC may not conduct (a blocked PAC) or conduct with aberrancy (a wide QRS).',
        'A premature ventricular complex (PVC) is an early, wide QRS (120 ms or more) with no P in front of it and a T wave pointing the other way. The sinus node keeps its schedule, so the pause after it is fully compensatory: pre plus post equals two sinus cycles.',
        'Patterns: bigeminy (every second beat), trigeminy (every third), couplets, and non-sustained VT (three or more in a row, lasting under 30 seconds).',
        'Where a PVC comes from shows in its shape. Left bundle branch block shape with an inferior axis points to the right ventricular outflow tract, the commonest site in a normal heart.'
      ],
      criteria: ['pvc.present', 'pvc.compensatory', 'pac.present', 'pac.noncomp'],
      vignette: 'Invented case: a 45-year-old feels "skipped beats" after a week of night shifts and a lot of coffee. Their ECG shows every third beat early, wide and without a P wave.',
      next: { points: [
        'PACs and infrequent PVCs in a normal heart are usually benign: reassure, reduce triggers (caffeine, alcohol, stimulants, sleep loss).',
        'Frequent PVCs: check potassium and magnesium, look for ischaemia and structural heart disease (echocardiogram), and measure the burden with ambulatory monitoring. A high burden (about 10% or more) can cause cardiomyopathy.',
        'Symptomatic or high-burden PVCs: beta-blockers or calcium-channel blockers, antiarrhythmics, or catheter ablation.'
      ], sources: ['alkhatib2017', 'page2015'] },
      confusers: ['af', 'mobitz1', 'sinus-arrhythmia', 'avb-2to1'],
      concepts: [
        { q: 'After a PVC, the R-R before plus the R-R after equal two normal cycles. This is called...', options: ['a full compensatory pause', 'a non-compensatory pause', 'sinus arrest', 'reset of the sinus node'], answer: 0,
          why: 'The PVC does not reach the sinus node, so the next sinus beat comes on time; the beat right after the PVC is blocked by refractory tissue.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'Why is the T wave of a PVC opposite its QRS?', options: ['Abnormal (secondary) repolarisation follows the slow activation', 'It is a sign of ischaemia', 'Hyperkalaemia', 'The QT is long'], answer: 0,
          why: 'Muscle-to-muscle activation makes the regions that depolarise first also repolarise first, so the T vector points opposite the QRS. This is expected, not ischaemia.', focus: { lead: 'V1', phase: 't' } }
      ] },

    { id: 'wct', tier: 2, title: 'Wide-complex tachycardia: VT or SVT with aberrancy?', short: 'Brugada and Vereckei criteria, and the safe default.',
      presets: ['vt', 'svt-aberrant'],
      focus: { lead: 'aVR', phase: 'qrs', note: 'In VT the loop starts by pointing up and to the right, toward aVR; with aberrancy it starts normally and only the end is slow.' },
      teach: [
        'A regular wide-complex tachycardia is VT until proven otherwise, especially in anyone with structural heart disease or previous MI, where about 80% of them are VT. Haemodynamic stability does not make it SVT.',
        'Brugada (1991): (1) no RS complex in any chest lead means VT; (2) an RS interval (R onset to S nadir) over 100 ms in any chest lead means VT; (3) AV dissociation means VT; (4) morphology criteria in V1-V2 and V6. If none is met, SVT with aberrancy is likely.',
        'Vereckei (2008), aVR only: (1) an initial R wave in aVR means VT; (2) an initial r or q wider than 40 ms means VT; (3) a notch on the downstroke of a negative-onset QRS means VT; (4) vi/vt of 1 or less (the voltage covered in the first 40 ms compared with the last 40 ms) means VT. Otherwise SVT.',
        'The logic of both: aberrancy starts normally through the His-Purkinje system (fast early forces) and only the late part is slow. VT starts in muscle, so the early forces are slow and can point anywhere, including toward aVR.'
      ],
      criteria: ['vt.rate', 'vt.avr', 'wct.brugada.vt', 'wct.brugada.svt', 'wct.vereckei.svt'],
      vignette: 'Invented case: a 64-year-old with a previous anterior MI has palpitations and light-headedness. Rate 170, QRS 170 ms, regular. BP 104/66 and they are talking to you.',
      next: { points: [
        'Pulseless: treat as VF (CPR and defibrillation). Unstable with a pulse: synchronised cardioversion.',
        'Stable regular monomorphic wide-complex tachycardia: treat as VT if in doubt. Adenosine may be considered only if it is regular and monomorphic. Procainamide, amiodarone (150 mg IV over 10 minutes) or sotalol are options; expert consultation.',
        'Never give verapamil or diltiazem to a wide-complex tachycardia of uncertain origin.'
      ], sources: ['panchal2020', 'alkhatib2017', 'brugada1991', 'vereckei2008'] },
      confusers: ['svt-aberrant', 'vt', 'avnrt', 'lbbb'],
      concepts: [
        { q: 'A stable patient with a previous MI has a regular wide-complex tachycardia. The safest working diagnosis is...', options: ['Ventricular tachycardia', 'SVT with aberrancy', 'Sinus tachycardia with LBBB', 'Atrial flutter'], answer: 0,
          why: 'After an MI most wide-complex tachycardias are VT, and treating VT as SVT (for example with verapamil) can be fatal. Stability does not exclude VT.', focus: { lead: 'aVR', phase: 'qrs' } },
        { q: 'In the Brugada algorithm, an RS interval over 100 ms in a chest lead means...', options: ['VT', 'SVT with aberrancy', 'Pre-excitation', 'Hyperkalaemia'], answer: 0,
          why: 'A slow start of activation (long R onset to S nadir) means activation began in muscle, not through the conduction system.', focus: { lead: 'V3', phase: 'qrs' } },
        { q: 'Vereckei step 1: an initial R wave in aVR suggests VT because...', options: ['activation starts low and spreads up toward the right shoulder', 'aVR is always positive in SVT', 'the atria are activated backward', 'the QRS is narrow'], answer: 0,
          why: 'Normal and aberrant conduction start in the septum and move away from aVR. An early force toward aVR means activation started at the apex or inferior wall: a ventricular origin.', focus: { lead: 'aVR', phase: 'qrs' } }
      ] },

    { id: 'torsades', tier: 2, title: 'Long QT and torsades de pointes', short: 'A long QT, a pause, then polymorphic VT that twists.',
      presets: ['torsades', 'long-qt'],
      focus: { lead: 'II', phase: 'qrs', note: 'The QRS axis turns round slowly: in any one lead the complexes shrink through zero and come back the other way up.' },
      teach: [
        'Torsades de pointes is polymorphic VT in the setting of a long QT. The QRS axis rotates, so in a given lead the complexes swell and shrink and appear to twist around the baseline. The rate is usually 160-250.',
        'It is often pause-dependent: a PVC, a compensatory pause, then a long-QT beat, then torsades (short-long-short). Many episodes stop by themselves; some degenerate into VF.',
        'Risk rises as the QTc rises; QTc over 500 ms, or an increase of more than 60 ms on a drug, is the usual alarm. Causes: drugs (antiarrhythmics, some antibiotics, antipsychotics, methadone, ondansetron and many others), low potassium or magnesium, bradycardia, female sex and congenital long QT.',
        'Polymorphic VT with a normal QT is a different problem: think ischaemia first.'
      ],
      criteria: ['tdp.pattern', 'qtc.500'],
      vignette: 'Invented case: a 58-year-old on methadone and a new macrolide is found to have a QTc of 540 ms and a potassium of 3.1. On the monitor they then have runs of a fast, twisting wide rhythm and faint.',
      next: { points: [
        'Pulseless torsades: CPR and unsynchronised defibrillation, as for VF.',
        'Give IV magnesium sulfate (1-2 g) even if the serum magnesium is normal; keep potassium in the high-normal range.',
        'Stop every QT-prolonging drug. For recurrent pause-dependent torsades, raise the heart rate (temporary pacing, or isoproterenol if there is no ischaemia and no congenital long QT).'
      ], sources: ['drew2010', 'alkhatib2017', 'panchal2020'] },
      confusers: ['vf', 'vt', 'af', 'svt-aberrant'],
      concepts: [
        { q: 'First drug for torsades de pointes with a pulse?', options: ['IV magnesium sulfate', 'Amiodarone', 'Procainamide', 'Sotalol'], answer: 0,
          why: 'Magnesium suppresses the early afterdepolarisations that trigger torsades. Amiodarone, procainamide and sotalol lengthen the QT and can make it worse.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'Which pattern often triggers torsades?', options: ['Short-long-short R-R sequence', 'A gradual increase in rate', 'A short QT', 'Sinus arrhythmia'], answer: 0,
          why: 'A pause lengthens the next beat\'s repolarisation further; an early beat landing on that long T wave sets off the arrhythmia.', focus: { lead: 'II', phase: 't' } }
      ] },

    { id: 'arrest', tier: 2, title: 'Cardiac arrest rhythms: VF, asystole and PEA', short: 'Shockable or not: the rhythm sets the next two minutes.',
      presets: ['vf', 'asystole'],
      focus: { lead: 'II', phase: 'qrs', note: 'In VF the vector never settles into loops: no part of the ventricles works in step with the rest.' },
      teach: [
        'Ventricular fibrillation: chaotic, irregular deflections of varying shape and size with no identifiable QRS, P or T. Coarse VF responds better to defibrillation than fine VF, which can look like asystole.',
        'Pulseless VT and VF are the shockable rhythms. Asystole and pulseless electrical activity (PEA) are not.',
        'Asystole: no ventricular activity. Confirm in a second lead, turn the gain up and check that the leads are connected: fine VF and a loose lead can both look flat. P-wave asystole (ventricular standstill) shows P waves with no QRS.',
        'PEA is an organised rhythm on the monitor without a pulse. The ECG can look nearly normal; the rhythm does not tell you it is PEA, the pulse check does. Look for the reversible causes (the Hs and Ts).'
      ],
      criteria: ['vf.pattern', 'asystole'],
      vignette: 'Invented case: a 59-year-old collapses in the hospital car park. A nurse starts compressions; the defibrillator pads show a chaotic, irregular trace with no recognisable complexes.',
      next: { points: [
        'VF or pulseless VT: high-quality CPR, defibrillate as soon as possible (biphasic energy per the manufacturer, often 120-200 J), resume CPR at once. Adrenaline 1 mg every 3-5 minutes after the second shock; amiodarone 300 mg (then 150 mg) or lidocaine for refractory VF.',
        'Asystole or PEA: CPR, adrenaline 1 mg as soon as possible and every 3-5 minutes, and search for reversible causes (hypovolaemia, hypoxia, acidosis, hyper- or hypokalaemia, hypothermia, tension pneumothorax, tamponade, toxins, thrombosis).',
        'Children: 2 J/kg for the first shock, 4 J/kg for the second, adrenaline 0.01 mg/kg (PALS).'
      ], sources: ['panchal2020', 'topjian2020'] },
      confusers: ['torsades', 'vt', 'af', 'chb'],
      concepts: [
        { q: 'Which rhythm is NOT shockable?', options: ['Asystole', 'Ventricular fibrillation', 'Pulseless VT', 'Pulseless torsades'], answer: 0,
          why: 'Shocks treat disorganised or re-entrant ventricular activity. Asystole has nothing to reorganise; it needs CPR, adrenaline and the reversible causes.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'The monitor shows a flat line. Before calling asystole you should...', options: ['check a second lead, the gain and the connections', 'shock once to be sure', 'give amiodarone', 'stop CPR for one minute'], answer: 0,
          why: 'Fine VF can look flat in one lead, and a disconnected lead is flat too. Check quickly without long pauses in compressions.', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    // ======================= TIER 3: CONDUCTION =======================
    { id: 'avb1', tier: 3, title: 'First-degree AV block', short: 'Every P conducts, but late.',
      presets: ['avb1'],
      focus: { lead: 'II', phase: 'p', note: 'The P loop finishes, then the vector waits at the origin for longer than usual before the QRS loop starts.' },
      teach: [
        'PR over 200 ms with every P wave followed by a QRS. It is a delay, not a block: usually in the AV node, sometimes in the His-Purkinje system.',
        'With a narrow QRS the delay is almost always in the AV node. With a bundle branch block, part of it may be lower down.',
        'Common causes: increased vagal tone (athletes, sleep), AV-nodal drugs, inferior ischaemia, degenerative conduction disease, myocarditis, Lyme disease, and electrolyte disorders.',
        'A very long PR (over 300 ms) can make the atria contract against closed AV valves and cause symptoms like pacemaker syndrome.'
      ],
      criteria: ['pr.long', 'p.sinus', 'qrs.narrow'],
      vignette: 'Invented case: a 66-year-old on diltiazem for rate control has a routine ECG. PR 280 ms, every P conducted, narrow QRS. They feel well.',
      next: { points: [
        'Usually no treatment: review drugs that slow the AV node and look for reversible causes.',
        'Pacing is reasonable only for marked first-degree block (usually PR over 300 ms) with symptoms clearly due to it.',
        'With bifascicular block or a new conduction problem after an MI, watch for progression.'
      ], sources: ['kusumoto2018'] },
      confusers: ['normal', 'mobitz1', 'wpw', 'junctional'],
      concepts: [
        { q: 'PR 260 ms, every P conducted, narrow QRS. Where is the delay most likely?', options: ['AV node', 'Right bundle branch', 'Left anterior fascicle', 'Sinus node'], answer: 0,
          why: 'Most of the normal PR is AV node delay, and a narrow QRS means the bundles below conduct normally.', focus: { lead: 'II', phase: 'p' } }
      ] },

    { id: 'mobitz', tier: 3, title: 'Second-degree AV block: Mobitz I and II', short: 'The PR before the dropped beat tells you where the block is.',
      presets: ['mobitz1', 'mobitz2'],
      focus: { lead: 'II', phase: 'p', note: 'Step through a group of beats: in Mobitz I the wait at the origin grows each beat until a P loop has no QRS loop after it.' },
      teach: [
        'Mobitz I (Wenckebach): the PR lengthens from beat to beat until a P wave is not conducted; the PR after the pause is the shortest. The R-R intervals shorten through the group (the increments get smaller), giving grouped beating.',
        'Mobitz I is usually in the AV node, often vagal or drug-related, and rarely progresses. It is normal in sleep and in athletes.',
        'Mobitz II: the PR is constant before and after a P that suddenly fails to conduct. The block is below the AV node (His-Purkinje), so the QRS is usually wide, and it can progress to complete heart block without warning.',
        'Compare the PR right before and right after the dropped P: if they are the same, think Mobitz II.'
      ],
      criteria: ['avb.mobitz1', 'avb.mobitz2'],
      vignette: 'Invented case: a 74-year-old with known RBBB has two episodes of near-fainting. The ECG shows a constant PR of 170 ms, then a P wave with no QRS after it, every fourth beat.',
      next: { points: [
        'Mobitz I: usually observe; review AV-nodal drugs. Atropine if symptomatic.',
        'Mobitz II: a permanent pacemaker is recommended even without symptoms when no reversible cause is found. Keep transcutaneous pacing ready; atropine is unlikely to help an infranodal block.',
        'Look for reversible causes in both (ischaemia, drugs, hyperkalaemia, Lyme disease).'
      ], sources: ['kusumoto2018', 'panchal2020'] },
      confusers: ['avb-2to1', 'pac', 'chb', 'avb1'],
      concepts: [
        { q: 'The PR is 180, 240, 280 ms, then a P is dropped, then the PR is 180 ms again. This is...', options: ['Mobitz I', 'Mobitz II', 'Complete heart block', 'First-degree AV block'], answer: 0,
          why: 'Progressive PR lengthening ending in a dropped beat, with a shorter PR after the pause, is Wenckebach.', focus: { lead: 'II', phase: 'p' } },
        { q: 'Why does Mobitz II need a pacemaker even when the patient feels well?', options: ['The block is below the AV node and can suddenly become complete', 'It always causes AF', 'It means an MI', 'Atropine cures it'], answer: 0,
          why: 'Infranodal block has unreliable, slow escape rhythms and can progress to complete heart block and asystole without warning.', focus: { lead: 'V1', phase: 'qrs' } }
      ] },

    { id: 'avb-2to1', tier: 3, title: '2:1 AV block: which one is it?', short: 'With only one PR before each drop, Mobitz I and II look the same.',
      presets: ['avb-2to1'],
      focus: { lead: 'II', phase: 'p', note: 'Every second P loop has no QRS loop after it; the conducted PR is constant, so the PR trend cannot tell you the level.' },
      teach: [
        '2:1 AV block conducts every other P. There is never more than one conducted PR in a row, so you cannot see whether the PR lengthens before the drop: it is neither Mobitz I nor Mobitz II by definition.',
        'Clues to the level: a narrow QRS and a long PR in the conducted beats favour the AV node; a wide QRS (bundle branch block) and a normal PR favour infranodal block.',
        'Manoeuvres: atropine or exercise speeds the atria and improves AV-nodal conduction (the block may become 3:2 Wenckebach), but can make infranodal block worse. Vagal manoeuvres do the opposite.',
        'Longer recordings often reveal the answer: a stretch of Wenckebach elsewhere means a nodal block.'
      ],
      criteria: ['avb.2to1', 'qrs.narrow'],
      vignette: 'Invented case: a 70-year-old is dizzy. The atrial rate is 84 and the ventricular rate 42, with every second P not conducted. The QRS is narrow and the conducted PR is 170 ms.',
      next: { points: [
        'Treat symptomatic bradycardia per ACLS (atropine, then pacing or an infusion).',
        'Look for reversible causes and get a longer recording (telemetry, ambulatory monitor) to find the level.',
        'If the level is infranodal, or it cannot be determined and the patient has symptoms, pacing is usually indicated; an EP study can settle doubtful cases.'
      ], sources: ['kusumoto2018', 'panchal2020'] },
      confusers: ['mobitz1', 'mobitz2', 'sinus-brady', 'chb'],
      concepts: [
        { q: 'In 2:1 block, which finding favours an infranodal (His-Purkinje) level?', options: ['A wide QRS with bundle branch block', 'A narrow QRS', 'A long conducted PR', 'Improvement with atropine'], answer: 0,
          why: 'Disease low in the conduction system often shows as bundle branch block. Narrow QRS, long PR and response to atropine favour the AV node.', focus: { lead: 'V1', phase: 'qrs' } }
      ] },

    { id: 'chb', tier: 3, title: 'Complete heart block', short: 'Atria and ventricles each keep their own time.',
      presets: ['chb', 'chb-junctional'],
      focus: { lead: 'II', phase: 'p', note: 'P loops come and go at their own rate; QRS loops come at theirs, and the gap between them keeps changing.' },
      teach: [
        'No atrial impulse reaches the ventricles. The P waves march through at their own regular rate and the QRS complexes at theirs, slower, so the PR varies at random: AV dissociation with an atrial rate faster than the ventricular rate.',
        'The escape rhythm shows the level. A narrow escape at 40-60 comes from the junction (block in the AV node, often reversible, e.g. inferior MI or drugs). A wide escape at 20-40 comes from the ventricles (block below the His bundle): slower, less reliable and more dangerous.',
        'Not all AV dissociation is heart block. If the ventricular rate is faster than the atrial rate (an accelerated junctional rhythm or VT), the atria are not being blocked: they are being outrun.',
        'Causes: degenerative conduction disease, inferior or anterior MI, drugs, hyperkalaemia, Lyme disease, infiltrative disease, cardiac surgery and congenital block (maternal anti-Ro antibodies).'
      ],
      criteria: ['avb.complete'],
      vignette: 'Invented case: an 83-year-old is brought in after a fall. Pulse 36, BP 92/50, drowsy. The ECG shows P waves at 78 and wide QRS complexes at 36, unrelated to each other.',
      next: { points: [
        'Unstable: transcutaneous pacing, or an adrenaline (2-10 mcg/min) or dopamine (5-20 mcg/kg/min) infusion; atropine may be tried but often fails in infranodal block. Arrange transvenous pacing.',
        'Treat reversible causes: hyperkalaemia, drug toxicity (beta-blockers, calcium-channel blockers, digoxin), ischaemia, Lyme disease.',
        'Without a reversible cause, a permanent pacemaker is indicated.'
      ], sources: ['panchal2020', 'kusumoto2018'] },
      confusers: ['avb-2to1', 'mobitz2', 'junctional', 'sinus-brady'],
      concepts: [
        { q: 'P waves at 80, QRS at 36, wide, and the PR varies at random. The escape focus is...', options: ['ventricular', 'junctional', 'sinus', 'atrial'], answer: 0,
          why: 'A wide escape at 20-40 per minute comes from the ventricles: the block is below the His bundle.', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    { id: 'bbb', tier: 3, title: 'Bundle branch blocks', short: 'RBBB and LBBB: which ventricle is late, and how it shows.',
      presets: ['rbbb', 'lbbb'],
      focus: { lead: 'V1', phase: 'qrs', note: 'In RBBB the loop ends with a slow segment pointing right and forward (the R\' in V1); in LBBB the whole loop is slow and points left and backward.' },
      teach: [
        'Right bundle branch block: the left ventricle activates normally, then the right ventricle late and slowly. The late force points right and anterior: rsR\' in V1-V2, a wide S in I and V6, QRS 120 ms or more. The T is opposite the terminal force in V1-V3.',
        'Left bundle branch block: the septum activates right to left (so the normal small septal q in I, V5 and V6 disappears), then the left ventricle slowly. Broad, notched R in I, aVL, V5 and V6; QS or rS in V1-V2; QRS 120 ms or more (strict criteria: 140 ms in men, 130 ms in women, with mid-QRS notching).',
        'Both have secondary ST-T changes pointing opposite the main QRS deflection. That is expected, and it is why LBBB hides ischaemia (Sgarbossa criteria look for changes in the wrong direction).',
        'QRS 110-119 ms with the same shape: incomplete bundle branch block.'
      ],
      criteria: ['rbbb.v1', 'rbbb.s', 'lbbb.lateral', 'lbbb.v1', 'lbbb.strict'],
      vignette: 'Invented case: a 67-year-old with exertional breathlessness has a new ECG: QRS 155 ms, broad notched R waves in I, aVL, V5 and V6, QS in V1. Their ECG a year ago had a narrow QRS.',
      next: { points: [
        'New LBBB: echocardiography to look for structural heart disease. With symptoms of ischaemia, follow the ACS pathway and use Sgarbossa-type criteria; new LBBB alone is no longer treated as a STEMI equivalent.',
        'LBBB with heart failure and reduced ejection fraction: consider cardiac resynchronisation therapy.',
        'Isolated RBBB in a well person is usually benign; new RBBB with chest pain or breathlessness should prompt you to consider pulmonary embolism or anterior ischaemia.'
      ], sources: ['surawicz2009', 'kusumoto2018', 'strauss2011'] },
      confusers: ['wpw', 'lvh', 'vt', 'paced'],
      concepts: [
        { q: 'rsR\' in V1 and a wide S in I and V6 with QRS 140 ms is...', options: ['RBBB', 'LBBB', 'LAFB', 'WPW'], answer: 0,
          why: 'The late, slow right ventricular force points right and forward: an R\' in V1 and a slurred S in the left-sided leads.', focus: { lead: 'V1', phase: 'qrs' } },
        { q: 'Why is there no septal q wave in V6 in LBBB?', options: ['The septum is activated from right to left', 'The left ventricle is hypertrophied', 'The right bundle is blocked too', 'The atria are enlarged'], answer: 0,
          why: 'Normally the septum is activated left to right, giving a small q in the left leads. In LBBB it is activated from the right, so the first force already points left.', focus: { lead: 'V6', phase: 'qrs' } }
      ] },

    { id: 'fascicular', tier: 3, title: 'Fascicular blocks', short: 'LAFB and LPFB: axis shifts with a nearly normal QRS width.',
      presets: ['lafb', 'lpfb'],
      focus: { lead: 'aVL', phase: 'qrs', note: 'In LAFB the loop starts down and right, then swings up and left: a small r then deep S inferiorly, q then tall R in aVL.' },
      teach: [
        'The left bundle divides into an anterior and a posterior fascicle. Block of one makes the left ventricle activate from the other, swinging the frontal axis without widening the QRS much (usually under 120 ms).',
        'Left anterior fascicular block: axis -45 to -90, qR in aVL (R peak time 45 ms or more), rS in II, III and aVF. It is common, often from degenerative disease, hypertension or ischaemia.',
        'Left posterior fascicular block: axis +90 to +180, rS in I and aVL, qR in III and aVF. It is rare and is a diagnosis of exclusion: first rule out RV hypertrophy, a vertical heart in a thin person, and lateral MI.',
        'A fascicular block on its own causes no symptoms. Its importance is what it says about the rest of the conduction system.'
      ],
      criteria: ['axis.lafb', 'lafb.morph', 'axis.lpfb', 'lpfb.morph'],
      vignette: 'Invented case: a 72-year-old with hypertension has an axis of -60 with qR in aVL and rS in II, III and aVF. QRS 100 ms. No symptoms.',
      next: { points: [
        'Isolated LAFB or LPFB: no treatment. Look for associated disease (hypertension, ischaemia, cardiomyopathy).',
        'LPFB: exclude RVH, lateral infarction and a vertical heart before naming it.',
        'With RBBB or a long PR, see bifascicular block.'
      ], sources: ['surawicz2009', 'kusumoto2018'] },
      confusers: ['normal', 'rvh', 'lbbb', 'stemi-inferior'],
      concepts: [
        { q: 'Axis -65, qR in aVL, rS in II, III and aVF, QRS 100 ms. This is...', options: ['Left anterior fascicular block', 'Left posterior fascicular block', 'Left bundle branch block', 'Inferior MI'], answer: 0,
          why: 'Marked left axis with qR in aVL and rS inferiorly, without a wide QRS, is LAFB. An inferior MI would show Q waves (QS or Qr), not an initial r, in the inferior leads.', focus: { lead: 'aVF', phase: 'qrs' } }
      ] },

    { id: 'bifascicular', tier: 3, title: 'Bifascicular and "trifascicular" block', short: 'Two of three fascicles blocked: who needs a pacemaker?',
      presets: ['bifascicular', 'trifascicular'],
      focus: { lead: 'V1', phase: 'qrs', note: 'The loop combines RBBB\'s late rightward force with LAFB\'s superior swing.' },
      teach: [
        'Bifascicular block: RBBB with LAFB (common) or RBBB with LPFB (less common). Only one fascicle still conducts to the ventricles. LBBB alone is sometimes counted too.',
        '"Trifascicular block" is often used for bifascicular block plus first-degree AV block. The name is loose: the long PR is usually in the AV node, not proof that the last fascicle is diseased. True trifascicular block is alternating bundle branch block.',
        'Most asymptomatic people with bifascicular block progress to complete heart block only slowly. Syncope changes everything: it may be intermittent complete heart block.',
        'Alternating bundle branch block (RBBB on one ECG, LBBB on another) means disease in all three fascicles and needs a pacemaker.'
      ],
      criteria: ['rbbb.v1', 'axis.lafb', 'pr.long'],
      vignette: 'Invented case: a 79-year-old fainted without warning while sitting. Their ECG shows RBBB with left axis deviation and a PR of 240 ms. Between attacks they feel well.',
      next: { points: [
        'Asymptomatic bifascicular block (with or without first-degree AV block): no pacing.',
        'Syncope with bifascicular block: look for intermittent high-grade block (prolonged monitoring, or an EP study: an HV interval of 70 ms or more, or infranodal block, supports pacing).',
        'Alternating bundle branch block: permanent pacemaker.'
      ], sources: ['kusumoto2018'] },
      confusers: ['rbbb', 'lafb', 'lbbb', 'mobitz2'],
      concepts: [
        { q: 'An asymptomatic person has RBBB, LAFB and a PR of 240 ms. They need...', options: ['No pacemaker; follow up and investigate any syncope', 'An immediate permanent pacemaker', 'Atropine', 'An ICD'], answer: 0,
          why: 'Without symptoms or documented high-grade block, pacing is not indicated. Syncope or alternating bundle branch block would change that.', focus: { lead: 'V1', phase: 'qrs' } }
      ] },

    { id: 'paced', tier: 3, title: 'Paced rhythms', short: 'Spikes, capture and what a paced QRS should look like.',
      presets: ['paced', 'paced-ddd'],
      focus: { lead: 'V1', phase: 'qrs', note: 'A right ventricular apical lead starts activation low on the right: the loop runs up and to the left, LBBB-like with a superior axis.' },
      teach: [
        'A pacing spike is a narrow vertical line. After an atrial spike you should see a P wave; after a ventricular spike, a wide QRS (capture). The paced QRS from the right ventricular apex looks like LBBB with left axis deviation, with secondary ST-T changes.',
        'Dual-chamber (DDD) pacing: atrial spike, P, a programmed AV delay, ventricular spike, QRS. If the patient\'s own P or QRS comes first, the pacemaker holds back (sensing), so not every beat needs a spike.',
        'Problems: failure to capture (a spike with no P or QRS after it), failure to pace (an expected spike missing), undersensing (spikes landing on top of the patient\'s own beats) and oversensing (pauses because the device sees noise as beats).',
        'Conduction-system pacing (His bundle or left bundle area) gives a much narrower QRS than RV apical pacing.'
      ],
      criteria: ['paced.v', 'paced.av'],
      vignette: 'Invented case: an 86-year-old with a pacemaker for complete heart block feels faint. Their ECG shows ventricular spikes at 70 per minute, but some spikes are not followed by a QRS.',
      next: { points: [
        'Failure to capture or sense: get the device interrogated (cardiology or the manufacturer\'s representative); check electrolytes, ischaemia and lead position (chest X-ray).',
        'If the patient is unstable from loss of capture, use transcutaneous pacing.',
        'A magnet over most pacemakers gives asynchronous pacing at a fixed rate; it does not interrogate or reprogram the device.',
        'Ischaemia in a paced rhythm: use modified Sgarbossa-type criteria, as for LBBB.'
      ], sources: ['kusumoto2018'] },
      confusers: ['lbbb', 'vt', 'chb', 'avb1'],
      concepts: [
        { q: 'A pacing spike with no QRS after it, while the ventricles are not refractory, is...', options: ['Failure to capture', 'Failure to sense', 'Oversensing', 'Normal pacing'], answer: 0,
          why: 'The device fired but the myocardium did not respond. Causes include lead displacement, a rising threshold (ischaemia, electrolytes, drugs) and battery depletion.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'Why does a right ventricular apical paced QRS look like LBBB?', options: ['The right ventricle is activated first and the left ventricle late', 'The left bundle is diseased', 'The pacemaker is in the left ventricle', 'It is a fusion beat'], answer: 0,
          why: 'Activation starts at the right ventricular apex and spreads slowly to the left ventricle, just as in LBBB, and upward, giving a superior axis.', focus: { lead: 'V1', phase: 'qrs' } }
      ] },

    // ======================= TIER 4: ISCHAEMIA =======================
    { id: 'stemi', tier: 4, title: 'STEMI by territory', short: 'Which leads lift, which drop, and which artery that points to.',
      presets: ['stemi-anterior', 'stemi-inferior', 'stemi-lateral'],
      focus: { lead: 'V2', phase: 'st', note: 'The ST vector points toward the injured wall: forward and left in anterior injury, so V1-V4 lift and the inferior leads, facing away, drop.' },
      teach: [
        'ST elevation at the J point in two contiguous leads: 1 mm (0.1 mV) or more in every lead except V2-V3, where the threshold is 2 mm in men aged 40 or more, 2.5 mm in men under 40 and 1.5 mm in women (Fourth universal definition). New, and with symptoms, it means an occluded coronary artery until proven otherwise.',
        'Territories: anterior (V1-V4, left anterior descending), lateral (I, aVL, V5-V6, diagonal or circumflex) and inferior (II, III, aVF, the right coronary in most people, the circumflex in the rest). Injured muscle pulls the ST vector toward itself, so leads facing it lift and leads facing away drop.',
        'Reciprocal ST depression is the far side\'s view of the same vector: aVL in inferior STEMI, III and aVF in lateral or anterior STEMI. It makes injury more likely and the common mimics (pericarditis, early repolarisation) less likely.',
        'In inferior STEMI, more elevation in III than in II points to the right coronary: record V4R. The earliest sign is often a hyperacute T wave: broad, tall and symmetric, out of proportion to its QRS.'
      ],
      criteria: ['stemi.anterior', 'stemi.inferior', 'stemi.lateral', 'st.recip.inferior', 'st.recip.avl'],
      vignette: 'Invented case: a 61-year-old with diabetes has had 40 minutes of crushing central chest pain and is sweating. The first ECG is taken 8 minutes after arrival.',
      next: { points: [
        'Activate the catheterisation team. Primary PCI aims for first medical contact to device within 90 minutes (120 minutes with transfer); if that cannot be met, fibrinolysis within 30 minutes of arrival when there is no contraindication.',
        'Aspirin loading dose and anticoagulation; a P2Y12 inhibitor according to the interventional plan. Nitrates only without hypotension, right ventricular infarction or recent phosphodiesterase-5 inhibitor use.',
        'An ECG within 10 minutes of arrival for chest pain, and serial ECGs when the first is not diagnostic but the story is.'
      ], sources: ['rao2025', 'thygesen2018'] },
      confusers: ['pericarditis', 'early-repol', 'lv-aneurysm', 'takotsubo', 'stemi-posterior'],
      concepts: [
        { q: 'ST elevation in II, III and aVF with ST depression in aVL. Which artery is most likely occluded?', options: ['Right coronary artery', 'Left anterior descending', 'Left main', 'First diagonal'], answer: 0,
          why: 'Inferior injury pulls the ST vector downward; aVL looks from above and to the left, so it records the reciprocal depression. The right coronary supplies the inferior wall in most people.', focus: { lead: 'III', phase: 'st' } },
        { q: 'What is the ST elevation threshold in V2-V3 for a 55-year-old man?', options: ['2 mm (0.2 mV)', '1 mm (0.1 mV)', '1.5 mm (0.15 mV)', '2.5 mm (0.25 mV)'], answer: 0,
          why: 'V2-V3 normally sit higher than other leads. The Fourth universal definition uses 2 mm for men aged 40 or more, 2.5 mm for men under 40 and 1.5 mm for women; 1 mm everywhere else.', focus: { lead: 'V2', phase: 'st' } },
        { q: 'Why does reciprocal ST depression make STEMI more likely?', options: ['It is the far side of one localised injury vector', 'It shows a second infarct', 'It only happens with old infarcts', 'It means the cables are reversed'], answer: 0,
          why: 'Localised injury makes an ST vector pointing at the injured wall; leads on the far side record it upside down. Diffuse processes such as pericarditis have no single direction, so they rarely depress the ST outside aVR and V1.', focus: { lead: 'aVF', phase: 'st' } }
      ] },

    { id: 'posterior-rv', tier: 4, title: 'Posterior and right ventricular infarction', short: 'The walls the standard 12 leads cannot see: V7-V9 and V4R.',
      presets: ['stemi-posterior', 'stemi-rv'],
      focus: { lead: 'V2', phase: 'st', note: 'A posterior injury vector points backward: V1-V3 at the front record ST depression, and V7-V9 on the back record elevation.' },
      teach: [
        'No standard lead faces the back of the heart. Posterior infarction shows only indirectly: horizontal ST depression in V1-V3, often with tall R waves and upright T waves there, the mirror image of Q waves and ST elevation.',
        'Posterior leads V7-V9 sit on the back in the horizontal plane of V6: posterior axillary line, mid-scapular line and left paraspinal. ST elevation of 0.5 mm (0.05 mV) or more in V7-V9 confirms posterior infarction (1 mm in men under 40).',
        'Right ventricular infarction comes with proximal right coronary occlusion. Clues on the standard ECG: inferior STEMI with more elevation in III than in II, and ST elevation in V1. Right-sided leads V3R-V6R mirror V3-V6 onto the right chest; ST elevation of 0.5 mm or more in V4R (1 mm in men under 30) is the key sign.',
        'Vector can draw either set: choose Chest leads under Noise and technique in the Parameters card. The extra leads are computed from the same heart vector.'
      ],
      criteria: ['post.v13', 'post.v79', 'stemi.inferior', 'rv.iii', 'rv.v4r'],
      vignette: 'Invented case: a 67-year-old has had chest pressure for an hour. The 12-lead shows ST depression in V1-V3 and little else. The nurse asks whether this is "just ischaemia".',
      next: { points: [
        'ST depression greatest in V1-V3 with ongoing symptoms: record V7-V9. Posterior STEMI is treated as a STEMI, with emergency reperfusion.',
        'Inferior STEMI: record V4R. With right ventricular involvement avoid nitrates and diuretics, give IV fluid for hypotension when the lungs are clear, and watch for high-grade AV block.'
      ], sources: ['rao2025', 'thygesen2018'] },
      confusers: ['stemi-inferior', 'rvh', 'wellens-b', 'stemi-anterior'],
      concepts: [
        { q: 'Chest pain with ST depression in V1-V3 and upright T waves. What next?', options: ['Record V7-V9', 'Wait for the troponin', 'Record V4R', 'Give a diuretic'], answer: 0,
          why: 'This is posterior injury seen from the front, upside down. V7-V9 face the posterior wall; 0.5 mm of ST elevation there confirms a posterior STEMI.', focus: { lead: 'V2', phase: 'st' } },
        { q: 'Inferior STEMI with ST elevation in V4R. Which drug needs particular care?', options: ['Nitroglycerin', 'Aspirin', 'Heparin', 'Oxygen for low saturations'], answer: 0,
          why: 'A right ventricular infarct makes cardiac output depend on preload. Nitrates and diuretics reduce preload and can cause sudden hypotension.', focus: { lead: 'III', phase: 'st' } },
        { q: 'Where is V8 placed?', options: ['Mid-scapular line, level with V6', 'Right mid-clavicular line', 'Fourth right intercostal space', 'On the left arm'], answer: 0,
          why: 'V7 posterior axillary line, V8 mid-scapular line, V9 left paraspinal border, all in the horizontal plane of V6.', focus: { lead: 'V8', phase: 'st' } }
      ] },

    { id: 'omi-patterns', tier: 4, title: 'Occlusion without ST elevation: Wellens and de Winter', short: 'Two LAD patterns that need the cath lab without classic ST elevation.',
      presets: ['wellens-b', 'wellens-a', 'dewinter'],
      focus: { lead: 'V2', phase: 't', note: 'In Wellens type B the T vector has swung backward, away from V2-V3, while the QRS is unchanged.' },
      teach: [
        'Not every dangerous coronary lesion lifts the ST segment. Recognising these patterns gets the patient to angiography before the infarct completes.',
        'Wellens syndrome (de Zwaan 1982): after chest pain has settled, T waves in V2-V3 are biphasic, up then down (type A, about a quarter), or deeply and symmetrically inverted (type B, about three quarters), with little or no ST elevation, preserved R waves and no Q waves. It marks a critical proximal LAD stenosis that has reperfused; untreated, many go on to an anterior infarct.',
        'de Winter T waves (2008): 1-3 mm of upsloping ST depression at the J point in the precordial leads running into tall, symmetric T waves, usually with slight ST elevation in aVR. Seen in about 2% of acute LAD occlusions, it is an occlusion and is treated as a STEMI.',
        'A stress test is dangerous in Wellens syndrome: it can provoke the occlusion.'
      ],
      criteria: ['wellens.a', 'wellens.b', 'wellens.noste', 'dewinter.j', 'dewinter.t', 'dewinter.avr'],
      vignette: 'Invented case: a 49-year-old smoker had two 15-minute episodes of chest pain yesterday. Pain-free now, with a normal first troponin, they have the ECG below.',
      next: { points: [
        'Wellens pattern: treat as a critical unstable lesion. Admit, antiplatelet and anticoagulant therapy, early invasive angiography; no stress test.',
        'de Winter pattern with symptoms: a STEMI equivalent; activate the catheterisation team.',
        'Repeat the ECG if pain returns: Wellens T waves can "pseudo-normalise" and then progress to ST elevation.'
      ], sources: ['rao2025', 'dezwaan1982', 'dewinter2008'] },
      confusers: ['juvenile-t', 'pe', 'stemi-anterior', 'hyperk-peaked', 'lvh'],
      concepts: [
        { q: 'Pain-free now, with deeply inverted symmetric T waves in V2-V3 and preserved R waves. Best next step?', options: ['Early coronary angiography', 'An exercise stress test', 'Discharge if the troponin is normal', 'Thrombolysis now'], answer: 0,
          why: 'This is Wellens syndrome: a critical proximal LAD stenosis. Stress testing can provoke occlusion; the lesion needs angiography.', focus: { lead: 'V2', phase: 't' } },
        { q: 'Chest pain, upsloping ST depression in V2-V5 running into tall symmetric T waves. This is...', options: ['A STEMI equivalent (de Winter)', 'Hyperkalaemia', 'Digoxin effect', 'Benign early repolarisation'], answer: 0,
          why: 'de Winter T waves mark acute proximal LAD occlusion without ST elevation. The peaked T waves of hyperkalaemia have no J-point depression.', focus: { lead: 'V3', phase: 'st' } }
      ] },

    { id: 'lbbb-ischaemia', tier: 4, title: 'Infarction in LBBB: Sgarbossa and Smith', short: 'Reading ST segments when the QRS is already abnormal.',
      presets: ['lbbb-concordant', 'lbbb-smith', 'lbbb'],
      focus: { lead: 'V2', phase: 'st', note: 'In LBBB the ST vector normally points opposite the QRS. Injury makes it point the same way as the QRS, or much further away than the QRS explains.' },
      teach: [
        'LBBB changes repolarisation: the ST segment and T wave point opposite to the main QRS deflection (appropriate discordance). That hides infarction and also mimics it.',
        'Sgarbossa (1996): concordant ST elevation of 1 mm or more in any lead with a positive QRS (5 points); concordant ST depression of 1 mm or more in V1, V2 or V3 (3 points); discordant ST elevation of 5 mm or more where the QRS is negative (2 points). A score of 3 or more was very specific for infarction, but insensitive.',
        'Smith (2012) replaced the fixed 5 mm with a ratio: discordant ST elevation that is 25% or more of the depth of the preceding S wave. The modified rule is much more sensitive with similar specificity.',
        'The same rules are used, with caution, for right ventricular paced rhythms.'
      ],
      criteria: ['sgarbossa.concordant', 'sgarbossa.v13', 'smith.ratio', 'smith.none'],
      vignette: 'Invented case: a 72-year-old with a known LBBB has 30 minutes of chest pain and breathlessness. A colleague says "it is a bundle branch block, so we cannot read the ST segments".',
      next: { points: [
        'LBBB alone, even new, is no longer treated as a STEMI equivalent. Apply Sgarbossa or modified Sgarbossa with the clinical picture: a positive rule with symptoms means emergency angiography.',
        'Shock or acute heart failure with LBBB and suspected ACS also warrants emergency angiography.',
        'Compare with an old ECG; serial ECGs and troponin when the rules are negative but concern persists.'
      ], sources: ['rao2025', 'sgarbossa1996', 'smith2012'] },
      confusers: ['paced', 'vt', 'stemi-anterior', 'lvh'],
      concepts: [
        { q: 'In LBBB, V2 has 3 mm of ST elevation after a 9 mm S wave. By the modified Sgarbossa rule this is...', options: ['Positive: 3 is more than 25% of 9', 'Negative: under 5 mm', 'Normal appropriate discordance', 'Unreadable in LBBB'], answer: 0,
          why: 'Smith\'s rule compares the discordant ST elevation with its S wave: 3 / 9 = 0.33, which is 0.25 or more. The original 5 mm rule would have missed it.', focus: { lead: 'V2', phase: 'st' } },
        { q: 'Which finding in LBBB is the most specific for acute infarction?', options: ['Concordant ST elevation of 1 mm or more', 'Discordant T inversion in V6', 'A QRS of 150 ms', 'Left axis deviation'], answer: 0,
          why: 'In uncomplicated LBBB the ST segment goes against the QRS. ST elevation in the same direction as a positive QRS was the strongest Sgarbossa criterion (5 points).', focus: { lead: 'V5', phase: 'st' } }
      ] },

    { id: 'mimics', tier: 4, title: 'STEMI mimics', short: 'Pericarditis, LV aneurysm, Takotsubo and early repolarisation.',
      presets: ['pericarditis', 'lv-aneurysm', 'takotsubo', 'early-repol'],
      focus: { lead: 'II', phase: 'st', note: 'In pericarditis the ST vector follows the mean QRS direction, down and to the left, and the PR segment moves the other way; aVR shows both upside down.' },
      teach: [
        'Pericarditis: widespread concave ST elevation (often I, II, aVF, V2-V6) without reciprocal depression except in aVR and V1, PR depression (PR elevation in aVR) and no Q waves. More elevation in II than in III argues against inferior STEMI. The ESC diagnosis needs two of: pericarditic chest pain, a rub, new widespread ST elevation or PR depression, and a new or worsening effusion.',
        'Left ventricular aneurysm after an old anterior infarct: persistent ST elevation with QS waves in V1-V4 and small T waves. Smith\'s T/QRS rule: if T amplitude is under 0.36 of the QRS amplitude in every lead V1-V4, aneurysm is likely; a ratio over 0.36 in any of them favours acute infarction.',
        'Takotsubo (stress) cardiomyopathy: anterior ST elevation, often in older women after emotional or physical stress. ST depression in aVR without ST elevation in V1 favoured Takotsubo over anterior STEMI in the derivation study (Kosuge 2010), less so in later studies; angiography still decides.',
        'Early repolarisation and LVH with strain also lift anterior ST segments. When in doubt: compare with old ECGs, repeat the ECG and involve cardiology. A "mimic" label should never delay a reperfusion decision.'
      ],
      criteria: ['peri.diffuse', 'peri.pr', 'peri.norecip', 'aneurysm.ratio', 'acute.ratio', 'tako.kosuge', 'tako.ste'],
      vignette: 'Invented case: a 26-year-old had a flu-like illness last week and now has sharp chest pain, worse lying flat and better sitting forward. The ECG shows widespread ST elevation.',
      next: { points: [
        'Pericarditis: aspirin or an NSAID (for example ibuprofen 600 mg three times daily) with gastric protection, plus colchicine for about 3 months to cut recurrence; echocardiogram; restrict exercise. A raised troponin means myopericarditis.',
        'Possible aneurysm: find an old ECG with the same pattern, troponin and echocardiogram. If unsure, it is an acute infarct until proven otherwise.',
        'Possible Takotsubo: manage as ACS with emergency angiography; the diagnosis is made once the coronaries are seen.'
      ], sources: ['adler2015', 'smith2005', 'kosuge2010', 'rao2025'] },
      confusers: ['stemi-anterior', 'stemi-inferior', 'lvh', 'stemi-lateral'],
      concepts: [
        { q: 'Which feature favours pericarditis over inferior STEMI?', options: ['More ST elevation in II than in III', 'ST depression in aVL', 'Q waves in III', 'More ST elevation in III than in II'], answer: 0,
          why: 'The pericarditis ST vector follows the mean QRS (about +60°), nearest to II. Right coronary injury points further right (toward III, +120°) and depresses aVL.', focus: { lead: 'II', phase: 'st' } },
        { q: 'QS waves and 2 mm of ST elevation in V1-V4, with T waves about a quarter of the QRS size. This suggests...', options: ['An old infarct with LV aneurysm', 'A hyperacute anterior STEMI', 'Pericarditis', 'Brugada pattern'], answer: 0,
          why: 'T waves small relative to the QRS (T/QRS under 0.36 in every lead V1-V4) favour aneurysm. Acute infarction makes large T waves.', focus: { lead: 'V2', phase: 't' } },
        { q: 'PR-segment elevation in aVR suggests...', options: ['Atrial injury from pericarditis', 'Posterior STEMI', 'Hypokalaemia', 'First-degree AV block'], answer: 0,
          why: 'Inflamed atrial epicardium makes an atrial injury current pointing down and left, so the PR segment drops in II and rises in aVR.', focus: { lead: 'aVR', phase: 'p' } }
      ] },

    // ======================= TIER 5: EVERYTHING ELSE =======================
    { id: 'potassium', tier: 5, title: 'Potassium: high and low', short: 'Peaked T, wide QRS, sine wave; and the U waves of low potassium.',
      presets: ['hyperk-peaked', 'hyperk-wide', 'hyperk-sine', 'hypok'],
      focus: { lead: 'V3', phase: 't', note: 'High potassium speeds repolarisation: the T loop becomes long and narrow, which writes a tall, peaked T.' },
      teach: [
        'Hyperkalaemia changes the ECG roughly in order as potassium rises: tall, narrow, peaked T waves; then a long PR and a flat, widening P; then a wide QRS; then a sine wave, and finally VF or asystole. The order is unreliable: a dangerous level can come with a nearly normal ECG, and the first sign may be bradycardia or block.',
        'Peaked T waves are tall for their QRS, narrow-based and symmetric, best seen in V2-V4. Wide-QRS hyperkalaemia can be mistaken for bundle branch block or VT.',
        'Hypokalaemia: flat T waves, ST depression and prominent U waves, which can merge with the T and look like a long QT (really a QU interval). It raises the risk of torsades, especially with low magnesium and QT-prolonging drugs.'
      ],
      criteria: ['k.peaked', 'k.wide', 'k.sine', 'k.u'],
      vignette: 'Invented case: a 68-year-old on dialysis missed two sessions. They feel weak, the heart rate is 48 and the monitor shows broad complexes. The potassium is running on the blood gas machine.',
      next: { points: [
        'Hyperkalaemia with ECG changes: IV calcium at once to stabilise the membrane (for example calcium gluconate 10% 30 mL, or calcium chloride 10% 10 mL through a good line), repeated if the ECG does not improve. Calcium does not lower the potassium.',
        'Shift potassium into cells: IV insulin 10 units with glucose (watch for hypoglycaemia for hours) and nebulised salbutamol (albuterol). Remove it: dialysis, potassium binders, and loop diuretics if the kidneys work.',
        'Hypokalaemia: replace potassium and magnesium; stop QT-prolonging drugs; monitor the rhythm.'
      ], sources: ['lindner2020', 'panchal2020', 'diercks2004'] },
      confusers: ['stemi-anterior', 'early-repol', 'lbbb', 'vt', 'long-qt', 'dewinter'],
      concepts: [
        { q: 'Potassium 7.4 mmol/L with peaked T waves. First drug?', options: ['IV calcium', 'IV insulin with glucose', 'Sodium bicarbonate', 'Furosemide'], answer: 0,
          why: 'Calcium stabilises the cardiac membrane within minutes. It does not lower the potassium, so shifting and removal must follow.', focus: { lead: 'V3', phase: 't' } },
        { q: 'Which ECG finding is typical of hypokalaemia?', options: ['Prominent U waves', 'Peaked T waves', 'A short QT', 'Osborn waves'], answer: 0,
          why: 'Low potassium prolongs late repolarisation, producing U waves that can rival or exceed the T.', focus: { lead: 'V2', phase: 't' } },
        { q: 'A normal ECG in a patient with a potassium of 7.0 means...', options: ['Nothing reassuring: dangerous levels can come with a near-normal ECG', 'The result must be a laboratory error', 'No treatment is needed', 'The patient also has hypercalcaemia'], answer: 0,
          why: 'The ECG is insensitive for hyperkalaemia. Treat the level and the patient, not only the tracing; recheck the sample if haemolysis is possible.', focus: { lead: 'II', phase: 't' } }
      ] },

    { id: 'calcium', tier: 5, title: 'Calcium and the ST segment', short: 'Low calcium lengthens the ST segment, high calcium shortens it.',
      presets: ['hypoca', 'hyperca'],
      focus: { lead: 'II', phase: 'st', note: 'Calcium sets the length of the ST segment; the T wave itself hardly changes.' },
      teach: [
        'Calcium mainly changes the plateau of the action potential, which is the ST segment on the ECG. Low calcium lengthens the ST segment and so the QT, with a T wave of normal shape. High calcium shortens the ST segment: the T seems to rise straight off the QRS and the QT is short.',
        'That helps with a long QT: a long ST with a normal T suggests hypocalcaemia; a wide, abnormal T suggests drugs, hypokalaemia or congenital long QT.',
        'Severe hypercalcaemia can also bring J waves, bradycardia and AV block.'
      ],
      criteria: ['ca.longST', 'ca.shortST', 'qtc.long', 'qtc.short'],
      vignette: 'Invented case: a 52-year-old two days after a thyroidectomy has tingling round the mouth and cramping hands. Their ECG shows a long QT.',
      next: { points: [
        'Symptomatic hypocalcaemia (tetany, seizures, arrhythmia or a long QT): IV calcium gluconate with cardiac monitoring; correct magnesium too.',
        'Severe or symptomatic hypercalcaemia: IV fluids, then a bisphosphonate or calcitonin, and look for the cause (hyperparathyroidism and cancer account for most).'
      ], sources: ['diercks2004', 'rautaharju2009'] },
      confusers: ['long-qt', 'hypok', 'digoxin', 'normal'],
      concepts: [
        { q: 'A long QT made of a long, flat ST segment with a normal-looking T suggests...', options: ['Hypocalcaemia', 'Hypercalcaemia', 'Hyperkalaemia', 'Digoxin effect'], answer: 0,
          why: 'Low calcium prolongs the plateau (phase 2) of the action potential, which is the ST segment. The T keeps its shape.', focus: { lead: 'II', phase: 'st' } },
        { q: 'Which electrolyte disturbance shortens the QT?', options: ['Hypercalcaemia', 'Hypocalcaemia', 'Hypokalaemia', 'Hypomagnesaemia'], answer: 0,
          why: 'High calcium shortens the plateau, so the ST segment almost disappears and the QT is short.', focus: { lead: 'II', phase: 'st' } }
      ] },

    { id: 'digoxin', tier: 5, title: 'Digoxin: effect and toxicity', short: 'A scooped ST is the drug working; arrhythmias are the poison.',
      presets: ['digoxin'],
      focus: { lead: 'V5', phase: 'st', note: 'Digoxin shortens repolarisation and pulls the early ST vector away from the QRS: a scooped sag in the leads with tall R waves.' },
      teach: [
        'Digoxin effect is expected at therapeutic levels and is not toxicity: sagging, scooped ST depression (the "reverse tick"), a flat or inverted T, a short QT and sometimes a U wave, best seen where the R waves are tall (V5-V6).',
        'Toxicity shows as arrhythmias that combine extra automaticity with AV block: frequent PVCs and bigeminy, atrial tachycardia with block, accelerated junctional rhythm, AV block of any degree, and bidirectional VT, which is close to diagnostic. Regular, slow ventricular beats in someone with AF on digoxin suggest complete heart block with a junctional escape.',
        'Toxicity is more likely with renal impairment, low potassium or magnesium, high calcium, and interacting drugs (amiodarone, verapamil, some macrolides). In acute overdose, a high potassium marks severity.'
      ],
      criteria: ['dig.scoop', 'qtc.short'],
      vignette: 'Invented case: an 84-year-old with AF and heart failure on digoxin has had nausea, poor appetite and yellow-tinged vision for three days. Their creatinine has doubled since last month.',
      next: { points: [
        'Digoxin effect alone needs no treatment. Suspected toxicity: stop digoxin, check the level, potassium, magnesium and renal function, and monitor the rhythm.',
        'Life-threatening toxicity (ventricular arrhythmias, high-grade block with poor perfusion, or marked hyperkalaemia in acute overdose): digoxin-specific antibody fragments (Fab).',
        'Correct low potassium and magnesium. Avoid electrical cardioversion where possible, and use the lowest energy if it is needed.'
      ], sources: ['lavonas2023', 'ma2001'] },
      confusers: ['hypok', 'hyperca', 'lvh', 'stemi-posterior', 'normal'],
      concepts: [
        { q: 'Which arrhythmia is almost specific for digoxin toxicity?', options: ['Bidirectional VT', 'Atrial flutter with 2:1 block', 'Torsades de pointes', 'Sinus tachycardia'], answer: 0,
          why: 'Beat-to-beat alternation of the QRS axis in VT is rare outside digoxin toxicity (and catecholaminergic polymorphic VT).', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'Scooped ST depression in V5-V6 and a short QT in a patient on digoxin who feels well. This is...', options: ['Digoxin effect: expected, not toxicity', 'Digoxin toxicity: give Fab', 'Lateral STEMI', 'Hyperkalaemia'], answer: 0,
          why: 'The ST and QT changes follow the drug\'s action on repolarisation and appear at therapeutic levels. Toxicity is a clinical and rhythm diagnosis.', focus: { lead: 'V5', phase: 'st' } }
      ] },

    { id: 'tca', tier: 5, title: 'Tricyclics and sodium-channel blockers', short: 'A wide QRS and a terminal R in aVR: give bicarbonate.',
      presets: ['tca'],
      focus: { lead: 'aVR', phase: 'qrs', note: 'Sodium-channel block slows the last part of ventricular activation, which points up and to the right: a terminal R in aVR and a terminal S in I.' },
      teach: [
        'Tricyclic antidepressants and other sodium-channel blockers (flecainide, large doses of diphenhydramine, cocaine, some antimalarials) slow conduction through the ventricles. The ECG shows sinus tachycardia (the anticholinergic effect), a wide QRS, a rightward terminal 40 ms (a terminal R in aVR, an S in I and aVL) and sometimes a long QT.',
        'In Boehnert 1985, a QRS of 100 ms or more predicted seizures, and 160 ms or more ventricular arrhythmias. Liebelt 1995 added a terminal R in aVR of 3 mm or more. The ECG predicted these better than the serum level.',
        'Sodium-channel block can also unmask a Brugada pattern. The rhythms to fear: wide-complex tachycardia, bradycardia with a wide QRS, and hypotension.'
      ],
      criteria: ['rate.tachy', 'tca.qrs', 'tca.avr'],
      vignette: 'Invented case: a 19-year-old is brought in drowsy after taking an unknown number of amitriptyline tablets. The pupils are dilated, the skin is dry, the heart rate is 124 and the QRS on the monitor looks broad.',
      next: { points: [
        'QRS of 100 ms or more, or a ventricular arrhythmia: IV sodium bicarbonate boluses (for example 1-2 mEq/kg), repeated to narrow the QRS, keeping the arterial pH no higher than about 7.55. Hyperventilate if intubated.',
        'Benzodiazepines for seizures; avoid physostigmine and class IA and IC antiarrhythmics. Seek toxicology advice; lipid emulsion or ECMO for refractory cases.',
        'Serial ECGs and monitoring for at least 6 hours; any ECG change or symptoms means admission.'
      ], sources: ['lavonas2023', 'boehnert1985', 'liebelt1995'] },
      confusers: ['sinus-tachy', 'rbbb', 'hyperk-wide', 'vt', 'brugada'],
      concepts: [
        { q: 'In tricyclic overdose, which finding predicted seizures in the original study?', options: ['A QRS of 100 ms or more', 'A QTc over 440 ms', 'A PR over 200 ms', 'Sinus tachycardia'], answer: 0,
          why: 'Boehnert and Lovejoy found that the limb-lead QRS duration predicted seizures (100 ms or more) and ventricular arrhythmias (160 ms or more) better than the drug level.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'Treatment for a widening QRS in tricyclic toxicity?', options: ['Sodium bicarbonate', 'Calcium gluconate', 'Amiodarone', 'Physostigmine'], answer: 0,
          why: 'The sodium load and the rise in pH both help the blocked sodium channels. Amiodarone and physostigmine can make things worse.', focus: { lead: 'aVR', phase: 'qrs' } }
      ] },

    { id: 'hypothermia', tier: 5, title: 'Hypothermia: Osborn waves', short: 'Slow, long and humped: the ECG of a cold heart.',
      presets: ['hypothermia'],
      focus: { lead: 'V4', phase: 'qrs', note: 'The Osborn wave is a hump at the end of the QRS: a late force in the direction of the J-point vector, growing as the temperature falls.' },
      teach: [
        'Hypothermia slows everything: sinus bradycardia, then longer PR, QRS and QT. The Osborn (J) wave, a positive hump at the J point, is clearest in the inferior and lateral chest leads and grows as the core temperature falls; it usually appears below about 32 °C.',
        'Shivering often blurs the baseline. As the temperature falls, AF with a slow ventricular response is common, and below about 28 °C the heart is prone to VF and asystole, sometimes provoked by rough handling.',
        'Osborn-like J waves also appear with high calcium, brain injury and early repolarisation, in patients who are warm.'
      ],
      criteria: ['rate.brady', 'osborn.j', 'qtc.long'],
      vignette: 'Invented case: a 77-year-old is found on the kitchen floor of an unheated house the morning after a fall. The core temperature is 29.5 °C, the heart rate 44, and they are confused.',
      next: { points: [
        'Handle gently and keep horizontal; remove wet clothes; active external rewarming for moderate hypothermia, internal rewarming or ECMO for severe hypothermia with instability.',
        'The bradycardia usually responds to rewarming; atropine and pacing are rarely needed. In arrest, continue CPR during rewarming; ECMO rewarming is preferred where available.',
        'Check glucose and potassium, and look for the cause of the fall (sepsis, hypothyroidism, drugs, stroke).'
      ], sources: ['panchal2020', 'mattu2002'] },
      confusers: ['sinus-brady', 'early-repol', 'brugada', 'hyperca', 'stemi-inferior'],
      concepts: [
        { q: 'A hump at the J point in a cold patient, growing as they get colder, is...', options: ['An Osborn wave', 'A delta wave', 'An epsilon wave', 'A U wave'], answer: 0,
          why: 'The Osborn wave sits where the QRS meets the ST segment. A delta wave starts the QRS (pre-excitation), an epsilon wave follows the QRS in V1-V3 (ARVC), and a U wave follows the T.', focus: { lead: 'V4', phase: 'qrs' } },
        { q: 'In severe hypothermia, the bradycardia is best treated by...', options: ['Rewarming', 'Atropine', 'Immediate transcutaneous pacing', 'Isoproterenol'], answer: 0,
          why: 'The slow rate follows the cold and roughly matches the body\'s lower needs. It improves with rewarming; drugs work poorly in the cold.', focus: { lead: 'II', phase: 'qrs' } }
      ] },

    { id: 'brugada', tier: 5, title: 'Brugada syndrome', short: 'Coved ST elevation in V1-V2: a sodium-channel disease with sudden death risk.',
      presets: ['brugada'],
      focus: { lead: 'V1', phase: 'st', note: 'The type 1 pattern comes from the right ventricular outflow tract under V1-V2. It is a local potential: drawn on V1-V3 only, it is not part of the single heart vector shown here.' },
      teach: [
        'Type 1 Brugada pattern: coved ST elevation of 2 mm or more at its peak in one or more of V1-V2, falling into an inverted T. It can come and go, or show only when V1-V2 are recorded one or two intercostal spaces higher.',
        'Brugada syndrome is the type 1 pattern with arrhythmic syncope, nocturnal agonal breathing, documented VF or polymorphic VT, or a family history of sudden death. It is often linked to SCN5A sodium-channel variants and is commoner in men and in Southeast Asia.',
        'Fever, sodium-channel blockers (flecainide, procainamide, tricyclics, cocaine) and some anaesthetics unmask or worsen it. The saddleback (type 2) pattern is not diagnostic on its own.',
        'Mimics: RBBB, early repolarisation, ARVC, pectus excavatum and a V1 placed too high.'
      ],
      criteria: ['brugada.type1', 'brugada.local'],
      vignette: 'Invented case: a 34-year-old man with a fever faints while queuing at the pharmacy. His uncle died suddenly in his sleep at 41.',
      next: { points: [
        'Treat fever promptly; avoid drugs that worsen Brugada syndrome; refer to electrophysiology and screen first-degree relatives.',
        'An ICD is recommended after aborted cardiac arrest or sustained VT, and considered for arrhythmic syncope with a spontaneous type 1 pattern.',
        'Electrical storm: isoproterenol; quinidine or catheter ablation for recurrent episodes.'
      ], sources: ['priori2013', 'zeppenfeld2022'] },
      confusers: ['rbbb', 'early-repol', 'arvc', 'stemi-anterior', 'pericarditis'],
      concepts: [
        { q: 'Which pattern is diagnostic of Brugada syndrome when it appears spontaneously with symptoms?', options: ['Coved ST elevation of 2 mm or more in V1-V2 with a negative T', 'Saddleback ST elevation in V2', 'RSR\' in V1 with a QRS of 130 ms', 'Diffuse concave ST elevation'], answer: 0,
          why: 'Only the type 1 (coved) pattern is diagnostic. A saddleback (type 2) pattern needs a drug challenge or other evidence.', focus: { lead: 'V1', phase: 'st' } },
        { q: 'A patient with Brugada syndrome has a fever of 39.5 °C. What should you do?', options: ['Bring the fever down promptly and record an ECG', 'Give flecainide', 'Nothing: fever does not matter', 'Give procainamide'], answer: 0,
          why: 'The faulty sodium channels work worse when hot, so fever can unmask a type 1 pattern and trigger VF. Sodium-channel blockers are contraindicated.', focus: { lead: 'V1', phase: 'st' } }
      ] },

    { id: 'cardiomyopathy', tier: 5, title: 'Cardiomyopathies: HCM and ARVC', short: 'Two causes of sudden death in the young that the ECG often flags first.',
      presets: ['hcm', 'arvc', 'lvh'],
      focus: { lead: 'V5', phase: 'qrs', note: 'A thick septum adds a large early force pointing right and forward: deep, narrow Q waves in the lateral leads, on top of the big QRS loop of hypertrophy.' },
      teach: [
        'Hypertrophic cardiomyopathy: most patients have an abnormal ECG. Common findings: LVH voltage, repolarisation changes, deep narrow Q waves in the lateral and inferior leads from septal hypertrophy, and left atrial enlargement. Apical HCM gives giant negative T waves in V2-V5. A normal ECG does not exclude HCM.',
        'Arrhythmogenic right ventricular cardiomyopathy: inverted T waves in V1-V3 (or beyond) in someone over 14 without complete RBBB, and the epsilon wave (a small, reproducible wave between the end of the QRS and the T in V1-V3) are major task force criteria. Also look for a long terminal activation in V1-V3 and PVCs with an LBBB shape.',
        'Both are leading causes of sudden death in young athletes. The International criteria for athletes separate training effects (isolated voltage criteria for LVH, early repolarisation) from findings that need work-up (T inversion beyond V2 in most athletes over 16, pathological Q waves, epsilon waves).'
      ],
      criteria: ['lvh.sokolow', 'hcm.q', 'arvc.t', 'arvc.epsilon'],
      vignette: 'Invented case: a 17-year-old footballer has a pre-participation ECG after a cousin was diagnosed with a "thick heart". He is well and has never fainted.',
      next: { points: [
        'Suspected HCM or ARVC: echocardiogram and cardiac MRI, ambulatory monitoring, cardiology referral and screening of first-degree relatives (with genetic testing where available).',
        'HCM: an ICD after cardiac arrest or sustained VT, and considered for risk factors (unexplained syncope, a wall of 30 mm or more, sudden death in a relative, an apical aneurysm, extensive late gadolinium enhancement, an ejection fraction under 50%).',
        'ARVC: avoid competitive and high-intensity endurance sport; beta-blockers; an ICD according to risk.'
      ], sources: ['ommen2024', 'marcus2010', 'drezner2017', 'zeppenfeld2022'] },
      confusers: ['rvh', 'juvenile-t', 'stemi-lateral', 'wellens-b', 'brugada'],
      concepts: [
        { q: 'Deep, narrow Q waves in I, aVL, V5 and V6 in a 20-year-old with a murmur suggest...', options: ['Hypertrophic cardiomyopathy', 'An old lateral infarct', 'A normal athlete\'s heart', 'WPW'], answer: 0,
          why: 'A thick septum adds a large early force directed away from the lateral leads, writing narrow, deep Q waves. Infarct Q waves are usually wide.', focus: { lead: 'V5', phase: 'qrs' } },
        { q: 'A small wave just after the QRS in V1-V2, with inverted T waves in V1-V3, suggests...', options: ['ARVC (epsilon wave)', 'Brugada syndrome', 'WPW (delta wave)', 'Hypothermia (Osborn wave)'], answer: 0,
          why: 'Epsilon waves are late potentials from slowly conducting, scarred right ventricular muscle: a major task force criterion for ARVC.', focus: { lead: 'V1', phase: 'qrs' } }
      ] },

    { id: 'pe', tier: 5, title: 'Pulmonary embolism and right heart strain', short: 'S1 Q3 T3 is famous and rare; tachycardia and anterior T inversion are commoner.',
      presets: ['pe'],
      focus: { lead: 'III', phase: 't', note: 'A sudden pressure load on the right ventricle shifts the late forces rightward and turns the T vector away from it: S in I, Q and inverted T in III, inverted T in V1-V3.' },
      teach: [
        'The ECG is neither sensitive nor specific for pulmonary embolism, and a normal ECG does not rule it out. It helps by suggesting other diagnoses, showing right ventricular strain and adding to risk assessment.',
        'Sinus tachycardia is the commonest abnormality. Right ventricular strain: T inversion in V1-V4, a new incomplete or complete RBBB, right axis deviation, and the S1 Q3 T3 pattern (an S wave in I, a Q wave and inverted T in III).',
        'S1 Q3 T3 is well known but uncommon and non-specific. In a study of patients with suspected PE (Rodger 2000), T inversion in V1-V4 and other right-sided signs were among the findings more common when PE was confirmed.'
      ],
      criteria: ['rate.tachy', 'pe.s1q3t3', 'pe.tv13'],
      vignette: 'Invented case: a 45-year-old four days after a hip operation has sudden breathlessness and a heart rate of 112. Oxygen saturation is 89% on room air.',
      next: { points: [
        'Assess clinical probability (Wells or revised Geneva) and haemodynamics. Unstable: bedside echocardiogram, then systemic thrombolysis (or surgical or catheter treatment) if right ventricular dysfunction supports PE.',
        'Stable: CT pulmonary angiography, starting anticoagulation meanwhile if probability is high and bleeding risk acceptable. Troponin, BNP and right ventricular size grade intermediate risk.'
      ], sources: ['konstantinides2019', 'rodger2000'] },
      confusers: ['sinus-tachy', 'rvh', 'wellens-b', 'rbbb', 'stemi-inferior'],
      concepts: [
        { q: 'The commonest ECG finding in pulmonary embolism is...', options: ['Sinus tachycardia', 'S1 Q3 T3', 'Complete RBBB', 'Atrial flutter'], answer: 0,
          why: 'S1 Q3 T3 gets the attention but is uncommon. Tachycardia is the most frequent finding, and many patients have a normal ECG.', focus: { lead: 'II', phase: 'qrs' } },
        { q: 'A normal ECG in a patient with a high clinical probability of PE means...', options: ['PE is still possible: go on to imaging', 'PE is excluded', 'Only a D-dimer is needed', 'The cause is anxiety'], answer: 0,
          why: 'The ECG is insensitive for PE. Probability scores, D-dimer and imaging make the diagnosis.', focus: { lead: 'V1', phase: 't' } }
      ] },

    { id: 'peds-ages', tier: 5, title: 'Children\'s ECGs by age', short: 'For Med/Peds: right-sided at birth, left-sided by school age.',
      presets: ['peds-newborn', 'peds-child', 'juvenile-t'],
      focus: { lead: 'V1', phase: 'qrs', note: 'At birth the right ventricle is as thick as the left, so the QRS vector points right and forward: a tall R in V1 and a right axis that would be abnormal in an adult.' },
      teach: [
        'Normal values change with age, so read a child\'s ECG against tables for that age (Rijnbeek 2001 and others). The heart rate is fastest in infancy and falls to adult values in adolescence; the PR and QRS lengthen as the heart grows.',
        'At birth the right ventricle is as thick as the left. A newborn\'s ECG has right axis deviation and a dominant R wave in V1. Over the first months the left ventricle takes over: the axis moves left and V1 becomes rS.',
        'After the first week the T wave in V1 turns negative, and T inversion in V1-V3 is normal through childhood (the juvenile T pattern). An upright T in V1 from about one week until adolescence suggests right ventricular hypertrophy.',
        'Sinus arrhythmia is often marked in children and is normal. CLINICIAN REVIEW: the newborn and child limits used here are broad teaching limits, not percentile tables.'
      ],
      criteria: ['peds.newbornRate', 'peds.newborn', 'peds.childRate', 'juvenile.t'],
      vignette: 'Invented case: a healthy 3-day-old has an ECG because of a soft murmur. The machine report reads "right axis deviation, right ventricular hypertrophy".',
      next: { points: [
        'Read against age-specific normal values, not adult limits; a report using adult criteria will over-call right ventricular hypertrophy in a newborn.',
        'Values outside the range for age, symptoms or a pathological murmur: echocardiogram and paediatric cardiology referral.',
        'In paediatric cardiac arrest follow PALS: weight-based shocks (2 J/kg, then 4 J/kg) and adrenaline 0.01 mg/kg.'
      ], sources: ['rijnbeek2001', 'topjian2020'] },
      confusers: ['rvh', 'normal', 'wpw', 'sinus-tachy', 'pe'],
      concepts: [
        { q: 'A 3-day-old has an axis of +130° and a tall R in V1. This is...', options: ['Normal for age', 'Right ventricular hypertrophy', 'Limb lead reversal', 'Left posterior fascicular block'], answer: 0,
          why: 'At birth the right ventricle is as thick as the left, so a rightward, anterior QRS vector is normal. It moves left over the first months.', focus: { lead: 'V1', phase: 'qrs' } },
        { q: 'In a 6-year-old the T wave in V1 is upright. This may suggest...', options: ['Right ventricular hypertrophy', 'A normal juvenile pattern', 'Hypokalaemia', 'Pericarditis'], answer: 0,
          why: 'From the first week and through childhood the T in V1 is normally negative. An upright T there is a classic sign of right ventricular hypertrophy.', focus: { lead: 'V1', phase: 't' } }
      ] }
  ];

  const BY_ID = {};
  T.forEach(function (t) { if (BY_ID[t.id]) throw new Error('Duplicate topic ' + t.id); BY_ID[t.id] = t; });
  return { TIERS: TIERS, LIST: T, BY_ID: BY_ID, LABELS: LABELS };
});
