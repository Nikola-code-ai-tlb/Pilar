import { wordPattern, type Lesson, type Track } from './model.ts'
import recordings from './content/starters.json' with { type: 'json' }
import { sampleComparisons } from './content/comparisons.ts'

type Gloss = [meaning: string, grammar: string, lemma?: string, context?: string]
type Sample = Pick<Lesson, 'title' | 'bridges' | 'questions' | 'prompt'> & {
  lines: string[]
  sounds: string[]
  glossary: Record<string, Gloss>
}

const temple: Gloss = ['temple', 'Masculine noun, singular', undefined, 'ancient place of worship']
const marble: Gloss = ['marble', 'Masculine noun, singular', undefined, 'stone used for the roof']
const samples: Record<string, Sample> = {
  es: {
    title: 'El Partenón',
    lines: [
      'El Partenón es un templo en Atenas. Hasta el techo era de mármol blanco.',
      'Hoy el museo expone esculturas del templo.',
      'Desde la sala también vemos el Partenón.',
    ],
    sounds: [
      'El par-teh-NOHN es oon TEM-ploh en ah-TEH-nahs. AHS-tah el TEH-choh EH-rah deh MAR-mol BLAHN-koh.',
      'Oy el moo-SEH-oh eks-POH-neh es-kool-TOO-rahs del TEM-ploh.',
      'DES-deh lah SAH-lah tahm-BYEN BEH-mohs el par-teh-NOHN.',
    ],
    glossary: {
      el: ['the', 'Masculine singular definite article'],
      partenón: ['Parthenon', 'Masculine proper noun', 'Partenón'],
      es: ['to be', 'Present, third person singular', 'ser', 'is'],
      un: ['a', 'Masculine singular indefinite article', 'uno'],
      templo: temple,
      en: ['in', 'Preposition of place'],
      atenas: ['Athens', 'City name', 'Atenas'],
      hasta: ['until', 'Adverb of emphasis', undefined, 'even'],
      techo: ['roof', 'Masculine noun, singular'],
      era: ['to be', 'Imperfect, third person singular', 'ser', 'was made'],
      de: ['of', 'Preposition of material', undefined, 'of, made from'],
      mármol: marble,
      blanco: ['white', 'Masculine singular adjective describing mármol'],
      hoy: ['today', 'Adverb of time'],
      museo: ['museum', 'Masculine noun, singular', undefined, 'the Acropolis Museum'],
      expone: ['to exhibit', 'Present, third person singular', 'exponer', 'displays'],
      esculturas: ['sculpture', 'Feminine noun, plural', 'escultura', 'sculptures'],
      del: ['of the', 'Contraction of de + el', 'de + el', 'from the'],
      desde: ['from', 'Preposition of viewpoint'],
      la: ['the', 'Feminine singular definite article', 'el'],
      sala: ['room', 'Feminine noun, singular', undefined, 'museum gallery'],
      también: ['also', 'Adverb of addition'],
      vemos: ['to see', 'Present, first person plural', 'ver', 'we see'],
    },
    bridges: [
      {
        title: 'Era de',
        body: 'English adds “made” in “was made of marble.” In Spanish, era de mármol already tells you the material.',
      },
      { title: 'Vemos', body: 'The ending -mos supplies the English “we.” You can leave out nosotros.' },
    ],
    questions: [
      {
        question: '¿Qué es el Partenón?',
        options: ['Un museo', 'Un templo', 'Una escultura'],
        answer: 1,
        concept: 'Main idea',
        explanation: 'The first sentence identifies the Parthenon as a temple in Athens.',
      },
      {
        question: '¿Qué podemos hacer sin salir de la sala?',
        options: ['Ver el templo', 'Tocar el techo del templo', 'Entrar en el templo'],
        answer: 0,
        concept: 'Point of view',
        explanation: 'Desde la sala places the viewer inside the gallery, with the temple in sight.',
      },
      {
        question: '¿Qué indica «de mármol»?',
        options: ['El lugar', 'El color', 'El material'],
        answer: 2,
        concept: 'Ser de + material',
        explanation: 'Era de introduces the material. Blanco gives its color.',
      },
    ],
    prompt:
      'Describe a building or an object in one or two Spanish sentences. Use es de or era de to name its material.',
  },
  fr: {
    title: 'Le Parthénon',
    lines: [
      'Le Parthénon est un temple à Athènes. Même le toit était en marbre blanc.',
      'Aujourd’hui, le musée expose des sculptures du temple.',
      'Depuis la salle, on voit aussi le Parthénon.',
    ],
    sounds: [
      'Luh par-tay-NOHN ay tuhn tahmpl ah ah-TEN. Mem luh twah ay-teh tahn marbr blahn.',
      'Oh-zhoor-DWEE, luh mew-ZAY ek-SPOHZ day skeel-TEWR dew tahmpl.',
      'Duh-PWEE lah sahl, ohn vwah oh-SEE luh par-tay-NOHN.',
    ],
    glossary: {
      le: ['the', 'Masculine singular definite article'],
      parthénon: ['Parthenon', 'Masculine proper noun', 'Parthénon'],
      est: ['to be', 'Present, third person singular', 'être', 'is'],
      un: ['a', 'Masculine singular indefinite article'],
      temple,
      à: ['at', 'Preposition of place', undefined, 'in'],
      athènes: ['Athens', 'City name', 'Athènes'],
      même: ['same', 'Adverb of emphasis', undefined, 'even'],
      toit: ['roof', 'Masculine noun, singular'],
      était: ['to be', 'Imperfect, third person singular', 'être', 'was made'],
      en: ['in', 'Preposition of material', undefined, 'of, made from'],
      marbre: marble,
      blanc: ['white', 'Masculine singular adjective describing marbre'],
      'aujourd’hui': ['today', 'Adverb of time'],
      musée: ['museum', 'Masculine noun, singular', undefined, 'the Acropolis Museum'],
      expose: ['to exhibit', 'Present, third person singular', 'exposer', 'displays'],
      des: ['some', 'Plural indefinite article', 'un', 'a number of'],
      sculptures: ['sculpture', 'Feminine noun, plural', 'sculpture', 'sculptures'],
      du: ['of the', 'Contraction of de + le', 'de + le', 'from the'],
      depuis: ['since', 'Preposition of viewpoint', undefined, 'from'],
      la: ['the', 'Feminine singular definite article', 'le'],
      salle: ['room', 'Feminine noun, singular', undefined, 'museum gallery'],
      on: ['one', 'Indefinite subject pronoun, singular', undefined, 'we'],
      voit: ['to see', 'Present, third person singular', 'voir', 'see'],
      aussi: ['also', 'Adverb of addition'],
    },
    bridges: [
      {
        title: 'En marbre',
        body: 'English uses “made of” for materials. French puts en before the material, as in un toit en marbre.',
      },
      {
        title: 'On voit',
        body: 'On often means “we” in conversation. The verb still takes the singular form, just like the English “one sees.”',
      },
    ],
    questions: [
      {
        question: 'Quel monument découvre-t-on ?',
        options: ['Le Louvre', 'La tour Eiffel', 'Le Parthénon'],
        answer: 2,
        concept: 'Main idea',
        explanation: 'The opening and closing sentences both name the Parthenon.',
      },
      {
        question: 'Que voit-on sans sortir du musée ?',
        options: ['Le temple', 'La mer', 'Une forêt'],
        answer: 0,
        concept: 'Point of view',
        explanation: 'Depuis la salle tells us the temple is visible from inside the gallery.',
      },
      {
        question: 'Que précise « en marbre » ?',
        options: ['La couleur', 'La matière', 'La taille'],
        answer: 1,
        concept: 'En + material',
        explanation: 'En introduces the material here. Blanc gives its color.',
      },
    ],
    prompt: 'Describe an object in one or two French sentences. Use en before its material, as in en marbre.',
  },
  de: {
    title: 'Der Parthenon',
    lines: [
      'Der Parthenon ist ein Tempel in Athen. Sogar das Dach war aus weißem Marmor.',
      'Heute zeigt das Museum Skulpturen des Tempels.',
      'Vom Saal aus sehen wir auch den Parthenon.',
    ],
    sounds: [
      'Dair PAR-teh-non ist ine TEM-pel in ah-TAYN. Zoh-GAHR dahs dahkh vahr ows VY-sem MAR-mor.',
      'HOY-tuh tsykt dahs moo-ZAY-oom skoolp-TOO-ren des TEM-pels.',
      'Fom zahl ows ZAY-en veer owkh dayn PAR-teh-non.',
    ],
    glossary: {
      der: ['the', 'Masculine singular definite article, nominative'],
      parthenon: ['Parthenon', 'Masculine proper noun', 'Parthenon'],
      ist: ['to be', 'Present, third person singular', 'sein', 'is'],
      ein: ['a', 'Masculine singular indefinite article, nominative'],
      tempel: ['temple', 'Masculine singular noun, nominative', 'Tempel'],
      in: ['in', 'Preposition of place, dative'],
      athen: ['Athens', 'City name, dative', 'Athen'],
      sogar: ['even', 'Adverb of emphasis'],
      das: ['the', 'Neuter singular definite article, nominative', 'der'],
      dach: ['roof', 'Neuter singular noun, nominative', 'Dach'],
      war: ['to be', 'Simple past, third person singular', 'sein', 'was made'],
      aus: ['out of', 'Preposition with dative', undefined, 'made of'],
      weißem: [
        'white',
        'Strong adjective, masculine singular dative',
        'weiß',
        'white, describing the marble',
      ],
      marmor: ['marble', 'Masculine singular noun, dative', 'Marmor', 'stone used for the roof'],
      heute: ['today', 'Adverb of time'],
      zeigt: ['to show', 'Present, third person singular', 'zeigen', 'displays'],
      museum: ['museum', 'Neuter singular noun, nominative', 'Museum', 'the Acropolis Museum'],
      skulpturen: ['sculpture', 'Feminine plural noun, accusative', 'Skulptur', 'sculptures'],
      des: ['of the', 'Masculine singular definite article, genitive', 'der'],
      tempels: ['temple', 'Masculine singular noun, genitive', 'Tempel', 'belonging to the temple'],
      vom: ['from the', 'Contraction of von + dem, dative', 'von + dem'],
      saal: ['hall', 'Masculine singular noun, dative', 'Saal', 'museum gallery'],
      sehen: ['to see', 'Present, first person plural', 'sehen', 'see'],
      wir: ['we', 'First person plural pronoun, nominative'],
      auch: ['also', 'Adverb of addition'],
      den: ['the', 'Masculine singular definite article, accusative', 'der'],
    },
    bridges: [
      {
        title: 'Aus weißem Marmor',
        body: 'Like English “out of,” aus can name a material. It takes the dative case, which gives weiß the ending -em here.',
      },
      {
        title: 'Heute zeigt das Museum',
        body: 'Start with “today” and German keeps the verb second. The subject das Museum follows zeigt.',
      },
    ],
    questions: [
      {
        question: 'Was ist der Parthenon?',
        options: ['Ein Tempel', 'Ein Museum', 'Ein Saal'],
        answer: 0,
        concept: 'Main idea',
        explanation: 'The opening sentence calls the Parthenon a temple in Athens.',
      },
      {
        question: 'Was sieht man vom Museum aus?',
        options: ['Einen Park', 'Den Parthenon', 'Einen See'],
        answer: 1,
        concept: 'Point of view',
        explanation: 'Vom Saal aus places the viewer in the gallery, looking toward the temple.',
      },
      {
        question: 'Warum heißt es „weißem“?',
        options: ['Der Satz steht im Präsens.', 'Marmor steht im Plural.', 'Aus verlangt den Dativ.'],
        answer: 2,
        concept: 'Aus + dative',
        explanation: 'Aus requires the dative. With no article before masculine Marmor, weiß takes -em.',
      },
    ],
    prompt:
      'Describe an object in one or two German sentences. Use aus with a material, as in aus weißem Marmor.',
  },
  it: {
    title: 'Il Partenone',
    lines: [
      'Il Partenone è un tempio ad Atene. Persino il tetto era di marmo bianco.',
      'Oggi il museo espone sculture del tempio.',
      'Dalla sala vediamo anche il Partenone.',
    ],
    sounds: [
      'Eel par-teh-NOH-neh eh oon TEM-pyoh ahd ah-TEH-neh. Pehr-SEE-noh eel TET-toh EH-rah dee MAR-moh BYAHN-koh.',
      'OHD-jee eel moo-ZEH-oh eh-SPOH-neh skool-TOO-reh del TEM-pyoh.',
      'DAHL-lah SAH-lah veh-DYAH-moh AHN-keh eel par-teh-NOH-neh.',
    ],
    glossary: {
      il: ['the', 'Masculine singular definite article'],
      partenone: ['Parthenon', 'Masculine proper noun', 'Partenone'],
      è: ['to be', 'Present, third person singular', 'essere', 'is'],
      un: ['a', 'Masculine singular indefinite article'],
      tempio: temple,
      ad: ['at', 'Preposition before a vowel', 'a', 'in'],
      atene: ['Athens', 'City name', 'Atene'],
      persino: ['even', 'Adverb of emphasis'],
      tetto: ['roof', 'Masculine noun, singular'],
      era: ['to be', 'Imperfect, third person singular', 'essere', 'was made'],
      di: ['of', 'Preposition of material', undefined, 'of, made from'],
      marmo: marble,
      bianco: ['white', 'Masculine singular adjective describing marmo'],
      oggi: ['today', 'Adverb of time'],
      museo: ['museum', 'Masculine noun, singular', undefined, 'the Acropolis Museum'],
      espone: ['to exhibit', 'Present, third person singular', 'esporre', 'displays'],
      sculture: ['sculpture', 'Feminine noun, plural', 'scultura', 'sculptures'],
      del: ['of the', 'Contraction of di + il', 'di + il', 'from the'],
      dalla: ['from the', 'Contraction of da + la', 'da + la'],
      sala: ['room', 'Feminine noun, singular', undefined, 'museum gallery'],
      vediamo: ['to see', 'Present, first person plural', 'vedere', 'we see'],
      anche: ['also', 'Adverb of addition'],
    },
    bridges: [
      {
        title: 'Di marmo',
        body: 'English can place “marble” before “roof.” Italian puts the material after the noun and links it with di.',
      },
      {
        title: 'Vediamo',
        body: 'The ending -iamo already means “we” here, so the Italian sentence needs no separate subject pronoun.',
      },
    ],
    questions: [
      {
        question: 'Che cos’è il Partenone?',
        options: ['Una sala', 'Un tempio', 'Un museo'],
        answer: 1,
        concept: 'Main idea',
        explanation: 'The first sentence identifies the Parthenon as a temple in Athens.',
      },
      {
        question: 'Che cosa vediamo senza uscire dal museo?',
        options: ['Un parco', 'Un lago', 'Il Partenone'],
        answer: 2,
        concept: 'Point of view',
        explanation: 'Dalla sala places us inside the museum, with a view of the temple.',
      },
      {
        question: 'Che cosa indica «di marmo»?',
        options: ['Il materiale', 'Il colore', 'Il luogo'],
        answer: 0,
        concept: 'Di + material',
        explanation: 'Di introduces the material here. Bianco gives its color.',
      },
    ],
    prompt:
      'Describe an object in one or two Italian sentences. Use di to name its material, as in di marmo.',
  },
}

