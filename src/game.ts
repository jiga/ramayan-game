import type { Camera, Scene } from 'three'

export type GameId = 'bow' | 'leap' | 'setu'

export interface Hud {
  /** Short goal or counter at the top center, e.g. "Gates  3 / 12". */
  goal: string
  /** Optional top center second line. */
  detail?: string
  /** Bottom center. Use an empty string to clear it. */
  hint?: string
  /** Optional progress bar, from 0 to 1. */
  progress?: number
  /** Fractional target zone for a hold and release challenge. */
  band?: [number, number]
}

export interface Host {
  canvas: HTMLCanvasElement
  resolution?: { readonly label: string; cycle(): void }
  hud: (data: Hud) => void
  /** Brief feedback in the center, above the action. */
  flash: (message: string) => void
  /** Stop the game and show the result with restart and home. */
  finish: (won: boolean, title: string, result: string) => void
  sound: (
    name:
      | 'draw'
      | 'arrow'
      | 'hit'
      | 'hurt'
      | 'wind'
      | 'gate'
      | 'stone'
      | 'chime'
      | 'splash'
      | 'rumble'
      | 'whoosh'
      | 'step',
    pitch?: number,
  ) => void
  touch: boolean
}

export interface Game {
  cursor?: 'none'
  /** Bind screen controls only after this load wins the navigation request. */
  mount?(): void
  suspend?(): void
  /** Rebuild scene-specific reflections after the browser replaces the graphics context. */
  restoreGraphics?(): void
  /** Keep controls active while a panel shows the previous frame. */
  needsRender?(): boolean
  /** Exclude title poses, photo mode and menu animation from the play sample. */
  playing(): boolean
  beforeRender?(): void
  afterRender?(): void
  scene: Scene
  camera: Camera
  /** Host renders the scene after each update. dt is in seconds. */
  update(dt: number): void
  /** CSS pixels. Host calls this at start and on resize. */
  resize(width: number, height: number): void
  /** Normalized canvas coordinates from 0 to 1. Origin at top left. */
  pointer(phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): void
  /** Camera drag or wheel zoom in a chapter that supports inspection. */
  orbit?(dx: number, dy: number, zoom: number, at?: { x: number; y: number }): void
  /** KeyboardEvent.code. Host reserves Escape, F, P, R, M, G, N. */
  key(code: string, down: boolean): void
  /** Return serializable state. */
  state(): object
  /** Host disposes all attached geometries, textures and materials. */
  dispose?(): void
}
