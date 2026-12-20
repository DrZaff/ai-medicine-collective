"""Say which part of the heart each point of data/heart.json lies on.

    python scripts/heart/label_parts.py          (adds "parts" to data/heart.json)

The atlas mesh is one closed surface with no labels, but it was built
(by ChatGPT's build script) as a smooth union of named shapes: ellipsoids
for the chambers and auricles, tubes for the great vessels. Those shapes
are saved in heart-atlas-parts.json. For every point this script measures
how far it lies from each part's surface and gives it the nearest part, so
the page can move each chamber and vessel on its own (initHeart in
script.js, and its ?heartmap view for checking the labels).

Writes "parts": the list of part names; "labels": one character per
point ("0" is the first part, base 36), first for the rings, then for each
coronary in order; "motion": four characters per point (see motion()); and
"proxy.nearest": for each corner of the hidden mesh, its nearest point. Needs only numpy. build_heart_points.py runs it after it writes
the file, so the labels always match the points.
"""
import json
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
DATA = HERE.parent.parent / "data" / "heart.json"


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def egg_distance(shape, p):
    """Roughly the distance from points p to an ellipsoid's surface
    (the same field the atlas was built from)."""
    c = np.asarray(shape["centre"], float)
    u = unit(shape["axis"])
    helper = [1, 0, 0] if abs(u[2]) > 0.9 else [0, 0, 1]
    v = unit(np.cross(u, helper))
    w = np.cross(u, v)
    r0, r1, r2 = shape["radii"]
    d = p - c
    a, b, cc = d @ u / r0, d @ v / r1, d @ w / r2
    k0 = np.sqrt(a * a + b * b + cc * cc)
    k1 = np.sqrt((a / r0) ** 2 + (b / r1) ** 2 + (cc / r2) ** 2)
    return np.where(k1 > 0, k0 * (k0 - 1) / np.maximum(k1, 1e-9), -r0)


def smooth_path(points, radii, steps=8):
    """A Catmull-Rom curve through a tube's control points (the build used
    a similar smooth spline)."""
    p = np.asarray(points, float)
    r = np.asarray(radii, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    r = np.r_[r[0], r, r[-1]]
    out_p, out_r = [], []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, steps, endpoint=False):
            t2, t3 = t * t, t * t * t
            out_p.append(0.5 * (2 * p[i] + (-p[i - 1] + p[i + 1]) * t
                                + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t2
                                + (-p[i - 1] + 3 * p[i] - 3 * p[i + 1] + p[i + 2]) * t3))
            out_r.append(r[i] + (r[i + 1] - r[i]) * t)
    out_p.append(p[-2])
    out_r.append(r[-2])
    return np.array(out_p), np.array(out_r)


def chamber_distance(eggs, p):
    d = np.full(len(p), np.inf)
    for shape in eggs:
        d = np.minimum(d, egg_distance(shape, p))
    return d


def tube_distance(shape, p, chamber_eggs):
    """Distance from points p to a vessel, counting the vessel only from
    where its centre line has left the chambers: the tubes start inside the
    chambers they join, and that part is chamber wall, not vessel."""
    path, radii = smooth_path(shape["points"], shape["radii"])
    # (from half a radius out: closer in, the vessel's collar would take
    # the chamber wall around its opening)
    inside = chamber_distance(chamber_eggs, path) < 0.5 * radii
    leaves = int(np.argmin(inside)) if not inside.all() else len(path) - 1
    best = np.full(len(p), np.inf)
    for i in range(leaves, len(path) - 1):
        a, b, ra, rb = path[i], path[i + 1], radii[i], radii[i + 1]
        ba = b - a
        h = np.clip(((p - a) @ ba) / max(ba @ ba, 1e-9), 0, 1)
        q = p - a - h[:, None] * ba
        best = np.minimum(best, np.linalg.norm(q, axis=1) - (ra + (rb - ra) * h))
    return best


def label(points, atlas):
    p = np.asarray(points, float).copy()
    p[:, 2] /= atlas["depth_scale"]   # back into the axes the parts were made in
    chamber_eggs = [shape for part in atlas["parts"] for shape in part.get("eggs", [])]
    distances = []
    for part in atlas["parts"]:
        d = chamber_distance(part.get("eggs", []), p)
        for shape in part.get("tubes", []):
            d = np.minimum(d, tube_distance(shape, p, chamber_eggs))
        distances.append(d)
    return np.argmin(np.stack(distances), axis=0)


def positions(flat):
    return np.asarray(flat, float).reshape(-1, 6)[:, :3] / 1000


BLEND = 0.12    # model units (about 7 mm): weights are averaged over this
AURICLE_SQUEEZE = 0.55   # the auricles are thin lobes: squeezed fully they pinch shut
B36 = "0123456789abcdefghijklmnopqrstuvwxyz"


def motion(points, parts, names):
    """Per point, how it moves in the beat (initHeart in script.js reads
    these): how much it is ventricle and how much of that is the left
    ventricle and how much it is atrium (the auricles count for less), averaged
    over BLEND so that neighbouring parts never tear apart; and, for a
    vessel, how far it lies from the chamber it leaves (its root moves with
    the heart, the rest holds still). Four characters a point."""
    role = np.array(["v" if "ventricle" in n else "a" if ("atrium" in n or "auricle" in n) else "x" for n in names])[parts]
    is_v = role == "v"
    is_a = role == "a"
    is_left = np.array(["left ventricle" in n for n in names])[parts]
    squeeze = np.array([AURICLE_SQUEEZE if "auricle" in n else 1.0 for n in names])[parts]
    out = []
    chambers = points[~(role == "x")]
    for start in range(0, len(points), 400):
        chunk = points[start:start + 400]
        d = np.linalg.norm(chunk[:, None, :] - points[None, :, :], axis=2)
        w = np.clip(1 - d / BLEND, 0, None)
        total = w.sum(axis=1)
        v = (w * is_v).sum(axis=1) / total
        lv = (w * (is_v & is_left)).sum(axis=1) / np.maximum((w * is_v).sum(axis=1), 1e-9)
        a = (w * is_a * squeeze).sum(axis=1) / total
        root = np.linalg.norm(chunk[:, None, :] - chambers[None, :, :], axis=2).min(axis=1)
        for i in range(len(chunk)):
            vessel = role[start + i] == "x"
            out.append(B36[int(round(v[i] * 9))] + B36[int(round(lv[i] * 9))]
                       + B36[int(round(a[i] * 9))]
                       + (B36[min(35, int(round(root[i] / 0.02)))] if vessel else "0"))
    return "".join(out)


def main():
    atlas = json.loads((HERE / "heart-atlas-parts.json").read_text())
    data = json.loads(DATA.read_text())
    lists = [data["rings"]] + [path["points"] for path in data["coronaries"]]
    points = np.vstack([positions(flat) for flat in lists])
    parts = np.concatenate([label(positions(flat), atlas) for flat in lists])
    names = [part["name"] for part in atlas["parts"]]
    data["parts"] = names
    data["labels"] = "".join(B36[i] for i in parts)
    data["motion"] = motion(points, parts, names)
    # the hidden mesh (proxy) moves with its nearest point
    corners = np.asarray(data["proxy"]["vertices"], float).reshape(-1, 3) / 1000
    data["proxy"]["nearest"] = [int(np.argmin(np.linalg.norm(points - c, axis=1))) for c in corners]
    DATA.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    counts = {name: int((parts == i).sum()) for i, name in enumerate(names)}
    print(", ".join(f"{name} {n}" for name, n in counts.items()))
    print(f"{DATA.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
