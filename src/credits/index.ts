import { icon, recommendedAge, sun } from '../menu'
import { creditsMusic, setSound } from '../audio'
import { creditMotion } from './motion'
import studio from './srivec.svg'
import diary from './niji.png'
import { materials } from './materials'
import './style.css'

export const creditsButton = 'button[aria-controls="credits"]'

const external = 'target="_blank" rel="noopener noreferrer"'
const arrow = '<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M4 3h9v9"/></svg>'
const back =
  '<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4M11 5l-7 7 7 7"/></svg>'

function cover() {
  return `
    <div class="credit-banner" aria-hidden="true">
      <img alt="" draggable="false">
      <video muted loop playsinline disablepictureinpicture preload="none" hidden></video>
    </div>
    <div class="credit-copy">
      <div class="credit-sun">${sun}</div>
      <h2>Ramayan</h2>
      <p>Based on Valmiki’s Ramayana</p>
      <dl>
        <dt>Concept &amp; direction</dt><dd>j2p2</dd>
        <dt>Built with</dt><dd>OpenAI Codex · GPT-6.3 Astra</dd>
        <dt>Art &amp; audio tools</dt><dd>OpenAI Image Generation · Sound</dd>
      </dl>
      <strong id="credit-advisory">Recommended for ages ${recommendedAge}</strong>
      <div class="credit-studio">
        <a href="https://srivec.com/" ${external} aria-label="Visit SRiVec Labs">
          <img src="${studio}" alt="SRiVec Labs" width="110" height="38">
        </a>
        <a href="https://nijidiary.com/" ${external}>
          <img src="${diary}" alt="" width="43" height="43">
          <span>Niji Diary ${arrow}<small>Find your things by voice.</small></span>
        </a>
      </div>
      <button type="button" id="credit-more">Artists, sources &amp; licenses <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m5 2 6 6-6 6"/></svg></button>
    </div>`
}

function sources() {
  const assets = materials
    .map(
      ([id, name, artists]) =>
        `<p><a href="https://polyhaven.com/a/${id}" ${external}>${name}</a><small>${artists}</small></p>`,
    )
    .join('')
  return `
    <h2 tabindex="-1">Artists &amp; sources</h2>
    <div class="credit-columns">
      <div>
        <h3>Story</h3>
        <p>The seven books of <a href="https://www.wisdomlib.org/hinduism/book/the-ramayana-of-valmiki" ${external}>Valmiki’s Ramayana</a> guide the story. The challenges interpret key events for play.</p>
        <h3>Character art</h3>
        <p>Dan Ulrich · Blender Studio<small>Human Base Meshes, version 1.4.1 · CC0</small></p>
        <h3>Landscapes &amp; materials</h3>
        <p>Poly Haven · ambientCG<small>Scenery, light and surface textures · CC0</small></p>
        <details><summary>Assets and artists</summary>${assets}
          <p><a href="https://ambientcg.com/view?id=Metal048C" ${external}>Metal 048 C</a><small>ambientCG</small></p>
        </details>
        <h3>Mountain terrain</h3>
        <p><a href="https://registry.opendata.aws/terrain-tiles/" ${external}>Mapzen Terrain Tiles</a>
          <small>SRTM data courtesy of the U.S. Geological Survey.</small></p>
        <h3>Moon map</h3>
        <p><a href="https://svs.gsfc.nasa.gov/4720/" ${external}>NASA CGI Moon Kit</a>
          <small>Ernie Wright · NASA Goddard · LRO · LROC team</small></p>
      </div>
      <div>
        <h3>Art &amp; audio tools</h3>
        <p>OpenAI Image Generation<small>Skies, concept art and surface textures</small></p>
        <p>Sound<small>Original score, ambience and sound effects</small></p>
        <h3>Technology</h3>
        <p>Three.js · WebGL 2 · Blender<small>meshoptimizer by Arseny Kapoulkine</small><small>fflate by Arjun Barrett</small></p>
        <h3>Typefaces</h3>
        <p>Cinzel · Cinzel Decorative<small>The Cinzel Project Authors · Natanael Gama</small></p>
        <p>Lato · Noto Serif Devanagari<small>Łukasz Dziedzic · The Noto Project Authors</small></p>
        <h3>Licenses</h3>
        <details><summary>Software and font notices</summary><pre></pre></details>
        <h3>Niji Diary by SRiVec Labs</h3>
        <p><a href="https://apps.apple.com/app/id6816832210" ${external}>App Store</a>　·　<a href="https://play.google.com/store/apps/details?id=com.nijidiary.app" ${external}>Google Play</a></p>
      </div>
    </div>`
}

