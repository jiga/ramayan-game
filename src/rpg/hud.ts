import { Vector3 } from 'three'
import type { Host } from '../game'
import { books, episodes } from '../epic/books'
import { sun, icon, recommendedAge } from '../menu'
import { chapters } from './campaign'
import type { Sites, Place } from './sites'
import { upgrades, type Journey } from './save'
import { regions, type Route } from './routes'
import { delta, dist, turnTo, clamp, smoothstep, drop } from './physics'
import type { Combat } from './combat'
import './hud.css'

export type Panel =
  | 'photo'
  | 'newer'
  | 'title'
  | 'play'
  | 'rest'
  | 'pause'
  | 'travel'
  | 'guide'
  | 'journal'
  | 'book'
  | 'help'
  | 'skills'
  | 'fallen'
  | 'pass'
  | 'ending'
const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const menu = (id: string, title: string, side = '', disabled = false) =>
  `<button class="choice" data-link="${id}" ${disabled ? 'disabled' : ''}><b>${title}</b><small>${side}</small></button>`
const paths = {
  cut: 'M6 18l-4 4m1-9 8 8m-5-5L18 3l4-1-1 5L8 18',
  heavy: 'm2 18 4 4 3-5 12-12V2h-4L6 14zM4 11l9 9',
  guard: 'M12 2 3 6v6q1 7 9 10 8-3 9-10V6zM12 5v13',
  bow: 'M3 3Q18 4 21 21ZM6 18 20 4m-4 0h4v4M4 18l3-1-1 3',
  roll: 'M2 9a10 10 0 1 1 1 9m-1-5 6 2 3-5 4-2 3 4m-7 1 5 4-4 4M6 8a2 2 0 1 0 1-4 2 2 0 0 0-1 4',
  jump: 'M5 12 12 4l7 8M12 5v14m-9 2h18',
  lock: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 12l4-4 4 4-4 4Z',
  heal: 'M9 3h6v5c9 6 6 14-3 14S0 14 9 8zM7 4h10M5 14h14m-7-3v7',
  use: 'M3 12 12 3l9 9-9 9zM9 12l3 3 5-6',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 3v16M15 5v16',
}
const glyph = (id: keyof typeof paths) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[id]}"/></svg>`
const touch = (id: keyof typeof paths, title: string) =>
  `<button data-button="${id}" title="${title}" aria-label="${title}">${glyph(id)}</button>`
function bind(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text
}
function hide(node: HTMLElement, hidden: boolean) {
  if (node.hidden !== hidden) node.hidden = hidden
}
const romanLabel = (i: number) => `${numerals[i]}　${books[i].name}`
function meter(id: string, value: number, max: number) {
  return `<div class="rpg-bar" role="meter" aria-label="${id}" aria-valuemin="0" aria-valuenow="${value}" aria-valuemax="${max}" data-stat="${id}"><i></i></div>`
}
function levelMap(plan: Route, c: Combat, sites: Sites) {
  const g = sites.goal().at
  const roads = plan.layout.paths
    .map((path) => `<polyline points="${path.map((p) => p.x + ',' + p.z).join(' ')}"/>`)
    .join('')
  const landmarks = sites.places
    .map((p) => {
      if (p.kind === 'cache' && c.save.has(p.id)) return ''
      if (p.kind === 'cache') return `<circle cx="${p.at.x}" cy="${p.at.z}" r="2.1" fill="#79cf9b"/>`
      if (p.kind === 'rest') return `<circle cx="${p.at.x}" cy="${p.at.z}" r="3.6" fill="#efd9a7"/>`
      return ''
    })
    .join('')
  return `<svg class="realm-chart" viewBox="-90 -204 180 224" role="img" aria-label="Map of paths, shrines, offerings, Rama and the current destination">
  <g fill="none" stroke-linejoin="round" stroke-linecap="round"><g stroke="#564730" stroke-width="4">${roads}</g><g stroke="#c09554" stroke-width="1" stroke-dasharray="1 3">${roads}</g></g>
  ${landmarks}<path transform="translate(${g.x} ${g.z})" d="M0-7 5 0 0 7-5 0Z" fill="#ffc859" stroke="#ffeabd" stroke-width=".9"/>
  <path transform="translate(${c.body.p.x} ${c.body.p.z}) rotate(${(-c.yaw * 180) / Math.PI})" fill="#a7d6ff" stroke="#203745" stroke-width="1" d="M0-8 5 6 0 3-5 6Z"/>
  </svg>`
}

