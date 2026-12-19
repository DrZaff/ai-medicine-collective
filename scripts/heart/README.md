# The home page heart

The heart in the home page's hero (the clinical sci-fi look, `initHeart` in `script.js`) is drawn from `data/heart.json`, which `build_heart_points.py` makes from the files here.

- `heart-atlas.obj`: the source of truth. An original sculpted model of the outside of a normal adult heart: 19,500 triangles, one closed surface. No scan, segmentation or other patient data was used (Rule 3), and no third-party model or geometry was copied. It was made with ChatGPT from the brief we sent it (2026-12-19) and checked against anatomy texts; `atlas-notes.md` is its handoff note, with the anatomy choices, the numerical checks, the sources and the limits. It is an illustration, not a validated anatomical atlas.
- `heart-atlas-rings.json`: 36 horizontal cross sections of the mesh and eight coronary routes (right-dominant: LAD with two diagonals, circumflex with an obtuse marginal, RCA with an acute marginal and the PDA).
- `heart-atlas-coronaries.json`: the same coronary routes on their own.

Axes: x is the patient's left, y is up, z comes towards the viewer; 1 unit is about 6 cm.

To change the heart, change the mesh and rings (outside the browser), then run

    pip install numpy trimesh rtree scipy
    python scripts/heart/build_heart_points.py

and commit the new `data/heart.json`. The site needs nothing else: it reads each point's position and outward normal, lights the near side, hides the far side's coronaries, and morphs the points into the [+] logo.
