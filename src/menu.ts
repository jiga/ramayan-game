import bow from './art/bow.webp'
import leap from './art/leap.webp'
import setu from './art/setu.webp'
import type { GameId } from './game'

export const recommendedAge = '13+'

export const stories = {
  bow: {
    title: 'Rama’s Bow',
    art: bow,
    kind: 'Archery',
    premise: 'Rama stands between the vanaras and the next volley from Lanka.',
    help: 'Drag or use the arrow keys to aim. Hold, then release to shoot. Tap the camera to switch views or drag it to orbit.',
  },
  leap: {
    title: 'Hanuman’s Leap',
    art: leap,
    kind: 'Flight',
    premise: 'Hanuman carries Rama’s ring across the sea to Sita.',
    help: 'Aim through ten sun gates. Tap or drag to steer. Use the arrow keys to bank and Space to dive.',
  },
  setu: {
    title: 'Ram Setu',
    art: setu,
    kind: 'Puzzle',
    premise: 'Nala must open a path for the vanaras to reach Lanka.',
    help: 'Tap a stone to turn it. Drag left to turn it back. राम marks a correct turn. Join the gold path.',
  },
}
export const ids = Object.keys(stories) as GameId[]

const shapes = {
  home: '<path d="M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10"/>',
  pause: '<path stroke-width="3.5" d="M8 5v14m8-14v14"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  sound: '<path d="M4 9h3l5-4v14l-5-4H4zM16 9q3 3 0 6m3-9q5 6 0 12"/>',
  muted: '<path d="M4 9h3l5-4v14l-5-4H4zM16 10l5 5m0-5-5 5"/>',
  screen: '<path d="M9 4H4v5m11-5h5v5m0 6v5h-5M9 20H4v-5"/>',
  shrink: '<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>',
  play: '<path d="M7 4v16l13-8z" fill="currentColor" stroke-width=".8"/>',
}

export function icon(name: keyof typeof shapes) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.7">${shapes[name]}</svg>`
}

// An engraved sun with alternating petals and rays.
export const sun = `<svg viewBox="-46 -46 92 92" fill="none" stroke="currentColor" aria-hidden="true">
  ${Array.from({ length: 16 }, (_, i) => `<g transform="rotate(${i * 22.5})"><path d="M0-16Q-5-22 0-33Q5-22 0-16Z" fill="currentColor"/><path d="M0-33V${i % 2 ? -36 : -42}M4-18l2-10"/></g>`).join('')}
  <circle r="15"/><circle r="11" stroke-width="2"/><circle r="6" fill="currentColor"/></svg>`

const filigree = `<svg viewBox="0 0 60 60" fill="none" stroke="currentColor" aria-hidden="true">
  <path d="M1 59V21L21 1H59M7 57V24L24 7H57M3 48V23L23 3H48"/>
  <path fill="currentColor" d="M2 37 5 24 24 5 37 2H21L2 21Z"/>
  <path d="M9 44c4-9 0-16 8-19 11-4 6-16 27-16-9 4-21 4-20 15-11-1-11 11-15 20ZM12 12l1-6-7 7Z" fill="currentColor"/>
  <path d="m18 18 5-1-6 6Z" fill="currentColor"/>
  <circle cx="7" cy="52" r="1.2"/><circle cy="7" cx="52" r="1.2"/>
</svg>`

export function makeMenu(select: (id: GameId) => void) {
  document.querySelector('#crown')!.innerHTML = sun
  const nav = document.querySelector('#chapters')!
  for (const id of ids) {
    const { title, art, kind } = stories[id]
    const button = document.createElement('button')
    button.id = id
    button.className = 'adventure'
    button.setAttribute('aria-label', `Play ${title}, ${kind}`)
    button.innerHTML = `
      <span class="art"><img loading="lazy" decoding="async" src="${art}" alt="" draggable="false"></span>
      <span class="rim" aria-hidden="true">${filigree.repeat(4)}</span>
      <span class="caption">
        <span class="kind">${kind}</span>
        <span class="name">${title}</span>
      </span>
      <span class="launch">${icon('play')}</span>`
    button.onclick = () => select(id)
    nav.append(button)
  }
  const embers = document.querySelector('#embers')!
  for (let i = 0; i < 44; i++) {
    const ember = document.createElement('i')
    ember.style.cssText = `left:${Math.random() * 100}%;top:${Math.random() * 100}%;animation-delay:-${Math.random() * 12}s;animation-duration:${6 + Math.random() * 6}s`
    embers.append(ember)
  }
}
