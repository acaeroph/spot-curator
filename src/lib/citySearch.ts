import { WORLD_COUNTRY_CAPITALS, COUNTRY_MAJOR_CITIES } from "@/lib/worldCapitals";
import { WORLD_TOP_CITY_TUPLES } from "@/lib/worldTopCities";
import { WORLD_COUNTRIES } from "@/lib/worldMapPaths";

/**
 * English names & common aliases for countries (supplementing Natural Earth names).
 */
const COUNTRY_ALIASES_EXTRA: Record<string, string[]> = {
  영국: ["uk", "u.k.", "united kingdom", "britain", "great britain", "england", "scotland", "wales"],
  미국: ["us", "usa", "u.s.a.", "united states", "america"],
  대한민국: ["korea", "south korea", "kr", "rok", "한국"],
  일본: ["japan", "jp", "nippon"],
  중국: ["china", "cn", "prc"],
  프랑스: ["france", "fr"],
  이탈리아: ["italy", "it", "italia", "이태리"],
  스페인: ["spain", "es", "espana"],
  독일: ["germany", "de", "deutschland"],
  스위스: ["switzerland", "ch", "swiss"],
  네덜란드: ["netherlands", "holland", "nl"],
  오스트리아: ["austria", "at"],
  벨기에: ["belgium", "be"],
  포르투갈: ["portugal", "pt"],
  그리스: ["greece", "gr"],
  체코: ["czech", "czechia", "czech republic"],
  폴란드: ["poland", "pl"],
  헝가리: ["hungary", "hu"],
  크로아티아: ["croatia", "hr"],
  튀르키예: ["turkey", "turkiye", "터키"],
  아랍에미리트: ["uae", "united arab emirates", "dubai"],
  태국: ["thailand", "th"],
  베트남: ["vietnam", "vn"],
  싱가포르: ["singapore", "sg"],
  대만: ["taiwan", "tw"],
  인도네시아: ["indonesia", "id"],
  말레이시아: ["malaysia", "my"],
  필리핀: ["philippines", "ph"],
  인도: ["india", "in"],
  호주: ["australia", "au", "oz", "오스트레일리아"],
  뉴질랜드: ["new zealand", "nz"],
  캐나다: ["canada", "ca"],
  멕시코: ["mexico", "mx"],
  브라질: ["brazil", "br"],
  아르헨티나: ["argentina", "ar"],
  이집트: ["egypt", "eg"],
  모로코: ["morocco", "ma"],
  남아프리카공화국: ["south africa", "za", "남아공"],
  아일랜드: ["ireland", "ie"],
  스웨덴: ["sweden", "se"],
  노르웨이: ["norway", "no"],
  덴마크: ["denmark", "dk"],
  핀란드: ["finland", "fi"],
  아이슬란드: ["iceland", "is"],
  러시아: ["russia", "ru"],
};

/**
 * English names & common aliases for capitals and major global/UK cities.
 */