const translations = [
  'The Parthenon is a temple in Athens. Even its roof was made of white marble.',
  'Today the museum displays sculptures from the temple.',
  'From the gallery we can also see the Parthenon.',
]

const comparisonWords: Record<string, string> = {
  es: 'le|Parthénon|est|un|temple|à|Athènes|même|le|toit|était|en|marbre|blanc|aujourd’hui|le|musée|expose|des sculptures|du|temple|depuis|la|salle|aussi|nous voyons|le|Parthénon',
  fr: 'el|Partenón|es|un|templo|en|Atenas|hasta|el|techo|era|de|mármol|blanco|hoy|el|museo|expone|unas|esculturas|del|templo|desde|la|sala|nosotros|vemos|también|el|Partenón',
  de: 'el|Partenón|es|un|templo|en|Atenas|hasta|el|techo|era|de|blanco|mármol|hoy|expone|el|museo|esculturas|del|templo|desde la|sala|desde allí|vemos|nosotros|también|el|Partenón',
  it: 'el|Partenón|es|un|templo|en|Atenas|hasta|el|techo|era|de|mármol|blanco|hoy|el|museo|expone|esculturas|del|templo|desde la|sala|vemos|también|el|Partenón',
}

const parallelLanguage = (code: string) => (code === 'es' ? 'fr' : 'es')

