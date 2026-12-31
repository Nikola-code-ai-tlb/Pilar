import { wordPattern, type Word } from '../model.ts'
import { sampleStress } from './russianStress.ts'

type Gloss = [lemma: string, literal: string, contextual: string, morphology: string]

// Keyed by the inflected form. Context-specific alternatives follow below.
const forms: Record<string, Gloss> = {
  на: ['на', 'on', 'on', 'Preposition · location + prepositional'],
  берегу: ['берег', 'bank, shore', 'the shore', 'Noun · masculine singular · locative'],
  моря: ['море', 'sea', 'of the sea', 'Noun · neuter singular · genitive'],
  стоит: ['стоять', 'to stand', 'stands', 'Verb · imperfective · present · 3rd person singular'],
  древний: ['древний', 'ancient', 'ancient', 'Adjective · masculine singular · nominative'],
  город: ['город', 'city, town', 'the city', 'Noun · masculine singular · nominative'],
  это: ['это', 'this', 'this is', 'Demonstrative pronoun · neuter singular · nominative'],
  несебр: ['Несебр', 'Nessebar', 'the town of Nessebar', 'Proper noun · masculine singular · nominative'],
  в: ['в', 'in, into', 'in', 'Preposition · location + prepositional'],
  болгарии: ['Болгария', 'Bulgaria', 'in Bulgaria', 'Proper noun · feminine singular · prepositional'],
  старом: ['старый', 'old', 'old', 'Adjective · masculine singular · prepositional'],
  городе: ['город', 'city, town', 'in the town', 'Noun · masculine singular · prepositional'],
  есть: ['быть', 'to be', 'there is', 'Verb · imperfective · present · existential form'],
  церкви: ['церковь', 'church', 'churches', 'Noun · feminine plural · nominative'],
  и: ['и', 'and', 'and', 'Coordinating conjunction'],
  дома: ['дом', 'house', 'houses', 'Noun · masculine plural · nominative'],
  из: ['из', 'out of, from', 'made of', 'Preposition · material + genitive'],
  дерева: ['дерево', 'tree, wood', 'wood', 'Noun · neuter singular · genitive'],
  вот: ['вот', 'here', 'here is', 'Presentative particle'],
  улица: ['улица', 'street', 'a street', 'Noun · feminine singular · nominative'],
  помпеях: ['Помпеи', 'Pompeii', 'in Pompeii', 'Proper noun · plural only · prepositional'],
  справа: ['справа', 'on the right', 'on the right', 'Adverb of place'],
  слева: ['слева', 'on the left', 'on the left', 'Adverb of place'],
  стоят: ['стоять', 'to stand', 'stand', 'Verb · imperfective · present · 3rd person plural'],
  стенах: ['стена', 'wall', 'on the walls', 'Noun · feminine plural · prepositional'],
  ещё: ['ещё', 'still, more', 'still', 'Adverb of time'],
  видны: ['видный', 'visible', 'can be seen', 'Short adjective · plural · predicate'],
  рисунки: ['рисунок', 'drawing', 'wall paintings', 'Noun · masculine plural · nominative'],
  'когда-то': ['когда-то', 'once', 'in the past', 'Indefinite adverb of time'],
  здесь: ['здесь', 'here', 'here', 'Adverb of place'],
  жили: ['жить', 'to live', 'lived', 'Verb · imperfective · past plural'],
  люди: ['человек', 'person', 'people', 'Noun · irregular plural · nominative'],
  а: ['а', 'and, but', 'while', 'Coordinating conjunction · contrast'],
  теперь: ['теперь', 'now', 'now', 'Adverb of time'],
  сюда: ['сюда', 'to here', 'here', 'Adverb of direction'],
  приходят: ['приходить', 'to come', 'come to visit', 'Verb · imperfective · present · 3rd person plural'],
  туристы: ['турист', 'tourist', 'tourists', 'Noun · masculine plural · nominative'],
  турции: ['Турция', 'Turkey', 'in Turkey', 'Proper noun · feminine singular · prepositional'],
  целые: ['целый', 'whole', 'entire', 'Adjective · plural · nominative'],
  города: ['город', 'city', 'of the city', 'Noun · masculine singular · genitive'],
  под: ['под', 'under', 'beneath', 'Preposition · location + instrumental'],
  землёй: ['земля', 'earth, land', 'the ground', 'Noun · feminine singular · instrumental'],
  хранили: ['хранить', 'to keep', 'stored', 'Verb · imperfective · past plural'],
  еду: ['еда', 'food', 'food', 'Noun · feminine singular · accusative'],
  одной: ['один', 'one', 'from one', 'Numeral · feminine singular · genitive'],
  комнаты: ['комната', 'room', 'room', 'Noun · feminine singular · genitive'],
  можно: ['можно', 'possible, allowed', 'you can', 'Modal predicative · followed by an infinitive'],
  было: ['быть', 'to be', 'was possible', 'Verb · imperfective · neuter singular past · impersonal'],
  пройти: ['пройти', 'to pass through', 'walk', 'Verb · perfective · infinitive'],
  другую: ['другой', 'other', 'another room', 'Adjective used as a noun · feminine singular · accusative'],
  венеции: ['Венеция', 'Venice', 'in Venice', 'Proper noun · feminine singular · prepositional'],
  вместо: ['вместо', 'instead of', 'in place of', 'Preposition + genitive'],
  улиц: ['улица', 'street', 'the streets', 'Noun · feminine plural · genitive'],
  часто: ['часто', 'often', 'often', 'Adverb of frequency'],
  видишь: ['видеть', 'to see', 'you see', 'Verb · imperfective · present · 2nd person singular'],
  каналы: ['канал', 'canal', 'canals', 'Noun · masculine plural · accusative'],
  через: ['через', 'through, across', 'across', 'Preposition + accusative'],
  идут: ['идти', 'to go', 'run across', 'Verb · imperfective · present · 3rd person plural'],
  мосты: ['мост', 'bridge', 'bridges', 'Noun · masculine plural · nominative'],
  чтобы: ['чтобы', 'in order to', 'to', 'Subordinating conjunction · purpose'],
  увидеть: ['увидеть', 'to catch sight of', 'see', 'Verb · perfective · infinitive'],
  с: ['с', 'from, with', 'from', 'Preposition · origin + genitive'],
  воды: ['вода', 'water', 'the water', 'Noun · feminine singular · genitive'],
  сесть: ['сесть', 'to sit down', 'get into', 'Verb · perfective · infinitive'],
  лодку: ['лодка', 'boat', 'a boat', 'Noun · feminine singular · accusative'],
  юге: ['юг', 'south', 'in the south', 'Noun · masculine singular · prepositional'],
  англии: ['Англия', 'England', 'of England', 'Proper noun · feminine singular · genitive'],
  круг: ['круг', 'circle', 'a circle', 'Noun · masculine singular · nominative'],
  больших: ['большой', 'large', 'large', 'Adjective · plural · genitive'],
  камней: ['камень', 'stone', 'stones', 'Noun · masculine plural · genitive'],
  стоунхендж: ['Стоунхендж', 'Stonehenge', 'Stonehenge', 'Proper noun · masculine singular · nominative'],
  как: ['как', 'how', 'how', 'Interrogative adverb'],
  привезли: ['привезти', 'to transport', 'brought', 'Verb · perfective · past plural'],
  такие: ['такой', 'such', 'such', 'Demonstrative adjective · plural · accusative'],
  тяжёлые: ['тяжёлый', 'heavy', 'heavy', 'Adjective · plural · accusative'],
  камни: ['камень', 'stone', 'the stones', 'Noun · masculine plural · accusative'],
  у: ['у', 'by, at', 'in the possession of', 'Preposition · possession + genitive'],
  учёных: ['учёный', 'scientist', 'researchers', 'Substantivised adjective · plural · genitive'],
  разные: ['разный', 'various', 'different', 'Adjective · plural · nominative'],
  ответы: ['ответ', 'answer', 'answers', 'Noun · masculine plural · nominative'],
  между: ['между', 'between', 'between', 'Preposition + instrumental'],
  горами: ['гора', 'mountain', 'the mountains', 'Noun · feminine plural · instrumental'],
  иордании: ['Иордания', 'Jordan', 'in Jordan', 'Proper noun · feminine singular · prepositional'],
  петра: ['Петра', 'Petra', 'the city of Petra', 'Proper noun · feminine singular · nominative'],
  строили: ['строить', 'to build', 'built', 'Verb · imperfective · past plural'],
  камня: ['камень', 'stone', 'stone', 'Noun · masculine singular · genitive'],
  некоторые: ['некоторый', 'some', 'some', 'Indefinite adjective · plural · accusative'],
  здания: ['здание', 'building', 'buildings', 'Noun · neuter plural · accusative'],
  они: ['они', 'they', 'they', 'Personal pronoun · 3rd person plural · nominative'],
  вырезали: ['вырезать', 'to cut out', 'carved', 'Verb · perfective · past plural'],
  прямо: ['прямо', 'straight', 'directly', 'Adverb of manner'],
  скале: ['скала', 'rock, cliff', 'in the rock', 'Noun · feminine singular · prepositional'],
  нила: ['Нил', 'Nile', 'of the Nile', 'Proper noun · masculine singular · genitive'],
  стояли: ['стоять', 'to stand', 'stood', 'Verb · imperfective · past plural'],
  два: ['два', 'two', 'two', 'Numeral · masculine · nominative'],
  древних: ['древний', 'ancient', 'ancient', 'Adjective · plural · genitive after два'],
  храма: ['храм', 'temple', 'the temple', 'Noun · masculine singular · genitive'],
  когда: ['когда', 'when', 'when', 'Subordinating conjunction · time'],
  реке: ['река', 'river', 'on the river', 'Noun · feminine singular · prepositional'],
  начали: ['начать', 'to begin', 'began', 'Verb · perfective · past plural'],
  строить: ['строить', 'to build', 'building', 'Verb · imperfective · infinitive'],
  плотину: ['плотина', 'dam', 'a dam', 'Noun · feminine singular · accusative'],
  вода: ['вода', 'water', 'the water', 'Noun · feminine singular · nominative'],
  могла: ['мочь', 'to be able to', 'could', 'Verb · imperfective · feminine singular past'],
  затопить: ['затопить', 'to flood', 'flood', 'Verb · perfective · infinitive'],
  храмы: ['храм', 'temple', 'the temples', 'Noun · masculine plural · accusative'],
  спасти: ['спасти', 'to save', 'save', 'Verb · perfective · infinitive'],
  перенесли: ['перенести', 'to carry across', 'moved', 'Verb · perfective · past plural'],
  их: ['они', 'them', 'the temples', 'Personal pronoun · 3rd person plural · accusative'],
  выше: ['высоко', 'high', 'to higher ground', 'Adverb · comparative'],
  киото: ['Киото', 'Kyoto', 'in Kyoto', 'Proper noun · indeclinable · prepositional'],
  сад: ['сад', 'garden', 'a garden', 'Noun · masculine singular · nominative'],
  без: ['без', 'without', 'without', 'Preposition + genitive'],
  цветов: ['цветок', 'flower', 'flowers', 'Noun · masculine plural · genitive'],
  белом: ['белый', 'white', 'white', 'Adjective · masculine singular · prepositional'],
  гравии: ['гравий', 'gravel', 'on gravel', 'Noun · masculine singular · prepositional'],
  лежат: ['лежать', 'to lie', 'lie', 'Verb · imperfective · present · 3rd person plural'],
  пятнадцать: ['пятнадцать', 'fifteen', 'fifteen', 'Cardinal numeral · nominative'],
  одного: ['один', 'one', 'a single', 'Numeral · neuter singular · genitive'],
  места: ['место', 'place', 'spot', 'Noun · neuter singular · genitive'],
  нельзя: ['нельзя', 'impossible, forbidden', 'you cannot', 'Modal predicative + infinitive'],
  сразу: ['сразу', 'immediately, at once', 'all at once', 'Adverb of time'],
  все: ['весь', 'all', 'all the', 'Determiner · plural · accusative'],
  высоко: ['высоко', 'high', 'high up', 'Adverb of place'],
  горах: ['гора', 'mountain', 'in the mountains', 'Noun · feminine plural · prepositional'],
  перу: ['Перу', 'Peru', 'of Peru', 'Proper noun · indeclinable · genitive'],
  'мачу-пикчу': ['Мачу-Пикчу', 'Machu Picchu', 'the city of Machu Picchu', 'Proper noun · indeclinable · nominative'],
  внизу: ['внизу', 'below', 'down below', 'Adverb of place'],
  течёт: ['течь', 'to flow', 'flows', 'Verb · imperfective · present · 3rd person singular'],
  река: ['река', 'river', 'a river', 'Noun · feminine singular · nominative'],
  сверху: ['сверху', 'from above', 'from above', 'Adverb of viewpoint'],
  она: ['она', 'she, it', 'it, the river', 'Personal pronoun · feminine singular · nominative'],
  кажется: ['казаться', 'to seem', 'looks', 'Verb · imperfective · present · 3rd person singular'],
  совсем: ['совсем', 'completely', 'very', 'Adverb of degree'],
  маленькой: ['маленький', 'small', 'small', 'Adjective · feminine singular · instrumental'],
  холме: ['холм', 'hill', 'on the hill', 'Noun · masculine singular · prepositional'],
  эпидавре: ['Эпидавр', 'Epidaurus', 'in Epidaurus', 'Proper noun · masculine singular · prepositional'],
  театр: ['театр', 'theatre', 'a theatre', 'Noun · masculine singular · nominative'],
  сидели: ['сидеть', 'to sit', 'sat', 'Verb · imperfective · past plural'],
  каменных: ['каменный', 'stone', 'made of stone', 'Adjective · plural · prepositional'],
  скамьях: ['скамья', 'bench', 'on benches', 'Noun · feminine plural · prepositional'],
  даже: ['даже', 'even', 'even', 'Emphatic particle'],
  верхних: ['верхний', 'upper', 'upper', 'Adjective · plural · genitive'],
  рядов: ['ряд', 'row', 'rows', 'Noun · masculine plural · genitive'],
  хорошо: ['хорошо', 'well', 'clearly', 'Adverb of manner'],
  слышать: ['слышать', 'to hear', 'hear', 'Verb · imperfective · infinitive'],
  голоса: ['голос', 'voice', 'voices', 'Noun · masculine plural · accusative'],
  актёров: ['актёр', 'actor', 'of the actors', 'Noun · masculine plural · genitive'],
  афинах: ['Афины', 'Athens', 'in Athens', 'Proper noun · plural only · prepositional'],
  храм: ['храм', 'temple', 'a temple', 'Noun · masculine singular · nominative'],
  необычным: ['необычный', 'unusual', 'unusual', 'Adjective · masculine singular · instrumental'],
  входом: ['вход', 'entrance', 'an entrance', 'Noun · masculine singular · instrumental'],
  колонн: ['колонна', 'column', 'columns', 'Noun · feminine plural · genitive'],
  крышу: ['крыша', 'roof', 'the roof', 'Noun · feminine singular · accusative'],
  держали: ['держать', 'to hold', 'held up', 'Verb · imperfective · past plural'],
  шесть: ['шесть', 'six', 'six', 'Cardinal numeral · nominative'],
  девушек: ['девушка', 'young woman', 'maidens', 'Noun · feminine plural · genitive'],
  пять: ['пять', 'five', 'five', 'Cardinal numeral · nominative'],
  статуй: ['статуя', 'statue', 'statues', 'Noun · feminine plural · genitive'],
  музее: ['музей', 'museum', 'in the museum', 'Noun · masculine singular · prepositional'],
  акрополя: ['Акрополь', 'Acropolis', 'of the Acropolis', 'Proper noun · masculine singular · genitive'],
  шестая: ['шестой', 'sixth', 'the sixth statue', 'Ordinal · feminine singular · nominative'],
  осталась: ['остаться', 'to remain', 'stayed', 'Verb · perfective · feminine singular past'],
  лондоне: ['Лондон', 'London', 'in London', 'Proper noun · masculine singular · prepositional'],
  по: ['по', 'by, according to', 'according to', 'Preposition + dative'],
  легенде: ['легенда', 'legend', 'legend', 'Noun · feminine singular · dative'],
  бога: ['бог', 'god', 'gods', 'Noun · masculine singular · genitive after два'],
  хотели: ['хотеть', 'to want', 'wanted', 'Verb · imperfective · past plural'],
  стать: ['стать', 'to become', 'become', 'Verb · perfective · infinitive'],
  защитниками: ['защитник', 'protector', 'protectors', 'Noun · masculine plural · instrumental'],
  афин: ['Афины', 'Athens', 'of Athens', 'Proper noun · plural only · genitive'],
  посейдон: ['Посейдон', 'Poseidon', 'the god Poseidon', 'Proper noun · masculine singular · nominative'],
  дал: ['дать', 'to give', 'gave', 'Verb · perfective · masculine singular past'],
  людям: ['человек', 'person', 'to the people', 'Noun · irregular plural · dative'],
  солёную: ['солёный', 'salty', 'salt', 'Adjective · feminine singular · accusative'],
  воду: ['вода', 'water', 'water', 'Noun · feminine singular · accusative'],
  афина: ['Афина', 'Athena', 'the goddess Athena', 'Proper noun · feminine singular · nominative'],
  подарила: ['подарить', 'to give as a gift', 'gave', 'Verb · perfective · feminine singular past'],
  им: ['они', 'they', 'to them', 'Personal pronoun · 3rd person plural · dative'],
  оливковое: ['оливковый', 'olive', 'olive', 'Adjective · neuter singular · accusative'],
  дерево: ['дерево', 'tree, wood', 'a tree', 'Noun · neuter singular · accusative'],
  жители: ['житель', 'resident', 'the people', 'Noun · masculine plural · nominative'],
  выбрали: ['выбрать', 'to choose', 'chose', 'Verb · perfective · past plural'],
  подарок: ['подарок', 'gift', 'the gift', 'Noun · masculine singular · accusative'],
  афины: ['Афина', 'Athena', 'of Athena', 'Proper noun · feminine singular · genitive'],
  богиню: ['богиня', 'goddess', 'the goddess', 'Noun · feminine singular · accusative'],
  афину: ['Афина', 'Athena', 'Athena', 'Proper noun · feminine singular · accusative'],
  мастер: ['мастер', 'master, craftsman', 'the sculptor', 'Noun · masculine singular · nominative'],
  вырезал: ['вырезать', 'to cut out', 'carved', 'Verb · perfective · masculine singular past'],
  её: ['она', 'her, it', 'her, the goddess', 'Personal pronoun · feminine singular · accusative'],
  мрамора: ['мрамор', 'marble', 'of marble', 'Noun · masculine singular · genitive'],
  сегодня: ['сегодня', 'today', 'today', 'Adverb of time'],
  мы: ['мы', 'we', 'we', 'Personal pronoun · 1st person plural · nominative'],
  видим: ['видеть', 'to see', 'we see', 'Verb · imperfective · present · 1st person plural'],
  только: ['только', 'only', 'only', 'Restrictive particle'],
  белый: ['белый', 'white', 'white', 'Adjective · masculine singular · accusative'],
  мрамор: ['мрамор', 'marble', 'marble', 'Noun · masculine singular · accusative'],
  но: ['но', 'but', 'but', 'Coordinating conjunction · contrast'],
  учёные: ['учёный', 'scientist', 'researchers', 'Substantivised adjective · plural · nominative'],
  узнали: ['узнать', 'to find out', 'discovered', 'Verb · perfective · past plural'],
  что: ['что', 'what', 'what', 'Interrogative pronoun · accusative'],
  древности: ['древность', 'antiquity', 'in ancient times', 'Noun · feminine singular · prepositional'],
  фон: ['фон', 'background', 'the background', 'Noun · masculine singular · nominative'],
  был: ['быть', 'to be', 'was', 'Verb · imperfective · masculine singular past'],
  синим: ['синий', 'blue', 'blue', 'Adjective · masculine singular · instrumental'],
  центре: ['центр', 'centre', 'in the centre', 'Noun · masculine singular · prepositional'],
  высоком: ['высокий', 'high, tall', 'high', 'Adjective · masculine singular · prepositional'],
  акрополь: ['Акрополь', 'upper city', 'the Acropolis', 'Proper noun · masculine singular · nominative'],
  белые: ['белый', 'white', 'white', 'Adjective · plural · nominative'],
  колонны: ['колонна', 'column', 'the columns', 'Noun · feminine plural · nominative'],
  парфенона: ['Парфенон', 'Parthenon', 'of the Parthenon', 'Proper noun · masculine singular · genitive'],
  внутри: ['внутри', 'inside', 'inside', 'Preposition + genitive'],
  больше: ['больше', 'more', 'more than', 'Comparative adverb + genitive'],
  двух: ['два', 'two', 'two', 'Cardinal numeral · genitive'],
  тысяч: ['тысяча', 'thousand', 'thousand', 'Noun · feminine plural · genitive'],
  лет: ['год', 'year', 'years', 'Noun · irregular plural · genitive'],
  назад: ['назад', 'back', 'ago', 'Adverb of time'],
  построили: ['построить', 'to build', 'built', 'Verb · perfective · past plural'],
  этот: ['этот', 'this', 'this', 'Demonstrative · masculine singular · accusative'],
  честь: ['честь', 'honour', 'in honour of', 'Noun · feminine singular · accusative in в честь'],
  богини: ['богиня', 'goddess', 'of the goddess', 'Noun · feminine singular · genitive'],
  для: ['для', 'for', 'for', 'Preposition + genitive'],
  работы: ['работа', 'work', 'the construction work', 'Noun · feminine singular · genitive'],
  крыша: ['крыша', 'roof', 'the roof', 'Noun · feminine singular · nominative'],
  была: ['быть', 'to be', 'was', 'Verb · imperfective · feminine singular past'],
  стояла: ['стоять', 'to stand', 'stood', 'Verb · imperfective · feminine singular past'],
  огромная: ['огромный', 'huge', 'enormous', 'Adjective · feminine singular · nominative'],
  статуя: ['статуя', 'statue', 'a statue', 'Noun · feminine singular · nominative'],
  фидий: ['Фидий', 'Pheidias', 'Pheidias, the sculptor', 'Proper noun · masculine singular · nominative'],
  сделал: ['сделать', 'to do, to make', 'made', 'Verb · perfective · masculine singular past'],
  золота: ['золото', 'gold', 'gold', 'Noun · neuter singular · genitive'],
  слоновой: ['слоновый', 'elephant’s', 'ivory, in слоновой кости', 'Adjective · feminine singular · genitive'],
  кости: ['кость', 'bone', 'ivory, in слоновой кости', 'Noun · feminine singular · genitive'],
  за: ['за', 'behind', 'behind', 'Preposition · location + instrumental'],
  стеной: ['стена', 'wall', 'the wall', 'Noun · feminine singular · instrumental'],
  одна: ['один', 'one', 'another, in ещё одна', 'Numeral · feminine singular · nominative'],
  комната: ['комната', 'room', 'a room', 'Noun · feminine singular · nominative'],
  там: ['там', 'there', 'there', 'Adverb of place'],
  свои: ['свой', 'one’s own', 'their own', 'Reflexive possessive · plural · accusative'],
  сокровища: ['сокровище', 'treasure', 'treasures', 'Noun · neuter plural · accusative'],
}