const CITY_ENGLISH_ALIASES: Record<string, string[]> = {
  // UK 50 cities
  런던: ["london", "ldn"],
  에든버러: ["edinburgh"],
  맨체스터: ["manchester", "mcr"],
  버밍엄: ["birmingham"],
  리버풀: ["liverpool"],
  브리스톨: ["bristol"],
  글래스고: ["glasgow"],
  카디프: ["cardiff"],
  벨파스트: ["belfast"],
  리즈: ["leeds"],
  셰필드: ["sheffield"],
  뉴캐슬: ["newcastle", "newcastle upon tyne"],
  옥스퍼드: ["oxford"],
  케임브리지: ["cambridge"],
  브라이튼: ["brighton", "brighton and hove"],
  바스: ["bath"],
  요크: ["york"],
  노팅엄: ["nottingham"],
  레스터: ["leicester"],
  사우샘프턴: ["southampton"],
  애버딘: ["aberdeen"],
  인버네스: ["inverness"],
  포츠머스: ["portsmouth"],
  플리머스: ["plymouth"],
  본머스: ["bournemouth"],
  엑서터: ["exeter"],
  레딩: ["reading"],
  캔터베리: ["canterbury"],
  윈체스터: ["winchester"],
  솔즈베리: ["salisbury"],
  윈저: ["windsor"],
  길퍼드: ["guildford"],
  첼트넘: ["cheltenham"],
  글로스터: ["gloucester"],
  노리치: ["norwich"],
  피터버러: ["peterborough"],
  밀턴케인스: ["milton keynes"],
  코번트리: ["coventry"],
  더비: ["derby"],
  링컨: ["lincoln"],
  스트랫퍼드어폰에이번: ["stratford upon avon", "stratford"],
  울버햄프턴: ["wolverhampton"],
  체스터: ["chester"],
  더럼: ["durham"],
  킹스턴어폰헐: ["kingston upon hull", "hull"],
  브래드퍼드: ["bradford"],
  블랙풀: ["blackpool"],
  던디: ["dundee"],
  스완지: ["swansea"],
  데리: ["derry", "londonderry"],
  세인트앤드루스: ["st andrews", "saint andrews"],
  스털링: ["stirling"],
  포트윌리엄: ["fort william"],
  오반: ["oban"],
  "퍼스(스코틀랜드)": ["perth scotland", "perth uk", "perth"],
  도버: ["dover", "white cliffs of dover"],
  라이: ["rye"],
  마게이트: ["margate"],
  휘트비: ["whitby"],
  해러게이트: ["harrogate"],
  워릭: ["warwick"],
  펜잰스: ["penzance", "st michaels mount"],
  웨이머스: ["weymouth", "durdle door", "jurassic coast"],
  세인트올번스: ["st albans", "saint albans"],
  와이트섬: ["isle of wight"],
  스토크온트렌트: ["stoke on trent", "stoke-on-trent"],
  선덜랜드: ["sunderland"],
  칼라일: ["carlisle"],
  슈루즈버리: ["shrewsbury"],
  콘위: ["conwy", "conwy castle"],
  텐비: ["tenby"],
  방고르: ["bangor", "snowdonia"],
  포트러시: ["portrush", "giants causeway", "giant's causeway"],

  // Asia
  서울: ["seoul"],
  부산: ["busan", "pusan"],
  제주: ["jeju"],
  인천: ["incheon"],
  대구: ["daegu"],
  대전: ["daejeon"],
  광주: ["gwangju"],
  울산: ["ulsan"],
  경주: ["gyeongju"],
  강릉: ["gangneung"],
  여수: ["yeosu"],
  전주: ["jeonju"],
  속초: ["sokcho"],
  수원: ["suwon"],
  춘천: ["chuncheon"],
  도쿄: ["tokyo"],
  오사카: ["osaka"],
  교토: ["kyoto"],
  삿포로: ["sapporo"],
  후쿠오카: ["fukuoka"],
  나고야: ["nagoya"],
  요코하마: ["yokohama"],
  고베: ["kobe"],
  나라: ["nara"],
  오키나와: ["okinawa", "naha"],
  히로시마: ["hiroshima"],
  센다이: ["sendai"],
  가나자와: ["kanazawa"],
  다카마쓰: ["takamatsu"],
  가고시마: ["kagoshima"],
  나가사키: ["nagasaki"],
  베이징: ["beijing", "peking"],
  상하이: ["shanghai"],
  광저우: ["guangzhou", "canton"],
  선전: ["shenzhen"],
  청두: ["chengdu"],
  시안: ["xian", "xi'an"],
  항저우: ["hangzhou"],
  쑤저우: ["suzhou"],
  충칭: ["chongqing"],
  난징: ["nanjing"],
  칭다오: ["qingdao"],
  샤먼: ["xiamen"],
  하얼빈: ["harbin"],
  구이린: ["guilin"],
  타이베이: ["taipei"],
  가오슝: ["kaohsiung"],
  타이중: ["taichung"],
  타이난: ["tainan"],
  화롄: ["hualien"],
  방콕: ["bangkok", "bkk"],
  치앙마이: ["chiang mai"],
  푸껫: ["phuket"],
  파타야: ["pattaya"],
  크라비: ["krabi"],
  코사무이: ["koh samui", "samui"],
  아유타야: ["ayutthaya"],
  하노이: ["hanoi"],
  호찌민: ["ho chi minh", "saigon", "hcmc"],
  다낭: ["da nang", "danang"],
  호이안: ["hoi an", "hoian"],
  나트랑: ["nha trang"],
  푸꾸옥: ["phu quoc"],
  달랏: ["da lat", "dalat"],
  싱가포르: ["singapore", "sg"],
  쿠알라룸푸르: ["kuala lumpur", "kl"],
  페낭: ["penang"],
  코타키나발루: ["kota kinabalu"],
  말라카: ["malacca", "melaka"],
  조호르바루: ["johor bahru"],
  자카르타: ["jakarta"],
  발리: ["bali", "denpasar"],
  족자카르타: ["yogyakarta"],
  수라바야: ["surabaya"],
  반둥: ["bandung"],
  마닐라: ["manila"],
  세부: ["cebu"],
  보라카이: ["boracay"],
  보홀: ["bohol"],
  팔라완: ["palawan"],
  뉴델리: ["new delhi", "delhi"],
  뭄바이: ["mumbai", "bombay"],
  벵갈루루: ["bengaluru", "bangalore"],
  자이푸르: ["jaipur"],
  아그라: ["agra"],
  콜카타: ["kolkata", "calcutta"],
  고아: ["goa"],
  아부다비: ["abu dhabi"],
  두바이: ["dubai"],
  샤르자: ["sharjah"],
  앙카라: ["ankara"],
  이스탄불: ["istanbul"],
  카파도키아: ["cappadocia"],
  안탈리아: ["antalya"],
  이즈미르: ["izmir"],
  파묵칼레: ["pamukkale"],
  도하: ["doha"],
  리야드: ["riyadh"],
  암만: ["amman"],
  예루살렘: ["jerusalem"],
  울란바토르: ["ulaanbaatar"],
  카트만두: ["kathmandu"],
  프놈펜: ["phnom penh"],
  비엔티안: ["vientiane"],
  트빌리시: ["tbilisi"],
  바쿠: ["baku"],
  예레반: ["yerevan"],
  타슈켄트: ["tashkent"],
  아스타나: ["astana"],
  말레: ["male"],

  // Europe
  파리: ["paris"],
  리옹: ["lyon"],
  마르세유: ["marseille"],
  니스: ["nice"],
  보르도: ["bordeaux"],
  스트라스부르: ["strasbourg"],
  툴루즈: ["toulouse"],
  릴: ["lille"],
  칸: ["cannes"],
  아비뇽: ["avignon"],
  안시: ["annecy"],
  몽생미셸: ["mont saint michel"],
  로마: ["rome", "roma"],
  밀라노: ["milan", "milano"],
  피렌체: ["florence", "firenze"],
  베네치아: ["venice", "venezia"],
  나폴리: ["naples", "napoli"],
  볼로냐: ["bologna"],
  토리노: ["turin", "torino"],
  베로나: ["verona"],
  제노바: ["genoa", "genova"],
  팔레르모: ["palermo"],
  아말피: ["amalfi"],
  피사: ["pisa"],
  마드리드: ["madrid"],
  바르셀로나: ["barcelona", "bcn"],
  세비야: ["seville", "sevilla"],
  발렌시아: ["valencia"],
  그라나다: ["granada"],
  빌바오: ["bilbao"],
  말라가: ["malaga"],
  산세바스티안: ["san sebastian"],
  톨레도: ["toledo"],
  마요르카: ["mallorca", "palma"],
  베를린: ["berlin"],
  뮌헨: ["munich", "munchen"],
  프랑크푸르트: ["frankfurt"],
  함부르크: ["hamburg"],
  쾰른: ["cologne", "koln"],
  드레스덴: ["dresden"],
  슈투트가르트: ["stuttgart"],
  뒤셀도르프: ["dusseldorf"],
  뉘른베르크: ["nuremberg"],
  하이델베르크: ["heidelberg"],
  베른: ["bern"],
  취리히: ["zurich"],
  제네바: ["geneva"],
  루체른: ["lucerne", "luzern"],
  인터라켄: ["interlaken"],
  체르마트: ["zermatt"],
  바젤: ["basel"],
  로잔: ["lausanne"],
  빈: ["vienna", "wien"],
  잘츠부르크: ["salzburg"],
  인스브루크: ["innsbruck"],
  할슈타트: ["hallstatt"],
  그라츠: ["graz"],
  암스테르담: ["amsterdam"],
  로테르담: ["rotterdam"],
  위트레흐트: ["utrecht"],
  헤이그: ["hague", "the hague"],
  에인트호번: ["eindhoven"],
  브뤼셀: ["brussels", "bruxelles"],
  브뤼헤: ["bruges", "brugge"],
  안트베르펜: ["antwerp"],
  겐트: ["ghent"],
  리스본: ["lisbon", "lisboa"],
  포르투: ["porto"],
  파루: ["faro"],
  코임브라: ["coimbra"],
  신트라: ["sintra"],
  아테네: ["athens"],
  산토리니: ["santorini"],
  미코노스: ["mykonos"],
  테살로니키: ["thessaloniki"],
  크레타: ["crete"],
  로도스: ["rhodes"],
  자그레브: ["zagreb"],
  두브로브니크: ["dubrovnik"],
  스플리트: ["split"],
  자다르: ["zadar"],
  프라하: ["prague", "praha"],
  체스키크룸로프: ["cesky krumlov"],
  브르노: ["brno"],
  카를로비바리: ["karlovy vary"],
  부다페스트: ["budapest"],
  바르샤바: ["warsaw"],
  크라쿠프: ["krakow"],
  그단스크: ["gdansk"],
  브로츠와프: ["wroclaw"],
  스톡홀름: ["stockholm"],
  예테보리: ["gothenburg"],
  말뫼: ["malmo"],
  오슬로: ["oslo"],
  베르겐: ["bergen"],
  트롬쇠: ["tromso"],
  스타방에르: ["stavanger"],
  코펜하겐: ["copenhagen"],
  헬싱키: ["helsinki"],
  레이캬비크: ["reykjavik"],
  더블린: ["dublin"],
  골웨이: ["galway"],
  코크: ["cork"],
  모스크바: ["moscow"],
  상트페테르부르크: ["saint petersburg", "st petersburg"],
  블라디보스토크: ["vladivostok"],
  카잔: ["kazan"],
  탈린: ["tallinn"],
  리가: ["riga"],
  빌뉴스: ["vilnius"],
  류블랴나: ["ljubljana"],
  브라티슬라바: ["bratislava"],
  부쿠레슈티: ["bucharest"],
  소피아: ["sofia"],
  베오그라드: ["belgrade"],
  키이우: ["kyiv", "kiev"],
  발레타: ["valletta"],
  모나코: ["monaco"],
  바티칸: ["vatican"],
  룩셈부르크: ["luxembourg"],

  // Americas
  "워싱턴 D.C.": ["washington", "washington dc", "dc"],
  뉴욕: ["new york", "nyc", "new york city"],
  로스앤젤레스: ["los angeles", "la"],
  샌프란시스코: ["san francisco", "sf"],
  시카고: ["chicago"],
  보스턴: ["boston"],
  시애틀: ["seattle"],
  라스베이거스: ["las vegas", "vegas"],
  마이애미: ["miami"],
  호놀룰루: ["honolulu", "hawaii"],
  샌디에이고: ["san diego"],
  오스틴: ["austin"],
  덴버: ["denver"],
  애틀랜타: ["atlanta"],
  뉴올리언스: ["new orleans"],
  필라델피아: ["philadelphia", "philly"],
  포틀랜드: ["portland"],
  오타와: ["ottawa"],
  토론토: ["toronto"],
  밴쿠버: ["vancouver"],
  몬트리올: ["montreal"],
  퀘벡시티: ["quebec", "quebec city"],
  캘거리: ["calgary"],
  밴프: ["banff"],
  멕시코시티: ["mexico city"],
  칸쿤: ["cancun"],
  과달라하라: ["guadalajara"],
  몬테레이: ["monterrey"],
  오아하카: ["oaxaca"],
  아바나: ["havana"],
  브라질리아: ["brasilia"],
  리우데자네이루: ["rio", "rio de janeiro"],
  상파울루: ["sao paulo"],
  사우바도르: ["salvador"],
  이구아수: ["iguazu", "iguassu"],
  부에노스아이레스: ["buenos aires"],
  멘도사: ["mendoza"],
  바릴로체: ["bariloche"],
  우수아이아: ["ushuaia"],
  리마: ["lima"],
  쿠스코: ["cusco", "cuzco"],
  아레키파: ["arequipa"],
  산티아고: ["santiago"],
  발파라이소: ["valparaiso"],
  푸에르토나탈레스: ["puerto natales"],
  보고타: ["bogota"],
  메데인: ["medellin"],
  카르타헤나: ["cartagena"],
  키토: ["quito"],
  라파스: ["la paz"],
  몬테비데오: ["montevideo"],

  // Africa & Oceania
  카이로: ["cairo"],
  룩소르: ["luxor"],
  알렉산드리아: ["alexandria"],
  후르가다: ["hurghada"],
  라바트: ["rabat"],
  마라케시: ["marrakech", "marrakesh"],
  카사블랑카: ["casablanca"],
  페스: ["fes", "fez"],
  셰프샤우엔: ["chefchaouen"],
  프리토리아: ["pretoria"],
  케이프타운: ["cape town", "capetown"],
  요하네스버그: ["johannesburg"],
  더반: ["durban"],
  나이로비: ["nairobi"],
  몸바사: ["mombasa"],
  잔지바르: ["zanzibar"],
  다르에스살람: ["dar es salaam"],
  튀니스: ["tunis"],
  아디스아바바: ["addis ababa"],
  캔버라: ["canberra"],
  시드니: ["sydney"],
  멜버른: ["melbourne"],
  브리즈번: ["brisbane"],
  퍼스: ["perth"],
  애들레이드: ["adelaide"],
  골드코스트: ["gold coast"],
  웰링턴: ["wellington"],
  오클랜드: ["auckland"],
  퀸스타운: ["queenstown"],
  크라이스트처치: ["christchurch"],
  수바: ["suva"],

  // Popular global tourist gems (121 destinations)
  코츠월드: ["cotswolds", "bourton on the water"],
  윈더미어: ["windermere", "lake district"],
  스카이섬: ["isle of skye", "skye", "portree"],
  세인트아이브스: ["st ives", "saint ives", "cornwall"],
  이스트본: ["eastbourne", "seven sisters"],
  샤모니: ["chamonix", "mont blanc"],
  에트르타: ["etretat"],
  생말로: ["saint malo", "st malo"],
  비아리츠: ["biarritz"],
  베르사유: ["versailles"],
  친퀘테레: ["cinque terre", "monterosso", "vernazza"],
  포지타노: ["positano"],
  카프리: ["capri"],
  소렌토: ["sorrento"],
  시에나: ["siena"],
  꼬모: ["como", "lake como"],
  코르티나담페초: ["cortina d'ampezzo", "cortina", "dolomites"],
  마테라: ["matera"],
  알베로벨로: ["alberobello"],
  론다: ["ronda"],
  네르하: ["nerja"],
  이비자: ["ibiza"],
  세고비아: ["segovia"],
  테네리페: ["tenerife"],
  시체스: ["sitges"],
  로텐부르크: ["rothenburg", "rothenburg ob der tauber"],
  퓌센: ["fussen", "neuschwanstein"],
  밤베르크: ["bamberg"],
  베르히테스가덴: ["berchtesgaden"],
  그린델발트: ["grindelwald"],
  라우터브루넨: ["lauterbrunnen"],
  몽트뢰: ["montreux"],
  생모리츠: ["st moritz", "saint moritz"],
  히트호른: ["giethoorn"],
  나자레: ["nazare"],
  에보라: ["evora"],
  자킨토스: ["zakynthos", "zante"],
  메테오라: ["meteora", "kalambaka"],
  파로스: ["paros"],
  코르푸: ["corfu"],
  플리트비체: ["plitvice"],
  흐바르: ["hvar"],
  로비니: ["rovinj"],
  비크: ["vik"],
  아쿠레이리: ["akureyri"],
  로포텐: ["lofoten", "svolvaer"],
  플롬: ["flam"],
  하코네: ["hakone"],
  가마쿠라: ["kamakura"],
  닛코: ["nikko"],
  유후인: ["yufuin"],
  벳푸: ["beppu"],
  오타루: ["otaru"],
  후라노: ["furano"],
  다카야마: ["takayama"],
  시라카와고: ["shirakawago", "shirakawa-go"],
  나오시마: ["naoshima"],
  가와구치코: ["kawaguchiko", "mt fuji", "fuji"],
  구마모토: ["kumamoto"],
  마쓰야마: ["matsuyama"],
  통영: ["tongyeong"],
  남해: ["namhae"],
  안동: ["andong"],
  거제: ["geoje"],
  목포: ["mokpo"],
  군산: ["gunsan"],
  담양: ["damyang"],
  평창: ["pyeongchang"],
  양양: ["yangyang"],
  가평: ["gapyeong"],
  지우펀: ["jiufen"],
  단수이: ["tamsui", "danshui"],
  컨딩: ["kenting"],
  아리산: ["alishan"],
  르웨탄: ["sun moon lake", "riyuetan"],
  빠이: ["pai"],
  꼬피피: ["phi phi", "koh phi phi"],
  수코타이: ["sukhothai"],
  사파: ["sapa"],
  하롱베이: ["ha long", "halong bay"],
  무이네: ["mui ne"],
  우붓: ["ubud"],
  롬복: ["lombok"],
  라부안바조: ["labuan bajo", "komodo"],
  엘니도: ["el nido"],
  코론: ["coron"],
  시아르가오: ["siargao"],
  세도나: ["sedona", "grand canyon"],
  요세미티: ["yosemite"],
  키웨스트: ["key west"],
  산타바바라: ["santa barbara"],
  사바나: ["savannah"],
  찰스턴: ["charleston"],
  애스펀: ["aspen"],
  팜스프링스: ["palm springs"],
  마우이: ["maui"],
  앵커리지: ["anchorage"],
  휘슬러: ["whistler"],
  재스퍼: ["jasper"],
  나이아가라폭포: ["niagara falls", "niagara"],
  옐로나이프: ["yellowknife"],
  툴룸: ["tulum"],
  플라야델카르멘: ["playa del carmen"],
  산미겔데아옌데: ["san miguel de allende"],
  로스카보스: ["los cabos", "cabo"],
  푸에르토바야르타: ["puerto vallarta"],
  케언즈: ["cairns"],
  바이런베이: ["byron bay"],
  울룰루: ["uluru", "ayers rock"],
  로토루아: ["rotorua"],
  테카포: ["tekapo", "lake tekapo"],
  와나카: ["wanaka"],
  페티예: ["fethiye"],
  보드룸: ["bodrum"],
  카슈: ["kas"],
  메르주가: ["merzouga", "sahara"],
  에사우이라: ["essaouira"],
  마추픽추: ["machu picchu", "aguas calientes"],
  산페드로데아타카마: ["san pedro de atacama", "atacama"],
  이스터섬: ["easter island", "rapa nui"],
  엘칼라파테: ["el calafate", "patagonia"],
};

