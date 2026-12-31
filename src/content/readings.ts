import type { Lesson } from '../model'

type Reading = Pick<Lesson, 'title' | 'translation' | 'connector_source' | 'source_title' | 'source_url' | 'source_topic' | 'paragraphs'>

function unesco(source_title: string, path: string) {
  return { connector_source: 'UNESCO', source_title, source_url: 'https://whc.unesco.org/en/' + path }
}

function museum(source_title: string, path: string) {
  return { connector_source: 'Acropolis Museum', source_title, source_url: 'https://www.theacropolismuseum.gr/en/' + path }
}

// English phonetic approximations. Capitals indicate stressed syllables.
function p(text: string, translation: string, phonetic: string) {
  return { text, translation, phonetic }
}

export const readings: Reading[] = [
  {
    title: 'Город у моря',
    translation: 'A Town by the Sea',
    ...unesco('Ancient City of Nessebar', 'list/217/'),
    paragraphs: [
      p('На берегу моря стоит древний город. Это Несебр в Болгарии.',
        'An ancient town stands on the coast. This is Nessebar in Bulgaria.',
        'Na bee-ree-GOO MOH-rya sta-EET DREV-nee GOH-rut. EH-ta ne-SEH-br v bal-GAH-ree-ee.'),
      p('В старом городе есть церкви и дома из дерева.',
        'There are churches and wooden houses in the old town.',
        'F STAH-ram GOH-ra-dye yest TSERK-vee ee da-MAH iz DYE-ree-va.'),
    ],
  },
  {
    title: 'Улицы Помпей',
    translation: 'The Streets of Pompeii',
    ...unesco('Archaeological Areas of Pompei, Herculaneum and Torre Annunziata', 'list/829/'),
    paragraphs: [
      p('Вот улица в Помпеях. Справа и слева стоят дома.',
        'Here is a street in Pompeii. Houses stand on the right and on the left.',
        'Vot OO-lee-tsa f pam-PYE-yakh. SPRAH-va ee SLYE-va sta-YAHT da-MAH.'),
      p('На стенах ещё видны рисунки. Когда-то здесь жили люди, а теперь сюда приходят туристы.',
        'You can still see paintings on the walls. People once lived here, and now tourists come to visit.',
        'Na STYE-nakh yee-SHCHO vid-NY ree-SOON-kee. Kag-DAH-ta zdyes ZHY-lee LYOO-dee, a tee-PYER syoo-DAH pree-KHOH-dyat too-REE-sty.'),
    ],
  },
  {
    title: 'Под землёй',
    translation: 'Underground',
    ...unesco('Göreme National Park and the Rock Sites of Cappadocia', 'list/357/'),
    paragraphs: [
      p('В Турции есть целые города под землёй. Здесь люди жили и хранили еду.',
        'There are entire cities underground in Turkey. People lived here and stored food.',
        'F TOOR-tsee-ee yest TSEH-ly-ye ga-ra-DAH pad zim-LYOY. Zdyes LYOO-dee ZHY-lee ee khra-NEE-lee yee-DOO.'),
      p('Из одной комнаты можно было пройти в другую.',
        'It was possible to walk from one room into another.',
        'Iz ad-NOY KOHM-na-ty MOZH-na BY-la pray-TEE v droo-GOO-yu.'),
    ],
  },
  {
    title: 'Город на воде',
    translation: 'A City on the Water',
    source_topic: 'Geography',
    ...unesco('Venice and its Lagoon', 'documents/6436'),
    paragraphs: [
      p('В Венеции вместо улиц часто видишь каналы. Через каналы идут мосты.',
        'In Venice you often see canals in place of streets. Bridges cross the canals.',
        'V ve-NYE-tsee-ee VMYES-ta OO-leets CHAH-sta VEE-deesh ka-NAH-ly. CHEH-reez ka-NAH-ly ee-DOOT mas-TY.'),
      p('Чтобы увидеть город с воды, можно сесть в лодку.',
        'To see the city from the water, you can get into a boat.',
        'SHTOH-by oo-VEE-dyet GOH-rut s va-DY, MOZH-na syest v LOHT-koo.'),
    ],
  },
  {
    title: 'Круг из камней',
    translation: 'A Circle of Stones',
    connector_source: 'English Heritage',
    source_title: 'Building Stonehenge',
    source_url: 'https://www.english-heritage.org.uk/visit/places/stonehenge/history-and-stories/building-stonehenge/',
    paragraphs: [
      p('На юге Англии есть круг из больших камней. Это Стоунхендж.',
        'In the south of England there is a circle of large stones. This is Stonehenge.',
        'Na YOO-gye AHN-glee-ee yest krook iz bal-SHYKH kam-NYEY. EH-ta STOHN-henj.'),
      p('Как люди привезли сюда такие тяжёлые камни? У учёных есть разные ответы.',
        'How did people bring such heavy stones here? Researchers have different answers.',
        'Kak LYOO-dee pree-vee-ZLEE syoo-DAH ta-KEE-ye tee-ZHOH-ly-ye KAHM-nee? Oo oo-CHYO-nykh yest RAHZ-ny-ye at-VYE-ty.'),
    ],
  },
  {
    title: 'Город в скалах',
    translation: 'A City in the Cliffs',
    ...unesco('Petra', 'list/326/'),
    paragraphs: [
      p('Между горами в Иордании стоит древний город Петра.',
        'Between the mountains of Jordan stands the ancient city of Petra.',
        'MYEZH-doo ga-RAH-mee v ee-ar-DAH-nee-ee sta-EET DREV-nee GOH-rut PYE-tra.'),
      p('Здесь люди строили дома из камня. А некоторые здания они вырезали прямо в скале!',
        'People built stone houses here. They even carved some buildings straight into the rock!',
        'Zdyes LYOO-dee STROH-ee-lee da-MAH iz KAHM-nya. A NYE-ka-ta-ry-ye ZDAH-nee-ya a-NEE VY-ree-za-lee PRYAH-ma f ska-LYE!'),
    ],
  },
  {
    title: 'Спасти храмы',
    translation: 'Saving the Temples',
    ...unesco('The World Saves Abu Simbel', 'documents/189566'),
    paragraphs: [
      p('На берегу Нила стояли два древних храма. Когда на реке начали строить плотину, вода могла затопить храмы.',
        'Two ancient temples stood on the bank of the Nile. When work began on a dam, the water threatened to flood the temples.',
        'Na bee-ree-GOO NEE-la sta-YAH-lee dva DREV-neekh KHRAH-ma. Kag-DAH na ree-KYE NAH-cha-lee STROH-eet pla-TEE-noo, va-DAH mag-LAH za-ta-PEET KHRAH-my.'),
      p('Чтобы спасти храмы, люди перенесли их выше.',
        'To save the temples, people moved them to higher ground.',
        'SHTOH-by spa-STEE KHRAH-my, LYOO-dee pye-ree-nyes-LEE eekh VY-sheh.'),
    ],
  },
  {
    title: 'Каменный сад',
    translation: 'The Rock Garden',
    source_topic: 'Everyday Culture',
    connector_source: 'Kyoto Travel',
    source_title: 'Ryoan-ji Temple',
    source_url: 'https://kyoto.travel/en/destinations/ryoanji-temple/',
    paragraphs: [
      p('В Киото есть сад без цветов. На белом гравии лежат пятнадцать камней.',
        'In Kyoto there is a garden without flowers. Fifteen rocks lie on white gravel.',
        'F kee-OH-ta yest saht byes tsve-TOHF. Na BYE-lam GRAH-vee-ee lee-ZHAHT peet-NAH-tsut kam-NYEY.'),
      p('Из одного места нельзя увидеть сразу все камни.',
        'You cannot see all the rocks at once from a single spot.',
        'Iz ad-na-VOH MYES-ta neel-ZYAH oo-VEE-dyet SRAH-zoo fsye KAHM-nee.'),
    ],
  },
  {
    title: 'Высоко в горах',
    translation: 'High in the Mountains',
    source_topic: 'Geography',
    ...unesco('Historic Sanctuary of Machu Picchu', 'list/274/'),
    paragraphs: [
      p('Высоко в горах Перу стоит древний город Мачу-Пикчу. Здесь люди строили дома из камня.',
        'High in the mountains of Peru stands the ancient city of Machu Picchu. People built houses of stone here.',
        'Vy-sa-KOH v ga-RAKH pee-ROO sta-EET DREV-nee GOH-rut MAH-choo PEEK-choo. Zdyes LYOO-dee STROH-ee-lee da-MAH iz KAHM-nya.'),
      p('Внизу между горами течёт река. Сверху она кажется совсем маленькой.',
        'Down below, a river flows between the mountains. From above it looks tiny.',
        'Vnee-ZOO MYEZH-doo ga-RAH-mee tee-CHYOT ree-KAH. SVYER-khoo a-NAH KAH-zhet-sa sav-SYEM MAH-leen-kay.'),
    ],
  },
  {
    title: 'Голоса со сцены',
    translation: 'Voices from the Stage',
    source_topic: 'Everyday Culture',
    ...unesco('Ancient Greek Theatres', 'tentativelists/5869/'),
    paragraphs: [
      p('На холме в Эпидавре есть древний театр. Люди сидели на каменных скамьях.',
        'There is an ancient theatre on a hill in Epidaurus. People sat on stone benches.',
        'Na khal-MYE v eh-pee-DAHV-rye yest DREV-nee tee-AHTR. LYOO-dee see-DYE-lee na KAH-men-nykh ska-MYAKH.'),
      p('Даже с верхних рядов можно было хорошо слышать голоса актёров.',
        'Even from the upper rows you could hear the actors’ voices clearly.',
        'DAH-zhe s VYERKH-neekh ree-DOHF MOZH-na BY-la kha-ra-SHOH SLY-shat ga-la-SAH ak-TYO-raf.'),
    ],
  },
  {
    title: 'Кто держит крышу?',
    translation: 'Who Holds Up the Roof?',
    ...museum('The Erechtheion', 'other-monuments-periklean-building-programme/erechtheion'),
    paragraphs: [
      p('В Афинах есть храм с необычным входом. Вместо колонн крышу здесь держали шесть каменных девушек.',
        'There is a temple in Athens with an unusual entrance. Six stone maidens held up the roof here in place of columns.',
        'V a-FEE-nakh yest khram s nee-a-BYCH-nym FKHOH-dam. VMYES-ta ka-LOHN KRY-shoo zdyes deer-ZHAH-lee shest KAH-men-nykh DYE-voo-shek.'),
      p('Теперь пять статуй стоят в музее Акрополя, а шестая осталась в Лондоне.',
        'Five of the statues now stand in the Acropolis Museum, while the sixth remains in London.',
        'Tee-PYER pyat STAH-tooy sta-YAHT v moo-ZYE-ye a-KROH-pa-lya, a shes-TAH-ya a-STAH-las v LOHN-da-nye.'),
    ],
  },
  {
    title: 'Дары богов',
    translation: 'Gifts of the Gods',
    ...museum('Parthenon. West pediment. Athena', 'parthenon-west-pediment-athena'),
    paragraphs: [
      p('По легенде, два бога хотели стать защитниками Афин.',
        'According to legend, two gods wanted to become protectors of Athens.',
        'Pa lee-GYEN-dye, dva BOH-ga kha-TYE-lee stat za-SHHEET-nee-ka-mee a-FEEN.'),
      p('Посейдон дал людям солёную воду, а Афина подарила им оливковое дерево. Жители города выбрали подарок Афины.',
        'Poseidon gave the people salt water, while Athena gave them an olive tree. The people of the city chose Athena’s gift.',
        'Pa-say-DOHN dahl LYOO-dyam sa-LYO-noo-yu VOH-doo, a a-FEE-na pa-da-REE-la eem a-LEEF-ka-va-ye DYE-ree-va. ZHY-tee-lee GOH-ra-da VY-bra-lee pa-DAH-rak a-FEE-ny.'),
    ],
  },
  {
    title: 'Забытый цвет',
    translation: 'The Forgotten Colour',
    ...museum('Relief of the “Pensive Athena”', 'node/22357'),
    paragraphs: [
      p('В музее Акрополя можно увидеть богиню Афину. Мастер вырезал её из мрамора.',
        'In the Acropolis Museum you can see the goddess Athena. A craftsman carved her out of marble.',
        'V moo-ZYE-ye a-KROH-pa-lya MOZH-na oo-VEE-dyet ba-GEE-nyu a-FEE-noo. MAH-ster VY-ree-zal yee-YOH iz MRAH-ma-ra.'),
      p('Сегодня мы видим только белый мрамор. Но учёные узнали, что в древности фон был синим.',
        'Today we see only white marble. But researchers discovered that in ancient times the background was blue.',
        'See-VOHD-nya my VEE-deem TOHL-ka BYE-ly MRAH-mar. No oo-CHYO-ny-ye ooz-NAH-lee, shto v DREV-na-stee fon byl SEE-neem.'),
    ],
  },
  {
    title: 'Афинский Акрополь',
    translation: 'The Acropolis of Athens',
    ...museum('The Parthenon Gallery', 'exhibit-halls/parthenon-gallery'),
    paragraphs: [
      p('В центре Афин на высоком холме стоит древний Акрополь. С улиц города хорошо видны белые колонны Парфенона. А что можно было увидеть внутри храма?',
        'In the centre of Athens, the ancient Acropolis stands on a high hill. The white columns of the Parthenon are easy to see from the city streets. But what could you see inside the temple?',
        'F TSEN-trye a-FEEN na vy-SOH-kam khal-MYE sta-EET DREV-nee a-KROH-pal. S OO-leets GOH-ra-da kha-ra-SHOH veed-NY BYE-ly-ye ka-LOHN-ny par-fee-NOH-na. A shto MOZH-na BY-la oo-VEE-dyet vnoo-TREE KHRAH-ma?'),
      p('Больше двух тысяч лет назад жители Афин построили этот храм в честь богини Афины. Для работы они выбрали белый мрамор. Даже крыша была из мрамора.',
        'More than two thousand years ago, the people of Athens built this temple in honour of the goddess Athena. They chose white marble for the work. Even the roof was made of marble.',
        'BOHL-she dvookh TY-syach lyet na-ZAHT ZHY-tee-lee a-FEEN pa-STROH-ee-lee EH-tat khram f chest ba-GEE-nee a-FEE-ny. Dlya ra-BOH-ty a-NEE VY-bra-lee BYE-ly MRAH-mar. DAH-zhe KRY-sha by-LAH iz MRAH-ma-ra.'),
      p('Внутри стояла огромная статуя богини. Мастер Фидий сделал её из золота и слоновой кости. А за стеной была ещё одна комната. Там жители города хранили свои сокровища.',
        'A huge statue of the goddess stood inside. The sculptor Pheidias made it from gold and ivory. Behind the wall was another room. The people of the city kept their treasures there.',
        'Vnoo-TREE sta-YAH-la a-GROHM-na-ya STAH-too-ya ba-GEE-nee. MAH-ster FEE-dee ZDYE-lal yee-YOH iz ZOH-la-ta ee sla-NOH-vay KOH-stee. A za stee-NOY by-LAH yee-SHCHO ad-NAH KOHM-na-ta. Tam ZHY-tee-lee GOH-ra-da khra-NEE-lee sva-EE sa-KROH-vee-shcha.'),
    ],
  },
]
