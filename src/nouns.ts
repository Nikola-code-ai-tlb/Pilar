import type { Word } from './model.ts'

// Reading order of the six-column engraving sheet. Only these IDs can resolve to art.
export const nouns = [
  'temple',
  'column',
  'statue',
  'roof',
  'wall',
  'treasure',
  'gold',
  'mountain',
  'house',
  'bridge',
  'tree',
  'boat',
  'book',
  'watch',
  'rabbit',
  'horse',
  'bird',
  'cat',
  'earth',
  'crystal',
  'wave',
  'water',
  'shore',
  'amphitheatre',
  'football',
  'basketball',
  'racket',
  'bicycle',
  'car',
  'airplane',
  'apple',
  'bread',
  'coffee',
  'flower',
  'butterfly',
  'dog',
  'hill',
  'city',
  'marble',
  'rock',
  'mask',
  'gift',
  'museum',
  'church',
  'street',
  'room',
  'door',
  'window',
  'castle',
  'pyramid',
  'cliff',
  'river',
  'lake',
  'forest',
  'pencil',
  'envelope',
  'key',
  'phone',
  'camera',
  'map',
  'train',
  'bus',
  'chair',
  'table',
  'bed',
  'lamp',
  'hand',
  'eye',
  'fish',
  'cup',
  'cake',
  'cheese',
]

// A model can select a concrete sense in any language. Missing or unfamiliar
// IDs simply leave the glossary usable, with no additional generation request.
export function illustratedGloss<T extends Pick<Word, 'morphology_note'>>(
  gloss: T,
): T & { illustration?: string } {
  const match = gloss.morphology_note.match(/\s*\[art:([a-z -]+)\]\s*$/i)
  if (!match || !match.index) return gloss
  const illustration = match[1].trim().toLowerCase()
  return {
    ...gloss,
    morphology_note: gloss.morphology_note.slice(0, match.index),
    ...(nouns.includes(illustration) && { illustration }),
  }
}

const aliases = new Map([
  ['parthenon', 'temple'],
  ['acropolis', 'temple'],
  ['athena', 'statue'],
  ['goddess', 'statue'],
  ['sculpture', 'statue'],
  ['pillar', 'column'],
  ['pocket watch', 'watch'],
  ['globe', 'earth'],
  ['sea', 'wave'],
  ['ocean', 'wave'],
  ['beach', 'shore'],
  ['amphitheater', 'amphitheatre'],
  ['soccer ball', 'football'],
  ['bike', 'bicycle'],
  ['tennis racket', 'racket'],
  ['plane', 'airplane'],
  ['aeroplane', 'airplane'],
  ['town', 'city'],
  ['stone', 'rock'],
  ['present', 'gift'],
  ['mobile phone', 'phone'],
  ['cell phone', 'phone'],
  ['smartphone', 'phone'],
])

function resolve(value: string) {
  const name = value
    .trim()
    .toLowerCase()
    .replace(/^(?:the|a|an) /, '')
  for (const form of [name, name.replace(/s$/, ''), name.replace(/ies$/, 'y'), name.replace(/es$/, '')]) {
    if (nouns.includes(form)) return form
    if (aliases.has(form)) return aliases.get(form)
  }
}

export function nounPicture(word: Word, language: string) {
  if (word.illustration && nouns.includes(word.illustration)) return word.illustration
  // Offline and legacy lessons never include sense IDs. Match entire noun
  // glosses only so a verb, a phrase or a pronoun cannot pick up a nearby object.
  if (!/\bnoun\b/i.test(word.morphology_note)) return
  const context = word.contextual_translation
  if (/^(wood|ground|land|soil)$/i.test(context.replace(/^the /i, ''))) return
  return (
    resolve(context) ??
    resolve(word.literal_translation.split(',')[0]) ??
    (language === 'en' ? resolve(word.lemma) : undefined)
  )
}