// Stored samples predate both the current recordings and the parallel readings.
// Update the two independently, only when every word still lines up.
export function refreshStarterAudio(lesson: Lesson): Lesson {
  const match = /^sample-(es|fr|it|de)$/.exec(lesson.track_id)
  if (!match || lesson.connector_id !== 'acropolis') return lesson
  const code = match[1] as keyof typeof recordings
  const audio = recordings[code]
  const sample = starterContent(code)
  if (
    lesson.title !== sample.title ||
    lesson.paragraphs.length !== sample.paragraphs.length ||
    !sample.paragraphs.every((line, i) => line.text === lesson.paragraphs[i].text) ||
    lesson.words.length !== sample.words.length ||
    !sample.words.every(
      (word, i) =>
        word.word_surface === lesson.words[i].word_surface &&
        word.source_sentence === lesson.words[i].source_sentence &&
        word.cloze_sentence === lesson.words[i].cloze_sentence,
    )
  )
    return lesson
  const refreshAudio =
    lesson.audio?.native.url === '/audio/' + code + '-native.wav' &&
    lesson.audio.native.url !== audio.native.url &&
    lesson.words.length === audio.native.starts.length
  const parallel = parallelLanguage(code)
  const refreshComparison =
    lesson.title_translations?.[parallel] !== sample.title_translations[parallel] ||
    sample.word_translations[parallel].some(
      (word, i) => lesson.word_translations?.[parallel]?.[i] !== word,
    ) ||
    Object.entries(sample.sentence_translations[parallel]).some(
      ([sentence, text]) => lesson.sentence_translations?.[parallel]?.[sentence] !== text,
    )
  if (!refreshComparison) return refreshAudio ? { ...lesson, audio } : lesson
  return {
    ...lesson,
    ...(refreshAudio && { audio }),
    title_translations: { ...lesson.title_translations, ...sample.title_translations },
    word_translations: { ...lesson.word_translations, ...sample.word_translations },
    sentence_translations: { ...lesson.sentence_translations, ...sample.sentence_translations },
  }
}

