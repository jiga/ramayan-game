"""Measure the draw hand against the moving jaw on the way into follow-through."""

import json
import struct
import sys
from pathlib import Path

import fcl
import numpy as np

root = Path(__file__).resolve().parents[3] / "src/rama"
scale = json.loads((root / "fit.json").read_text())["scale"]
raw = (root / "head/sculpt.bin").read_bytes()
nv, nf = np.frombuffer(raw, "<u4", 2)
skin = np.frombuffer(raw, "<f4", nv * 9, 8).reshape(3, nv, 3).astype(float)
skin_indices = np.frombuffer(raw, "<u2", nf * 3, 8 + nv * 36).reshape(nf, 3).astype(np.int32)

blob = (root / "hands/hook.glb").read_bytes()
n = struct.unpack_from("<I", blob, 12)[0]
doc = json.loads(blob[20 : 20 + n])


def read(i):
    accessor = doc["accessors"][i]
    view = doc["bufferViews"][accessor["bufferView"]]
    offset = 28 + n + view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
    if accessor["type"] == "SCALAR":
        return np.frombuffer(blob, "<u2", accessor["count"], offset).reshape(-1, 3).astype(np.int32)
    return np.frombuffer(blob, "<f4", accessor["count"] * 3, offset).reshape(-1, 3).astype(float)


mesh = doc["meshes"][0]["primitives"][0]
hand = np.stack([read(mesh["attributes"]["POSITION"]), *(read(x["POSITION"]) for x in mesh["targets"])])
hand_indices = read(mesh["indices"])


def surface(points, indices):
    model = fcl.BVHModel()
    model.beginModel(len(indices), len(points))
    model.addSubModel(np.ascontiguousarray(points, dtype=np.float64), indices)
    model.endModel()
    return fcl.CollisionObject(model)


def gap(frame):
    transform = np.array(frame["matrix"]).reshape(4, 4)
    grip = np.tensordot([1, *frame["hand"]], hand, axes=(0, 0)) @ transform[:3, :3] + transform[3, :3]
    cheek = np.tensordot([1, *frame["face"]], skin, axes=(0, 0))
    sample = grip[[0, 500, 2327, 4279, 7391, 8712, 11234]]
    np.testing.assert_allclose(sample, frame["vertices"], atol=1e-7)
    a = surface(grip, hand_indices)
    b = surface(cheek, skin_indices)
    assert not fcl.collide(a, b, fcl.CollisionRequest(), fcl.CollisionResult())
    # The hand coordinates above use skull units. Return a distance in world millimetres.
    return fcl.distance(a, b, fcl.DistanceRequest(), fcl.DistanceResult()) * scale * 1000


poses = json.load(sys.stdin)
assert poses[-1]["t"] > 0.425
distances = [gap(frame) for frame in poses]
closest = np.argmin(distances)
print(f"{len(poses)} poses from full draw to {poses[-1]['t'] * 1000:.1f} ms. Zero triangle intersections.")
print(f"Skin clearance at full draw was {distances[0]:.3f} mm.")
print(f"Minimum clearance was {distances[closest]:.3f} mm at {poses[closest]['t'] * 1000:.3f} ms.")
assert 0 < min(distances) < 2.5
