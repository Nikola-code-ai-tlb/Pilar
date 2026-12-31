import type { Track } from './model.ts'

type Choice = { id: string; label: string }
type Narrator = { name: string; id: string }
export type LanguageVariant = Choice & { instruction: string; espeak?: string; elevenlabs?: Narrator }
export type LanguageProfile = {
  name: string
  nativeName: string
  status: 'live' | 'beta' | 'coming-soon'
  sample: boolean
  script: string
  scripts?: Choice[]
  direction: 'ltr' | 'rtl'
  segmentation: 'words' | 'dictionary'
  reading?: 'stress' | 'furigana' | 'pinyin' | 'vowels'
  focus: string
  example: { form: string; explanation: string }
  grammar: string
  pronunciation: string
  variants?: LanguageVariant[]
  espeak: string
  elevenlabs: Narrator
}

// The first variant is the default for new tracks. Codes stay stable across saved lessons.
export const profiles: Record<string, LanguageProfile> = {
  ru: {
    example: {
      form: 'читать и прочитать',
      explanation:
        'Читать describes the activity of reading. Прочитать treats reading something through to the end as one completed action.',
    },
    name: 'Russian',
    nativeName: 'Русский',
    status: 'live',
    sample: true,
    script: 'Cyrillic',
    direction: 'ltr',
    segmentation: 'words',
    reading: 'stress',
    focus: 'Stress marks, noun cases and verb aspect',
    grammar:
      'For nouns, pronouns and adjectives identify case and its role here. Give the aspect and infinitive of verbs, and a valid aspect partner where useful.',
    pronunciation: 'Show stressed vowels and vowel reduction. Keep ё distinct from е.',
    espeak: 'ru',
    elevenlabs: {
      name: 'Anatoly',
      id: 'a1znFKRq8eIRJ04DUsU0',
    },
  },
  es: {
    example: {
      form: 'tú hablas · vos hablás',
      explanation:
        'Both mean “you speak.” In Argentina, vos often takes the ending -ás here, with stress on the last syllable.',
    },
    name: 'Spanish',
    nativeName: 'Español',
    status: 'live',
    sample: true,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Regional usage, verb conjugations and agreement',
    grammar:
      'For verbs show infinitive, person, number, tense and mood and explain the ending. Identify irregular forms and noun gender. Use the selected regional form of address.',
    pronunciation:
      'Distinguish the stress of accented vowels and follow the selected regional pronunciation of c, z and ll.',
    variants: [
      {
        id: 'es-ES',
        label: 'Spain',
        instruction: 'Use Peninsular Spanish with vosotros for informal plural address.',
      },
      {
        id: 'es-MX',
        elevenlabs: { id: 'tBwxAcGp7nudFaakOs8w', name: 'Elian' },
        label: 'Mexico',
        instruction: 'Use Mexican Spanish vocabulary, ustedes for plural address and seseo.',
        espeak: 'es-419',
      },
      {
        id: 'es-AR',
        elevenlabs: { id: '1SdkTpbTS6DtNJC6CZX1', name: 'Silvana' },
        label: 'Argentina',
        instruction: 'Use Argentine Spanish with Rioplatense voseo, matching conjugations and ustedes.',
        espeak: 'es-419',
      },
    ],
    espeak: 'es',
    elevenlabs: {
      name: 'Vera',
      id: 'offcD9pjv2SNF8yOd454',
    },
  },
  de: {
    example: {
      form: 'die Hand + der Schuh → der Handschuh',
      explanation:
        'Hand means “hand” and Schuh means “shoe.” The compound means “glove.” The last noun gives it its masculine gender and the article der.',
    },
    name: 'German',
    nativeName: 'Deutsch',
    status: 'live',
    sample: true,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Noun gender, cases and compound words',
    grammar:
      'Give each noun with its nominative article der, die or das and its case here. Break transparent compounds into meaningful parts and identify the head noun. Reunite separable verb prefixes.',
    pronunciation: 'Mark lexical stress, long vowels, umlauts and the two common ch sounds.',
    variants: [
      {
        id: 'de-DE',
        label: 'Germany',
        instruction: 'Use German as written and spoken in Germany.',
      },
      {
        id: 'de-AT',
        elevenlabs: { id: 's5Ck9ZGHGnX8GsAkilrd', name: 'Manuel' },
        label: 'Austria',
        instruction: 'Use Austrian Standard German, including local everyday vocabulary.',
      },
    ],
    espeak: 'de',
    elevenlabs: {
      name: 'Teresa X',
      id: 'rPIkBq3HXDbPNHQdeDXa',
    },
  },
  fr: {
    example: {
      form: 'les amis',
      explanation:
        'The final s of les links to the vowel in amis with a z sound. Listen for that link when you hear “the friends.”',
    },
    name: 'French',
    nativeName: 'Français',
    status: 'live',
    sample: true,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Gender, verb groups and liaison',
    grammar:
      'Give noun gender and article, unravel contracted articles and elisions. For verbs note tense and person, and distinguish auxiliaries from participles.',
    pronunciation: 'Show audible liaison, vowel links and nasal vowels. Do not pronounce silent endings.',
    variants: [
      {
        id: 'fr-FR',
        label: 'France',
        instruction: 'Use contemporary French as spoken in France.',
      },
      {
        id: 'fr-CA',
        elevenlabs: { id: 'I2b9d2szfgVOYJW1iU95', name: 'Jean' },
        label: 'Québec',
        instruction: 'Use contemporary Québec French vocabulary and pronunciation, avoiding caricature.',
      },
    ],
    espeak: 'fr',
    elevenlabs: {
      name: 'William',
      id: 'cTHE8VuOAbUluXHhI2CG',
    },
  },
  it: {
    example: {
      form: 'pala · palla',
      explanation:
        'Pala means “shovel” and palla means “ball.” Hold the l sound longer in palla to hear the difference.',
    },
    name: 'Italian',
    nativeName: 'Italiano',
    status: 'live',
    sample: true,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Double consonants, gender and verb endings',
    grammar:
      'Explain article and noun agreement, combined prepositions and clitic pronouns. For finite verbs identify the infinitive, person, tense and auxiliary when relevant.',
    pronunciation: 'Make stressed vowels and doubled consonants audible. Distinguish hard and soft c and g.',
    espeak: 'it',
    elevenlabs: {
      name: 'Lorenzo',
      id: 'QirolVcmAXzNRz6tKzaW',
    },
  },
  en: {
    example: {
      form: 'She looked it up.',
      explanation:
        'To look something up is to search for information. A pronoun like “it” goes between “looked” and “up.”',
    },
    name: 'English',
    nativeName: 'English',
    status: 'live',
    sample: false,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Phrasal verbs, articles and tense',
    grammar:
      'Explain article choice, verb tense and aspect, and phrasal verbs as units. Distinguish countable and uncountable senses.',
    pronunciation:
      'Mark stressed syllables, weak forms and connected speech according to the selected accent.',
    variants: [
      {
        id: 'en-GB',
        label: 'United Kingdom',
        instruction: 'Use British English spelling, vocabulary and pronunciation.',
        espeak: 'en-gb',
      },
      {
        id: 'en-US',
        elevenlabs: { id: 'hpp4J3VqNfWAUOO0d1Us', name: 'Bella' },
        label: 'United States',
        instruction: 'Use American English spelling, vocabulary and pronunciation.',
        espeak: 'en-us',
      },
    ],
    espeak: 'en',
    elevenlabs: {
      name: 'Alicia',
      id: 'BFd5oBc2DDna33pSi4Gf',
    },
  },
  sr: {
    example: {
      form: 'Читам књигу.',
      explanation:
        'This means “I’m reading a book.” The word for “book” changes its final -a to -u in the accusative because it receives the action.',
    },
    name: 'Serbian',
    nativeName: 'Српски',
    status: 'live',
    sample: false,
    script: 'Cyrillic',
    direction: 'ltr',
    segmentation: 'words',
    scripts: [
      {
        id: 'cyrillic',
        label: 'Cyrillic',
      },
      {
        id: 'latin',
        label: 'Latin',
      },
    ],
    focus: 'Cyrillic and Latin scripts, cases and verb aspect',
    grammar:
      'Keep the target text in Serbian Cyrillic. Identify case, its function, noun gender, verb aspect, and short clitic forms as applicable.',
    pronunciation:
      'Identify љ, њ, џ, ђ and ћ correctly. Match the selected Ekavian or Ijekavian pronunciation.',
    variants: [
      {
        id: 'sr-RS',
        label: 'Ekavian',
        instruction: 'Use standard Serbian Ekavian forms such as млеко and време.',
      },
      {
        id: 'sr-BA',
        label: 'Ijekavian',
        instruction: 'Use standard Serbian Ijekavian forms such as млијеко and вријеме.',
      },
    ],
    espeak: 'sr',
    elevenlabs: {
      name: 'Mina',
      id: 'x4lhBlIH7mD1srlRoolT',
    },
  },
  el: {
    example: {
      form: 'γράφω · έγραψα',
      explanation:
        'The stress moves from ά to έ. The first form means “I write,” and the second presents “I wrote” as a completed event.',
    },
    name: 'Greek',
    nativeName: 'Ελληνικά',
    status: 'live',
    sample: false,
    script: 'Greek',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Word stress, noun cases and verb aspect',
    grammar:
      'Use Modern Greek. Show nominative article and gender for nouns, identify case in context, and distinguish continuous and simple verb aspect.',
    pronunciation:
      'Use Modern Greek pronunciation. Follow written stress and explain vowel pairs and voiced stops.',
    espeak: 'el',
    elevenlabs: {
      name: 'Kimon',
      id: '2T0ZKnfsof3StmjbhlF5',
    },
  },
  ar: {
    example: {
      form: 'كتاب · كاتب · مكتبة',
      explanation:
        'The words for “book,” “writer” and “library” share the same three root letters, k, t and b. Each pattern gives the root a different meaning.',
    },
    name: 'Arabic',
    nativeName: 'العربية',
    status: 'live',
    sample: false,
    script: 'Arabic',
    direction: 'rtl',
    segmentation: 'words',
    reading: 'vowels',
    focus: 'Optional vowel marks, roots and verb patterns',
    grammar:
      'Identify common roots and patterns where reliable. Separate attached conjunctions, articles, prepositions and pronouns in the note. Explain number, gender and verb forms in the selected variety.',
    pronunciation:
      'Use a readable transliteration distinguishing vowel length, emphatic consonants, doubled consonants and assimilated articles. Follow the selected variety.',
    variants: [
      {
        id: 'ar',
        label: 'Modern Standard Arabic',
        instruction: 'Use contemporary Modern Standard Arabic and consistent standard grammar.',
      },
      {
        id: 'ar-EG',
        elevenlabs: { id: 'HHqFol5XDXIv6VsJiEGS', name: 'Ehab' },
        label: 'Egyptian Arabic',
        instruction:
          'Use colloquial Egyptian Arabic as spoken in Cairo, written in Arabic script. Keep negation and verb forms idiomatic.',
      },
      {
        id: 'ar-SY',
        elevenlabs: { id: 'EExr9R9vwrunnDZeAkbc', name: 'Peter' },
        label: 'Levantine Arabic',
        instruction:
          'Use consistent colloquial Levantine Arabic as spoken in Damascus, written in Arabic script. Avoid mixing standard and colloquial verb forms.',
      },
    ],
    espeak: 'ar',
    elevenlabs: {
      name: 'Ali',
      id: 'CCtl3rOjM7VPGkJovnGg',
    },
  },
  ja: {
    example: {
      form: '本を読みます。',
      explanation:
        'The particle を marks 本 (book) as the object. The ending ます makes “I read a book” polite.',
    },
    name: 'Japanese',
    nativeName: '日本語',
    status: 'live',
    sample: false,
    script: 'Kanji and kana',
    direction: 'ltr',
    segmentation: 'dictionary',
    reading: 'furigana',
    focus: 'Furigana, particles and politeness',
    grammar:
      'Identify particles and their role. Give dictionary forms for verbs and adjectives and explain inflection, tense and politeness. Use the reading of each kanji word in this context.',
    pronunciation:
      'Give Hepburn romanization with long vowels, doubled consonants and the spoken readings of particles は, へ and を.',
    espeak: 'ja',
    elevenlabs: {
      name: 'Sho',
      id: 'XCmzstkpwSBeZWVQuiND',
    },
  },
  pt: {
    example: {
      form: 'o livro do aluno',
      explanation: 'In “the student’s book,” the preposition de combines with the article o to form do.',
    },
    name: 'Portuguese',
    nativeName: 'Português',
    status: 'live',
    sample: false,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Regional pronunciation, contractions and verb forms',
    grammar:
      'Expand contractions and show pronoun placement. Identify infinitives, person, tense and mood. Use the chosen variety when explaining forms of address.',
    pronunciation:
      'Show nasal vowels, lexical stress and reduction of unstressed vowels for the selected variety.',
    variants: [
      {
        id: 'pt-BR',
        label: 'Brazil',
        instruction: 'Use Brazilian Portuguese grammar, pronunciation, vocabulary and forms of address.',
        espeak: 'pt-br',
      },
      {
        id: 'pt-PT',
        elevenlabs: { id: '2mo25xfFwekt7NXl441d', name: 'Leonor' },
        label: 'Portugal',
        instruction:
          'Use European Portuguese, including idiomatic pronoun placement and estar a with the infinitive.',
        espeak: 'pt-pt',
      },
    ],
    espeak: 'pt',
    elevenlabs: {
      name: 'Edgar C. PRO',
      id: 'VcMdqhi94N8VPjTf8kc8',
    },
  },
  zh: {
    example: {
      form: '一本书',
      explanation:
        'This means “one book.” The classifier 本 (běn) goes between the number 一 and the noun 书 (shū).',
    },
    name: 'Chinese',
    nativeName: '中文',
    status: 'live',
    sample: false,
    script: 'Simplified Chinese',
    direction: 'ltr',
    segmentation: 'dictionary',
    scripts: [
      {
        id: 'simplified',
        label: 'Simplified',
      },
      {
        id: 'traditional',
        label: 'Traditional',
      },
    ],
    reading: 'pinyin',
    focus: 'Pinyin with tones, characters and classifiers',
    grammar:
      'Use Mandarin and Simplified Chinese. Explain classifiers, aspect particles and complements. Break down transparent character compounds and explain word order in context.',
    pronunciation:
      'Use Hanyu Pinyin with diacritic tone marks, including ü where required, spaces between words and no numbers. Leave neutral tones unmarked.',
    espeak: 'cmn',
    elevenlabs: {
      name: 'Ming',
      id: 'wRGvBzuCaQQE2Z3xUMlm',
    },
  },
  hi: {
    example: {
      form: 'लड़के के पास',
      explanation:
        'This means “near the boy.” The postposition के पास puts लड़का (boy) in its oblique form लड़के.',
    },
    name: 'Hindi',
    nativeName: 'हिन्दी',
    status: 'live',
    sample: false,
    script: 'Devanagari',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Postpositions, gender and verb agreement',
    grammar:
      'Explain gender, oblique forms before postpositions, agreement with ने and auxiliary verbs. Identify the infinitive and level of politeness where useful.',
    pronunciation:
      'Show vowel length, aspiration, dental versus retroflex stops, and natural schwa deletion.',
    espeak: 'hi',
    elevenlabs: {
      name: 'Raza',
      id: 'E3DD5LGJLRvg7T0ndatd',
    },
  },
  ko: {
    example: {
      form: '선생님께서 오세요.',
      explanation:
        'In “The teacher is coming,” 께서 marks a respected subject. The verb 오세요 also shows respect for the teacher.',
    },
    name: 'Korean',
    nativeName: '한국어',
    status: 'live',
    sample: false,
    script: 'Hangul',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Honorifics, particles and speech levels',
    grammar:
      'Separate stems, particles and endings in the note. Identify topical, subject and object particles, honorific markers and speech level. Use dictionary forms ending in 다 for predicates.',
    pronunciation:
      'Explain batchim, liaison and sound changes in standard Korean. Use consistent Revised Romanization.',
    espeak: 'ko',
    elevenlabs: {
      name: 'Hyunseok',
      id: 'OK0uK5007TUhjq0TotXf',
    },
  },
  uk: {
    example: {
      form: 'читати · прочитати',
      explanation:
        'The first verb describes the activity of reading. Adding про- here gives a perfective verb for reading something through.',
    },
    name: 'Ukrainian',
    nativeName: 'Українська',
    status: 'live',
    sample: false,
    script: 'Cyrillic',
    direction: 'ltr',
    segmentation: 'words',
    reading: 'stress',
    focus: 'Word stress, cases and verb aspect',
    grammar:
      'Identify case including vocatives, agreement, infinitive and verb aspect. Explain common alternations between the dictionary form and the passage.',
    pronunciation: 'Mark word stress and distinguish г, ґ, и, і, ї and є in natural Ukrainian.',
    espeak: 'uk',
    elevenlabs: {
      name: 'Alex',
      id: 'I4jFwk8IzGH9eRc2LQec',
    },
  },
  nl: {
    example: {
      form: 'Ik sta vroeg op.',
      explanation:
        'In “I get up early,” the verb opstaan splits in two. The stem sta follows the subject and op moves to the end.',
    },
    name: 'Dutch',
    nativeName: 'Nederlands',
    status: 'live',
    sample: false,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'De and het, separable verbs and word order',
    grammar:
      'Give nouns with de or het and identify diminutives. Rejoin separable verbs and explain verb-second or clause-final placement in context.',
    pronunciation: 'Distinguish long and short vowels, ui, ij and eu, and reflect final devoicing.',
    espeak: 'nl',
    elevenlabs: {
      name: 'Wouter',
      id: 'vglyNasl3wHcb3tC7CSG',
    },
  },
  pl: {
    example: {
      form: 'książka · w książce',
      explanation:
        'In “in the book,” w takes the locative case. The k in książka changes to c before the ending -e.',
    },
    name: 'Polish',
    nativeName: 'Polski',
    status: 'live',
    sample: false,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Cases, consonant changes and verb aspect',
    grammar:
      'Identify gender, number, case and governing preposition. Explain stem alternations, personal plurals and aspect of the verb as appropriate.',
    pronunciation:
      'Show stress, nasal vowels, softened consonants and the differences between sz and ś or cz and ć.',
    espeak: 'pl',
    elevenlabs: {
      name: 'Jakub',
      id: 'E6jdvTOlqOQAmcfZzwVz',
    },
  },
  tr: {
    example: {
      form: 'ev + ler + im + de',
      explanation:
        'Ev means “house.” Add -ler for the plural, -im for “my” and -de for “in.” The front vowel e in ev calls for -ler instead of -lar.',
    },
    name: 'Turkish',
    nativeName: 'Türkçe',
    status: 'live',
    sample: false,
    script: 'Latin',
    direction: 'ltr',
    segmentation: 'words',
    focus: 'Suffixes, vowel harmony and consonant changes',
    grammar:
      'Show the actual stem and ordered suffixes separated with + in the note. Explain what each suffix does, the two-way or four-way vowel harmony choice and any consonant alternation.',
    pronunciation: 'Distinguish ı and i, ö and ü, and explain how ğ affects neighboring vowels.',
    espeak: 'tr',
    elevenlabs: {
      name: 'Omer B.',
      id: 'RNvp5A2mVfHUgeRbYwcn',
    },
  },
}