// Both pages use this dialog. The underlying menu keeps its selection, scroll position and saved game.
export function credits(stop: () => void, resume: () => void) {
  const dialog = document.createElement('dialog')
  dialog.id = 'credits'
  dialog.setAttribute('aria-label', 'Credits')
  dialog.setAttribute('aria-describedby', 'credit-advisory')
  document.body.append(dialog)
  let opener: HTMLElement | undefined
  let film: ReturnType<typeof creditMotion> | undefined
  function musicState(playing: boolean) {
    const sound = dialog.querySelector<HTMLButtonElement>('#credit-music')!
    sound.title = playing ? 'Mute music' : 'Play music'
    sound.setAttribute('aria-label', sound.title)
    sound.innerHTML = icon(playing ? 'sound' : 'muted')
    sound.onclick = () => setSound(!playing)
  }

  function build() {
    dialog.innerHTML = `
      <div class="credit-top">
        <button type="button" autofocus aria-label="Back">${back}</button>
        <span>Credits</span>
        <button type="button" id="credit-motion" aria-label="Play animation"></button>
        <button type="button" id="credit-music" aria-label="Play music"></button>
      </div>
      <div id="credit-cover">${cover()}</div>
      <div id="credit-sources" hidden></div>`
    const home = dialog.querySelector<HTMLElement>('#credit-cover')!
    const list = dialog.querySelector<HTMLElement>('#credit-sources')!
    const more = dialog.querySelector<HTMLButtonElement>('#credit-more')!
    const previous = dialog.querySelector<HTMLButtonElement>('.credit-top button')!
    film = creditMotion(dialog)
    more.onclick = () => {
      if (!list.firstChild) {
        list.innerHTML = sources()
        const notices = document.querySelector<HTMLTemplateElement>('#license-notices')
        list.querySelector('pre')!.textContent = notices?.content.textContent ?? ''
      }
      home.hidden = true
      film?.update()
      list.hidden = false
      list.scrollTop = 0
      list.querySelector('h2')!.focus({ preventScroll: true })
    }
    previous.onclick = () => {
      if (list.hidden) return dialog.close()
      list.hidden = true
      home.hidden = false
      film?.update()
      more.focus({ preventScroll: true })
    }
    dialog.oncancel = (event) => {
      if (list.hidden) return
      event.preventDefault()
      previous.click()
    }
  }

  // Journey menus recreate their buttons at each visit.
  document.addEventListener('click', (event) => {
    if (dialog.open || !(event.target instanceof Element)) return
    const button = event.target.closest<HTMLButtonElement>(creditsButton)
    if (!button) return
    opener = button
    stop()
    if (!dialog.firstChild) build()
    dialog.showModal()
    creditsMusic(musicState)
    film?.update()
  })
  document.addEventListener('visibilitychange', () => {
    if (dialog.open) {
      creditsMusic(musicState)
      film?.update()
    }
  })
  dialog.onkeydown = (event) => {
    event.stopPropagation()
    if (event.code === 'KeyM' && !event.repeat && !event.ctrlKey && !event.metaKey && !event.altKey)
      dialog.querySelector<HTMLButtonElement>('#credit-music')!.click()
  }
  dialog.onkeyup = (event) => event.stopPropagation()
  dialog.onclose = () => {
    if (dialog.open) return
    film?.dispose()
    film = undefined
    creditsMusic()
    dialog.replaceChildren()
    if (opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true })
    opener = undefined
    resume()
  }
  return dialog
}
