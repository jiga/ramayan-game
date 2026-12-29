import type { Fighter, Region } from './contract'
import type { Route } from './routes'

export type Site = Exclude<keyof Route, 'layout' | 'road'>
export type Task = {
  id: string
  site: Site
  kind: 'lamp' | 'sandals' | 'mark' | 'sal' | 'duel' | 'throne' | 'jewel'
  label: string
  verb: string
  after: string
}
export type Chapter = {
  name: string
  place: string
  guide: string
  words: string
  goal: string
  story: string
  foe?: Fighter
  title?: string
  tasks: Task[]
}
function lamp(id: string, site: Site, label: string): Task {
  return { id, site, kind: 'lamp', label, verb: 'Light the lamp', after: label + ' lit' }
}

export const chapters: Record<Region, Chapter> = {
  hermitage: {
    name: 'The sacred fire',
    place: 'Siddhashrama',
    guide: 'Vishvamitra',
    words: 'Tataka comes when the forest falls silent. Light both lamps, Rama. I will tend the sacred fire.',
    goal: 'Relight the two watch fires',
    story: 'The rite is safe. At Mithila, Rama breaks Shiva’s bow and wins Sita’s hand.',
    foe: 'tataka',
    title: 'Tataka, scourge of the forest',
    tasks: [lamp('watch', 'approach', 'Forest watch'), lamp('offering', 'altar', 'Votive court')],
  },
  ayodhya: {
    name: 'The empty throne',
    place: 'Ayodhya',
    guide: 'Bharata',
    words:
      'The kingdom is yours, brother. If I cannot bring you home, give me your sandals. They will rule in your place.',
    goal: 'Leave the kingdom in Bharata’s care',
    story: 'Bharata places the sandals on the throne. Rama, Sita and Lakshmana enter the forest.',
    foe: 'sentinel',
    title: 'Keeper of the royal oath',
    tasks: [
      {
        id: 'pada',
        site: 'west',
        kind: 'sandals',
        label: 'Royal sandals',
        verb: 'Take the sandals',
        after: 'Bring the sandals to the court',
      },
      {
        id: 'throne',
        site: 'court',
        kind: 'throne',
        label: 'Bharata’s court',
        verb: 'Place the sandals',
        after: 'The gatekeeper stirs',
      },
    ],
  },
  dandaka: {
    name: 'The trail of flowers',
    place: 'Dandaka',
    guide: 'Lakshmana',
    words:
      'Khara’s scouts bound the path with two seals. An arrow can break them. Stand where you can see the red glass.',
    goal: 'Break the red seals with arrows',
    story:
      'The forest falls quiet. Maricha draws the brothers away. Ravana carries Sita south, past the wounded Jatayu.',
    foe: 'khara',
    title: 'Khara of Janasthana',
    tasks: [
      {
        id: 'seal',
        site: 'approach',
        kind: 'mark',
        label: 'Guard seal',
        verb: 'Shoot the red seal',
        after: 'The guard seal breaks',
      },
      {
        id: 'web',
        site: 'east',
        kind: 'mark',
        label: 'Grove seal',
        verb: 'Shoot the red seal',
        after: 'The grove is free',
      },
    ],
  },
  kishkindha: {
    name: 'A promise of friendship',
    place: 'Kishkindha',
    guide: 'Hanuman',
    words:
      'Sugriva doubts your strength. Stand before the seven trees. Let a single arrow carry your answer through them all.',
    goal: 'Win Sugriva’s trust',
    story: 'Sugriva keeps his word. A search party sets out. Sampati sees Sita across the sea.',
    foe: 'vali',
    title: 'Vali, king of Kishkindha',
    tasks: [
      {
        id: 'sal',
        site: 'fork',
        kind: 'sal',
        label: 'Seven sal trees',
        verb: 'Draw through all seven',
        after: 'Seven trees. One arrow.',
      },
      {
        id: 'promise',
        site: 'court',
        kind: 'lamp',
        label: 'Fire of friendship',
        verb: 'Seal the pact',
        after: 'Sugriva has your word',
      },
    ],
  },
  shore: {
    name: 'Across the sea',
    place: 'Mahendra shore',
    guide: 'Hanuman',
    words: 'I found Sita beneath the Ashoka tree. She sent this jewel. Light the beacon and the vanaras will come.',
    goal: 'Call the army to the coast',
    story: 'The stones bear Rama’s name. The army crosses the sea and reaches Lanka.',
    foe: 'tide',
    title: 'Guardian of the tide',
    tasks: [
      {
        id: 'jewel',
        site: 'fork',
        kind: 'jewel',
        label: 'Sita’s jewel',
        verb: 'Receive the jewel',
        after: 'Sita waits in Lanka',
      },
      lamp('beacon', 'bastion', 'Western beacon'),
    ],
  },
  lanka: {
    name: 'The last arrow',
    place: 'Lanka',
    guide: 'Vibhishana',
    words: 'Indrajit guards the gate. His arrows hide in the smoke. Break his ward and stand beside Lakshmana.',
    goal: 'Open the road to Ravana',
    story: 'Ravana falls. Sita and Rama leave Lanka in Pushpaka. Lamps fill the streets of Ayodhya.',
    foe: 'ravana',
    title: 'Ravana, lord of Lanka',
    tasks: [
      {
        id: 'tower',
        site: 'approach',
        kind: 'mark',
        label: 'Fire ward',
        verb: 'Shoot the red seal',
        after: 'The ward falls',
      },
      {
        id: 'prince',
        site: 'court',
        kind: 'duel',
        label: 'Indrajit',
        verb: 'Defeat Indrajit',
        after: 'The gate of Lanka lies open',
      },
    ],
  },
  sarayu: {
    name: 'The last journey',
    place: 'The Sarayu',
    guide: 'Sita',
    words: 'The story lives on in the voices of our sons. Carry these lights to the river, one for each book.',
    goal: 'Carry seven lights to the Sarayu',
    story: 'The light passes to Lava and Kusha. At the Sarayu, Rama returns to his divine form.',
    tasks: [
      lamp('birth', 'arch', 'Ayodhya'),
      lamp('road', 'approach', 'The exile'),
      lamp('forest', 'fork', 'The forest'),
      lamp('vow', 'altar', 'Kishkindha'),
      lamp('ocean', 'rest', 'The leap'),
      lamp('war', 'court', 'Lanka'),
      lamp('home', 'arena', 'The return'),
    ],
  },
}

export type Encounter = { site: Site; x: number; z: number; kind: Fighter; boss?: boolean; id: string }
export function encounters(id: Region): Encounter[] {
  if (id === 'sarayu') return []
  const list: Encounter[] = []
  function add(kind: Fighter, site: Site, x = 0, z = 0, boss = false) {
    list.push({ site, x, z, kind, boss, id: boss ? 'boss' : kind === 'indrajit' ? 'prince' : site + '-' + list.length })
  }
  if (id !== 'ayodhya') {
    add('guard', 'approach', 2.7, 5)
    if (id === 'dandaka' || id === 'lanka') add('archer', 'fork', -4, -3.5)
    if (id === 'lanka') add('indrajit', 'court')
    else add(id === 'hermitage' ? 'archer' : 'brute', 'altar', -3, 1.7)
    add('brute', 'cave', 2.1, -1.5)
    add('guard', 'grove', -1.81, 1)
    if (id === 'shore') add('guard', 'bastion', 1.7, 3.5)
    if (id === 'kishkindha') add('archer', 'court', 2.1, -3)
  }
  const foe = chapters[id].foe
  if (foe) add(foe, 'arena', 0, -1, true)
  return list
}
