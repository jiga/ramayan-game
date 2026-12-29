# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = ["python-fcl==0.7.0.11", "numpy"]
# ///
"""Check the moving nock and feathers against the whole draw hand."""

import json
import sys

import fcl
import numpy as np


def mesh(parts):
    points, faces, modes = [], [], []
    offset = 0
    for part in parts:
        xyz = np.reshape(part["points"], (-1, 3))
        points.append(xyz)
        faces.append(np.reshape(part["faces"], (-1, 3)) + offset)
        modes.append(np.reshape(part["modes"], (-1, len(xyz), 3)))
        offset += len(xyz)
    return np.vstack(points) * 1000, np.vstack(faces), np.concatenate(modes, axis=1) * 1000


def surface(points, triangles):
    used, indices = np.unique(triangles, return_inverse=True)
    model = fcl.BVHModel()
    model.beginModel(len(triangles), len(used))
    model.addSubModel(points[used], indices.reshape(-1, 3).astype(np.int32))
    model.endModel()
    return fcl.CollisionObject(model)


# Work in the hand frame. A box rejects only triangles farther away than the clearance under test.
def nearby(points, triangles, other):
    # Keep triangles that straddle either side of a box even if every corner lies outside.
    outside = (points < other.min(0) - margin).astype(np.int8) - (points > other.max(0) + margin)
    return triangles[(abs(outside[triangles].sum(1)) < 3).all(1)]


data = json.load(sys.stdin)
hand, skin, poses = mesh([data["hand"]])
shaft, faces, bend = mesh(data["shaft"])
clearance = []
margin = 3.0
for frame in data["frames"]:
    matrix = np.array(frame["matrix"]).reshape(4, 4)
    arrow = (shaft + np.tensordot(frame["flex"], bend, axes=1)) @ matrix[:3, :3] + 1000 * matrix[3, :3]
    palm = hand + np.tensordot(frame["curl"], poses, axes=1)
    pieces = nearby(arrow, faces, palm)
    if not len(pieces):
        continue
    finger = nearby(palm, skin, arrow[np.unique(pieces)])
    if not len(finger):
        continue
    distance = fcl.distance(
        surface(palm, finger), surface(arrow, pieces), fcl.DistanceRequest(), fcl.DistanceResult()
    )
    clearance.append(distance)
assert len(data["frames"]) >= 1000
assert clearance and min(clearance) > 0, "The visible arrow touched a draw finger."
print(
    len(data["frames"]),
    "visible shafts.",
    len(clearance),
    "close checks. Minimum gap",
    round(min(clearance), 4),
    "mm.",
)
