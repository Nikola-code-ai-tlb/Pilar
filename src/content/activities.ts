import type { Lesson } from '../model'

type Activity = Pick<Lesson, 'bridges' | 'questions' | 'shadow' | 'prompt'>

function q(question: string, options: [string, string, string], answer: 0 | 1 | 2, explanation: string, concept: string) {
  return { question, options, answer, explanation, concept }
}

export const activities: Activity[] = [
  {
    bridges: [
      { title: 'There is · есть', body: 'English chooses between “there is” and “there are”. Russian uses есть for both. В городе есть церкви means “there are churches in town”.' },
      { title: 'Made of · из', body: 'English puts the material first in “wooden houses”. In дома из дерева the material follows из and takes the genitive ending -а.' },
    ],
    questions: [
      q('Где находится Несебр?', ['У реки', 'У моря', 'В горах'], 1, 'На берегу моря places the town on the coast.', 'На + location'),
      q('Что можно увидеть в старом городе?', ['Старые церкви', 'Только море', 'Только деревья'], 0, 'The old town has both churches and houses, so there is more to see than the sea.', 'Есть + noun'),
      q('Из чего сделаны дома?', ['Из камня', 'Из золота', 'Из дерева'], 2, 'Дерево means “wood” when it is the material in из дерева.', 'Из + genitive'),
    ],
    shadow: 'На берегу моря стоит древний город.',
    prompt: 'Что есть в вашем городе? Начните со слов «В моём городе есть…»',
  },
  {
    bridges: [
      { title: 'Then and now · а', body: 'In English “while” can contrast two ideas. Russian а does that between когда-то (“once”) and теперь (“now”).' },
      { title: 'Here · здесь or сюда', body: 'English uses “here” for both place and destination. Здесь жили means “lived here”. Сюда приходят means “come here”.' },
    ],
    questions: [
      q('О чём этот текст?', ['О морях', 'О новом доме', 'Об улице в Помпеях'], 2, 'The narrator describes what you see on a street in Pompeii.', 'Place names'),
      q('Что осталось от жизни людей?', ['Рисунки на стенах', 'Машины', 'Новые магазины'], 0, 'Ещё видны tells you paintings from the past are still visible.', 'Ещё + short adjective'),
      q('Туристы приходят…', ['здесь', 'сюда', 'справа и слева'], 1, 'Сюда answers куда? It gives the destination of приходят.', 'Здесь and сюда'),
    ],
    shadow: 'На стенах ещё видны рисунки.',
    prompt: 'Что здесь было раньше? Напишите о знакомой улице со словами «когда-то» и «а теперь».',
  },
  {
    bridges: [
      { title: 'Under · под', body: '“Under the ground” describes a fixed place. Russian marks that place with the instrumental, changing земля to землёй after под.' },
      { title: 'It was possible · можно было', body: 'Where English says “you could walk”, Russian can leave out the subject and use можно было пройти.' },
    ],
    questions: [
      q('Что есть под землёй в Турции?', ['Целые города', 'Море', 'Высокие горы'], 0, 'Целые города means whole cities.', 'Whole + plural'),
      q('Почему людям было удобно переходить из комнаты в комнату?', ['Была река', 'Были лодки', 'Между комнатами были проходы'], 2, 'If you could walk from one room to another, the spaces must have been connected.', 'Пройти + destination'),
      q('Как сказать «it was possible»?', ['Можно будет', 'Можно было', 'Нельзя'], 1, 'Было puts impersonal можно in the past.', 'Можно было'),
    ],
    shadow: 'Здесь люди жили и хранили еду.',
    prompt: 'Что можно было делать в подземном городе? Используйте «можно было» и глагол.',
  },
  {
    bridges: [
      { title: 'Canal · канал', body: 'Канал sounds much like “canal”. The plural каналы ends in -ы where English adds -s.' },
      { title: 'Purpose · чтобы', body: '“To see the city” gives a reason for getting into a boat. Russian puts чтобы before the infinitive, as in чтобы увидеть город.' },
    ],
    questions: [
      q('Что часто видишь вместо улиц?', ['Горы', 'Каналы', 'Поля'], 1, 'Вместо улиц means “in place of streets”.', 'Вместо + genitive'),
      q('Как можно перейти через канал пешком?', ['По мосту', 'На лодке', 'На машине'], 0, 'The bridges described in the passage let pedestrians cross.', 'Через + accusative'),
      q('Что значит «чтобы увидеть»?', ['До встречи', 'Уже видели', 'С целью увидеть'], 2, 'Чтобы introduces the purpose, “in order to see”.', 'Чтобы + infinitive'),
    ],
    shadow: 'Чтобы увидеть город с воды, можно сесть в лодку.',
    prompt: 'Зачем вы хотите поехать в Венецию? Используйте «чтобы» и глагол.',
  },
  {
    bridges: [
      { title: 'Having · у … есть', body: 'English uses “have” in “researchers have answers”. Russian names the possessor after у, then adds есть and the thing possessed.' },
      { title: 'Stone · камень', body: 'English simply adds -s to “stone”. Compare камень with камни (“stones”) and камней (“of stones”). The е drops in both forms.' },
    ],
    questions: [
      q('Что такое Стоунхендж в этом тексте?', ['Каменный круг', 'Древний город', 'Большой дом'], 0, 'Круг из больших камней describes a ring of large stones.', 'Из + material'),
      q('Почему камни было трудно привезти?', ['Шёл дождь', 'Они были тяжёлыми', 'Не было воды'], 1, 'Тяжёлые points to the difficulty of moving a great weight.', 'Adjective agreement'),
      q('У кого есть разные ответы?', ['У туристов', 'У детей', 'У учёных'], 2, 'У учёных names the people who have the answers.', 'У + genitive'),
    ],
    shadow: 'У учёных есть разные ответы.',
    prompt: 'Какие у вас есть вопросы о Стоунхендже? Начните со слов «У меня есть…»',
  },
  {
    bridges: [
      { title: 'Between · между', body: 'English “between” leaves “mountains” unchanged. Между takes the instrumental, so горы becomes горами.' },
      { title: 'Made of · из камня', body: 'English can say “stone houses”. Russian can use дома из камня, literally “houses of stone”, with the genitive after из.' },
    ],
    questions: [
      q('Где стоит Петра?', ['В Англии', 'В Италии', 'В Иордании'], 2, 'В Иордании means “in Jordan”.', 'В + prepositional'),
      q('Что необычного в Петре?', ['Дома стоят на воде', 'Часть города вырезали в скалах', 'Все здания из дерева'], 1, 'Некоторые здания means some buildings. These were cut directly into the cliffs.', 'Некоторые + plural'),
      q('Как сказать «between the mountains»?', ['Между горами', 'Из камня', 'На горах'], 0, 'Между takes the instrumental горами.', 'Между + instrumental'),
    ],
    shadow: 'Здесь люди строили дома из камня.',
    prompt: 'Из чего строили дома в вашем городе? Используйте «из» и название материала.',
  },
  {
    bridges: [
      { title: 'Two temples · два храма', body: 'After “two” English uses a plural. Russian два takes the genitive singular храма. Compare один храм and два храма.' },
      { title: 'Them · их', body: 'English “them” refers back to the temples. Russian их also refers to a plural object regardless of its grammatical gender.' },
    ],
    questions: [
      q('Что люди спасли на берегу Нила?', ['Плотину', 'Два храма', 'Реку'], 1, 'The text explains how two temples were saved.', 'Два + genitive singular'),
      q('Зачем храмы перенесли выше?', ['Чтобы их видели из города', 'Чтобы построить мост', 'Чтобы вода их не затопила'], 2, 'Higher ground put the temples beyond the rising water.', 'Чтобы + purpose'),
      q('Что значит «их» в последней фразе?', ['Храмы', 'Людей', 'Берега'], 0, 'Их replaces храмы, the plural object of перенесли.', 'Pronoun reference'),
    ],
    shadow: 'Чтобы спасти храмы, люди перенесли их выше.',
    prompt: 'Опишите два здания в вашем городе. Во втором предложении замените их названия словом «их».',
  },
  {
    bridges: [
      { title: 'Garden without flowers · без цветов', body: '“Without” takes the ordinary English plural flowers. Без requires the genitive plural цветов, from цветок.' },
      { title: 'Can and cannot · можно and нельзя', body: 'Russian can express “you cannot” with a single word, нельзя. It takes an infinitive just like можно.' },
    ],
    questions: [
      q('Что лежит в саду?', ['Камни', 'Цветы', 'Деревья'], 0, 'The garden features fifteen stones on white gravel.', 'Лежать and стоять'),
      q('Что нужно сделать, чтобы увидеть все камни?', ['Закрыть глаза', 'Подождать до ночи', 'Посмотреть с разных мест'], 2, 'Any single viewpoint hides some stones, so the observer needs to move.', 'Из + viewpoint'),
      q('Какое слово означает «невозможно»?', ['Можно', 'Нельзя', 'Сразу'], 1, 'Нельзя expresses impossibility here.', 'Нельзя + infinitive'),
    ],
    shadow: 'В Киото есть сад без цветов.',
    prompt: 'Что можно и чего нельзя делать в саду? Напишите две фразы со словами «можно» и «нельзя».',
  },
  {
    bridges: [
      { title: 'It · она', body: 'An English speaker refers to a river as “it”. Река is feminine, so Russian refers back to it with она.' },
      { title: 'Looks small · кажется маленькой', body: '“Looks small” uses an ordinary English adjective. After кажется, маленькая changes to the instrumental form маленькой.' },
    ],
    questions: [
      q('Где находится Мачу-Пикчу?', ['У моря', 'Под землёй', 'В горах Перу'], 2, 'Высоко в горах places the city high up in Peru’s mountains.', 'В + plural prepositional'),
      q('Почему река кажется маленькой?', ['На неё смотрят сверху', 'В ней нет воды', 'Её закрыли дома'], 0, 'Сверху tells us the observer is looking down from a height.', 'Adverbs of viewpoint'),
      q('Какое слово заменяет «она»?', ['Город', 'Река', 'Горы'], 1, 'Она is feminine singular and matches река.', 'Pronoun gender'),
    ],
    shadow: 'Внизу между горами течёт река.',
    prompt: 'Какая река видна сверху? Начните со слов «Она кажется…»',
  },
  {
    bridges: [
      { title: 'Theatre · театр', body: 'The English “theatre” and Russian театр share a Greek root. In Russian the stress falls on the а.' },
      { title: 'From the rows · с рядов', body: 'С in с верхних рядов corresponds to “from”. It takes the genitive plural on both the adjective and the noun.' },
    ],
    questions: [
      q('Какое здание стоит на холме?', ['Музей', 'Театр', 'Храм'], 1, 'The first sentence identifies a theatre in Epidaurus.', 'Location'),
      q('Что можно сказать о звуке в театре?', ['Актёров не слышно', 'Слышно только внизу', 'Актёров слышно даже далеко от сцены'], 2, 'Hearing actors even in the top rows suggests the sound carried well.', 'Даже for emphasis'),
      q('Что можно было слышать?', ['Голоса актёров', 'Шум моря', 'Звон колоколов'], 0, 'Голоса is the object of слышать. Актёров means “of the actors”.', 'Possessive genitive'),
    ],
    shadow: 'На холме в Эпидавре есть древний театр.',
    prompt: 'Что можно увидеть или услышать с верхних рядов? Используйте «с» и «можно».',
  },
  {
    bridges: [
      { title: 'In place of · вместо', body: '“Instead of columns” becomes вместо колонн. The genitive plural loses the final -ы of колонны.' },
      { title: 'The sixth · шестая', body: 'English “the sixth” stays the same for any noun. Шестая takes the feminine ending -ая because the missing noun is статуя.' },
    ],
    questions: [
      q('Кто держал крышу?', ['Шесть каменных девушек', 'Шесть мужчин', 'Шесть детей'], 0, 'The statues of maidens supported the roof.', 'Шесть + genitive plural'),
      q('Можно ли увидеть все шесть статуй в Афинах?', ['Да, в храме', 'Нет, одна в Лондоне', 'Да, в музее'], 1, 'Only five originals are in the Acropolis Museum. The sixth remains in London.', 'Numbers and contrast'),
      q('Что означает «шестая»?', ['Шестая колонна', 'Шестая крыша', 'Шестая статуя'], 2, 'After пять статуй, the ordinal refers to the next statue in the set.', 'Feminine ordinals'),
    ],
    shadow: 'В Афинах есть храм с необычным входом.',
    prompt: 'Представьте необычный дом. Что у него вместо колонн? Используйте «вместо».',
  },
  {
    bridges: [
      { title: 'To them · им', body: 'The English phrase “to them” can be one Russian word. Им is the dative form of они and names the recipients.' },
      { title: 'Athens and Athena · Афин and Афины', body: 'Защитниками Афин means “protectors of Athens” and подарок Афины means “the gift of Athena”. The city name is plural and the goddess’s name is singular, so their genitive endings differ.' },
    ],
    questions: [
      q('Что подарила Афина?', ['Солёную воду', 'Золото', 'Оливковое дерево'], 2, 'Оливковое дерево is an olive tree.', 'Direct object'),
      q('Кто победил в споре?', ['Афина', 'Посейдон', 'Оба бога'], 0, 'The residents chose Athena’s gift, so she won.', 'Possessive genitive'),
      q('Кому Афина подарила дерево?', ['Богам', 'Жителям города', 'Посейдону'], 1, 'Им refers to людям, the people who received the gifts.', 'Dative pronouns'),
    ],
    shadow: 'Жители города выбрали подарок Афины.',
    prompt: 'Какой подарок вы выбрали бы для жителей Афин? Напишите, что вы хотите им подарить.',
  },
  {
    bridges: [
      { title: 'Only · только', body: 'Like “only”, только focuses attention on what follows. Только белый мрамор rules out any visible colour besides the white of the stone.' },
      { title: 'Was blue · был синим', body: 'English “was blue” leaves the adjective unchanged. Russian can put the adjective in the instrumental after был, turning синий into синим.' },
    ],
    questions: [
      q('Кого вырезал мастер?', ['Туриста', 'Богиню Афину', 'Посейдона'], 1, 'The pronoun её refers back to the goddess Athena.', 'Accusative pronouns'),
      q('Что изменилось со временем?', ['Музей исчез', 'Мрамор стал деревом', 'Синий цвет больше не виден'], 2, 'The stone looks white now, although the background was once blue.', 'Present and past'),
      q('Какое слово подходит к фразе «Фон был…»?', ['синим', 'синюю', 'синего'], 0, 'Был takes the masculine instrumental синим in the passage.', 'Instrumental after был'),
    ],
    shadow: 'Мастер вырезал её из мрамора.',
    prompt: 'Каким был фон раньше и какой он теперь? Используйте «был» и «теперь».',
  },
  {
    bridges: [
      { title: 'On a hill · на холме', body: 'English uses “on” to locate the Acropolis. Russian marks location twice in на высоком холме. Both высокий and холм take prepositional endings.' },
      { title: 'Made of · из мрамора', body: 'English can put “marble” before “roof”. Russian can name the material after из. Compare мрамор → из мрамора and золото → из золота.' },
    ],
    questions: [
      q('О каком здании на Акрополе идёт речь?', ['О музее', 'О театре', 'О Парфеноне'], 2, 'The white columns belong to the Parthenon. Этот храм then takes us inside that same temple.', 'Этот + noun'),
      q('Для чего нужна была вторая комната?', ['Для хранения ценных вещей', 'Для работы Фидия', 'Для статуи Афины'], 0, 'Там points back to the room behind the wall, where residents kept their treasures.', 'Там and reference'),
      q('Как закончить фразу «Крыша была из…»?', ['мрамор', 'мрамора', 'мрамором'], 1, 'Из takes the genitive when naming a material. Add -а to masculine мрамор to get мрамора.', 'Из + genitive'),
    ],
    shadow: 'Даже крыша была из мрамора.',
    prompt: 'Из чего сделан ваш дом? Опишите стены или крышу в одном или двух предложениях со словом «из».',
  },
]