export function hud(
  touchMode: boolean,
  plan: Route,
  sites: Sites,
  save: Journey,
  c: Combat,
  action: (link: string) => void,
  resolution?: Host['resolution'],
) {
  const region = save.current,
    chapter = chapters[region],
    book = regions.indexOf(region)
  const root = document.createElement('div')
  root.id = 'realm'
  root.classList.toggle('portable', touchMode)
  root.innerHTML = `
   <div class="field-ui" hidden>
    <div class="wounds"></div>
    <div class="condition">
      <div class="sigil">${sun}<span></span></div>
      <div class="vitals">${meter('Health', c.hp, save.hp)}${meter('Stamina', c.stamina, save.stamina)}<div class="numbers"></div></div>
    </div>
    <div class="beacon"><div class="azimuth"><i></i><b></b></div><span></span></div>
    <div class="quest-mark" aria-hidden="true"><i></i></div>
    <div class="objective"><span></span><b></b></div>
    <div class="navigation"><button data-button="map" aria-label="Journal" title="Journal (Tab)">${glyph('map')}</button><button data-button="pause" aria-label="Pause" title="Pause (Esc)">${icon('pause')}</button></div>
    <div class="rpg-place"><small></small><strong></strong></div>
    <div class="target-lock"></div><div class="arrow-aim"></div>
    <div class="enemy-hp"><label></label>${meter('Opponent', 0, 1)}</div>
    <div class="rpg-boss"><label></label>${meter('Guardian', 0, 1)}</div>
    <div class="bottom-belt"><div class="flasks">${glyph('heal')}<span></span><kbd>R</kbd></div><div class="merit">${sun}<span></span></div></div>
    <div class="event-label" role="status"></div>
    <button class="action-near" data-button="use"><kbd>E</kbd><span></span></button>
    <div class="learn"></div>
    <div class="mobile-input"><div data-stick><i></i></div>${touch('cut', 'Slash')}${touch('heavy', 'Heavy attack')}${touch('guard', 'Guard')}${touch('bow', 'Aim and release')}${touch('jump', 'Jump')}${touch('roll', 'Dodge')}${touch('lock', 'Lock on')}${touch('heal', 'Drink amrita')}</div>
   </div>
   <div class="film-shade"></div>
   <section class="realm-menu" hidden aria-label="Journey menu"><div class="menu-copy"></div></section>`
  const get = (s: string) => root.querySelector<HTMLElement>(s)!
  const world = get('.field-ui'),
    panel = get('.realm-menu'),
    copy = get('.menu-copy')
  const near = get('.action-near'),
    notice = get('.event-label')
  const marker = get('.quest-mark')
  const zone = get('.rpg-place'),
    vitals = get('.numbers')
  const badge = get('.sigil span'),
    money = get('.merit span'),
    bottles = get('.flasks span')
  const quest = get('.objective span'),
    instruction = get('.objective b'),
    beacon = get('.beacon'),
    distance = get('.beacon span'),
    compass = get('.azimuth b')
  const tell = get('.target-lock'),
    bar = get('.enemy-hp'),
    boss = get('.rpg-boss'),
    aim = get('.arrow-aim'),
    wounds = get('.wounds')
  const learn = get('.learn')
  const bars = new Map(Array.from(root.querySelectorAll<HTMLElement>('[data-stat]'), (n) => [n.dataset.stat!, n]))
  let expiry = -1,
    zoneAt = -100,
    hideAt = -1,
    current: Panel = 'title',
    lastHint = ''
  const setBar = (name: string, value: number, max: number) => {
    const node = bars.get(name)!
    const key = Math.ceil(value)
    if (
      node.getAttribute('aria-valuenow') !== String(key) ||
      node.getAttribute('aria-valuemax') !== String(max) ||
      !node.style.getPropertyValue('--fill')
    ) {
      node.setAttribute('aria-valuenow', String(key))
      node.setAttribute('aria-valuemax', String(max))
      node.style.setProperty('--fill', String(clamp(value / max, 0, 1)))
    }
  }
  root.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-link]')
    if (btn?.dataset.link === 'resolution' && resolution) {
      resolution.cycle()
      bind(btn.querySelector('small')!, resolution.label)
    } else if (btn) action(btn.dataset.link!)
    else if (e.target === panel && current !== 'title') action('back')
  })
  function show(which: Panel) {
    current = which
    root.dataset.view = which
    const playing = which === 'play'
    world.hidden = !playing
    panel.hidden = playing || which === 'photo'
    if (playing || which === 'photo') {
      copy.innerHTML = ''
      return
    }
    const rank = `Level ${save.rank()}  ·  ${save.merit} merit`
    const resume = menu('back', 'Return')
    const heading = (small: string, title: string, blurb = '') =>
      `<div class="overline">${small}</div><h2>${title}</h2>${blurb ? '<p>' + blurb + '</p>' : ''}`
    const story = menu('books', 'Story mode', '70 levels')
    const nav = menu('help', 'Controls', touchMode ? '' : 'H')
    const go = menu('resume', 'Resume')
    const currentBook = episodes.filter((e) => e.book === book)
    const actions = [
      ['Move', 'W A S D', 'Left stick'],
      ['Look', 'Drag · Arrows · V', 'Swipe'],
      ['Sprint', 'Hold Shift', 'Push stick to edge'],
      ['Dodge · Jump', 'Space · C', 'Roll · Arrow'],
      [touchMode ? 'Lock on' : 'Lock on · Cycle', 'Q · Y', 'Target'],
      ['Light · Heavy', 'Click · K', 'Sword · Heavy'],
      ['Guard · Parry', 'Hold L · Time L', 'Hold shield'],
      ['Aim · Fire', 'Hold right click or B', 'Hold bow · Drag'],
      ['Use · Heal', 'E · R', 'Prompt · Flask'],
      ['Journal · Pause', 'Tab · Esc', 'Map · Pause'],
    ]
    switch (which) {
      case 'newer':
        copy.innerHTML =
          heading('Saved progress', 'Journey updated', 'Another tab has a newer checkpoint.') +
          menu('refresh', 'Use latest save')
        break
      case 'title':
        copy.innerHTML = `<div class="title-crest">${sun}</div><div class="title-script" lang="sa">रामायण</div><h1>Ramayan</h1>
        <nav>${menu('begin', save.started ? 'Continue journey' : 'Begin journey', save.started ? chapter.place : '')}${story}${menu('adventures', 'Three adventures')}${menu('help', 'Controls')}</nav>
        <button type="button" class="title-age" aria-controls="credits" aria-label="Recommended for ages ${recommendedAge}. Open Credits"><span>${recommendedAge}</span></button>`
        break
      case 'pause':
        copy.innerHTML =
          heading(romanLabel(book), chapter.place, chapter.name) +
          go +
          menu('photo', 'Camera', touchMode ? '' : 'Z') +
          menu('journal', 'Journal', touchMode ? '' : 'Tab') +
          (touchMode && resolution ? menu('resolution', 'Resolution', resolution.label) : '') +
          nav +
          story +
          menu('adventures', 'Three adventures') +
          menu('title', 'Title screen')
        break
      case 'guide':
        copy.innerHTML = heading(chapter.place, chapter.guide, chapter.words) + menu('resume', 'Continue')
        break
      case 'rest':
        copy.innerHTML =
          heading(chapter.place, 'Wayside shrine', rank) +
          menu('recover', 'Rest', 'Refill amrita') +
          menu('skills', 'Grow stronger', save.cost() + ' merit') +
          menu('travel', 'Travel') +
          menu('book', 'Chapters', books[book].name) +
          menu('resume', 'Leave')
        break
      case 'skills': {
        const lines = { vitality: 'Health', strength: 'Weapon damage', focus: 'Stamina' }
        copy.innerHTML =
          heading(
            rank,
            'Grow stronger',
            'Each blessing costs ' + save.cost() + ' merit. Earn merit from encounters and offerings.',
          ) +
          upgrades.map((k) => menu('upgrade/' + k, lines[k], save.preview(k), !save.canUpgrade(k))).join('') +
          resume
        break
      }
      case 'travel':
        copy.innerHTML =
          heading('Wayside shrine', 'Travel') +
          regions
            .map((r, i) =>
              menu(
                'travel/' + r,
                chapters[r].place,
                r === region ? 'Here' : save.available(r) ? numerals[i] : 'Locked',
                !save.available(r) || r === region,
              ),
            )
            .join('') +
          resume
        break
      case 'journal': {
        const q = sites.goal()
        copy.innerHTML =
          heading(romanLabel(book), chapter.place, q.title + ' · ' + Math.round(dist(q.at, c.body.p)) + ' m') +
          '<div class="rpg-map">' +
          levelMap(plan, c, sites) +
          '<div class="map-key"><span>Rama</span><span>Destination</span><span>Shrine</span><span>Offering</span></div></div>' +
          menu('book', 'Chapters', String(currentBook.length)) +
          menu('help', 'Controls') +
          go
        break
      }
      case 'book':
        copy.innerHTML =
          heading(romanLabel(book), 'Chapters', 'Play any story challenge. Your journey resumes at the last shrine.') +
          '<div class="story-scroll">' +
          currentBook.map((e) => menu('memory/' + e.id, e.title, String(e.number))).join('') +
          '</div>' +
          resume
        break
      case 'help':
        copy.innerHTML =
          heading('Ramayan', 'Controls') +
          '<div class="howto">' +
          actions.map((r) => `<div><span>${r[0]}</span><b>${r[touchMode ? 2 : 1]}</b></div>`).join('') +
          '</div>' +
          `<p>Release the bow to shoot. Guard just before contact to stagger a foe.</p>` +
          resume
        break
      case 'fallen':
        copy.innerHTML =
          heading(chapter.place, 'Rama falls', 'You keep your merit and completed tasks.') +
          menu('revive', 'Return to shrine') +
          menu('title', 'Title screen')
        break
      case 'pass':
        copy.innerHTML =
          heading(romanLabel(book), chapter.name, chapter.story) +
          menu('onward', 'Travel to ' + chapters[regions[book + 1]].place) +
          menu('resume', 'Stay here')
        break
      case 'ending':
        copy.innerHTML =
          heading('Seven books · Level ' + save.rank(), 'The Sarayu', chapter.story) +
          menu('travel', 'Return to a region') +
          story +
          menu('title', 'Title screen')
        break
    }
    if (which !== 'guide' && which !== 'newer') {
      const choices = copy.querySelector('nav') ?? copy
      choices.insertAdjacentHTML(
        'beforeend',
        '<button type="button" class="choice" data-credits aria-controls="credits"><b>Credits</b></button>',
      )
    }
    if (!save.persistent)
      copy.insertAdjacentHTML('beforeend', '<p class="session-note">Progress lasts for this session.</p>')
    copy.scrollTop = 0
    if (!touchMode) copy.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }
  function announce(text: string, seconds = 1.56) {
    bind(notice, text)
    expiry = c.time + seconds
    notice.style.opacity = '1'
  }
  function location(delay = 0) {
    bind(get('.rpg-place small'), romanLabel(book))
    bind(get('.rpg-place strong'), chapter.place)
    zoneAt = c.time + delay
    hideAt = zoneAt + 13
  }
  const pinPoint = new Vector3(),
    tip = new Vector3(),
    nock = new Vector3(),
    dir = new Vector3()
  function pin(node: HTMLElement, point: Vector3, y: number) {
    const q = c.lens.project(pinPoint.copy(point).setY(point.y + y))
    hide(node, !q.visible)
    if (q.visible) node.style.transform = 'translate(' + 100 * q.x + 'dvw,' + 100 * q.y + 'dvh) translate(-50%,-50%)'
  }
  function update(place?: Place) {
    if (current !== 'play') return
    const player = c.body.p
    const danger = c.danger
    const goal = sites.goal()
    setBar('Health', c.hp, save.hp)
    setBar('Stamina', c.stamina, save.stamina)
    bind(vitals, Math.ceil(c.hp) + ' / ' + save.hp)
    bind(money, String(save.merit))
    bind(bottles, String(c.flasks))
    bind(badge, String(save.rank()))
    bind(quest, goal.title)
    bind(instruction, goal.sub)
    const next = sites.waypoint(player, goal.at)
    const d = dist(player, next)
    const angle = delta(turnTo(player, next), c.lens.yaw)
    if (danger || d < 3.08 || d > 96 || c.aiming) hide(marker, true)
    else {
      pin(marker, next, goal.id === 'stone' ? 0.56 : 2.3)
      marker.style.opacity = String(smoothstep(d, 3, 6) * (1 - smoothstep(d, 60, 97)))
    }
    const side = Math.abs(angle) < 0.414 ? '' : angle < 0 ? 'left' : 'right'
    if (compass.className !== side) compass.className = side
    const bearing = 50 + clamp(angle / 1.316, -1, 1) * 47
    compass.style.left = bearing.toFixed(3) + '%'
    bind(distance, Math.ceil(d + dist(next, goal.at)) + ' m')
    const target = c.target
    if (target) pin(tell, target.body.p, target.body.height * 0.617)
    else hide(tell, true)
    const selected = target ?? (c.lastFoe?.alive && c.time - c.lastFoe.hurtAt < 4 ? c.lastFoe : undefined)
    const ruler = c.boss
    if (selected && selected !== ruler) {
      pin(bar, selected.body.p, selected.body.height + 0.178)
      setBar('Opponent', selected.hp, selected.maximum)
      bind(bar.firstElementChild as HTMLElement, selected.name)
      bar.classList.toggle('attack', selected.tell)
    } else hide(bar, true)
    hide(boss, !ruler)
    if (ruler) {
      bind(boss.firstElementChild as HTMLElement, ruler.boss ? chapter.title! : ruler.name)
      setBar('Guardian', ruler.hp, ruler.maximum)
      boss.classList.toggle('attack', ruler.tell)
    }
    root.classList.toggle('in-combat', danger)
    if (c.aiming) {
      c.hero.point.getWorldPosition(tip)
      c.hero.nock.getWorldPosition(nock)
      dir.subVectors(tip, nock).normalize()
      const target = sites.activeTarget(c)
      const range = Math.min(46, target ? tip.distanceTo(target) : c.target ? dist(tip, c.target.body.p) : 24)
      const point = tip.addScaledVector(dir, range)
      point.y -= drop(range / (26 + 41 * c.charge))
      pin(aim, point, 0)
      aim.style.setProperty('--ready', String(c.charge))
    } else hide(aim, true)
    wounds.style.opacity = String(
      Math.max(0.692 * (1 - smoothstep(c.time - c.lastHit, 0, 0.59)), c.hp < save.hp * 0.29 ? 0.28 : 0),
    )
    hide(near, !place || c.fallen || c.aiming)
    if (place) bind(near.lastElementChild as HTMLElement, place.prompt)
    notice.style.opacity = String(clamp((expiry - c.time) * 4.78, 0, 1))
    const reveal = c.time - zoneAt
    zone.style.opacity = String(danger ? 0 : smoothstep(reveal, 0, 0.514) * (1 - smoothstep(reveal, 2.62, 3.86)))
    hide(beacon, !!ruler)
    const text = touchMode
      ? ''
      : danger
        ? 'Q  Lock    ·    Click  Strike    ·    L  Guard    ·    Space  Dodge'
        : c.time < hideAt
          ? 'W A S D  Move    ·    Drag  Look    ·    Shift  Sprint    ·    H  Controls'
          : ''
    if (text !== lastHint) {
      bind(learn, text)
      lastHint = text
    }
    hide(learn, !text || c.aiming || !!place || !!ruler)
  }
  return { root, show, update, location, announce }
}