const entries = Object.entries(profiles)
export const languages: Record<string, string> = Object.fromEntries(
  entries.map(([code, p]) => [code, p.name]),
)
export const sampleLanguages = entries
  .filter(([, p]) => p.sample && p.status !== 'coming-soon')
  .map(([code]) => code)
export function isAvailable(code: unknown): code is string {
  return typeof code === 'string' && Object.hasOwn(profiles, code) && profiles[code].status !== 'coming-soon'
}
export function variantFor(code: string, variant?: string) {
  const choices = profiles[code]?.variants
  return variant === undefined ? choices?.[0] : choices?.find((v) => v.id === variant)
}

export function languageSelectionIssue({
  target_lang,
  language_variant,
  known_langs,
}: Pick<Track, 'target_lang' | 'language_variant' | 'known_langs'>) {
  if (!isAvailable(target_lang)) return 'Choose an available target language.'
  if (language_variant !== undefined && !variantFor(target_lang, language_variant))
    return 'Choose a variety of the selected language.'
  if (
    !Array.isArray(known_langs) ||
    !known_langs.length ||
    known_langs.length >= entries.length ||
    new Set(known_langs).size !== known_langs.length ||
    !known_langs.every((code) => isAvailable(code) && code !== target_lang)
  )
    return 'Choose languages you know that differ from the target language.'
}

// Keep the standalone Neon function small. It only needs these eSpeak identifiers.
export const speechVoices = Object.fromEntries(
  entries
    .filter(([code]) => isAvailable(code))
    .map(([code, p]) => [
      code,
      {
        voice: p.variants?.[0]?.espeak ?? p.espeak,
        variants: Object.fromEntries((p.variants ?? []).map((v) => [v.id, v.espeak ?? p.espeak])),
      },
    ]),
)

const scripts: Record<string, RegExp> = {
  Cyrillic: /\p{Script=Cyrillic}/u,
  Latin: /\p{Script=Latin}/u,
  Arabic: /\p{Script=Arabic}/u,
  Greek: /\p{Script=Greek}/u,
  Hangul: /\p{Script=Hangul}/u,
  Devanagari: /\p{Script=Devanagari}/u,
  'Simplified Chinese': /\p{Script=Han}/u,
  'Kanji and kana': /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
}
export function matchesScript(text: string, code: string) {
  return scripts[profiles[code]?.script]?.test(text) ?? false
}
