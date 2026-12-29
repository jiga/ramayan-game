import * as T from 'three'
import fit from './fit.json'
import { eyeInRig } from './stance'
import { hair } from './head/groom'
import { ornaments } from './head/regalia'
import { face, type Portrait } from './head/face'

export async function createHead(portrait?: Portrait) {
  const root = new T.Group()
  root.name = 'Rama · head'
  // All facial features use the skull's scale, origin and turn about the neck.
  const skull = new T.Group()
  root.add(skull)
  skull.position.copy(eyeInRig)
  skull.scale.setScalar(fit.scale)
  skull.rotation.y = fit.turn
  const [skin, groom] = await Promise.all([face(skull, portrait), hair(skull, root, portrait?.locks)])
  const earrings = ornaments(skull)
  root.traverse((node) => {
    if (node instanceof T.Mesh) node.castShadow = node.receiveShadow = true
  })
  const up = new T.Vector3(0, 1, 0)
  function update(dt: number, t: number, draw: number, recoil: number, aim?: T.Vector3) {
    if (aim) aim.applyAxisAngle(up, -fit.turn)
    skin.update(dt, t, draw, recoil, aim)
    groom.update(dt, t, draw, recoil)
    earrings(dt, t, recoil)
  }
  return {
    root,
    skull,
    update,
    matchSkin: skin.matchSkin,
    followArm: groom.followArm,
    drapeOver: groom.drapeOver,
    dispose() {
      skin.dispose()
      groom.dispose()
    },
  }
}
