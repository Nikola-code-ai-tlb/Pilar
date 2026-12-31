import type { Word } from '../model.ts'

// These are occurrence-level glosses, just like the connected glossary. Repeated
// words can have different meanings even within the same sentence.
export function sampleComparisons(words: Word[], translations: Record<string, [string[], string]>) {
  const lines = [...new Set(words.map((word) => word.source_sentence))]
  const sentence_translations: Record<string, Record<string, string>> = {}
  const word_translations: Record<string, string[]> = {}
  for (const [code, [sentences, meanings]] of Object.entries(translations)) {
    const values = meanings.split('|')
    if (sentences.length !== lines.length || values.length !== words.length)
      throw new Error('Unaligned sample translation for ' + code)
    sentence_translations[code] = Object.fromEntries(lines.map((s, i) => [s, sentences[i]]))
    word_translations[code] = values
  }
  return { sentence_translations, word_translations }
}

export function acropolisComparisons(words: Word[]) {
  return sampleComparisons(words, {
    es: [
      [
        'En el centro de Atenas, la antigua Acrópolis se alza sobre una colina alta.',
        'Desde las calles de la ciudad se ven bien las columnas blancas del Partenón.',
        'Pero ¿qué se podía ver dentro del templo?',
        'Hace más de dos mil años, los habitantes de Atenas construyeron este templo en honor a la diosa Atenea.',
        'Para la obra eligieron mármol blanco.',
        'Hasta el techo era de mármol.',
        'Dentro había una enorme estatua de la diosa.',
        'El escultor Fidias la hizo de oro y marfil.',
        'Detrás de la pared había otra sala.',
        'Allí los habitantes de la ciudad guardaban sus tesoros.',
      ],
      [
        'en|el centro|de Atenas|sobre|alta|una colina|se alza|antigua|Acrópolis',
        'desde|las calles|de la ciudad|bien|se ven|blancas|las columnas|del Partenón',
        'pero|qué|se podía|en el pasado|ver|dentro|del templo',
        'más de|dos|mil|años|hace|los habitantes|de Atenas|construyeron|este|templo|en|honor|de la diosa|Atenea',
        'para|la obra|ellos|eligieron|blanco|mármol',
        'hasta|el techo|era|de|mármol',
        'dentro|había|enorme|una estatua|de la diosa',
        'el escultor|Fidias|hizo|la|de|oro|y|de elefante|hueso (marfil)',
        'y|detrás de|la pared|había|otra|una|sala',
        'allí|los habitantes|de la ciudad|guardaban|sus|tesoros',
      ].join('|'),
    ],
    sr: [
      [
        'У центру Атине, на високом брду, налази се древни Акропољ.',
        'Са градских улица добро се виде бели стубови Партенона.',
        'А шта се могло видети унутар храма?',
        'Пре више од две хиљаде година Атињани су саградили овај храм у част богиње Атене.',
        'За градњу су изабрали бели мермер.',
        'Чак је и кров био од мермера.',
        'Унутра је стајала огромна статуа богиње.',
        'Вајар Фидија ју је направио од злата и слоноваче.',
        'Иза зида била је још једна просторија.',
        'Тамо су становници града чували своје благо.',
      ],
      [
        'у|центру|Атине|на|високом|брду|налази се|древни|Акропољ',
        'са|улица|града|добро|виде се|бели|стубови|Партенона',
        'а|шта|могло|је|видети|унутар|храма',
        'више од|две|хиљаде|година|пре|становници|Атине|саградили су|овај|храм|у|част|богиње|Атене',
        'за|градњу|они|изабрали су|бели|мермер',
        'чак|кров|био је|од|мермера',
        'унутра|стајала је|огромна|статуа|богиње',
        'вајар|Фидија|направио је|ју|од|злата|и|слонове|кости',
        'а|иза|зида|била је|још|једна|просторија',
        'тамо|становници|града|чували су|своје|благо',
      ].join('|'),
    ],
  })
}