// Build ISO3 -> English name map from WORLD_COUNTRIES
const ISO_TO_EN: Record<string, string> = {};
for (const wc of WORLD_COUNTRIES) {
  ISO_TO_EN[wc.iso] = wc.name;
}

const COUNTRY_TO_EN_TERMS: Record<string, string[]> = {};
for (const c of WORLD_COUNTRY_CAPITALS) {
  const terms: string[] = [];
  if (ISO_TO_EN[c.iso]) terms.push(ISO_TO_EN[c.iso]);
  if (COUNTRY_ALIASES_EXTRA[c.country]) {
    terms.push(...COUNTRY_ALIASES_EXTRA[c.country]);
  }
  COUNTRY_TO_EN_TERMS[c.country] = terms;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\s\-'.·]/g, "");
}

// Decompose Korean Hangul syllables into Jamo so typos like 맨채스터/맨체스터 or 애든버러/에든버러 are distance 1
const CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNGSEONG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONGSEONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

function toJamo(str: string): string {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = code - 0xac00;
      const cho = Math.floor(idx / 588);
      const jung = Math.floor((idx % 588) / 28);
      const jong = idx % 28;
      out += CHOSEONG[cho] + JUNGSEONG[jung] + JONGSEONG[jong];
    } else {
      out += str[i];
    }
  }
  return out;
}

