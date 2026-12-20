"""Build the home page heart's points file from the heart atlas mesh.

    python scripts/heart/build_heart_points.py            (writes data/heart.json)

Reads `heart-atlas.obj` and `heart-atlas-rings.json` (this folder): an
original sculpted model of the adult heart's outside (no scan or patient
data, no third-party geometry), and the eight coronary routes worked out
from it. The rings are cut from the mesh here (`LEVELS` horizontal slices). The atlas, how it was made and the
sources checked are described in README.md here.

The site draws the heart as glowing points, so this script spaces points
evenly along every ring and coronary. The chambers are slices across the
heart's long axis, as a cardiac MRI cuts them in short axis; the great vessels are rings round their own centre lines
(vessel_rings), so the aortic arch and the sideways vessels read as tubes,
"ends" says how near each point is to a vessel's cut end, and "loops"
gives each ring's length (and whether it closes), so the page can draw the
rings as lines. It takes each point's outward surface
normal from the mesh (for lighting and to hide the far side), rounds the
numbers and writes one small file. It also writes a simplified copy of the
mesh (`proxy`, about 1,500 triangles), which the page draws into a small
depth map each frame so that points behind the near surface are hidden.
Needs numpy, trimesh, rtree, scipy and fast-simplification (not needed by
the site itself).
"""
import json
import sys
from pathlib import Path

import numpy as np
import trimesh

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
OUT = HERE.parent.parent / "data" / "heart.json"
RING_SPACING = 0.036    # model units between ring points (about 2 mm)
LEVELS = 48             # slices across the long axis, spaced as 48 across the heart's height
PROXY_FACES = 1500
CORONARY_SPACING = 0.016
VESSEL_STEP = 0.045     # model units between a vessel's rings (about the slices' spacing)
END_FADE = 0.45         # a vessel's rings fade out over this length before its cut end
VESSELS = ("aorta", "pulmonary artery", "superior vena cava", "inferior vena cava", "pulmonary veins")


def resample(points, spacing, closed):
    p = np.asarray(points, float)
    if closed:
        p = np.vstack([p, p[:1]])
    steps = np.linalg.norm(np.diff(p, axis=0), axis=1)
    along = np.concatenate([[0], np.cumsum(steps)])
    total = along[-1]
    count = max(3 if closed else 2, int(round(total / spacing)) + (0 if closed else 1))
    at = np.linspace(0, total, count, endpoint=not closed)
    return np.stack([np.interp(at, along, p[:, k]) for k in range(3)], axis=1)


def surface_normals(mesh, points):
    """Outward normal at each point: the mesh's vertex normals blended over
    the nearest triangle, so the light is smooth rather than faceted."""
    closest, _, faces = trimesh.proximity.closest_point(mesh, points)
    corners = mesh.triangles[faces]
    weights = trimesh.triangles.points_to_barycentric(corners, closest)
    normals = (mesh.vertex_normals[mesh.faces[faces]] * weights[:, :, None]).sum(axis=1)
    return normals / np.linalg.norm(normals, axis=1, keepdims=True)


def flat(points, normals):
    """Whole numbers keep the file small: positions in thousandths of a
    unit, normals in hundredths."""
    out = []
    for p, n in zip(points, normals):
        out += [int(round(float(v) * 1000)) for v in p] + [int(round(float(v) * 100)) for v in n]
    return out


def runs(points, keep):
    """The kept stretches of a closed ring, in order round it: the whole
    ring (closed) if every point is kept, else each unbroken stretch
    (open). Returns (points, closed) pairs."""
    n = len(points)
    if keep.all():
        return [(points, True)]
    if not keep.any():
        return []
    start = int(np.argmin(keep))   # begin just after a dropped point
    order = [(start + 1 + k) % n for k in range(n)]
    out, current = [], []
    for i in order:
        if keep[i]:
            current.append(i)
        elif current:
            out.append(current)
            current = []
    if current:
        out.append(current)
    return [(points[idx], False) for idx in out if len(idx) >= 2]


