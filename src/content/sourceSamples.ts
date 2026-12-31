import { wordPattern, type Lesson } from '../model.ts'
import audio from './sourceAudio.json' with { type: 'json' }
import { sampleStress } from './russianStress.ts'

// Each row follows its word in the sentence. This keeps the two uses of a
// pronoun or preposition separate when their meaning or case is different.
type Gloss = [lemma: string, literal: string, meaning: string, grammar: string]
type Sentence = [text: string, translation: string, glosses: Gloss[]]
type Reading = Pick<
  Lesson,
  | 'connector_id'
  | 'connector_source'
  | 'source_title'
  | 'source_topic'
  | 'source_url'
  | 'published_at'
  | 'title'
  | 'translation'
  | 'bridges'
  | 'questions'
  | 'shadow'
  | 'prompt'
> & {
  passages: { phonetic: string; lines: Sentence[] }[]
}

function sample({ passages, ...metadata }: Reading): Lesson {
  const lines = passages.flatMap((p) => p.lines)
  const words = lines.flatMap(([source_sentence, , glosses]) => {
    const matches = Array.from(source_sentence.matchAll(wordPattern))
    if (matches.length !== glosses.length) throw new Error('Gloss count mismatch in ' + source_sentence)
    return matches.map((m, i) => {
      const [lemma, literal_translation, contextual_translation, morphology_note] = glosses[i]
      const cloze_sentence =
        source_sentence.slice(0, m.index) + '____' + source_sentence.slice(m.index + m[0].length)
      return {
        word_surface: m[0],
        reading: sampleStress(m[0], source_sentence),
        lemma,
        literal_translation,
        contextual_translation,
        morphology_note,
        source_sentence,
        cloze_sentence,
      }
    })
  })
  return {
    ...metadata,
    id: 'sample-' + metadata.connector_id,
    audio: audio[metadata.connector_id as keyof typeof audio],
    track_id: 'demo',
    day: 14,
    date: '',
    cefr: 'A2',
    paragraphs: passages.map((p) => ({
      text: p.lines.map((line) => line[0]).join(' '),
      translation: p.lines.map((line) => line[1]).join(' '),
      phonetic: p.phonetic,
    })),
    words,
    word_translations: { en: words.map((w) => w.contextual_translation) },
    sentence_translations: { en: Object.fromEntries(lines.map(([ru, en]) => [ru, en])) },
  }
}

