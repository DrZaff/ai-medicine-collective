# The home page heart

The heart in the home page's hero (the clinical sci-fi look, `initHeart` in `script.js`) is drawn from `data/heart.json`, which `build_heart_points.py` makes from the files here.

- `heart-atlas.obj`: the source of truth. An original sculpted model of the outside of a normal adult heart: 19,500 triangles, one closed surface. No scan, segmentation or other patient data was used (Rule 3), and no third-party model or geometry was copied. It was made with ChatGPT from the brief we sent it (2026-12-19) and checked against anatomy texts; `atlas-notes.md` is its handoff note, with the anatomy choices, the numerical checks, the sources and the limits. It is an illustration, not a validated anatomical atlas.
- `heart-atlas-rings.json`: ChatGPT's 36 horizontal cross sections of the mesh (no longer used: the build script now cuts 48 itself) and the eight coronary routes (right-dominant: LAD with two diagonals, circumflex with an obtuse marginal, RCA with an acute marginal and the PDA).
- `heart-atlas-coronaries.json`: the same coronary routes on their own.
- `heart-atlas-parts.json`: the named shapes the mesh was built from (ellipsoids for the chambers and auricles, tubes for the great vessels), taken from ChatGPT's build script. `label_parts.py` measures each point of `data/heart.json` against them and stores its part (`parts` and `labels` in that file), and each point's motion weights (`motion`: how much it is ventricle, left ventricle and atrium, averaged over about 7 mm where parts meet, and a vessel point's distance from the chamber it leaves) and, for each corner of the hidden mesh, its nearest point (`proxy.nearest`), so the beat moves each chamber and vessel on its own (`motionOf` and `ROOTS` in `script.js`). A vessel counts only from where its centre line has left the chambers, half a radius out; closer in, it is chamber wall. To check the labels, open `index.html?heartmap`: the heart holds still in one colour per part, a drag turns it, a name in the legend shows that part alone, and a button starts the beat.

The chambers are cut across the heart's long axis (from the apex, where the anterior descending artery ends, to the middle of the AV groove), as a cardiac MRI cuts them in short axis, spaced as 48 slices across the heart's height. The great vessels are not sliced: a slice cuts the aortic arch and every vessel that runs sideways along its length. Instead `build_heart_points.py` draws each vessel as rings at right angles to its own centre line (the tubes in `heart-atlas-parts.json`), pressed onto the mesh, keeping only the points that land on that vessel, and writes `ends` (one digit a point: how near it is to a vessel's cut end, so the page can fade it out) and `loops` (each ring's number of points, and 1 if it closes on itself, so the page can draw each ring as a line). In the page the arteries swell with each beat (the systolic pulse, running out from the heart) and the coronary arteries are drawn as lines that swell a little in diastole, when they fill.

Axes: x is the patient's left, y is up, z comes towards the viewer; 1 unit is about 6 cm.

To change the heart, change the mesh or the coronary routes (outside the browser), then run

    pip install numpy trimesh rtree scipy fast-simplification
    python scripts/heart/build_heart_points.py

and commit the new `data/heart.json` (it runs `label_parts.py` at the end; after changing only the parts file, `python scripts/heart/label_parts.py` alone is enough). The site needs nothing else: it reads each point's position and outward normal, draws the simplified mesh (`proxy`) into a small depth map each frame to hide whatever is behind the near surface, lights what is left, and morphs the points into the [+] logo.
