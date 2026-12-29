import * as T from 'three'
import { random, tau, vec as v } from '../../bow/art'
import { turn } from '../../bow/shape'
import { lotus, place } from '../court/art'
import type { Art } from '../court/art'
import type { Sky } from '../flight/sky'

// A lotus carries the first drop. Small streams rise from its rim and fall back to the river.
export function spring(s: Sky, a: Art) {
  const root = new T.Group()
  s.scene.add(root)
  const flower = place(root, lotus(a, 0x518eda, 0xe4ffff), 0, 0, 0, 0.698)
  flower.scale.y = 0.438
  const water = new T.MeshPhysicalMaterial({
    color: 0x08a9c9,
    roughness: 0.119,
    metalness: 0.24,
    clearcoat: 1,
    emissive: 0x00557c,
    transparent: true,
    opacity: 0.91,
    envMapIntensity: 2.14,
  })
  const drop = place(
    root,
    new T.Mesh(
      turn(
        [
          [0, 0.001],
          [0.022, 0.107],
          [0.068, 0.159],
          [0.116, 0.183],
          [0.173, 0.192],
          [0.211, 0.186],
          [0.26, 0.166],
          [0.357, 0.101],
          [0.453, 0.047],
          [0.527, 0.012],
          [0.608, 0.0001],
        ],
        44,
      ),
      water,
    ),
    0,
    0.327,
    0,
  )
  const heart = s.light(v(0, 0.489, 0), 0x34cfff, 1.497, root)
  const rim = new T.MeshPhysicalMaterial({
    color: 0xa2faff,
    clearcoat: 1,
    roughness: 0.123,
    emissive: 0x055e77,
    metalness: 0.23,
  })
  const drops = new T.InstancedMesh(new T.SphereGeometry(1, 6, 5), rim, 208)
  drops.frustumCulled = false
  root.add(drops)
  const rng = random(886)
  const jets = Array.from({ length: drops.count }, (_, i) => {
    const angle = ((i % 8) * tau) / 8 + rng() * 0.161
    const spread = rng() * 0.713 + 0.66
    return {
      phase: rng(),
      height: 2.41 + rng() * 1.21,
      dx: Math.sin(angle) * spread,
      dz: Math.cos(angle) * spread,
      size: 0.006 + rng() * 0.014,
    }
  })
  const p = new T.Object3D(),
    velocity = v(),
    up = v(0, 1, 0)
  return {
    root,
    animate(time: number, lean: number) {
      const pulse = Math.sin(time * 3.04)
      drop.position.y = 0.341 + 0.038 * pulse
      drop.rotation.set(-0.083 + 0.06 * Math.cos(time * 2.476), 0, lean * 0.26)
      drop.scale.set(1 - 0.024 * pulse, 1 + 0.048 * pulse, 1 - 0.024 * pulse)
      flower.rotation.y = 0.263 * time
      heart.position.y = drop.position.y + 0.16
      heart.material.opacity = 0.48 + 0.123 * pulse
      const travel = s.active ? 1 : 0.16
      for (const [i, f] of jets.entries()) {
        const height = f.height + 0.177 * Math.cos(time * 2.59 + i * 4)
        const age = ((((time * 4.905) / height + f.phase) % 1) * height) / 4.905
        const reach = 0.141 + age
        p.position.set(f.dx * reach, 0.039 + age * (height - age * 4.905), f.dz * reach + age * age * 1.38 * travel)
        velocity.set(f.dx, height - age * 9.81, f.dz + age * 2.76 * travel)
        p.scale.set(f.size, f.size * (1.1 + velocity.length() * 0.58), f.size)
        p.quaternion.setFromUnitVectors(up, velocity.normalize())
        p.updateMatrix()
        drops.setMatrixAt(i, p.matrix)
      }
      drops.instanceMatrix.needsUpdate = true
    },
  }
}
