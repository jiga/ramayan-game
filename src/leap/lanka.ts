import * as T from 'three'
import { yieldToBrowser } from '../scheduling'
import { loadFort, towerKit } from '../bow/citadel'
import { seaLevel } from '../bow/physics'
import { fortSurfaces } from '../bow/surfaces'

// The palace at the end of the flight is the one Rama sees across the strait.
export async function lanka(scene: T.Scene, length: number) {
  const surfaces = await fortSurfaces()
  const build = await towerKit(surfaces)
  const hall = build('hall'),
    tower = build('tower'),
    dome = build('dome')
  const city = new T.Scene()
  await yieldToBrowser()
  const banners = await loadFort(city, surfaces)
  city.scale.setScalar(1.63)
  city.position.set(0, -seaLevel * city.scale.y, -length + 69)
  scene.add(city)
  function pavilion(model: T.Group, x: number, y: number, d: number, scale: number) {
    const instance = model.clone()
    instance.position.set(x, y, -d)
    instance.rotation.y = d * 1.6
    instance.scale.setScalar(scale)
    scene.add(instance)
  }
  pavilion(tower, -35, 11.5, 46, 2.73)
  pavilion(hall, -31, 6, 99, 3.5)
  pavilion(dome, 33, 7.2, 58, 2.52)
  pavilion(tower, 46, 20, 158, 4.55)
  pavilion(dome, 24, 5.9, 231, 2.69)
  pavilion(hall, -53, 10, 288, 4.4)
  pavilion(tower, 35, 9, 358, 3.8)
  pavilion(hall, -38, 5, 744, 4)
  pavilion(tower, -54, 12, 905, 4.25)
  pavilion(tower, 49, 14.6, 999, 4.25)
  // A fortified passage lies between the two cliffs.
  for (const side of [-1, 1]) {
    for (const z of [533, 702]) {
      pavilion(tower, side * 14, -2.5, z, 4.8)
      pavilion(dome, side * 23, -1, z, 4.2)
    }
  }
  return (time: number, distance: number) => {
    city.visible = distance > length - 404
    if (city.visible) banners(time)
  }
}
