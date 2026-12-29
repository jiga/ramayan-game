# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["python-fcl==0.7.0.11", "numpy"]
# ///
"""Measure the closest triangle pairs on the bow, hand and arrow in millimetres."""

import json
import sys
from collections import defaultdict

import fcl
import numpy as np


def transform(xyz, matrix):
    # Three.js stores the columns in sequence. Each row of xyz is a vertex.
    m = np.array(matrix).reshape(4, 4)
    return xyz @ m[:3, :3] + m[3, :3] * 1000


def geometry(pieces):
    vertices, triangles, modes = [], [], []
    for part in pieces:
        v = np.array(part["xyz"]).reshape(-1, 3) * 1000
        if "matrix" in part:
            v = transform(v, part["matrix"])
        triangles.append(
            np.array(part["faces"]).reshape(-1, 3) + sum(map(len, vertices))
        )
        vertices.append(v)
        if part["modes"]:
            modes.append(np.array(part["modes"]).reshape(2, -1, 3) * 1000)
    return (
        np.vstack(vertices),
        np.vstack(triangles),
        np.concatenate(modes, axis=1) if modes else None,
    )


def collider(part, matrix=None, weights=None):
    xyz, faces, modes = meshes[part]
    if weights is not None:
        xyz = xyz + modes[0] * weights[0] + modes[1] * weights[1]
    if matrix is not None:
        xyz = transform(xyz, matrix)
    if weights is not None:
        # Skip arrow triangles at least 30 mm beyond the hand, grip and rest.
        z = xyz[:, 2][faces]
        faces = faces[(z.max(axis=1) >= lo) & (z.min(axis=1) <= hi)]
        if not len(faces):
            return None
        selected, inverse = np.unique(faces, return_inverse=True)
        xyz = xyz[selected]
        faces = inverse.reshape(-1, 3)
    obj = fcl.BVHModel()
    obj.beginModel(len(faces), len(xyz))
    obj.addSubModel(xyz, faces)
    obj.endModel()
    return fcl.CollisionObject(obj)


def measure(name, a, b, frame):
    gap = fcl.distance(a, b, fcl.DistanceRequest(), fcl.DistanceResult())
    gaps[name].append((gap, frame["draw"], frame["age"]))


capture = json.load(sys.stdin)
meshes = {k: geometry(v) for k, v in capture["model"].items()}
limits = np.concatenate([meshes[k][0][:, 2] for k in ("grip", "hand", "rest")])
lo, hi = limits.min() - 30, limits.max() + 30
targets = {k: collider(k) for k in ("hand", "grip")}
gaps = defaultdict(list)
frames = capture["frames"]
assert max(f["weights"][0] for f in frames) > 0.002
assert max(f["weights"][1] for f in frames) > 0.0005
for frame in frames:
    targets["rest"] = collider("rest", frame["rest"])
    measure("rest / hand", targets["rest"], targets["hand"], frame)
    measure("pad / grip", collider("pad", frame["rest"]), targets["grip"], frame)
    for part in ("feathers", "shaft"):
        shot = collider(part, frame["arrow"], frame["weights"])
        if shot is not None:
            for name, obj in targets.items():
                measure(f"{part} / {name}", shot, obj, frame)

held = sum(f["age"] < 0 for f in frames)
print(f"{held} draw positions and {len(frames) - held} launch positions.")
assert len(gaps) == 8
for pair, values in gaps.items():
    gap, draw, age = min(values)
    when = f"{age * 1000:.3f} ms" if age >= 0 else "held"
    print(f"{pair} minimum {gap:.4f} mm at {draw:.1%} draw, {when}.")
    assert {v[1] for v in values if v[2] >= 0} == {0, 0.25, 0.5, 0.75, 1}
    assert gap > 0, f"{pair} intersected"
