import { byLevel, episodes, type Episode, type LevelId } from './books.ts'

const shelf = 'ramayan.books.v1'

export function reading(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined) {
  const done = new Set<LevelId>()
  let next = episodes[0],
    persistent = !!storage
  const unfinished = (e: Episode) => !done.has(e.id)
  function read() {
    if (!persistent) return
    let value: string | null | undefined
    try {
      value = storage?.getItem(shelf)
    } catch {
      persistent = false
      return
    }
    if (!value) return
    let saved
    try {
      saved = JSON.parse(value)
    } catch {
      return
    }
    if (Array.isArray(saved?.done)) {
      for (const id of saved.done) {
        const entry = byLevel.get(id)
        if (entry) done.add(entry.id)
      }
    }
    const page = byLevel.get(saved?.next)
    next = page && unfinished(page) ? page : (episodes.find(unfinished) ?? episodes[0])
  }
  function write() {
    if (!persistent) return
    try {
      storage?.setItem(shelf, JSON.stringify({ next: next.id, done: [...done] }))
    } catch {
      persistent = false
    }
  }
  read()
  return {
    done,
    get next() {
      return next
    },
    get persistent() {
      return persistent
    },
    sync(key: string | null) {
      if (key !== shelf) return false
      read()
      return true
    },
    begin(page: Episode) {
      // A different tab may have completed another part of the story.
      read()
      if (unfinished(page)) next = page
      write()
    },
    finish(page: Episode) {
      read()
      done.add(page.id)
      if (!unfinished(next))
        next = episodes.slice(page.number).find(unfinished) ?? episodes.find(unfinished) ?? episodes[0]
      write()
    },
  }
}