def vessel_rings(mesh, atlas):
    """The great vessels as rings around their own centre lines, at right
    angles to the vessel: horizontal slices cut the aortic arch and every
    sideways vessel along its length, so they read as loose dashes. Each
    ring is a circle round the vessel's tube (heart-atlas-parts.json),
    pressed onto the mesh, and keeps only the points that land on that
    vessel. Returns the rings as (points, closed) pairs, and for each ring
    how far it is from its vessel's cut end (for the fade)."""
    import label_parts as lp
    depth = atlas["depth_scale"]
    names = [part["name"] for part in atlas["parts"]]
    chamber_eggs = [shape for part in atlas["parts"] for shape in part.get("eggs", [])]
    points, ends = [], []
    for part in atlas["parts"]:
        if part["name"] not in VESSELS:
            continue
        wanted = names.index(part["name"])
        tubes = part.get("tubes", [])
        for number, tube in enumerate(tubes):
            path, radii = lp.smooth_path(tube["points"], tube["radii"], steps=24)
            inside = lp.chamber_distance(chamber_eggs, path) < 0.5 * radii
            start = int(np.argmin(inside)) if not inside.all() else len(path) - 1
            # a tube that carries on from another starts where that one ended
            continues = any(np.linalg.norm(np.asarray(other["points"][-1]) - tube["points"][0]) < 1e-6 for other in tubes[:number])
            # a tube end that another tube carries on from is not a cut end
            carried = any(np.linalg.norm(np.asarray(other["points"][0]) - tube["points"][-1]) < 1e-6 for other in tubes)
            steps = np.linalg.norm(np.diff(path, axis=0), axis=1)
            along = np.concatenate([[0], np.cumsum(steps)])
            first = along[start] + (VESSEL_STEP if continues else VESSEL_STEP / 2)
            for at in np.arange(first, along[-1] - VESSEL_STEP / 3, VESSEL_STEP):
                i = min(int(np.searchsorted(along, at)), len(path) - 1)
                i0 = max(i - 1, 0)
                f = 0 if i == i0 else (at - along[i0]) / max(along[i] - along[i0], 1e-9)
                centre = path[i0] + (path[i] - path[i0]) * f
                radius = radii[i0] + (radii[i] - radii[i0]) * f
                tangent = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
                tangent /= np.linalg.norm(tangent)
                helper = np.array([0, 1, 0]) if abs(tangent[1]) < 0.9 else np.array([1, 0, 0])
                u = np.cross(tangent, helper)
                u /= np.linalg.norm(u)
                w = np.cross(tangent, u)
                count = max(8, int(round(2 * np.pi * radius / RING_SPACING)))
                angles = np.linspace(0, 2 * np.pi, count, endpoint=False)
                circle = centre + radius * (np.cos(angles)[:, None] * u + np.sin(angles)[:, None] * w)
                circle[:, 2] *= depth   # into the mesh's axes
                closest, distance, _ = trimesh.proximity.closest_point(mesh, circle)
                keep = (distance < 0.05) & (lp.label(closest, atlas) == wanted)
                if keep.sum() < 3:
                    continue
                left = np.inf if carried else along[-1] - at
                for ring in runs(closest, keep):
                    points.append(ring)
                    ends.append(left)
    return points, ends


