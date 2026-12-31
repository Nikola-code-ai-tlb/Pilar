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

const aliases = new Map([
  ['parthenon', 'temple'],
  ['sculpture', 'statue'],
  ['pillar', 'column'],
  ['pocket watch', 'watch'],
  ['globe', 'earth'],
  ['beach', 'shore'],
  ['riverbank', 'shore'],
  ['amphitheater', 'amphitheatre'],
  ['soccer ball', 'football'],
  ['bike', 'bicycle'],
  ['tennis racket', 'racket'],
  ['tennis racquet', 'racket'],
  ['racquet', 'racket'],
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
    .replace(/^(?:of|by|at|from|on|in|to|with|near|under|inside|through|between) /, '')
    .replace(/^(?:the|a|an) /, '')
  for (const form of [name, name.replace(/s$/, ''), name.replace(/ies$/, 'y'), name.replace(/es$/, '')]) {
    if (nouns.includes(form)) return form
    if (aliases.has(form)) return aliases.get(form)
  }
}

// For a non-English glossary, check the proposed picture against a known
// equivalent. Do not infer a picture from an isolated foreign word alone
// because the same spelling can mean different things across languages.
const equivalents: Record<string, string> = {
  temple: 'храм templo tempel temple tempio ναός معبد 寺 寺院 寺庙 मंदिर 사원 świątynia tapınak',
  column:
    'колонна columna säule colonne colonna стуб stub κίονας στήλη عمود 柱 coluna 柱子 स्तंभ 기둥 колона zuil kolumna sütun',
  statue:
    'статуя estatua statue statua кип kip άγαλμα تمثال 像 彫像 estátua 雕像 मूर्ति 동상 standbeeld posąg heykel',
  roof: 'крыша techo tejado dach toit tetto кров krov στέγη سقف 屋根 telhado 屋顶 छत 지붕 дах dak çatı',
  wall: 'стена pared muro wand mauer mur parete зид zid τοίχος جدار حائط 壁 parede 墙 दीवार 벽 стіна muur ściana duvar',
  treasure:
    'сокровище tesoro schatz trésor благо blago θησαυρός كنز 宝 tesouro 宝藏 खजाना खज़ाना 보물 скарб schat skarb hazine',
  gold: 'золото oro gold or злато zlato χρυσός ذهب 金 ouro 黄金 सोना 금 goud złoto altın',
  mountain: 'гора montaña berg montagne montagna планина planina βουνό جبل 山 montanha पहाड़ पर्वत 산 góra dağ',
  house: 'дом casa haus maison кућа kuća σπίτι منزل بيت 家 房子 घर 집 будинок huis dom ev',
  bridge: 'мост puente brücke pont ponte most γέφυρα جسر 橋 桥 पुल 다리 міст brug köprü',
  tree: 'дерево árbol baum arbre albero дрво drvo δέντρο شجرة 木 árvore 树 पेड़ 나무 boom drzewo ağaç',
  boat: 'лодка barco bote boot bateau barca чамац čamac βάρκα قارب 船 小船 नाव 배 човен łódź tekne',
  book: 'книга libro buch livre књига knjiga βιβλίο كتاب 本 livro 书 किताब पुस्तक 책 boek książka kitap',
  watch:
    'часы reloj armbanduhr montre orologio сат sat ρολόι ساعة 腕時計 relógio 手表 घड़ी 시계 годинник horloge zegarek saat',
  rabbit:
    'кролик conejo kaninchen lapin coniglio зец zec κουνέλι أرنب うさぎ ウサギ 兎 coelho 兔子 खरगोश 토끼 konijn królik tavşan',
  horse:
    'лошадь конь caballo pferd cheval cavallo коњ konj άλογο حصان 馬 cavalo 马 घोड़ा 말 кінь paard koń at',
  bird: 'птица pájaro ave vogel oiseau uccello ptica πουλί طائر 鳥 pássaro 鸟 पक्षी 새 птах ptak kuş',
  cat: 'кот кошка gato gata katze chat gatto мачка mačka γάτα قطة 猫 बिल्ली 고양이 кіт кішка kat kot kedi',
  earth: 'земля tierra erde terre terra земља zemlja γη أرض 地球 पृथ्वी 지구 aarde ziemia dünya',
  crystal:
    'кристалл cristal kristall cristallo кристал kristal κρύσταλλος بلورة 結晶 水晶 晶体 क्रिस्टल 결정 kryształ',
  wave: 'волна ola welle vague onda талас talas κύμα موجة 波 海浪 लहर 파도 хвиля golf fala dalga',
  water: 'вода agua wasser eau acqua voda νερό ماء 水 água पानी 물 water woda su',
  shore:
    'берег orilla ufer rive rivage riva обала obala ακτή شاطئ 岸 praia 海岸 किनारा 해안 oever brzeg kıyı',
  amphitheatre:
    'амфитеатр anfiteatro amphitheater amphithéâtre амфитеатар amfiteatar αμφιθέατρο مدرج 円形劇場 圆形剧场 амфітеатр amfiteatr amfitiyatro',
  football:
    'футбол balón fútbol fußball football calcio pallone фудбал fudbal ποδόσφαιρο サッカー futebol 足球 फ़ुटबॉल फुटबॉल 축구 voetbal futbol',
  basketball:
    'баскетбол baloncesto basketball basket-ball pallacanestro кошарка košarka μπάσκετ バスケットボール basquete basquetebol 篮球 बास्केटबॉल 농구 basketbal koszykówka basketbol',
  racket:
    'ракетка raqueta tennisschläger raquette racchetta рекет reket ρακέτα مضرب ラケット raquete 球拍 रैकेट 라켓 racket rakieta raket',
  bicycle:
    'велосипед bicicleta fahrrad vélo bicyclette bicicletta бицикл bicikl ποδήλατο دراجة 自転車 自行车 साइकिल 자전거 fiets rower bisiklet',
  car: 'автомобиль машина coche auto carro wagen voiture automobile аутомобил automobil αυτοκίνητο سيارة 車 自動車 汽车 कार 자동차 차 автівка samochód araba',
  airplane:
    'самолёт самолет avión flugzeug avion aereo авион αεροπλάνο طائرة 飛行機 avião 飞机 विमान हवाईजहाज 비행기 літак vliegtuig samolot uçak',
  apple:
    'яблоко manzana apfel pomme mela јабука jabuka μήλο تفاحة りんご リンゴ 林檎 maçã 苹果 सेब 사과 яблуко appel jabłko elma',
  bread: 'хлеб pan brot pain pane hleb ψωμί خبز パン pão 面包 ब्रेड 빵 хліб brood chleb ekmek',
  coffee: 'кофе café kaffee caffè кафа kafa καφές قهوة コーヒー 咖啡 कॉफी कॉफ़ी 커피 кава koffie kawa kahve',
  flower: 'цветок flor blume fleur fiore цвет cvet λουλούδι زهرة 花 फूल 꽃 квітка bloem kwiat çiçek',
  butterfly:
    'бабочка mariposa schmetterling papillon farfalla лептир leptir πεταλούδα فراشة 蝶 borboleta 蝴蝶 तितली 나비 метелик vlinder motyl kelebek',
  dog: 'собака perro hund chien cane пас pas σκύλος كلب 犬 cachorro cão 狗 कुत्ता 개 пес hond pies köpek',
  hill: 'холм colina cerro hügel colline collina брдо brdo λόφος تل 丘 山丘 पहाड़ी 언덕 пагорб heuvel wzgórze tepe',
  city: 'город ciudad stadt ville città град grad πόλη مدينة 都市 街 cidade 城市 शहर 도시 місто stad miasto şehir kent',
  marble:
    'мрамор mármol marmor marbre marmo мермер mermer μάρμαρο رخام 大理石 mármore संगमरमर 대리석 мармур marmer marmur',
  rock: 'скала камень roca piedra fels stein roche pierre roccia pietra стена stena βράχος صخرة 岩 pedra rocha 岩石 चट्टान 바위 скеля rots skała kaya',
  mask: 'маска máscara maske masque maschera maska μάσκα قناع 仮面 面具 मुखौटा 가면 masker',
  gift: 'подарок regalo geschenk cadeau dono поклон poklon δώρο هدية 贈り物 presente 礼物 उपहार 선물 подарунок prezent hediye',
  museum: 'музей museo museum musée музеј muzej μουσείο متحف 博物館 museu 博物馆 संग्रहालय 박물관 muzeum müze',
  church:
    'церковь iglesia kirche église chiesa црква crkva εκκλησία كنيسة 教会 igreja 教堂 चर्च 교회 церква kerk kościół kilise',
  street: 'улица calle straße rue strada ulica δρόμος οδός شارع 通り rua 街道 सड़क 거리 вулиця straat sokak',
  room: 'комната habitación cuarto zimmer chambre pièce stanza camera соба soba δωμάτιο غرفة 部屋 quarto sala 房间 कमरा 방 кімната kamer pokój oda',
  door: 'дверь puerta tür porte porta врата vrata πόρτα باب ドア 扉 门 दरवाज़ा दरवाजा 문 двері deur drzwi kapı',
  window:
    'окно ventana fenster fenêtre finestra прозор prozor παράθυρο نافذة 窓 janela 窗户 खिड़की 창문 вікно raam okno pencere',
  castle:
    'замок castillo burg schloss château castello дворац dvorac κάστρο قلعة 城 castelo 城堡 किला 성 kasteel zamek kale',
  pyramid:
    'пирамида pirámide pyramide piramide piramida πυραμίδα هرم ピラミッド pirâmide 金字塔 पिरामिड 피라미드 піраміда piramit',
  cliff:
    'утёс утес acantilado klippe falaise scogliera литица litica γκρεμός جرف 崖 falésia 悬崖 절벽 скеля klif uçurum',
  river: 'река río fluss rivière fleuve fiume reka ποτάμι نهر 川 rio 河 नदी 강 річка rivier rzeka nehir',
  lake: 'озеро lago see lac језеро jezero λίμνη بحيرة 湖 湖泊 झील 호수 meer jezioro göl',
  forest:
    'лес bosque wald forêt foresta bosco шума šuma δάσος غابة 森 森林 floresta जंगल वन 숲 ліс bos las orman',
  pencil:
    'карандаш lápiz bleistift crayon matita оловка olovka μολύβι 鉛筆 lápis 铅笔 पेंसिल 연필 олівець potlood ołówek kalem',
  envelope:
    'конверт sobre umschlag enveloppe busta коверат koverat φάκελος ظرف 封筒 信封 लिफाफा 봉투 envelop koperta zarf',
  key: 'ключ llave schlüssel clé clef chiave кључ ključ κλειδί مفتاح 鍵 chave 钥匙 चाबी 열쇠 sleutel klucz anahtar',
  phone:
    'телефон teléfono telefon téléphone telefono τηλέφωνο هاتف 電話 telefone 电话 फ़ोन फोन 휴대폰 telefoon',
  camera:
    'камера фотоаппарат cámara kamera caméra фотоапарат fotoaparat κάμερα كاميرا カメラ câmera 相机 कैमरा 카메라 camera aparat',
  map: 'карта mapa karte carte mappa karta χάρτης خريطة 地図 地图 नक्शा 지도 мапа kaart harita',
  train:
    'поезд tren zug train treno воз voz τρένο قطار 電車 列車 trem comboio 火车 रेल ट्रेन 기차 потяг поїзд trein pociąg',
  bus: 'автобус autobús bus autobus аутобус λεωφορείο حافلة バス ônibus autocarro 公交车 बस 버스 otobüs',
  chair:
    'стул silla stuhl chaise sedia столица stolica καρέκλα كرسي 椅子 cadeira कुर्सी 의자 стілець stoel krzesło sandalye',
  table: 'стол mesa tisch table tavolo сто sto τραπέζι طاولة テーブル 桌子 मेज़ मेज 탁자 стіл tafel stół masa',
  bed: 'кровать cama bett lit letto кревет krevet κρεβάτι سرير ベッド 床 बिस्तर 침대 ліжко bed łóżko yatak',
  lamp: 'лампа lámpara lampe lampada lampa λάμπα مصباح ランプ lâmpada 灯 दीपक 램프 lamp',
  hand: 'рука mano hand main ruka χέρι يد 手 mão हाथ 손 dłoń ręka el',
  eye: 'глаз ojo auge œil occhio око oko μάτι عين 目 olho 眼睛 आँख 눈 oog göz',
  fish: 'рыба pez pescado fisch poisson pesce риба riba ψάρι سمكة 魚 peixe 鱼 मछली 물고기 생선 vis ryba balık',
  cup: 'чашка taza tasse tazza шоља šolja φλιτζάνι كوب فنجان カップ xícara chávena 杯子 कप 컵 kopje filiżanka fincan',
  cake: 'торт pastel tarta kuchen gâteau torta торта τούρτα كعكة ケーキ bolo 蛋糕 केक 케이크 тістечко taart ciasto pasta',
  cheese: 'сыр queso käse fromage formaggio сир sir τυρί جبن チーズ queijo 奶酪 चीज़ 치즈 kaas ser peynir',
}

function matchesTranslation(tag: string, context: string) {
  const translation = context
    .toLowerCase()
    .replace(
      /^(?:(?:el|los|las|la|le|les|un|une|una|il|lo|gli|der|die|das|ein|eine|um|uma|os|as|het|de) |l[’']|ال)/u,
      '',
    )
  const matches = equivalents[tag].split(' ')
  return (
    matches.includes(translation) || (translation.endsWith('s') && matches.includes(translation.slice(0, -1)))
  )
}

type Gloss = Pick<Word, 'morphology_note'> & Partial<Pick<Word, 'contextual_translation' | 'illustration'>>

// A tag is a suggestion. Require the whole meaning in this sentence to support
// it, including on older saved lessons. A dictionary headword can have a
// different sense (e.g. "tree, wood" when the sentence specifically says wood).
function picture(gloss: Gloss) {
  const context = gloss.contextual_translation?.trim()
  if (
    !context ||
    /\b(?:verb|pronoun|adjective|adverb|conjunction|preposition|proper noun)\b/i.test(gloss.morphology_note)
  )
    return
  const tag = gloss.illustration
  const english = resolve(context)
  if (tag && nouns.includes(tag) && (tag === english || matchesTranslation(tag, context))) return tag
  if (/\bnoun\b/i.test(gloss.morphology_note)) return english
}

export function nounPicture(word: Word, language: string) {
  const id = picture(word)
  if (!id || language !== 'en' || !word.lemma) return id
  const source = resolve(word.lemma)
  if (!source || source === id) return id
}

export function illustratedGloss<T extends Gloss>(gloss: T): T & { illustration?: string } {
  const match = gloss.morphology_note.match(/\s*\[art:([^\]]*)\]\s*$/i)
  if (!match?.index) return gloss
  const clean = { ...gloss, morphology_note: gloss.morphology_note.slice(0, match.index) }
  const tag = match[1].trim().toLowerCase()
  if (nouns.includes(tag) && picture({ ...clean, illustration: tag }) === tag) clean.illustration = tag
  return clean
}
