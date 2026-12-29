import { icon } from '../menu'
import portrait from './draw.mp4?url'
import wideShot from './draw-wide.mp4?url'
import still from './draw.webp'
import wideStill from './draw-wide.webp'

// Both shots follow the same 3D release. Only the visible crop needs a decoder.
export function creditMotion(dialog: HTMLDialogElement) {
  const photo = dialog.querySelector<HTMLImageElement>('.credit-banner img')!
  const movie = dialog.querySelector<HTMLVideoElement>('.credit-banner video')!
  const button = dialog.querySelector<HTMLButtonElement>('#credit-motion')!
  const cover = dialog.querySelector<HTMLElement>('#credit-cover')!
  const wide = matchMedia('(min-aspect-ratio: 3/2)')
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let moving = !reduce.matches
  let source = ''
  let poster = ''
  let revision = 0
  movie.muted = true

  function label() {
    button.title = moving ? 'Pause animation' : 'Play animation'
    button.setAttribute('aria-label', button.title)
    button.innerHTML = icon(moving ? 'pause' : 'play')
  }

  function update() {
    const job = ++revision
    button.hidden = cover.hidden
    if (cover.hidden || document.hidden) {
      movie.pause()
      return
    }
    const image = wide.matches ? wideStill : still
    if (image !== poster) {
      poster = image
      photo.src = image
    }
    const clip = wide.matches ? wideShot : portrait
    if (moving && source !== clip) {
      const current = movie.currentTime
      source = clip
      movie.src = clip
      if (current > 0) movie.currentTime = current
    }
    reveal()
    label()
    if (!moving) {
      movie.pause()
      return
    }
    void movie.play().catch(() => {
      if (job !== revision) return
      moving = false
      label()
    })
  }
  // A paused rotation changes only the still. The original frame can be ready on the return trip.
  function reveal() {
    movie.hidden = source !== (wide.matches ? wideShot : portrait) || movie.readyState < movie.HAVE_CURRENT_DATA
  }
  movie.onloadeddata = movie.oncanplay = reveal
  movie.onerror = () => {
    revision++
    moving = false
    source = ''
    movie.hidden = true
    label()
  }
  button.onclick = () => {
    moving = !moving
    update()
  }
  function preferences() {
    moving = !reduce.matches
    update()
  }
  wide.addEventListener('change', update)
  reduce.addEventListener('change', preferences)
  return {
    update,
    dispose() {
      revision++
      wide.removeEventListener('change', update)
      reduce.removeEventListener('change', preferences)
      movie.onerror = movie.onloadeddata = movie.oncanplay = null
      movie.pause()
      movie.removeAttribute('src')
      movie.load()
    },
  }
}
