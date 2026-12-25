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
    /젤리캣\s*브런치\s*해롯|jellycat.*harrods/i,
    /플랫\s*아이언\s*소호|flat iron soho/i,
    /디숨|dishoom/i,
    /호라이즌\s*22|horizon 22/i,
    /베이글\s*베이크|beigel bake/i,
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
    /보주\s*광장|place des vosges/i,
    /사크레쾨르|sacré-cœur/i,
    /카페\s*드\s*플로르|café de flore/i,
    /세드릭\s*그롤레|cédric grolet/i,
    /오피신\s*유니버셀\s*불리|buly 1803/i,
    /라파예트|galeries lafayette/i,
    /피에르\s*에르메|pierre hermé/i,
    /메르시\s*\(merci\)/i,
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
    /koffee\s*mameya/i,
    /글리치\s*커피|glitch coffee/i,
    /도버\s*스트리트\s*마켓\s*긴자|dover street market ginza/i,
    /국립서양미술관|national museum of western art/i,
    /긴자|ginza six/i,
    /츠키지|tsukiji/i,
    /팀랩|teamlab/i,
    /우에노|ueno/i,
    /도쿄\s*국립박물관|tokyo national museum/i,
  ],
  오사카: [
    /도톤보리|dotonbori/i,
    /오사카성|osaka castle/i,
    /유니버설\s*스튜디오|universal studios/i,
    /해유관|kaiyukan/i,
    /구로몬\s*시장|kuromon/i,
    /우메다\s*스카이|umeda sky/i,
    /사천왕사|shitenn/i,
    /스미요시타이샤|sumiyoshi taisha/i,
    /멜\s*커피|mel coffee/i,
    /비오톱\s*오사카|biotop osaka/i,
    /신세카이|tsutenkaku/i,
  ],
  교토: [
    /후시미\s*이나리|fushimi inari/i,
    /기요미즈데라|kiyomizu-dera/i,
    /아라시야마|arashiyama/i,
    /로쿠온지|kinkaku-ji/i,
    /아라비카\s*교토|% arabica/i,
    /지쇼지|ginkaku-ji/i,
    /요지야\s*기온|yojiya/i,
    /나카무라\s*토키치|nakamura tokichi/i,
    /니시키|nishiki/i,
    /뵤도인|byōdō-in/i,
  ],
  서울: [
    /경복궁|gyeongbokgung/i,
    /n서울타워|n seoul tower/i,
    /탬버린즈\s*성수|tamburins/i,
    /올리브영\s*명동|olive young/i,
    /광장시장|gwangjang/i,
    /카페\s*어니언\s*성수|onion/i,
    /누데이크\s*성수|nudake/i,
    /창덕궁|changdeokgung/i,
    /서울숲|seoul forest/i,
    /북촌|bukchon/i,
    /숭례문|namdaemun/i,
  ],
  로마: [
    /콜로세움|colosseum/i,
    /트레비\s*분수|trevi fountain/i,
    /^판테온\s*\(pantheon\)/i,
    /포로\s*로마노|roman forum/i,
    /바티칸|st\.?\s*peter/i,
    /스페인\s*광장|spanish steps/i,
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
    /카사\s*바트요|casa batll/i,
    /카사\s*밀라|casa milà/i,
    /카탈루냐\s*음악당|palau de la música/i,
    /엘\s*나시오날|el nacional/i,
    /피카소\s*미술관|museu picasso/i,
    /보케리아|boqueria/i,
    /카탈루냐\s*광장|plaça de catalunya/i,
    /산타\s*에울랄리아|santa eulalia/i,
    /부보\s*바르셀로나|bubó/i,
  ],
  뉴욕: [
    /센트럴\s*파크\s*\(central park\)/i,
    /타임스\s*스퀘어\s*\(times square\)/i,
    /엠파이어\s*스테이트|empire state building/i,
    /자유의\s*여신상|statue of liberty/i,
    /메트로폴리탄\s*미술관|metropolitan museum/i,
    /브루클린\s*브리지|brooklyn bridge/i,
    /르뱅\s*베이커리|levain bakery/i,
    /glossier|글로시에/i,
    /도미니크\s*앙셀|dominique ansel/i,
    /랄프스\s*커피|ralph's coffee/i,
    /하이라인|high line/i,
    /소호|soho/i,
  ],
  방콕: [
    /왓\s*아룬|wat arun/i,
    /방콕\s*왕궁|grand palace/i,
    /제이파이|jay fai/i,
    /제오\s*쭐라|jeh o chula/i,
    /eveandboy/i,
    /싸얌\s*파라곤|siam paragon/i,
    /카르마카멧|karmakamet/i,
    /마더\s*로스터|mother roaster/i,
    /룸피니\s*공원|lumphini/i,
    /아이콘시암|iconsiam/i,
  ],
  싱가포르: [
    /가든스\s*바이\s*더\s*베이|gardens by the bay/i,
    /마리나\s*베이\s*샌즈|marina bay sands/i,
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
    /용산사|lungshan temple/i,
    /융캉\s*우육면|yongkang beef/i,
    /푸항\s*또우장|fuhang soy/i,
    /심플\s*카파|simple kaffa/i,
    /고궁박물원|palace museum/i,
    /시먼딩|ximending/i,
    /브리즈\s*센터|breeze center/i,
  ],
  프라하: [
    /카를교|charles bridge/i,
    /프라하성|prague castle/i,
    /구시가\s*광장|old town square/i,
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
    /더\s*그라운즈|grounds of alexandria/i,
    /퀸\s*빅토리아\s*빌딩|queen victoria building/i,
    /블랙\s*스타\s*페이스트리|black star pastry/i,
    /시드니\s*왕립식물원|royal botanic gardens/i,
    /타롱가\s*동물원|taronga zoo/i,
    /^시드니\s*현대\s*미술관|contemporary art/i,
    /^본다이\s*비치|^bondi beach/i,
  ],
  상하이: [
    /와이탄|the bund/i,
    /동방명주|oriental pearl/i,
    /우캉맨션|wukang/i,
    /harmay|화메이/i,
    /지아지아탕바오|佳家汤包/i,
    /예원|yu garden/i,
    /징안쓰|jing'an temple/i,
    /신천지|xintiandi/i,
    /롱화쓰|longhua/i,
  ],
  암스테르담: [
    /반\s*고흐\s*미술관|van gogh museum/i,
    /암스테르담\s*국립미술관|rijksmuseum/i,
    /안네\s*프랑크|anne frank/i,
    /반\s*스타펠레|van stapele/i,
    /빙켈\s*43|winkel 43/i,
    /스킨스\s*코스메틱스|skins cosmetics/i,
    /콘세르트헤바우|concertgebouw/i,
  ],
  빈: [
    /쇤브룬|schönbrunn/i,
    /벨베데레궁|belvedere/i,
    /호프부르크\s*왕궁|hofburg/i,
    /빈\s*국립\s*오페라|vienna state opera/i,
    /카페\s*센트럴|café central/i,
    /카페\s*자허|café sacher/i,
    /빈\s*미술사\s*박물관|kunsthistorisches/i,
    /알베르티나|albertina/i,
    /오스트리아\s*국립도서관|austrian national library/i,
  ],
  이스탄불: [
    /아야\s*소피아|hagia sophia/i,
    /술탄\s*아흐메트|sultan ahmed|blue mosque/i,
    /톱카프\s*궁전|topkapı/i,
    /갈라타\s*타워|galata tower/i,
    /돌마바흐체|dolmabahçe/i,
    /그랜드\s*바자르|grand bazaar/i,
    /쉴레이마니예|süleymaniye/i,
    /만다바트마즈|mandabatmaz/i,
    /피에르\s*로티|pierre loti/i,
    /탁심\s*광장|taksim/i,
  ],
  두바이: [
    /부르즈\s*할리파|burj khalifa/i,
    /부르즈\s*알\s*아랍|burj al arab/i,
    /두바이\s*몰|dubai mall/i,
    /두바이\s*분수|dubai fountain/i,
    /바틸\s*카페|bateel/i,
    /주메이라\s*모스크|jumeirah mosque/i,
    /미래\s*박물관|museum of the future/i,
  ],
  밀라노: [
    /밀라노\s*대성당|duomo di milano/i,
    /비토리오\s*에마누엘레|galleria vittorio/i,
    /최후의\s*만찬|last supper/i,
    /스칼라|la scala/i,
    /스포르차|sforza/i,
    /마르케시|marchesi/i,
    /브레라|brera/i,
  ],
  마드리드: [
    /프라도\s*미술관|prado/i,
    /마드리드\s*왕궁|royal palace of madrid/i,
    /레티로\s*공원|retiro/i,
    /산\s*미겔|san miguel/i,
    /산\s*히네스|san ginés/i,
    /^마요르\s*광장|\(plaza mayor\)$/i,
    /카사\s*로에베|casa loewe/i,
  ],
  리스본: [
    /벨렘\s*탑|belém tower/i,
    /제로니무스|jerónimos/i,
    /파스테이스\s*드\s*벨렘|pastéis de belém/i,
    /산타\s*주스타|santa justa/i,
    /코메르시우\s*광장|praça do comércio/i,
    /알파마|alfama/i,
    /타임아웃\s*마켓|time out market/i,
  ],
  부다페스트: [
    /국회의사당|hungarian parliament/i,
    /어부의\s*요새|fisherman's bastion/i,
    /부다성|buda castle/i,
    /세체니|széchenyi/i,
    /뉴욕\s*카페|new york café/i,
    /심플라\s*케르트|szimpla kert/i,
    /오모로비짜|omorovicza/i,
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
