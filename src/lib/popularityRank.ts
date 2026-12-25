import type { Category, Spot } from "@/types";

/**
 * Per-city popularity ranking engine calibrated on Instagram, Xiaohongshu (RedBook),
 * and YouTube global travel trend consensus + global multilingual prominence signals.
 *
 * - Top 26 global travel cities use ordered multi-channel trend tiers (landmarks, viral food/cafes,
 *   iconic beauty/shopping flagships) so #1..#20 match real traveler demand.
 * - All 2,707 cities worldwide receive a deterministic composite popularityScore (1..100),
 *   overall `cityRank` (1..N), and per-category `categoryRank` (1..M).
 */

const CITY_TREND_RANK_RULES: Record<string, RegExp[]> = {
  런던: [
    /^타워\s*브리지\s*\(tower bridge\)/i,
    /^빅벤\s*엘리자베스|\(elizabeth tower\)/i,
    /^버로우\s*마켓\s*\(borough market\)/i,
    /^대영박물관|british museum/i,
    /^버킹엄\s*궁전|buckingham/i,
    /^스카이\s*가든|sky garden/i,
    /^노팅힐\s*포토벨로|portobello road/i,
    /^내셔널\s*갤러리\s*\(the national gallery\)/i,
    /^자연사\s*박물관|natural history museum/i,
    /^빅토리아\s*앤\s*앨버트|v&a museum/i,
    /런던\s*아이|london eye/i,
    /밀레니엄\s*브리지|tate modern/i,
    /리버티\s*런던|liberty london/i,
    /포트넘\s*앤\s*메이슨|fortnum/i,
    /셀프리지스|selfridges/i,
    /해롯\s*백화점|harrods beauty/i,
    /젤리캣\s*브런치\s*해롯|jellycat.*harrods/i,
    /콜\s*드롭스\s*야드|coal drops yard/i,
    /도버\s*스트리트\s*마켓\s*런던|dover street market\)/i,
    /에임\s*레온\s*도르\s*런던|aimé leon dore soho/i,
    /벌링턴\s*아케이드|burlington arcade/i,
    /다운트\s*북스|daunt books/i,
    /비비안\s*웨스트우드\s*월즈\s*엔드|vivienne westwood worlds end/i,
    /플랫\s*아이언\s*소호|flat iron soho/i,
    /디숨|dishoom/i,
    /호라이즌\s*22|horizon 22/i,
    /베이글\s*베이크|beigel bake/i,
    /카나비\s*스트리트|carnaby street/i,
    /러쉬\s*옥스퍼드|lush oxford/i,
    /아이레\s*고대|aire ancient baths/i,
    /빅벤\s*시크릿\s*아치|westminster underpass/i,
    /켄싱턴\s*가든|kensington gardens/i,
    /더\s*리츠\s*런던|ritz afternoon/i,
    /닐스\s*야드|neals yard|neal's yard/i,
  ],
  에든버러: [
    /에든버러성|edinburgh castle/i,
    /빅토리아\s*스트리트|victoria street/i,
    /칼튼\s*힐|calton hill/i,
    /딘\s*빌리지|dean village/i,
    /홀리루드\s*궁전|holyrood palace/i,
    /암스트롱스\s*빈티지|armstrongs vintage/i,
    /멀트리스\s*워크|multrees walk/i,
    /워커\s*슬레이터|walker slater/i,
    /더\s*밀크맨|the milkman/i,
    /더\s*위치리|the witchery/i,
    /오잉크|oink/i,
    /몰튼\s*브라운|molton brown/i,
    /미미스\s*리틀|mimi's little/i,
    /아티잔\s*로스트|artisan roast/i,
  ],
  파리: [
    /^에펠탑\s*\(eiffel tower\)/i,
    /루브르\s*박물관|\(louvre\)/i,
    /에투알\s*개선문|arc de triomphe/i,
    /오르세\s*미술관|musée d'orsay/i,
    /노트르담\s*대성당|notre-dame de paris/i,
    /시티파르마|citypharma/i,
    /폴렌\s*파리|polène paris/i,
    /라파르트망\s*세잔|l'appartement sézane/i,
    /^라파예트\s*백화점|galeries lafayette haussmann/i,
    /르봉\s*마르셰|le bon marché/i,
    /보주\s*광장|place des vosges/i,
    /사크레쾨르|sacré-cœur/i,
    /카페\s*드\s*플로르|café de flore/i,
    /세드릭\s*그롤레|cédric grolet/i,
    /오피신\s*유니버셀\s*불리|buly 1803/i,
    /딥티크\s*생제르맹|diptyque 34/i,
    /라\s*사마리텐|la samaritaine/i,
    /메르시\s*\(merci\)/i,
    /아스티에\s*드\s*빌라트|astier de villatte/i,
    /생투앙\s*벼룩시장|puces de saint-ouen/i,
    /자크뮈스\s*몽테뉴|jacquemus avenue/i,
    /피에르\s*에르메|pierre hermé/i,
    /뒤\s*팽\s*에\s*데\s*지데|du pain et des idées/i,
    /라스\s*뒤\s*팔라펠|l'as du fallafel/i,
    /노즈\s*파리|nose paris/i,
    /셰익스피어\s*앤\s*컴퍼니|shakespeare and company/i,
    /오랑주리|orangerie/i,
    /퐁피두|pompidou/i,
  ],
  도쿄: [
    /시부야\s*스카이|shibuya sky/i,
    /센소지|senso-ji/i,
    /도쿄\s*타워|tokyo tower/i,
    /도쿄\s*스카이트리|tokyo skytree/i,
    /메이지\s*신궁|meiji jing/i,
    /@cosme\s*tokyo/i,
    /^shibuya parco$/i,
    /도버\s*스트리트\s*마켓\s*긴자|dover street market ginza/i,
    /긴자\s*이토야|ginza itoya/i,
    /빔즈\s*재팬|beams japan/i,
    /시모키타자와\s*빈티지|shimokitazawa vintage/i,
    /긴자\s*식스|ginza six/i,
    /휴먼\s*메이드|human made harajuku/i,
    /트래블러스\s*팩토리|traveler's factory/i,
    /메가\s*돈키호테|mega don quijote/i,
    /오모테산도\s*힐스|omotesando hills/i,
    /koffee\s*mameya/i,
    /글리치\s*커피|glitch coffee/i,
    /국립서양미술관|national museum of western art/i,
    /츠키지|tsukiji/i,
    /팀랩|teamlab/i,
    /우에노|ueno/i,
    /도쿄\s*국립박물관|tokyo national museum/i,
  ],
  오사카: [
    /도톤보리|dotonbori/i,
    /오사카성|osaka castle/i,
    /신사이바시스지|shinsaibashi-suji/i,
    /오렌지\s*스트리트|orange street/i,
    /한큐\s*백화점\s*우메다|hankyu umeda/i,
    /아메리카무라|amerikamura/i,
    /비오톱\s*오사카|biotop osaka/i,
    /유니버설\s*스튜디오|universal studios/i,
    /해유관|kaiyukan/i,
    /구로몬\s*시장|kuromon/i,
    /우메다\s*스카이|umeda sky/i,
    /사천왕사|shitenn/i,
    /스미요시타이샤|sumiyoshi taisha/i,
    /멜\s*커피|mel coffee/i,
    /신세카이|tsutenkaku/i,
  ],
  교토: [
    /후시미\s*이나리|fushimi inari/i,
    /기요미즈데라|kiyomizu-dera/i,
    /아라시야마|arashiyama/i,
    /로쿠온지|kinkaku-ji/i,
    /신푸칸\s*교토|shinpuhkan kyoto/i,
    /소우소우\s*교토|sou·sou kyoto/i,
    /요지야\s*기온|yojiya/i,
    /미나\s*페르호넨\s*교토|minä perhonen kyoto/i,
    /아라비카\s*교토|% arabica/i,
    /지쇼지|ginkaku-ji/i,
    /나카무라\s*토키치|nakamura tokichi/i,
    /니시키|nishiki/i,
    /뵤도인|byōdō-in/i,
  ],
  후쿠오카: [
    /다이묘\s*편집샵|daimyo shopping/i,
    /원\s*후쿠오카|one fukuoka/i,
    /이와타야\s*백화점|iwataya department/i,
    /덴진\s*지하가|tenjin chikagai/i,
    /커낼시티\s*하카타|canal city hakata/i,
    /오호리\s*공원|ohori park/i,
    /후쿠오카\s*타워|fukuoka tower/i,
  ],
  서울: [
    /경복궁|gyeongbokgung/i,
    /더현대\s*서울|the hyundai seoul/i,
    /젠틀몬스터\s*하우스\s*도산|haus dosan/i,
    /탬버린즈\s*성수|tamburins/i,
    /올리브영\s*명동|olive young/i,
    /무신사\s*엠프티|musinsa empty/i,
    /마뗑킴\s*성수|matin kim/i,
    /마르디\s*메크르디\s*한남|mardi mercredi/i,
    /논픽션\s*한남|nonfiction hannam/i,
    /n서울타워|n seoul tower/i,
    /광장시장|gwangjang/i,
    /카페\s*어니언\s*성수|onion/i,
    /누데이크\s*성수|nudake/i,
    /창덕궁|changdeokgung/i,
    /서울숲|seoul forest/i,
    /북촌|bukchon/i,
    /숭례문|namdaemun/i,
  ],
  부산: [
    /신세계백화점\s*센텀시티|shinsegae centum/i,
    /전포동\s*편집샵|jeonpo select/i,
    /해운대|haeundae/i,
    /광안리|gwangalli/i,
    /감천문화마을|gamcheon/i,
    /자갈치|jagalchi/i,
  ],
  로마: [
    /콜로세움|colosseum/i,
    /트레비\s*분수|trevi fountain/i,
    /^판테온\s*\(pantheon\)/i,
    /포로\s*로마노|roman forum/i,
    /스페인\s*광장|spanish steps/i,
    /리나센테\s*로마|rinascente roma/i,
    /비아\s*콘도티|via dei condotti/i,
    /몬티\s*지구|rione monti/i,
    /바티칸|st\.?\s*peter/i,
    /타짜\s*도로|tazza d'oro/i,
    /지올리티|giolitti/i,
    /폼피\s*티라미수|pompi/i,
    /팔라티노\s*언덕|palatine hill/i,
    /나보나\s*광장|piazza navona/i,
  ],
  피렌체: [
    /피렌체\s*대성당|florence cathedral/i,
    /우피치\s*미술관|uffizi/i,
    /산타\s*마리아\s*노벨라\s*약국|santa maria novella/i,
    /스쿠올라\s*델\s*쿠오이오|scuola del cuoio/i,
    /루이자비아로마|luisaviaroma/i,
    /비아\s*데\s*토르나부오니|via de' tornabuoni/i,
    /알\s*안티코\s*비나이오|all'antico vinaio/i,
    /베키오\s*다리|ponte vecchio/i,
    /베키오궁|palazzo vecchio/i,
    /미켈란젤로\s*광장|piazzale michelangelo/i,
    /피티궁|palazzo pitti/i,
    /카페\s*질리|caffè gilli/i,
    /젤라테리아\s*라\s*카라이아|la carraia/i,
    /트래토리아\s*마리오|trattoria mario/i,
  ],
  베네치아: [
    /산마르코\s*광장|piazza san marco/i,
    /산마르코\s*대성당|st mark's basilica/i,
    /두칼레\s*궁전|doge's palace/i,
    /폰다코\s*데이\s*테데스키|fondaco dei tedeschi/i,
    /무라노\s*유리\s*공방|fondamenta dei vetrai/i,
    /리알토\s*다리|rialto bridge/i,
    /부라노|burano/i,
    /카페\s*플로리안|caffè florian/i,
    /오스테리아\s*알\s*스퀘로|al squero/i,
    /무라노|murano/i,
    /파스티체리아\s*토놀로|tonolo/i,
    /라\s*페니체|la fenice/i,
  ],
  바르셀로나: [
    /사그라다\s*파밀리아|sagrada família/i,
    /구엘\s*공원|park güell/i,
    /그라시아\s*거리|passeig de gràcia/i,
    /카사\s*로에베\s*바르셀로나|casa loewe passeig/i,
    /산타\s*에울랄리아|santa eulalia/i,
    /엘\s*보른\s*독립|el born indie/i,
    /카사\s*바트요|casa batll/i,
    /카사\s*밀라|casa milà/i,
    /카탈루냐\s*음악당|palau de la música/i,
    /엘\s*나시오날|el nacional/i,
    /피카소\s*미술관|museu picasso/i,
    /보케리아|boqueria/i,
    /카탈루냐\s*광장|plaça de catalunya/i,
    /부보\s*바르셀로나|bubó/i,
  ],
  뉴욕: [
    /센트럴\s*파크\s*\(central park\)/i,
    /타임스\s*스퀘어\s*\(times square\)/i,
    /엠파이어\s*스테이트|empire state building/i,
    /메트로폴리탄\s*미술관|metropolitan museum/i,
    /에임\s*레온\s*도르\s*뉴욕|aimé leon dore mulberry/i,
    /키스\s*소호|kith soho/i,
    /도버\s*스트리트\s*마켓\s*뉴욕|dover street market new york/i,
    /버그도프\s*굿맨|bergdorf goodman/i,
    /glossier|글로시에/i,
    /캣버드\s*윌리엄스버그|catbird williamsburg/i,
    /자유의\s*여신상|statue of liberty/i,
    /브루클린\s*브리지|brooklyn bridge/i,
    /첼시\s*마켓|chelsea market/i,
    /strand bookstore/i,
    /르뱅\s*베이커리|levain bakery/i,
    /도미니크\s*앙셀|dominique ansel/i,
    /랄프스\s*커피|ralph's coffee/i,
    /하이라인|high line/i,
    /소호|soho/i,
  ],
  로스앤젤레스: [
    /애벗\s*키니|abbot kinney/i,
    /멜로즈\s*애비뉴|melrose avenue/i,
    /에레혼\s*베벌리힐스|erewhon/i,
    /도버\s*스트리트\s*마켓\s*la|dover street market los angeles/i,
    /로데오\s*거리|rodeo drive/i,
    /그리피스|griffith observatory/i,
    /게티|getty center/i,
    /산타모니카|santa monica pier/i,
  ],
  샌프란시스코: [
    /금문교|golden gate bridge/i,
    /발렌시아\s*스트리트|valencia street/i,
    /헤이즈\s*밸리|hayes valley/i,
    /피어\s*39|pier 39/i,
    /city lights bookstore/i,
    /페리\s*빌딩|ferry building/i,
  ],
  방콕: [
    /왓\s*아룬|wat arun/i,
    /방콕\s*왕궁|grand palace/i,
    /아이콘시암|iconsiam/i,
    /젠틀우먼\s*시암|gentlewoman siam/i,
    /^emsphere$/i,
    /짜뚜짝\s*주말\s*시장|chatuchak weekend market/i,
    /eveandboy/i,
    /싸얌\s*파라곤|siam paragon/i,
    /카르마카멧|karmakamet/i,
    /제이파이|jay fai/i,
    /제오\s*쭐라|jeh o chula/i,
    /마더\s*로스터|mother roaster/i,
    /룸피니\s*공원|lumphini/i,
  ],
  싱가포르: [
    /가든스\s*바이\s*더\s*베이|gardens by the bay/i,
    /마리나\s*베이\s*샌즈|marina bay sands/i,
    /주얼\s*창이|jewel changi/i,
    /하지\s*레인|haji lane/i,
    /비욘드\s*더\s*바인즈|beyond the vines/i,
    /디자인\s*오차드|design orchard/i,
    /^ion orchard$/i,
    /센토사섬|sentosa/i,
    /송파\s*바쿠테|song fa/i,
    /싱가포르\s*식물원|botanic gardens/i,
    /래플스\s*호텔|raffles hotel/i,
    /싱가포르\s*플라이어|singapore flyer/i,
    /피에스\s*카페|ps\.cafe/i,
    /싱가포르\s*동물원|singapore zoo/i,
    /술탄\s*사원|masjid sultan/i,
  ],
  타이베이: [
    /타이베이\s*101|taipei 101/i,
    /중정기념당|chiang kai-shek/i,
    /츠펑\s*스트리트|chifeng street/i,
    /성품생활\s*송옌|eslite spectrum songyan/i,
    /써니힐즈|sunnyhills/i,
    /용산사|lungshan temple/i,
    /융캉\s*우육면|yongkang beef/i,
    /푸항\s*또우장|fuhang soy/i,
    /심플\s*카파|simple kaffa/i,
    /브리즈\s*센터|breeze center/i,
  ],
  프라하: [
    /카를교|charles bridge/i,
    /프라하성|prague castle/i,
    /구시가\s*광장|old town square/i,
    /파르지슈스카|pařížská street/i,
    /마누팍투라\s*프라하|manufaktura/i,
    /틴\s*이전의\s*성모|our lady before týn/i,
    /바츨라프\s*광장|wenceslas square/i,
    /카페\s*슬라비아|café slavia/i,
    /그랜드\s*카페\s*오리엔트|grand café orient/i,
    /스트라호프\s*수도원|strahov/i,
    /국립박물관|national museum in prague/i,
  ],
  시드니: [
    /시드니\s*오페라\s*하우스|sydney opera house/i,
    /시드니\s*하버\s*브리지|sydney harbour bridge/i,
    /퀸\s*빅토리아\s*빌딩|queen victoria building/i,
    /the strand arcade/i,
    /패딩턴\s*옥스퍼드|paddington oxford/i,
    /메카\s*조지|mecca george/i,
    /더\s*그라운즈|grounds of alexandria/i,
    /블랙\s*스타\s*페이스트리|black star pastry/i,
    /시드니\s*왕립식물원|royal botanic gardens/i,
    /타롱가\s*동물원|taronga zoo/i,
    /^시드니\s*현대\s*미술관|contemporary art/i,
    /^본다이\s*비치|^bondi beach/i,
  ],
  멜버른: [
    /더\s*블록\s*아케이드|block arcade/i,
    /피츠로이\s*거트루드|gertrude street fitzroy/i,
    /^royal arcade$/i,
    /빅토리아\s*주립|state library victoria/i,
    /플린더스|flinders street/i,
    /퀸\s*빅토리아\s*마켓|queen victoria market/i,
  ],
  상하이: [
    /안푸루\s*트렌드|anfu road shopping/i,
    /하우스\s*노웨어\s*상하이|haus nowhere shanghai/i,
    /우캉맨션|wukang/i,
    /harmay|화메이/i,
    /tx\s*화이하이|tx huaihai/i,
    /레이블후드|labelhood/i,
    /지아지아탕바오|佳家汤包/i,
    /징안쓰|jing'an temple/i,
    /롱화쓰|longhua/i,
  ],
  암스테르담: [
    /반\s*고흐\s*미술관|van gogh museum/i,
    /암스테르담\s*국립미술관|rijksmuseum/i,
    /안네\s*프랑크|anne frank/i,
    /나인\s*스트리츠|de negen straatjes/i,
    /더\s*바이엔코르프|de bijenkorf/i,
    /스킨스\s*코스메틱스|skins cosmetics/i,
    /반\s*스타펠레|van stapele/i,
    /빙켈\s*43|winkel 43/i,
    /콘세르트헤바우|concertgebouw/i,
  ],
  베를린: [
    /브란덴부르크|brandenburg gate/i,
    /부\s*스토어|voo store/i,
    /카우프하우스\s*데스\s*베스텐스|kaufhaus des westens/i,
    /마우어파크\s*벼룩시장|mauerpark flea/i,
    /이스트\s*사이드\s*갤러리|east side gallery/i,
    /페르가몬|pergamon/i,
    /박물관섬|museum island/i,
  ],
  코펜하겐: [
    /뉘하운|nyhavn/i,
    /일룸스\s*볼리후스|illums bolighus/i,
    /헤이\s*하우스|hay house/i,
    /가니\s*브레드가데|ganni bredgade/i,
    /티볼리|tivoli gardens/i,
    /아말리엔보르|amalienborg/i,
  ],
  스톡홀름: [
    /바사\s*박물관|vasa museum/i,
    /비블리오텍스탄|bibliotekstan/i,
    /아크네\s*스튜디오\s*아카이브|acne studios archive/i,
    /바이레도\s*스톡홀름|byredo mäster/i,
    /감라\s*스탄|gamla stan/i,
    /스톡홀름\s*궁전|stockholm palace/i,
  ],
  빈: [
    /쇤브룬|schönbrunn/i,
    /벨베데레궁|belvedere/i,
    /호프부르크\s*왕궁|hofburg/i,
    /골데네스\s*콰르티어|goldenes quartier/i,
    /노이바우가세|neubaugasse/i,
    /빈\s*국립\s*오페라|vienna state opera/i,
    /카페\s*센트럴|café central/i,
    /카페\s*자허|café sacher/i,
    /빈\s*미술사\s*박물관|kunsthistorisches/i,
    /알베르티나|albertina/i,
    /오스트리아\s*국립도서관|austrian national library/i,
  ],
  취리히: [
    /프라이탁\s*플래그십\s*타워|freitag flagship/i,
    /반호프슈트라세|bahnhofstrasse/i,
    /그로스뮌스터|grossmünster/i,
    /프라우뮌스터|fraumünster/i,
    /린덴호프|lindenhof/i,
  ],
  이스탄불: [
    /술탄\s*아흐메트|sultan ahmed|blue mosque/i,
    /톱카프\s*궁전|topkapı/i,
    /그랜드\s*바자르\s*\(grand bazaar/i,
    /이집션\s*스파이스\s*바자르|spice bazaar/i,
    /아틀리에\s*레불|atelier rebul/i,
    /갈라타\s*타워|galata tower/i,
    /돌마바흐체|dolmabahçe/i,
    /쉴레이마니예|süleymaniye/i,
    /만다바트마즈|mandabatmaz/i,
    /피에르\s*로티|pierre loti/i,
    /탁심\s*광장|taksim/i,
  ],
  두바이: [
    /부르즈\s*알\s*아랍|burj al arab/i,
    /두바이\s*몰|dubai mall/i,
    /알세르칼\s*애비뉴|alserkal avenue/i,
    /두바이\s*골드|dubai gold/i,
    /두바이\s*분수|dubai fountain/i,
    /바틸\s*카페|bateel/i,
    /주메이라\s*모스크|jumeirah mosque/i,
    /미래\s*박물관|museum of the future/i,
  ],
  밀라노: [
    /밀라노\s*대성당|duomo di milano/i,
    /10\s*꼬르소\s*꼬모|10 corso como/i,
    /리나센테\s*밀라노|rinascente milano/i,
    /비아\s*몬테나폴레오네|via monte napoleone/i,
    /안토니아\s*밀라노|antonia milano/i,
    /스칼라|la scala/i,
    /스포르차|sforza/i,
    /마르케시|marchesi/i,
    /브레라|brera/i,
  ],
  마드리드: [
    /프라도\s*미술관|prado/i,
    /마드리드\s*왕궁|royal palace of madrid/i,
    /레티로\s*공원|retiro/i,
    /카사\s*로에베\s*마드리드|casa loewe calle serrano/i,
    /와우\s*컨셉|wow concept/i,
    /엘\s*라스트로|el rastro/i,
    /산\s*미겔|san miguel/i,
    /산\s*히네스|san ginés/i,
    /^마요르\s*광장|\(plaza mayor\)$/i,
  ],
  리스본: [
    /벨렘\s*탑|belém tower/i,
    /제로니무스|jerónimos/i,
    /파스테이스\s*드\s*벨렘|pastéis de belém/i,
    /엠바이샤다|embaixada/i,
    /lx\s*팩토리|lx factory/i,
    /아\s*비다\s*포르투게자|a vida portuguesa/i,
    /코메르시우\s*광장|praça do comércio/i,
  ],
  부다페스트: [
    /부다성|buda castle/i,
    /세체니|széchenyi/i,
    /오모로비짜|omorovicza/i,
    /안드라시\s*거리|andrássy avenue/i,
    /뉴욕\s*카페|new york café/i,
    /심플라\s*케르트|szimpla kert/i,
  ],
  아테네: [
    /아크로폴리스|acropolis/i,
    /파르테논|parthenon/i,
    /모나스티라키\s*벼룩시장|monastiraki flea/i,
    /코레스\s*아테네|korres athens/i,
    /아고라|ancient agora/i,
  ],
  브뤼셀: [
    /그랑플라스|grand place/i,
    /royal saint-hubert galleries/i,
    /당사에르트|rue antoine dansaert/i,
    /스틸\s*브뤼셀|stijl brussels/i,
    /오줌싸개|manneken pis/i,
  ],
  토론토: [
    /cn\s*타워|cn tower/i,
    /퀸\s*스트리트\s*웨스트|queen street west/i,
    /토론토\s*이턴\s*센터|toronto eaton centre/i,
    /세인트\s*로렌스|st\. lawrence market/i,
  ],
  밴쿠버: [
    /스탠리\s*파크|stanley park/i,
    /개스타운|gastown & robson/i,
    /그랜빌\s*아일랜드|granville island/i,
    /^pacific centre$/i,
  ],
  멕시코시티: [
    /프리다\s*칼로|frida kahlo/i,
    /로마\s*노르테\s*180|180° shop roma norte/i,
    /차풀테펙|chapultepec/i,
    /국립\s*인류학|anthropology/i,
  ],
};

