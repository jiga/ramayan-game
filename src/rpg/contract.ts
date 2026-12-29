import type { Group, Object3D, PerspectiveCamera, Scene, Vector3 } from 'three'

// Metres, seconds, +Y up. At zero yaw an actor faces -Z. Place its root at its feet.
// The controller sets root.position and root.rotation.y before each pose update.
export type Point = { x: number; z: number }
export type Clearing = Point & { r: number }
export type Solid = Clearing & { bottom: number; top: number; half?: Point; sal?: boolean; person?: boolean }
export type Floor = (x: number, z: number) => number
export type Region = 'hermitage' | 'ayodhya' | 'dandaka' | 'kishkindha' | 'shore' | 'lanka' | 'sarayu'
export type Layout = {
  region: Region
  paths: Point[][]
  portals: [Point, Point]
  clear: Clearing[]
}
export type Stance = {
  pelvis: Object3D
  ankles: [Object3D, Object3D]
  toes?: [Object3D, Object3D]
}
export type Terrain = {
  floor: Floor
  water: number
  surface(x: number, z: number): 'grass' | 'earth' | 'stone' | 'sand' | 'water'
  solids: Solid[]
  shade(root: Group, stance?: Stance): void
  update(time: number, dt: number, player: Vector3, camera: PerspectiveCamera): void
  dispose(): void
}
export type Landscape = (scene: Scene, layout: Layout, sunDirection: Vector3, mobile: boolean) => Promise<Terrain>

export type Weapon = 'sword' | 'bow' | 'travel'
export type Motion = {
  time: number
  dt: number
  // Real local speed in metres per second. Positive forward means -Z. Positive side means +X.
  forward: number
  side: number
  vertical: number
  grounded: boolean
  // Age of this action in seconds and its normalized fraction, both from the simulation.
  age: number
  phase: number
}
export type HeroAction =
  | 'move'
  | 'jump'
  | 'roll'
  | 'cut'
  | 'reverse'
  | 'heavy'
  | 'guard'
  | 'parry'
  | 'hurt'
  | 'down'
  | 'heal'
  | 'rest'
  | 'draw'
  | 'release'
export type HeroMotion = Motion & {
  action: HeroAction
  weapon: Weapon
  pitch: number
  draw: number
}
export type Actor<M> = {
  root: Group
  stance: Stance
  animate(motion: M): void
  // The endpoints of the damaging part of the current weapon. World coordinates come from getWorldPosition.
  base: Object3D
  tip: Object3D
  head: Object3D
  dispose(): void
}
export type Hero = Actor<HeroMotion> & {
  nock: Object3D
  point: Object3D
  footfall?: { count: number; position: Vector3 }
}
export type Fighter =
  | 'guard'
  | 'archer'
  | 'brute'
  | 'tataka'
  | 'sentinel'
  | 'khara'
  | 'vali'
  | 'tide'
  | 'indrajit'
  | 'ravana'
export type Attack = 'slash' | 'sweep' | 'crush' | 'cast' | 'leap'
export type FoeMotion = Motion & {
  action: Attack | 'move' | 'roar' | 'hurt' | 'stagger' | 'down'
  enraged: boolean
}
export type Foe = Actor<FoeMotion> & { height: number; radius: number; reach: number }
