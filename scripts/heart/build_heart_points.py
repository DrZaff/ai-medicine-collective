"""Build the home page heart's points file from the heart atlas mesh.

    python scripts/heart/build_heart_points.py            (writes data/heart.json)

Reads `heart-atlas.obj` and `heart-atlas-rings.json` (this folder): an
original sculpted model of the adult heart's outside (no scan or patient
data, no third-party geometry), and the eight coronary routes worked out
from it. The rings are cut from the mesh here (`LEVELS` horizontal slices). The atlas, how it was made and the
sources checked are described in README.md here.

The site draws the heart as glowing points, so this script spaces points
evenly along every ring and coronary, takes each point's outward surface
normal from the mesh (for lighting and to hide the far side), rounds the
numbers and writes one small file. It also writes a simplified copy of the
mesh (`proxy`, about 1,500 triangles), which the page draws into a small
depth map each frame so that points behind the near surface are hidden.
Needs numpy, trimesh, rtree, scipy and fast-simplification (not needed by
the site itself).
"""
import json
from pathlib import Path

import numpy as np
import trimesh

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent / "data" / "heart.json"
RING_SPACING = 0.036    # model units between ring points (about 2 mm)
LEVELS = 48             # horizontal slices: about 6,800 ring points
PROXY_FACES = 1500
CORONARY_SPACING = 0.016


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


def main():
    mesh = trimesh.load(HERE / "heart-atlas.obj", force="mesh", process=True)
    assert mesh.is_watertight and mesh.volume > 0
    rings = json.loads((HERE / "heart-atlas-rings.json").read_text())

    low, high = mesh.bounds[0][1], mesh.bounds[1][1]
    heights = np.linspace(low + 0.02, high - 0.02, LEVELS)
    ring_points = []
    for height in heights:
        section = mesh.section(plane_origin=[0, height, 0], plane_normal=[0, 1, 0])
        if section is None:
            continue
        for loop in section.discrete:
            loop = np.asarray(loop)
            if np.allclose(loop[0], loop[-1]):
                loop = loop[:-1]
            if len(loop) >= 3:
                ring_points.append(resample(loop, RING_SPACING, closed=True))
    ring_points = np.vstack(ring_points)
    proxy = mesh.simplify_quadric_decimation(face_count=PROXY_FACES)
    coronaries = []
    for path in rings["coronaries"]:
        points = resample(path["points"], CORONARY_SPACING, closed=False)
        coronaries.append({"name": path["name"], "points": flat(points, surface_normals(mesh, points))})

    data = {
        "format": "amc-heart-points-1",
        "about": "Points on the outside of an original sculpted adult heart (no scan or patient data), "
                 "in horizontal rings; x = patient's left, y = up, z = forwards, 1 unit = about 6 cm. "
                 "Each point is x, y, z in thousandths of a unit, then its outward normal nx, ny, nz in hundredths. Built by scripts/heart/build_heart_points.py.",
        "camera": rings["camera"],
        "rings": flat(ring_points, surface_normals(mesh, ring_points)),
        "coronaries": coronaries,
        "proxy": {
            "vertices": [int(round(float(v) * 1000)) for v in proxy.vertices.ravel()],
            "faces": [int(i) for i in proxy.faces.ravel()],
        },
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n")
    print(f"{len(ring_points)} ring points, {sum(len(c['points']) // 6 for c in coronaries)} coronary points, "
          f"{OUT.stat().st_size // 1024} KB -> {OUT}")
    # which part of the heart each point lies on (label_parts.py)
    import label_parts
    label_parts.main()


if __name__ == "__main__":
    main()
