import type { Region, Fighter } from '../rpg/contract'
import type { createSita } from '../epic/trail/sita'

type Look =
  | NonNullable<Parameters<typeof createSita>[1]>
  | 'ocean'
  | 'courtVanara'
  | 'bow'
  | 'exile'
  | 'draw'
  | 'default'
type Subject =
  | 'sita'
  | 'hanuman'
  | 'rama'
  | Exclude<Region, 'shore' | 'kishkindha' | 'sarayu'>
  | Extract<Fighter, 'tataka' | 'khara' | 'ravana' | 'indrajit' | 'vali'>
type Note = { look: Look; scene: string; detail: string; verse: string; url: string }
export type Entry = { id: Subject; name: string; original: string; views: Note[] }

const kanda = (book: string, n: number) =>
  'https://valmikiramayan.org/' +
  book +
  '/sarga' +
  n +
  '/' +
  (book === 'baala' ? 'bala' : book === 'kish' ? 'kishkindha' : book) +
  '_' +
  n +
  '_frame.htm'
const text = (look: Look, scene: string, detail: string, verse: string, url: string): Note => ({
  look,
  scene,
  detail,
  verse,
  url,
})
export const people: Entry[] = [
  {
    id: 'sita',
    name: 'Sita',
    original: 'सीता',
    views: [
      text(
        'grove',
        'Ashoka grove',
        'Hanuman recognises Sita in a worn yellow garment. One dark braid falls to her hip. She cups her hands for Rama’s ring.',
        'Sundara Kanda 5.15.21–30',
        kanda('sundara', 15),
      ),
      text(
        'court',
        'The wedding',
        'Janaka brings Sita before Rama, adorned for the wedding. The lotus pendant and the floral border are the artists’ interpretation.',
        'Bala Kanda 1.73.25',
        'https://heritage.iitk.ac.in/VRAM/1.73.25',
      ),
      text(
        'forest',
        'Departure from Ayodhya',
        'Sita asks how the forest ascetics fasten their clothes. Rama ties the bark over her silk. The two fabrics meet at her shoulder.',
        'Ayodhya Kanda 2.37.11–14',
        kanda('ayodhya', 37),
      ),
      text(
        'reunion',
        'Reunion in Lanka',
        'Agni returns Sita to Rama. The poem describes red clothing, dark curls, gold and garlands. The game pairs red silk with white flowers.',
        'Yuddha Kanda 6.118.3–4',
        'https://www.valmikiramayan.net/yuddha/sarga118/yuddhasans118.htm',
      ),
      text(
        'hermitage',
        'At the Sarayu',
        'The game imagines this meeting beside the river. The spare ochre garment draws on the account of Sita’s final oath.',
        'Uttara Kanda 7.97.10',
        'https://shriramkatha.netlify.app/valmiki/uttara/97/',
      ),
      text(
        'oath',
        'The final oath',
        'Sita lowers her gaze and joins her palms. Her clothing is red ochre. The game gives her a slow bow as she prepares to speak.',
        'Uttara Kanda 7.97.10',
        'https://shriramkatha.netlify.app/valmiki/uttara/97/',
      ),
    ],
  },
  {
    id: 'hanuman',
    name: 'Hanuman',
    original: 'हनुमान्',
    views: [
      text(
        'ocean',
        'Return from Lanka',
        'Sita sees a tawny Vanara in white, with eyes like refined gold. The game keeps that white cloth for his return across the sea.',
        'Sundara Kanda 5.32.1–2',
        kanda('sundara', 32),
      ),
      text(
        'courtVanara',
        'Kishkindha',
        'The copper face, round eyes and raised tail draw on the ocean leap. The crown and the mace follow a later artistic convention.',
        'Sundara Kanda 5.1.59–61',
        'https://heritage.iitk.ac.in/VRAM/5.1.60',
      ),
    ],
  },
  {
    id: 'rama',
    name: 'Rama',
    original: 'राम',
    views: [
      text(
        'bow',
        'The royal archer',
        'Hanuman describes broad shoulders, long arms and a dark complexion. The game interprets the word śyāma through the deep blue of Rama’s portrait.',
        'Sundara Kanda 5.35.15–16',
        kanda('sundara', 35),
      ),
      text(
        'exile',
        'In the forest',
        'The brothers put away fine clothes and take the dress of ascetics. Rama keeps his bow, the bark wrap and his tied locks.',
        'Ayodhya Kanda 2.37.7–8',
        kanda('ayodhya', 37),
      ),
      text(
        'draw',
        'Full draw',
        'Hanuman praises Rama’s skill with the bow. The game uses a two-finger draw. The arrow sits between his index and middle fingers.',
        'Sundara Kanda 5.35.14',
        kanda('sundara', 35),
      ),
    ],
  },
  {
    id: 'hermitage',
    name: 'Vishvamitra',
    original: 'विश्वामित्र',
    views: [
      text(
        'default',
        'At Siddhashrama',
        'Dasharatha sees a sage radiant from a life of discipline. The grey beard, cotton mantle and staff are the game’s interpretation of that life.',
        'Bala Kanda 1.18.43–44',
        kanda('baala', 18),
      ),
    ],
  },
  {
    id: 'ayodhya',
    name: 'Bharata',
    original: 'भरत',
    views: [
      text(
        'default',
        'The sandals of Rama',
        'Bharata asks his brother to come home. Rama notices the matted locks, bark cloth and dark antelope skin of a prince who has given up the throne.',
        'Ayodhya Kanda 2.101.2–3',
        kanda('ayodhya', 101),
      ),
    ],
  },
  {
    id: 'dandaka',
    name: 'Lakshmana',
    original: 'लक्ष्मण',
    views: [
      text(
        'default',
        'The forest bowman',
        'Hanuman remarks on the brothers’ unadorned arms and their fine bows. A dark leather strap secures Lakshmana’s quiver over his bark garment.',
        'Kishkindha Kanda 4.3.12–18',
        kanda('kish', 3),
      ),
    ],
  },
  {
    id: 'lanka',
    name: 'Vibhishana',
    original: 'विभीषण',
    views: [
      text(
        'default',
        'Leaving Lanka',
        'Vibhishana leaves Ravana with a mace in hand. The light silk recalls Trijata’s dream of him in white. The emerald fittings are an artistic choice.',
        'Yuddha Kanda 6.16.17',
        'https://www.valmikiramayan.net/utf8/yuddha/sarga16/yuddhasans16.htm',
      ),
    ],
  },
  {
    id: 'tataka',
    name: 'Tataka',
    original: 'ताटका',
    views: [
      text(
        'default',
        'The forest of Tataka',
        'Tataka rushes through a cloud of dust and rains stones on the brothers. Her great size and fierce face come from the poem. The stone club is a game detail.',
        'Bala Kanda 1.26.9–16',
        kanda('baala', 26),
      ),
    ],
  },
  {
    id: 'vali',
    name: 'Vali',
    original: 'वाली',
    views: [
      text(
        'default',
        'King of Kishkindha',
        'Indra’s gift hangs on Vali’s broad chest. The gold necklace sets him apart from Sugriva, who wears a flowering vine in their duel.',
        'Kishkindha Kanda 4.17.5–11',
        kanda('kish', 17),
      ),
    ],
  },
  {
    id: 'khara',
    name: 'Khara',
    original: 'खर',
    views: [
      text(
        'default',
        'The last weapon',
        'Khara raises a mace bound in gold. His quiver recalls the arrows he used earlier in the fight against Rama.',
        'Aranya Kanda 3.29.21–25',
        kanda('aranya', 29),
      ),
    ],
  },
  {
    id: 'indrajit',
    name: 'Indrajit',
    original: 'इन्द्रजित्',
    views: [
      text(
        'default',
        'The archer of Lanka',
        'Ravana’s son sets out on a chariot drawn by four tigers. He carries a great bow. In the game he wears it across his back.',
        'Sundara Kanda 5.48.18–21',
        kanda('sundara', 48),
      ),
    ],
  },
  {
    id: 'ravana',
    name: 'Ravana',
    original: 'रावण',
    views: [
      text(
        'default',
        'Lord of Lanka',
        'Hanuman sees ten heads, fierce red eyes, a gold crown and pearls against dark skin. The game carries these court ornaments into battle.',
        'Sundara Kanda 5.49.2–8',
        kanda('sundara', 49),
      ),
    ],
  },
]
