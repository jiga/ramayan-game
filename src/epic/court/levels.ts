const fire = 'Wait for the ember to face an unlit lamp. Tap or press Space to send it across the altar.'
const circle =
  'Turn the rings to connect the gold rays. Tap a ring, or select with Up and Down and turn with Left and Right.'
const pairs = 'Find matching pairs. Tap a seal, or use the arrow keys and Space to reveal it.'
const maze =
  'Swipe or use arrows. Slide until a block stops you. Collect the green jewels, then reach the golden circle.'
const strength = 'Hold to build strength. Release in the gold band. Use a touch, the mouse or Space.'
const call = 'Watch the order. Repeat it by touch or use Left or Right and Space.'
export const courtHelp = {
  birth: fire,
  training: circle,
  ahalya: circle,
  shiva: strength,
  wedding:
    'Choose the flower named below the couple. Tap a tray or use the arrow keys and Space. Keys 1, 2 and 3 also work.',
  boons: pairs,
  sandals: maze,
  agastya: pairs,
  surpanakha: call,
  pact: fire,
  anklet:
    'Remember both anklets. Tap to turn the seals, then choose the two anklets. Use arrows and Space on a keyboard.',
  kingship: maze,
  wind: circle,
  ring: circle,
  token: maze,
  herbs: pairs,
  sun: circle,
  agni: fire,
  crown: maze,
  twins: pairs,
  recital:
    'Choose the symbol named below the stage. Recall six events in order. Tap a seal or use the arrow keys and Space.',
  earth: circle,
  gate: call,
}
export type CourtId = keyof typeof courtHelp