def main():
    mesh = trimesh.load(HERE / "heart-atlas.obj", force="mesh", process=True)
    assert mesh.is_watertight and mesh.volume > 0
    rings = json.loads((HERE / "heart-atlas-rings.json").read_text())

    # the chambers are cut across the heart's long axis, as a cardiac MRI
    # cuts them in short axis: from the apex (where the anterior descending
    # artery ends) to the middle of the AV groove (the right coronary and
    # circumflex arteries)
    groove = np.vstack([np.asarray(c["points"], float) for c in rings["coronaries"]
                        if "right coronary" in c["name"] or "circumflex" in c["name"]])
    lad = next(np.asarray(c["points"], float) for c in rings["coronaries"] if "anterior descending" in c["name"])
    axis = groove.mean(axis=0) - lad[-1]
    axis /= np.linalg.norm(axis)
    along = mesh.vertices @ axis
    low, high = along.min(), along.max()
    spacing = (mesh.bounds[1][1] - mesh.bounds[0][1]) / LEVELS
    heights = np.linspace(low + 0.02, high - 0.02, int(round((high - low) / spacing)))
    # the great vessels are not sliced: their slices are dropped and they
    # are drawn as rings round their own centre lines instead (vessel_rings)
    import label_parts as lp
    atlas = json.loads((HERE / "heart-atlas-parts.json").read_text())
    names = [part["name"] for part in atlas["parts"]]
    vessel_parts = [names.index(name) for name in VESSELS]
    loops = []   # (points, closed, distance from a cut vessel end)
    for height in heights:
        section = mesh.section(plane_origin=axis * height, plane_normal=axis)
        if section is None:
            continue
        for loop in section.discrete:
            loop = np.asarray(loop)
            if np.allclose(loop[0], loop[-1]):
                loop = loop[:-1]
            if len(loop) < 3:
                continue
            ring = resample(loop, RING_SPACING, closed=True)
            keep = ~np.isin(lp.label(ring, atlas), vessel_parts)
            loops += [(points, closed, np.inf) for points, closed in runs(ring, keep)]
    chamber_count = sum(len(points) for points, _, _ in loops)
    tube_rings, tube_ends = vessel_rings(mesh, atlas)
    loops += [(points, closed, end) for (points, closed), end in zip(tube_rings, tube_ends)]
    ring_points = np.vstack([points for points, _, _ in loops])
    tube_count = len(ring_points) - chamber_count
    # how far each point is from a cut vessel end: 9 is far, 0 is at the end
    fade = np.concatenate([np.full(len(points), int(np.clip(round(9 * end / END_FADE), 0, 9)) if np.isfinite(end) else 9)
                           for points, _, end in loops])
    proxy = mesh.simplify_quadric_decimation(face_count=PROXY_FACES)
    coronaries = []
    for path in rings["coronaries"]:
        points = resample(path["points"], CORONARY_SPACING, closed=False)
        coronaries.append({"name": path["name"], "points": flat(points, surface_normals(mesh, points))})

    data = {
        "format": "amc-heart-points-1",
        "about": "Points on the outside of an original sculpted adult heart (no scan or patient data), "
                 "in rings (the chambers sliced across the heart's long axis, the great vessels round their own centre lines); x = patient's left, y = up, z = forwards, 1 unit = about 6 cm. "
                 "Each point is x, y, z in thousandths of a unit, then its outward normal nx, ny, nz in hundredths. Built by scripts/heart/build_heart_points.py.",
        "camera": rings["camera"],
        "rings": flat(ring_points, surface_normals(mesh, ring_points)),
        "ends": "".join(str(int(v)) for v in fade),
        # each ring in turn: how many points, and 1 if it closes on itself
        "loops": [int(v) for points, closed, _ in loops for v in (len(points), 1 if closed else 0)],
        "coronaries": coronaries,
        "proxy": {
            "vertices": [int(round(float(v) * 1000)) for v in proxy.vertices.ravel()],
            "faces": [int(i) for i in proxy.faces.ravel()],
        },
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"{len(loops)} rings: {chamber_count} chamber points, {tube_count} vessel points, {sum(len(c['points']) // 6 for c in coronaries)} coronary points, "
          f"{OUT.stat().st_size // 1024} KB -> {OUT}")
    # which part of the heart each point lies on (label_parts.py)
    import label_parts
    label_parts.main()


if __name__ == "__main__":
    main()