function contextualGloss(form: string, sentence: string): Gloss {
  switch (form) {
    case 'города':
      if (sentence.includes('целые')) return ['город', 'city', 'cities', 'Noun · masculine plural · nominative']
      break
    case 'в':
      if (/в (другую|лодку)/.test(sentence)) return ['в', 'in, into', 'into', 'Preposition · destination + accusative']
      if (sentence.includes('в честь')) return ['в', 'in', 'in honour of', 'Preposition · part of в честь + genitive']
      break
    case 'с':
      if (sentence.includes('входом')) return ['с', 'from, with', 'with', 'Preposition · accompaniment + instrumental']
      break
    case 'на':
      if (sentence.includes('На юге')) return ['на', 'on, in', 'in', 'Preposition · location + prepositional']
      break
    case 'берегу':
      if (sentence.includes('Нила')) return ['берег', 'bank, shore', 'the riverbank', 'Noun · masculine singular · locative']
      break
    case 'есть':
      if (sentence.includes('У учёных')) return ['быть', 'to be', 'have, in у … есть', 'Verb · imperfective · present']
      if (/церкви|целые/.test(sentence)) return ['быть', 'to be', 'there are', 'Verb · imperfective · present · existential form']
      break
    case 'из':
      if (sentence.startsWith('Из ')) return ['из', 'out of, from', 'from', 'Preposition · origin + genitive']
      break
    case 'город':
      if (sentence.includes('увидеть город')) return ['город', 'city', 'the city', 'Noun · masculine singular · accusative']
      break
    case 'дома':
      if (sentence.includes('строили')) return ['дом', 'house', 'houses', 'Noun · masculine plural · accusative']
      break
    case 'можно':
      if (sentence.includes('можно было')) return ['можно', 'possible, allowed', 'you could', 'Modal predicative · past with было']
      break
    case 'храм':
      if (sentence.includes('этот храм')) return ['храм', 'temple', 'temple', 'Noun · masculine singular · accusative']
      break
    case 'храма':
      if (sentence.includes('два древних')) return ['храм', 'temple', 'temples', 'Noun · masculine singular · genitive after два']
      break
    case 'каменных':
      if (sentence.includes('девушек')) return ['каменный', 'stone', 'made of stone', 'Adjective · plural · genitive']
      break
    case 'что':
      if (sentence.includes('узнали')) return ['что', 'that', 'that', 'Subordinating conjunction']
      break
    case 'внутри':
      if (sentence.startsWith('Внутри')) return ['внутри', 'inside', 'inside the temple', 'Adverb of place']
      break
    case 'её':
      if (sentence.includes('сделал')) return ['она', 'her, it', 'it, the statue', 'Personal pronoun · feminine singular · accusative']
      break
    case 'ещё':
      if (sentence.includes('одна')) return ['ещё', 'still, more', 'another, in ещё одна', 'Additive particle']
      break
    case 'а':
      if (sentence.startsWith('А что')) return ['а', 'and, but', 'but', 'Conjunction · introduces a contrasting question']
      if (sentence.startsWith('А ')) return ['а', 'and, but', 'and', 'Conjunction · shifts focus']
      break
  }
  if (!forms[form]) throw new Error('Missing Russian gloss for ' + form)
  return forms[form]
}

export function annotate(text: string): Word[] {
  return text.split(/(?<=[.!?])\s+/).flatMap(source_sentence =>
    Array.from(source_sentence.matchAll(wordPattern), match => {
      const word_surface = match[0]
      const [lemma, literal_translation, contextual_translation, morphology_note] =
        contextualGloss(word_surface.toLowerCase(), source_sentence)
      const cloze_sentence = source_sentence.slice(0, match.index) + '____' +
        source_sentence.slice(match.index + word_surface.length)
      return { word_surface, reading: sampleStress(word_surface,source_sentence), lemma, literal_translation, contextual_translation, morphology_note, source_sentence, cloze_sentence }
    }),
  )
}
