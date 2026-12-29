import { books, episodes, type Episode } from './books'
import { reading } from './progress'
import { icon, sun } from '../menu'
import night from '../art/night.webp'
import './library.css'

const art = import.meta.glob<string>('./covers/*.webp', { eager: true, import: 'default' })
export const cover = (entry: Episode) => art['./covers/' + entry.id + '.webp'] ?? night
const number = (n: number) => String(n).padStart(2, '0')
const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII']
const titles = books.map((book) => book.name.split(' ')[0])
const check =
  '<svg viewBox="0 0 18 18" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m2 9 5 5 9-10"/></svg>'
const chevron =
  '<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m6 2 7 7-7 7"/></svg>'

export function library(play: (page: Episode) => void, home: () => void) {
  let store: Storage | undefined
  try {
    store = window.localStorage
  } catch {
    /* Private windows can block storage. */
  }
  const record = reading(store)
  let selection = record.next
  const root = document.getElementById('epic')!
  const bookLevels = books.map((_, book) => episodes.filter((e) => e.book === book))
  root.innerHTML = `
   <div id="backdrop"><img id="picture-book" decoding="async" alt="" draggable="false"></div>
   <header class="chronicle">
    <button id="back-quick" aria-label="Back to adventures">${chevron} <span>Ramayan</span></button>
    <div id="tally"></div>
    <nav aria-label="Books" id="volumes">${books.map((book, k) => `<button aria-label="${book.name}" data-book="${k}"><b>${romans[k]}</b> ${titles[k]}</button>`).join('')}</nav>
   </header>
   <section class="index-panel" aria-label="Select a level">
    <div id="volume">
     <button aria-label="Previous book" id="older">${chevron}</button>
     <div class="volume-heading">
      <span id="script" lang="sa"></span>
      <div class="volume-name"><strong id="book-title"></strong>${chevron}<select id="all-books" aria-label="Choose a book">${books.map((b, i) => `<option value="${i}">${i + 1}. ${b.name}</option>`).join('')}</select></div>
     </div>
     <button aria-label="Next book" id="newer">${chevron}</button>
    </div>
    <div id="book-progress"></div>
    <nav id="levels" aria-label="Levels"></nav>
    <button type="button" data-credits aria-controls="credits">Credits</button>
   </section>
   <section class="selected-level" aria-label="Selected level">
     <div id="selected-type"></div>
     <h2 id="selected-title"></h2>
     <p id="premise"></p>
     <button id="read" class="action">${icon('play')}<span></span></button>
   </section>
   <div id="book-footer"></div>`
  const find = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>('#' + id)!
  const levelList = find('levels'),
    pick = find<HTMLSelectElement>('all-books')
  const buttons = Array.from(find('volumes').querySelectorAll('button'))
  const banner = find<HTMLImageElement>('picture-book')
  const open = document.getElementById('open-epic')!
  open.innerHTML = `${sun}<span>Story mode</span><small></small>`
  function counts() {
    const total = record.done.size
    const complete = total === episodes.length
    open.querySelector('span')!.textContent = total && !complete ? 'Continue story' : 'Story mode'
    open.querySelector('small')!.textContent = total ? `${total} / ${episodes.length}` : `${episodes.length} levels`
    find('tally').textContent = complete ? 'All levels complete' : `${total} / ${episodes.length} complete`
    find('book-footer').textContent = record.persistent ? '' : 'Progress lasts for this session'
  }
  const rows = episodes.map((event) => {
    const row = document.createElement('button')
    row.dataset.level = event.id
    row.className = 'level'
    row.innerHTML = `<span>${number(event.number)}</span><strong>${event.title}</strong><i></i>`
    row.onclick = () => choose(event, true)
    return row
  })
  function reveal() {
    if (root.hidden) return
    const row = levelList.querySelector('.level:focus') ?? rows[selection.number - 1]
    const area = levelList.getBoundingClientRect(),
      item = row.getBoundingClientRect()
    if (item.bottom > area.bottom - 1) levelList.scrollTop += item.bottom - area.bottom + 1
    if (item.top < area.top + 1) levelList.scrollTop -= area.top + 1 - item.top
  }
  new ResizeObserver(reveal).observe(levelList)
  function choose(page: Episode, focus = false) {
    const changed = root.dataset.book !== String(page.book)
    const restore = changed && levelList.contains(document.activeElement)
    selection = page
    const k = page.book,
      book = books[k],
      list = bookLevels[k]
    for (const [j, b] of buttons.entries()) {
      b.setAttribute('aria-pressed', String(k === j))
      b.classList.toggle(
        'passed',
        bookLevels[j].every((e) => record.done.has(e.id)),
      )
    }
    pick.value = String(k)
    find('script').textContent = book.script
    find('book-title').textContent = book.name
    find('book-progress').textContent =
      book.theme + '   ·   ' + list.filter((e) => record.done.has(e.id)).length + ' / ' + list.length
    if (changed) {
      levelList.replaceChildren(...list.map((event) => rows[event.number - 1]))
      levelList.scrollTop = 0
    }
    for (const event of list) {
      const row = rows[event.number - 1]
      const done = record.done.has(event.id)
      row.setAttribute('aria-current', String(event === page))
      row.setAttribute('aria-label', `Level ${event.number}, ${event.title}${done ? ', completed' : ''}`)
      row.lastElementChild!.innerHTML = done ? check : event === page ? icon('play') : ''
    }
    find('selected-type').textContent = 'Level ' + number(page.number) + '   /   ' + episodes.length
    find('selected-title').textContent = page.title
    find('premise').textContent = page.premise
    find('read').querySelector('span')!.textContent = record.done.has(page.id) ? 'Replay level' : 'Play level'
    banner.src = cover(page)
    root.dataset.book = String(k)
    root.dataset.level = page.id
    if (focus || restore) rows[page.number - 1].focus({ preventScroll: true })
    reveal()
  }
  function change(book: number) {
    const list = bookLevels[(book + books.length) % books.length]
    choose(list.find((e) => !record.done.has(e.id)) ?? list[0])
  }
  buttons.forEach((b, j) => (b.onclick = () => change(j)))
  pick.onchange = () => change(Number(pick.value))
  find('older').onclick = () => change(selection.book - 1)
  find('newer').onclick = () => change(selection.book + 1)
  find('read').onclick = () => play(selection)
  find('back-quick').onclick = home
  window.addEventListener('storage', (event) => {
    if (!record.sync(event.key)) return
    counts()
    if (!root.hidden) choose(selection, levelList.contains(document.activeElement))
  })
  counts()
  return {
    record,
    show(page = record.next) {
      root.hidden = false
      counts()
      choose(page)
    },
    hide() {
      root.hidden = true
      counts()
    },
    input(e: KeyboardEvent) {
      if (e.target === pick) return
      const key = e.code
      if (key === 'Escape') home()
      else if (key === 'ArrowLeft' || key === 'ArrowRight') change(selection.book + (key === 'ArrowLeft' ? -1 : 1))
      else if (key === 'ArrowUp' || key === 'ArrowDown') {
        const i = selection.number - 1 + (key === 'ArrowDown' ? 1 : -1)
        choose(episodes[(i + episodes.length) % episodes.length], true)
      } else if (/^Digit[1-7]$/.test(key)) change(Number(key[5]) - 1)
      else if (
        (key === 'Enter' || key === 'Space') &&
        (!(e.target instanceof HTMLButtonElement) || e.target.dataset.level === selection.id)
      )
        play(selection)
      else return
      e.preventDefault()
    },
    state() {
      return {
        book: selection.book + 1,
        title: books[selection.book].name,
        selected: selection.id,
        levels: bookLevels[selection.book].map((e) => [e.id, e.title]),
        total: episodes.length,
        completed: [...record.done],
        resume: record.next.id,
      }
    },
  }
}
