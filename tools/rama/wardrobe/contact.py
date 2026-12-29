"""Check posed triangles. Exclude the shared seam and the two seeds where the diagonal enters the sash."""

import base64
import json
import sys
from collections import Counter

import numpy as np
from mathutils.bvhtree import BVHTree


def unpack(text, dtype):
    return np.frombuffer(base64.b64decode(text), dtype).reshape(-1, 3)


data = json.load(sys.stdin)
parts = ("skin", "sash", "cloth", "beads")
indices = {part: unpack(data[part], "uint32").tolist() for part in parts}
seeds = (np.searchsorted(data["seeds"], np.array(indices["beads"])[:, 0], side="right") - 1).tolist()
def adjacent(i, j):
    return data["strand"][i] == data["strand"][j] and abs(i - j) <= 1


totals = Counter()
for frame in data["poses"]:
    skin, sash, cloth, beads = [
        BVHTree.FromPolygons(unpack(frame[part], "float32").tolist(), indices[part], all_triangles=True)
        for part in parts
    ]
    cloth_ids = indices["cloth"]
    crossings = Counter(
        fabric_skin=len(cloth.overlap(skin)),
        sash_skin=len(sash.overlap(skin)),
        fabric_sash=sum(min(cloth_ids[i]) >= data["seamSize"] for i, _ in cloth.overlap(sash)),
        fabric_self=sum(i < j and not set(cloth_ids[i]).intersection(cloth_ids[j]) for i, j in cloth.overlap(cloth)),
        seed_skin=len(beads.overlap(skin)),
        seed_sash=sum(seeds[i] < len(data["seeds"]) - 2 for i, _ in beads.overlap(sash)),
        seed_self=sum(i < j and not adjacent(seeds[i], seeds[j]) for i, j in beads.overlap(beads)),
    )
    totals.update(crossings)
    if sum(crossings.values()):
        print("Contacts at", round(frame["time"], 4), "s", dict(+crossings))
print(len(data["poses"]), "poses", dict(totals))
if sum(totals.values()):
    raise ValueError("Some cloth or mala triangles still cross.")