/** Damerau-Levenshtein distance with early cutoff for fast fuzzy matching. */
function damerauLevenshtein(a: string, b: string, maxDist: number): number {
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const prev2 = new Array<number>(lb + 1);
  const prev1 = new Array<number>(lb + 1);
  const curr = new Array<number>(lb + 1);

  for (let j = 0; j <= lb; j++) prev1[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = i;
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(
        prev1[j] + 1,
        curr[j - 1] + 1,
        prev1[j - 1] + cost
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prev2[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lb; j++) {
      prev2[j] = prev1[j];
      prev1[j] = curr[j];
    }
  }
  return prev1[lb];
}

/**
 * Returns a match score (higher is better, 0 = no match) between query and target term.
 * Handles exact, prefix, substring, English/Korean aliases, and typo-tolerant fuzzy matches.
 */
function scoreTerm(rawQuery: string, term: string): number {
  const q = normalize(rawQuery);
  const t = normalize(term);
  if (!q || !t) return 0;

  if (t === q) return 100;
  if (t.startsWith(q)) return 88 - Math.min(12, t.length - q.length);
  if (q.length >= 2 && t.includes(q)) return 72;

  // Jamo / English fuzzy matching
  const qJ = toJamo(q);
  const tJ = toJamo(t);
  if (qJ.length >= 2 && tJ.startsWith(qJ)) return 82;

  // Skip fuzzy for 1-char queries
  if (q.length < 2) return 0;

  const isKorean = /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(q);
  const a = isKorean ? qJ : q;
  const b = isKorean ? tJ : t;
  const maxDist = a.length <= 3 ? 1 : a.length <= 6 ? 2 : 3;

  // Compare full string and prefix slice (so "pariss" or "londn" or "manchstr" matches)
  const fullDist = damerauLevenshtein(a, b, maxDist);
  let bestDist = fullDist;
  if (b.length > a.length && a.length >= 3) {
    const prefixDist = damerauLevenshtein(a, b.slice(0, a.length + 1), maxDist);
    if (prefixDist < bestDist) bestDist = prefixDist;
  }

  if (bestDist <= maxDist) {
    const ratio = 1 - bestDist / Math.max(a.length, b.length, 1);
    return Math.round(45 + ratio * 25 - bestDist * 4);
  }
  return 0;
}

// Index English names for all 2,272 top-20% population cities automatically
const TOP_CITY_ENGLISH_MAP: Record<string, string> = {};
for (const [, displayName, englishName] of WORLD_TOP_CITY_TUPLES) {
  if (englishName && englishName !== displayName) {
    TOP_CITY_ENGLISH_MAP[displayName] = englishName;
  }
}

export function getCitySearchTerms(city: string): string[] {
  const aliases = CITY_ENGLISH_ALIASES[city];
  const topEn = TOP_CITY_ENGLISH_MAP[city];
  if (aliases && topEn) return [city, ...aliases, topEn];
  if (aliases) return [city, ...aliases];
  if (topEn) return [city, topEn];
  return [city];
}

export function getCountrySearchTerms(country: string): string[] {
  const aliases = COUNTRY_TO_EN_TERMS[country] ?? [];
  return [country, ...aliases];
}

export function getCityEnglishName(city: string): string | null {
  const aliases = CITY_ENGLISH_ALIASES[city];
  if (aliases && aliases.length > 0) {
    return aliases[0].replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return TOP_CITY_ENGLISH_MAP[city] ?? null;
}

export function scoreCountryMatch(query: string, country: string): number {
  let best = 0;
  for (const term of getCountrySearchTerms(country)) {
    const sc = scoreTerm(query, term);
    if (sc > best) best = sc;
  }
  return best;
}

export function scoreCityMatch(query: string, city: string, country?: string): number {
  let best = 0;
  for (const term of getCitySearchTerms(city)) {
    const sc = scoreTerm(query, term);
    if (sc > best) best = sc;
  }
  if (country) {
    // Slightly lower weight for matching only the country name so exact city matches always rank first
    const countryScore = Math.round(scoreCountryMatch(query, country) * 0.78);
    if (countryScore > best) best = countryScore;
  }
  return best;
}

export interface CitySearchResult {
  city: string;
  country: string;
  englishName: string | null;
  score: number;
}

export function searchCitiesFuzzy(
  query: string,
  candidates: { city: string; country: string }[],
  limit = 12
): CitySearchResult[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const scored: CitySearchResult[] = [];
  for (const c of candidates) {
    const sc = scoreCityMatch(trimmed, c.city, c.country);
    if (sc >= 42) {
      scored.push({
        city: c.city,
        country: c.country,
        englishName: getCityEnglishName(c.city),
        score: sc,
      });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

// Keep unused import check clean
export const ALL_KNOWN_CITIES_COUNT =
  WORLD_COUNTRY_CAPITALS.length + COUNTRY_MAJOR_CITIES.length;
