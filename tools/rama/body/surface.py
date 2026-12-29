"""Catch skin folds that invert and cross when a shoulder turns or an elbow bends."""

import base64
import json
import sys

import numpy as np
from mathutils.bvhtree import BVHTree

samples = json.load(sys.stdin)
triangles = np.array(samples["faces"], dtype=int).reshape(-1, 3)
total = 0
for pose, encoded in samples["frames"]:
    coords = np.frombuffer(base64.b64decode(encoded), "<f4").reshape(-1, 3)
    # Join duplicate vertices on texture seams within ten microns.
    points, index = np.unique(coords.round(5), axis=0, return_inverse=True)
    faces = index.ravel()[triangles].tolist()
    mesh = BVHTree.FromPolygons(points.tolist(), faces, all_triangles=True)
    # Adjacent faces share a vertex by design.
    crossings = sum(1 for i, j in mesh.overlap(mesh) if i < j and set(faces[i]).isdisjoint(faces[j]))
    total += crossings
    if crossings:
        print(pose, crossings, "triangle crossings")
print(len(samples["frames"]), "upper body samples.", total, "triangle crossings.")
assert not total