export const sourceSamples: Lesson[] = [
  sample({
    connector_id: 'sciencedaily',
    source_topic: 'Science & Nature',
    connector_source: 'ScienceDaily',
    source_title: 'Earth’s oldest crystals are rewriting our planet’s origin story',
    source_url: 'https://www.sciencedaily.com/releases/2026/12/261212075415.htm',
    published_at: '2026-12-15T12:37:07.000Z',
    title: 'Тайна кристаллов',
    translation: 'The Secret of the Crystals',
    passages: [
      {
        phonetic:
          'Shto MOH-zhet ras-ska-ZAHT MAH-leen-kee kree-STAHL? Oo-CHYO-ny-ye ee-zoo-CHEE-lee DREV-nee-ye kree-STAH-ly iz af-STRAH-lee-ee. A-NEE pa-KHOH-zhy na pee-SCHEEN-kee, no khra-NYAHT ees-TOH-ree-yu NAH-shey pla-NYE-ty.',
        lines: [
          [
            'Что может рассказать маленький кристалл?',
            'What can a tiny crystal tell us?',
            [
              ['что', 'what', 'what', 'Interrogative pronoun · accusative'],
              ['мочь', 'to be able to', 'can', 'Verb · imperfective · present · 3rd person singular'],
              ['рассказать', 'to tell', 'tell us', 'Verb · perfective · infinitive'],
              ['маленький', 'small', 'tiny', 'Adjective · masculine singular · nominative'],
              ['кристалл', 'crystal', 'a crystal', 'Noun · masculine singular · nominative'],
            ],
          ],
          [
            'Учёные изучили древние кристаллы из Австралии.',
            'Researchers studied ancient crystals from Australia.',
            [
              ['учёный', 'scientist', 'researchers', 'Noun · plural · nominative'],
              ['изучить', 'to study', 'studied', 'Verb · perfective · past plural'],
              ['древний', 'ancient', 'ancient', 'Adjective · plural · accusative'],
              ['кристалл', 'crystal', 'crystals', 'Noun · masculine plural · accusative'],
              ['из', 'out of, from', 'from', 'Preposition · origin + genitive'],
              ['Австралия', 'Australia', 'Australia', 'Proper noun · feminine singular · genitive'],
            ],
          ],
          [
            'Они похожи на песчинки, но хранят историю нашей планеты.',
            'They look like grains of sand but hold the history of our planet.',
            [
              ['они', 'they', 'the crystals', 'Personal pronoun · 3rd person plural · nominative'],
              ['похожий', 'similar', 'look like', 'Short adjective · plural · predicate'],
              ['на', 'on, like', 'like', 'Preposition · comparison + accusative'],
              ['песчинка', 'grain of sand', 'grains of sand', 'Noun · feminine plural · accusative'],
              ['но', 'but', 'but', 'Coordinating conjunction · contrast'],
              ['хранить', 'to keep', 'hold', 'Verb · imperfective · present · 3rd person plural'],
              ['история', 'history, story', 'the history', 'Noun · feminine singular · accusative'],
              ['наш', 'our', 'of our', 'Possessive pronoun · feminine singular · genitive'],
              ['планета', 'planet', 'planet', 'Noun · feminine singular · genitive'],
            ],
          ],
        ],
      },
      {
        phonetic:
          'Vaz-MOHZH-na, BOHL-she chee-ty-RYOKH mee-lee-AHR-daf lyet na-ZAHT na zeem-LYE oo-ZHEH BY-lee PYER-vy-ye kan-tee-NYEN-ty. RAHN-she MNOH-gee-ye oo-CHYO-ny-ye DOO-ma-lee ee-NAH-che.',
        lines: [
          [
            'Возможно, больше четырёх миллиардов лет назад на Земле уже были первые континенты.',
            'The first continents may already have existed on Earth more than four billion years ago.',
            [
              ['возможно', 'possibly', 'may have', 'Parenthetical adverb · uncertainty'],
              ['больше', 'more', 'more than', 'Comparative adverb + genitive'],
              ['четыре', 'four', 'four', 'Cardinal numeral · genitive'],
              ['миллиард', 'billion', 'billion', 'Noun · masculine plural · genitive'],
              ['год', 'year', 'years', 'Noun · irregular plural · genitive'],
              ['назад', 'back', 'ago', 'Adverb of time'],
              ['на', 'on', 'on', 'Preposition · location + prepositional'],
              ['Земля', 'Earth', 'Earth', 'Proper noun · feminine singular · prepositional'],
              ['уже', 'already', 'already', 'Adverb of time'],
              ['быть', 'to be', 'existed', 'Verb · imperfective · past plural'],
              ['первый', 'first', 'the first', 'Ordinal · plural · nominative'],
              ['континент', 'continent', 'continents', 'Noun · masculine plural · nominative'],
            ],
          ],
          [
            'Раньше многие учёные думали иначе.',
            'Many scientists used to think differently.',
            [
              ['раньше', 'earlier', 'in the past', 'Adverb of time'],
              ['многий', 'many', 'many', 'Quantifier · plural · nominative'],
              ['учёный', 'scientist', 'scientists', 'Noun · plural · nominative'],
              ['думать', 'to think', 'used to think', 'Verb · imperfective · past plural'],
              ['иначе', 'differently', 'differently', 'Adverb of manner'],
            ],
          ],
        ],
      },
    ],
    bridges: [
      {
        title: 'Look like · похожи на',
        body: 'In English we say “they look like grains of sand”. Russian uses the short adjective похожи with на and a noun in the accusative. For one crystal, say он похож на песчинку.',
      },
      {
        title: 'Ago · назад',
        body: 'Both languages put the time marker last. Четыре года назад means “four years ago”. After больше, четыре becomes четырёх.',
      },
    ],
    questions: [
      {
        question: 'Что изучили учёные?',
        options: ['Древние города', 'Кристаллы', 'Современные карты'],
        answer: 1,
        explanation: 'The second sentence names the crystals from Australia as the objects of the study.',
        concept: 'Accusative plural',
      },
      {
        question: 'Почему важны маленькие кристаллы?',
        options: ['Они помогают узнать прошлое Земли', 'Они меняют цвет', 'Их легко найти'],
        answer: 0,
        explanation:
          'The crystals keep a record of the early planet, so their small size hides a great deal of information.',
        concept: 'Context of хранить',
      },
      {
        question: 'Как сказать об одном кристалле?',
        options: ['Он похожи на песчинку', 'Он похож на песчинке', 'Он похож на песчинку'],
        answer: 2,
        explanation:
          'Он takes masculine singular похож. The comparison with на calls for the accusative песчинку.',
        concept: 'Похож на + accusative',
      },
    ],
    shadow: 'Учёные изучили древние кристаллы из Австралии.',
    prompt: 'На что похож кристалл? Напишите одно или два предложения со словами «похож на».',
  }),
  sample({
    connector_id: 'bbc',
    source_topic: 'Technology',
    connector_source: 'BBC News',
    source_title: "'Deepfake' among 100 new AI terms developed for BSL users",
    source_url: 'https://www.bbc.co.uk/news/articles/c6kg7leedxvlo',
    published_at: '2026-12-16T06:21:05.000Z',
    title: 'Новые жесты',
    translation: 'New Signs',
    passages: [
      {
        phonetic:
          'V bree-TAHN-skam ZHES-ta-vam ya-zy-KYE pa-ya-VEE-lees NOH-vy-ye ZHES-ty. A-NEE pa-ma-GAH-yut ga-va-REET ab ee-SKOOS-tven-nam een-tee-LYEK-tye.',
        lines: [
          [
            'В британском жестовом языке появились новые жесты.',
            'New signs have appeared in British Sign Language.',
            [
              ['в', 'in', 'in', 'Preposition · location + prepositional'],
              ['британский', 'British', 'British', 'Adjective · masculine singular · prepositional'],
              ['жестовый', 'relating to signs', 'sign', 'Adjective · masculine singular · prepositional'],
              ['язык', 'language, tongue', 'language', 'Noun · masculine singular · prepositional'],
              ['появиться', 'to appear', 'have appeared', 'Verb · perfective · past plural'],
              ['новый', 'new', 'new', 'Adjective · plural · nominative'],
              ['жест', 'gesture', 'signs', 'Noun · masculine plural · nominative'],
            ],
          ],
          [
            'Они помогают говорить об искусственном интеллекте.',
            'They help people talk about artificial intelligence.',
            [
              ['они', 'they', 'the new signs', 'Personal pronoun · 3rd person plural · nominative'],
              ['помогать', 'to help', 'help people', 'Verb · imperfective · present · 3rd person plural'],
              ['говорить', 'to speak', 'talk', 'Verb · imperfective · infinitive'],
              ['о', 'about', 'about', 'Preposition · об before a vowel + prepositional'],
              ['искусственный', 'artificial', 'artificial', 'Adjective · masculine singular · prepositional'],
              ['интеллект', 'intellect', 'intelligence', 'Noun · masculine singular · prepositional'],
            ],
          ],
        ],
      },
      {
        phonetic:
          'Oo-chee-te-LYAH ee spe-tsee-a-LEE-sty pri-DOO-ma-lee ZHES-ty dlya sta slof ee vy-ra-ZHEH-neey. RAHN-she gloo-KHEEM stoo-DYEN-tam pree-kha-DEE-las pa-KAH-zy-vat EH-tee sla-VAH pa BOOK-vam. Tee-PYER eem LYEH-che ab-soozh-DAHT NOH-vy-ye tekh-na-LOH-gee-ee.',
        lines: [
          [
            'Учителя и специалисты придумали жесты для ста слов и выражений.',
            'Teachers and specialists created signs for a hundred words and phrases.',
            [
              ['учитель', 'teacher', 'teachers', 'Noun · masculine plural · nominative'],
              ['и', 'and', 'and', 'Coordinating conjunction'],
              ['специалист', 'specialist', 'experts', 'Noun · masculine plural · nominative'],
              ['придумать', 'to think up', 'created', 'Verb · perfective · past plural'],
              ['жест', 'gesture', 'signs', 'Noun · masculine plural · accusative'],
              ['для', 'for', 'for', 'Preposition + genitive'],
              ['сто', 'one hundred', 'a hundred', 'Cardinal numeral · genitive'],
              ['слово', 'word', 'words', 'Noun · neuter plural · genitive'],
              ['и', 'and', 'and', 'Coordinating conjunction'],
              ['выражение', 'expression', 'phrases', 'Noun · neuter plural · genitive'],
            ],
          ],
          [
            'Раньше глухим студентам приходилось показывать эти слова по буквам.',
            'Deaf students used to have to spell these words out letter by letter.',
            [
              ['раньше', 'earlier', 'in the past', 'Adverb of time'],
              ['глухой', 'deaf', 'Deaf', 'Adjective · plural · dative'],
              ['студент', 'student', 'students', 'Noun · masculine plural · dative'],
              [
                'приходиться',
                'to have to',
                'used to have to',
                'Impersonal verb · imperfective · neuter singular past',
              ],
              ['показывать', 'to show', 'sign', 'Verb · imperfective · infinitive'],
              ['этот', 'this', 'these', 'Demonstrative · plural · accusative'],
              ['слово', 'word', 'words', 'Noun · neuter plural · accusative'],
              ['по', 'by', 'by, one at a time', 'Preposition · distributive + dative'],
              ['буква', 'letter', 'letter by letter', 'Noun · feminine plural · dative'],
            ],
          ],
          [
            'Теперь им легче обсуждать новые технологии.',
            'Now it is easier for them to discuss new technologies.',
            [
              ['теперь', 'now', 'now', 'Adverb of time'],
              ['они', 'they', 'for them', 'Personal pronoun · 3rd person plural · dative'],
              ['легко', 'easy', 'it is easier', 'Comparative predicative'],
              ['обсуждать', 'to discuss', 'discuss', 'Verb · imperfective · infinitive'],
              ['новый', 'new', 'new', 'Adjective · plural · accusative'],
              ['технология', 'technology', 'technologies', 'Noun · feminine plural · accusative'],
            ],
          ],
        ],
      },
    ],
    bridges: [
      {
        title: 'For them · им',
        body: 'English needs two words in “easier for them”. Russian can use one dative pronoun. Им легче means “it is easier for them”, and мне легче means “it is easier for me”.',
      },
      {
        title: 'About · о or об',
        body: 'English keeps “about” before any sound. Russian о becomes об before a vowel sound. Compare о языке and об интеллекте.',
      },
    ],
    questions: [
      {
        question: 'Для чего нужны новые жесты?',
        options: ['Чтобы обсуждать искусственный интеллект', 'Чтобы читать карты', 'Чтобы учить алфавит'],
        answer: 0,
        explanation: 'The signs help people discuss AI in British Sign Language.',
        concept: 'Говорить об',
      },
      {
        question: 'Почему новые жесты могут экономить время?',
        options: ['Уроки стали короче', 'Слова стали длиннее', 'Не нужно показывать каждую букву'],
        answer: 2,
        explanation: 'Dedicated signs can replace the slower process of spelling a word letter by letter.',
        concept: 'По буквам',
      },
      {
        question: 'Кого заменяет слово «им»?',
        options: ['Новые жесты', 'Глухих студентов', 'Новые технологии'],
        answer: 1,
        explanation: 'Им points back to the students who now find these conversations easier.',
        concept: 'Dative pronouns',
      },
    ],
    shadow: 'Теперь им легче обсуждать новые технологии.',
    prompt: 'Что вам теперь легче делать? Начните со слов «Теперь мне легче…» и добавьте глагол.',
  }),
  sample({
    connector_id: 'gutenberg',
    source_topic: 'Literature',
    connector_source: 'Project Gutenberg',
    source_title: 'Alice’s Adventures in Wonderland',
    source_url: 'https://www.gutenberg.org/ebooks/11',
    published_at: null,
    title: 'Белый кролик',
    translation: 'The White Rabbit',
    passages: [
      {
        phonetic:
          'A-LEE-sa see-DYE-la na bee-ree-GOO RYAH-dam s sees-TROY. Sees-TRAH chee-TAH-la KNEE-goo byes kar-TEE-nak, a a-LEE-sye BY-la SKOOSH-na.',
        lines: [
          [
            'Алиса сидела на берегу рядом с сестрой.',
            'Alice was sitting on the bank beside her sister.',
            [
              ['Алиса', 'Alice', 'Alice', 'Proper noun · feminine singular · nominative'],
              ['сидеть', 'to sit', 'was sitting', 'Verb · imperfective · feminine singular past'],
              ['на', 'on', 'on', 'Preposition · location + locative'],
              ['берег', 'bank, shore', 'the bank', 'Noun · masculine singular · locative'],
              ['рядом', 'nearby', 'beside', 'Adverb of place · рядом с'],
              ['с', 'with, from', 'next to, in рядом с', 'Preposition + instrumental'],
              ['сестра', 'sister', 'her sister', 'Noun · feminine singular · instrumental'],
            ],
          ],
          [
            'Сестра читала книгу без картинок, а Алисе было скучно.',
            'Her sister was reading a book without pictures, and Alice was bored.',
            [
              ['сестра', 'sister', 'her sister', 'Noun · feminine singular · nominative'],
              ['читать', 'to read', 'was reading', 'Verb · imperfective · feminine singular past'],
              ['книга', 'book', 'a book', 'Noun · feminine singular · accusative'],
              ['без', 'without', 'without', 'Preposition + genitive'],
              ['картинка', 'picture', 'pictures', 'Noun · feminine plural · genitive'],
              ['а', 'and, but', 'while', 'Coordinating conjunction · contrast'],
              [
                'Алиса',
                'Alice',
                'Alice, the person feeling bored',
                'Proper noun · feminine singular · dative',
              ],
              ['быть', 'to be', 'was', 'Verb · imperfective · neuter singular past · impersonal'],
              ['скучно', 'boring', 'bored', 'Impersonal predicative · experiencer in the dative'],
            ],
          ],
        ],
      },
      {
        phonetic:
          'Vdrook MEE-ma pra-bee-ZHAHL BYE-ly KROH-leek. On da-STAHL ees kar-MAH-na chee-SY ee pa-sma-TRYEL na neekh. A-LEE-sa fska-CHEE-la ee pa-bee-ZHAH-la za neem.',
        lines: [
          [
            'Вдруг мимо пробежал белый кролик.',
            'Suddenly a white rabbit ran past.',
            [
              ['вдруг', 'suddenly', 'suddenly', 'Adverb · sudden event'],
              ['мимо', 'past', 'past her', 'Adverb of direction'],
              ['пробежать', 'to run past', 'ran past', 'Verb · perfective · masculine singular past'],
              ['белый', 'white', 'white', 'Adjective · masculine singular · nominative'],
              ['кролик', 'rabbit', 'a rabbit', 'Noun · masculine singular · nominative'],
            ],
          ],
          [
            'Он достал из кармана часы и посмотрел на них.',
            'He took a watch out of his pocket and looked at it.',
            [
              ['он', 'he', 'the rabbit', 'Personal pronoun · masculine singular · nominative'],
              ['достать', 'to get out', 'took out', 'Verb · perfective · masculine singular past'],
              ['из', 'from', 'out of', 'Preposition · origin + genitive'],
              ['карман', 'pocket', 'his pocket', 'Noun · masculine singular · genitive'],
              ['часы', 'watch, clock', 'a watch', 'Noun · plural only · accusative'],
              ['и', 'and', 'and', 'Coordinating conjunction'],
              ['посмотреть', 'to look', 'looked', 'Verb · perfective · masculine singular past'],
              ['на', 'on, at', 'at', 'Preposition · object of attention + accusative'],
              [
                'они',
                'they',
                'it, the watch',
                'Personal pronoun · 3rd person plural · accusative after a preposition',
              ],
            ],
          ],
          [
            'Алиса вскочила и побежала за ним.',
            'Alice jumped up and ran after him.',
            [
              ['Алиса', 'Alice', 'Alice', 'Proper noun · feminine singular · nominative'],
              ['вскочить', 'to spring up', 'jumped up', 'Verb · perfective · feminine singular past'],
              ['и', 'and', 'and', 'Coordinating conjunction'],
              ['побежать', 'to start running', 'ran', 'Verb · perfective · feminine singular past'],
              ['за', 'behind, after', 'after', 'Preposition · pursuit + instrumental'],
              [
                'он',
                'he',
                'him, the rabbit',
                'Personal pronoun · masculine singular · instrumental after a preposition',
              ],
            ],
          ],
        ],
      },
    ],
    bridges: [
      {
        title: 'Feeling bored · Алисе скучно',
        body: 'English makes Alice the subject in “Alice is bored”. Russian puts the person who feels bored in the dative. Compare Алисе скучно and мне скучно.',
      },
      {
        title: 'One watch · часы',
        body: 'Часы is always plural, like “scissors” in English. Although the rabbit looks at a single watch, Russian refers to it with на них.',
      },
    ],
    questions: [
      {
        question: 'Что сделала Алиса в конце?',
        options: ['Начала читать', 'Побежала за кроликом', 'Достала часы'],
        answer: 1,
        explanation: 'The final sentence has Alice spring to her feet and run after the rabbit.',
        concept: 'За + instrumental',
      },
      {
        question: 'Что могло удивить Алису?',
        options: ['У кролика были часы', 'Была хорошая погода', 'Сестра сидела рядом'],
        answer: 0,
        explanation:
          'A rabbit checking a pocket watch is the extraordinary detail just before Alice starts running.',
        concept: 'Sequence of events',
      },
      {
        question: 'На что посмотрел кролик?',
        options: ['На книгу', 'На сестру', 'На часы'],
        answer: 2,
        explanation: 'The plural pronoun них refers to часы, even though English uses the singular “watch”.',
        concept: 'Plural-only nouns',
      },
    ],
    shadow: 'Вдруг мимо пробежал белый кролик.',
    prompt: 'Когда вам бывает скучно? Напишите одно или два предложения со словами «мне скучно».',
  }),
  sample({
    connector_id: 'bbc_sport',
    source_topic: 'Football',
    connector_source: 'BBC Sport',
    source_title: 'World Cup final: Argentina beat France on penalties in dramatic Qatar showpiece',
    source_url: 'https://www.bbc.co.uk/sport/football/63932622',
    published_at: null,
    title: 'Финал в Катаре',
    translation: 'The final in Qatar',
    passages: [
      {
        phonetic:
          'V fee-NAH-lye chem-pee-oh-NAH-ta MEE-ra ar-gen-TEE-na ee-GRAH-la PROH-teef FRAHN-tsee-ee. Sna-CHAH-la ar-gen-TEE-na za-BEE-la dvah GOH-la. No FRAHN-tsee-ya sra-vNYAH-la schyot.',
        lines: [
          [
            'В финале чемпионата мира Аргентина играла против Франции.',
            'In the World Cup final, Argentina played against France.',
            [
              ['в', 'in', 'in', 'Preposition · location + prepositional'],
              ['финал', 'final', 'the final', 'Noun · masculine singular · prepositional'],
              ['чемпионат', 'championship', 'of the championship', 'Noun · masculine singular · genitive'],
              ['мир', 'world', 'of the world', 'Noun · masculine singular · genitive'],
              ['Аргентина', 'Argentina', 'Argentina', 'Proper noun · feminine singular · nominative'],
              ['играть', 'to play', 'played', 'Verb · imperfective · past feminine singular'],
              ['против', 'against', 'against', 'Preposition + genitive'],
              ['Франция', 'France', 'France', 'Proper noun · feminine singular · genitive'],
            ],
          ],
          [
            'Сначала Аргентина забила два гола.',
            'Argentina scored two goals first.',
            [
              ['сначала', 'at first', 'first', 'Adverb of time'],
              ['Аргентина', 'Argentina', 'Argentina', 'Proper noun · feminine singular · nominative'],
              ['забить', 'to score', 'scored', 'Verb · perfective · past feminine singular'],
              ['два', 'two', 'two', 'Cardinal numeral · masculine · accusative'],
              ['гол', 'goal', 'goals', 'Noun · masculine singular · genitive after два'],
            ],
          ],
          [
            'Но Франция сравняла счёт.',
            'But France equalized.',
            [
              ['но', 'but', 'but', 'Coordinating conjunction · contrast'],
              ['Франция', 'France', 'France', 'Proper noun · feminine singular · nominative'],
              ['сравнять', 'to make level', 'equalized', 'Verb · perfective · past feminine singular'],
              ['счёт', 'score', 'the score', 'Noun · masculine singular · accusative'],
            ],
          ],
        ],
      },
      {
        phonetic:
          'V da-pal-NEE-tel-na-ye VRYE-mya KAZH-da-ya ka-MAHN-da za-BEE-la ye-SCHYO a-DEEN gohl. PAHS-lye SYE-ree-ee pe-NAHL-tee pa-bee-DEE-la ar-gen-TEE-na. MYES-see vper-VY-ye POHD-nyal KOO-bak MEE-ra.',
        lines: [
          [
            'В дополнительное время каждая команда забила ещё один гол.',
            'In extra time each team scored one more goal.',
            [
              ['в', 'in', 'in', 'Preposition · time + accusative'],
              ['дополнительный', 'additional', 'extra', 'Adjective · neuter singular · accusative'],
              ['время', 'time', 'time', 'Noun · neuter singular · accusative'],
              ['каждый', 'each', 'each', 'Determiner · feminine singular · nominative'],
              ['команда', 'team', 'team', 'Noun · feminine singular · nominative'],
              ['забить', 'to score', 'scored', 'Verb · perfective · past feminine singular'],
              ['ещё', 'more', 'more', 'Adverb of quantity'],
              ['один', 'one', 'one', 'Cardinal numeral · masculine · accusative'],
              ['гол', 'goal', 'goal', 'Noun · masculine singular · accusative'],
            ],
          ],
          [
            'После серии пенальти победила Аргентина.',
            'Argentina won after a penalty shootout.',
            [
              ['после', 'after', 'after', 'Preposition + genitive'],
              ['серия', 'series', 'a shootout', 'Noun · feminine singular · genitive'],
              ['пенальти', 'penalty kick', 'of penalties', 'Noun · indeclinable · genitive plural'],
              ['победить', 'to win', 'won', 'Verb · perfective · past feminine singular'],
              ['Аргентина', 'Argentina', 'Argentina', 'Proper noun · feminine singular · nominative'],
            ],
          ],
          [
            'Месси впервые поднял Кубок мира.',
            'Messi lifted the World Cup for the first time.',
            [
              ['Месси', 'Messi', 'Messi', 'Proper noun · indeclinable · nominative'],
              ['впервые', 'for the first time', 'for the first time', 'Adverb of time'],
              ['поднять', 'to lift', 'lifted', 'Verb · perfective · past masculine singular'],
              ['кубок', 'cup', 'the Cup', 'Noun · masculine singular · accusative'],
              ['мир', 'world', 'of the world', 'Noun · masculine singular · genitive'],
            ],
          ],
        ],
      },
    ],
    bridges: [
      {
        title: 'Against France · против Франции',
        body: 'English keeps “France” the same. Russian uses the genitive after против, so Франция becomes Франции.',
      },
      {
        title: 'Counting goals · два гола',
        body: 'Compare один гол with два гола. After два, три or четыре in a score like this one, Russian uses the genitive singular.',
      },
    ],
    questions: [
      {
        question: 'Какая команда забила первые два гола?',
        options: ['Франция', 'Аргентина', 'Катар'],
        answer: 1,
        explanation: 'Сначала Аргентина забила два гола identifies Argentina as the first team to score.',
        concept: 'Sequence with сначала',
      },
      {
        question: 'Почему команды били пенальти?',
        options: ['Счёт был равным', 'Матч только начался', 'Франция уже победила'],
        answer: 0,
        explanation: 'France equalized and each team added one more goal, leaving the score level.',
        concept: 'Distributive каждая',
      },
      {
        question: 'Что Месси сделал впервые?',
        options: ['Забил гол', 'Играл в футбол', 'Поднял Кубок мира'],
        answer: 2,
        explanation: 'Впервые describes lifting the World Cup in the last sentence.',
        concept: 'Adverbs of time',
      },
    ],
    shadow: 'Сначала Аргентина забила два гола.',
    prompt: 'Напишите два предложения о матче. Кто играл и кто победил?',
  }),
]