export function starterContent(code: string) {
  const sample = samples[code]
  if (!sample) throw new Error('There is no offline sample for this language.')
  const { title, lines, sounds, glossary, bridges, questions, prompt } = sample
  const words = lines.flatMap((line) =>
    line.split(/(?<=\.) /).flatMap((sentence) =>
      Array.from(sentence.matchAll(wordPattern), (match) => {
        const word_surface = match[0]
        const key = word_surface.toLowerCase()
        const [literal_translation, morphology_note, lemma = key, context = literal_translation] =
          glossary[key]
        const viewpoint = code === 'de' && key === 'aus' && sentence.startsWith('Vom')
        return {
          word_surface,
          lemma,
          literal_translation,
          contextual_translation: viewpoint ? 'from this vantage point' : context,
          morphology_note: viewpoint ? 'Postposition in the expression von … aus' : morphology_note,
          source_sentence: sentence,
          cloze_sentence:
            sentence.slice(0, match.index) + '____' + sentence.slice(match.index + word_surface.length),
        }
      }),
    ),
  )
  const parallel = parallelLanguage(code)
  return {
    ...sampleComparisons(words, {
      [parallel]: [samples[parallel].lines.flatMap((line) => line.split(/(?<=\.) /)), comparisonWords[code]],
    }),
    title,
    translation: 'The Parthenon',
    title_translations: { [parallel]: samples[parallel].title },
    source_topic: 'History & Archaeology',
    connector_id: 'acropolis',
    connector_source: 'Acropolis Museum',
    source_title: 'The Parthenon Gallery',
    source_url: 'https://www.theacropolismuseum.gr/en/exhibit-halls/parthenon-gallery',
    paragraphs: lines.map((text, i) => ({ text, phonetic: sounds[i], translation: translations[i] })),
    words,
    bridges,
    questions,
    shadow: lines[2],
    prompt,
  } as const
}

export function starter(track: Track): Lesson {
  return {
    ...starterContent(track.target_lang),
    id: crypto.randomUUID(),
    track_id: track.id,
    date: new Date().toLocaleDateString('sv-SE'),
    day: 1,
    cefr: 'A1',
    audio: recordings[track.target_lang as keyof typeof recordings],
  }
}