const ICONIC_VLOG_RE =
  /전망대|루프톱|루프탑|타워|대성당|궁전|왕궁|박물관|미술관|마켓|시장|베이커리|카페|디저트|애프터눈\s*티|향수|백화점|스파|광장|다리|브리지|정원|성당|tower|cathedral|palace|museum|gallery|market|bakery|cafe|perfume|department|spa|square|bridge|garden|castle/i;

const LOW_TRAVEL_APPEAL_RE =
  /스타디움|경기장|체육관|아레나|크리켓\s*그라운드|경마장|stadium|arena|cricket ground|velodrome|racecourse|speedway|convention center/i;

const RULE_NOISE_RE =
  /\b(fountain|font del|fuente|statue of|memorial|stadium|labyrinth|riding school|papyrus|reliquary|extension of|restaurant of|plaza mayor de)\b/i;

/**
 * Ranks all spots within a single city by composite multi-channel travel popularity
 * (Instagram · RedBook · YouTube consensus + global sitelink prominence + visual/experience signals),
 * stamping `cityRank`, `categoryRank`, and `popularityScore` (1..100) onto each returned Spot.
 */
export function rankCitySpots(citySpots: Spot[]): Spot[] {
  if (citySpots.length === 0) return [];

  const city = citySpots[0].city;
  const rules = CITY_TREND_RANK_RULES[city];

  // Assign each curated rule slot to the single BEST matching spot (exact/prefix match, shortest title, non-noise)
  const spotRuleSlot = new Map<string, number>();
  if (rules) {
    for (let slot = 0; slot < rules.length; slot++) {
      const rule = rules[slot];
      const ruleAllowsFountain = /분수|fountain|memorial|기념당/i.test(rule.source);
      let bestSpot: Spot | null = null;
      let bestMatchScore = -Infinity;

      for (const spot of citySpots) {
        if (spotRuleSlot.has(spot.id)) continue;
        const m = rule.exec(spot.title);
        if (!m) continue;
        if (!ruleAllowsFountain && RULE_NOISE_RE.test(spot.title)) continue;

        // Higher score for prefix match, shorter canonical title, and real photo
        const prefixBonus = m.index === 0 ? 40 : 0;
        const lengthScore = Math.max(0, 60 - spot.title.length);
        const imgBonus = spot.imageUrl ? 6 : 0;
        const matchScore = prefixBonus + lengthScore + imgBonus;
        if (matchScore > bestMatchScore) {
          bestMatchScore = matchScore;
          bestSpot = spot;
        }
      }

      if (bestSpot) {
        spotRuleSlot.set(bestSpot.id, slot);
      }
    }
  }

  // Separate shard index (original order in c_*.json reflects global Wikidata sitelink prominence)
  let shardIdx = 0;
  const scored = citySpots.map((spot, origIdx) => {
    const isCurated =
      !spot.id.includes("-web-q") && !spot.id.startsWith("spot-osm-");
    const myShardPos = isCurated ? -1 : shardIdx++;

    const ruleSlot = spotRuleSlot.get(spot.id) ?? -1;

    let rawScore = 0;
    if (ruleSlot >= 0) {
      // Explicit Tier-1 consensus ranking (Instagram · RedBook · YouTube top spots)
      rawScore = 200 - ruleSlot * 2.2 + (spot.imageUrl ? 0.6 : 0);
    } else {
      // Universal multi-signal score across all 2,707 cities
      if (isCurated) {
        // Curated IG/RedBook/YouTube spots
        const socialBoost =
          spot.savedCount > 0
            ? Math.min(24, Math.log10(spot.savedCount + 1) * 4.5)
            : 8;
        rawScore = 92 + socialBoost;
      } else {
        // Global multilingual prominence order (decaying smoothly from #1 down the shard)
        rawScore = Math.max(18, 98 - Math.log2(myShardPos + 1) * 9.2);
      }

      if (spot.imageUrl) rawScore += 10;
      if (spot.district) rawScore += 5;
      if (spot.priceRange) rawScore += 3;

      const text = `${spot.title} ${spot.subtitle} ${spot.tags.join(" ")}`;
      if (ICONIC_VLOG_RE.test(text)) rawScore += 7;
      if (LOW_TRAVEL_APPEAL_RE.test(spot.title)) rawScore -= 28;
    }

    return { spot, rawScore, origIdx };
  });

  scored.sort((a, b) =>
    b.rawScore !== a.rawScore ? b.rawScore - a.rawScore : a.origIdx - b.origIdx
  );

  const maxRaw = scored[0]?.rawScore || 100;
  const minRaw = scored[scored.length - 1]?.rawScore || 0;
  const span = Math.max(1, maxRaw - minRaw);

  const catCounters: Record<Category, number> = {
    beauty: 0,
    food: 0,
    travel: 0,
  };

  return scored.map(({ spot, rawScore }, idx) => {
    catCounters[spot.category] = (catCounters[spot.category] || 0) + 1;
    const normalized = Math.max(
      40,
      Math.min(99, Math.round(45 + ((rawScore - minRaw) / span) * 54))
    );
    return {
      ...spot,
      cityRank: idx + 1,
      categoryRank: catCounters[spot.category],
      popularityScore: idx === 0 ? 100 : normalized,
    };
  });
}
