export type Continent =
  | "아시아"
  | "유럽"
  | "북미"
  | "남미"
  | "아프리카"
  | "오세아니아";

export interface WorldCountryCapital {
  iso: string;
  country: string;
  capital: string;
  flag: string;
  lat: number;
  lng: number;
  zoom: number;
  continent: Continent;
}

/**
 * Complete directory of sovereign countries & capitals worldwide (197 countries)
 * with Korean names, emoji flags, ISO3 codes, and exact capital coordinates.
 */
export const WORLD_COUNTRY_CAPITALS: WorldCountryCapital[] = [
  // ── 아시아 (Asia) ──
  { iso: "KOR", country: "대한민국", capital: "서울", flag: "🇰🇷", lat: 37.5665, lng: 126.978, zoom: 12, continent: "아시아" },
  { iso: "JPN", country: "일본", capital: "도쿄", flag: "🇯🇵", lat: 35.6762, lng: 139.6503, zoom: 12, continent: "아시아" },
  { iso: "CHN", country: "중국", capital: "베이징", flag: "🇨🇳", lat: 39.9042, lng: 116.4074, zoom: 11, continent: "아시아" },
  { iso: "TWN", country: "대만", capital: "타이베이", flag: "🇹🇼", lat: 25.033, lng: 121.5654, zoom: 12, continent: "아시아" },
  { iso: "THA", country: "태국", capital: "방콕", flag: "🇹🇭", lat: 13.7563, lng: 100.5018, zoom: 12, continent: "아시아" },
  { iso: "VNM", country: "베트남", capital: "하노이", flag: "🇻🇳", lat: 21.0285, lng: 105.8542, zoom: 12, continent: "아시아" },
  { iso: "SGP", country: "싱가포르", capital: "싱가포르", flag: "🇸🇬", lat: 1.3521, lng: 103.8198, zoom: 12, continent: "아시아" },
  { iso: "MYS", country: "말레이시아", capital: "쿠알라룸푸르", flag: "🇲🇾", lat: 3.139, lng: 101.6869, zoom: 12, continent: "아시아" },
  { iso: "IDN", country: "인도네시아", capital: "자카르타", flag: "🇮🇩", lat: -6.2088, lng: 106.8456, zoom: 12, continent: "아시아" },
  { iso: "PHL", country: "필리핀", capital: "마닐라", flag: "🇵🇭", lat: 14.5995, lng: 120.9842, zoom: 12, continent: "아시아" },
  { iso: "KHM", country: "캄보디아", capital: "프놈펜", flag: "🇰🇭", lat: 11.5564, lng: 104.9282, zoom: 12, continent: "아시아" },
  { iso: "LAO", country: "라오스", capital: "비엔티안", flag: "🇱🇦", lat: 17.9757, lng: 102.6331, zoom: 12, continent: "아시아" },
  { iso: "MMR", country: "미얀마", capital: "네피도", flag: "🇲🇲", lat: 19.7633, lng: 96.0785, zoom: 12, continent: "아시아" },
  { iso: "BRN", country: "브루나이", capital: "반다르스리브가완", flag: "🇧🇳", lat: 4.9031, lng: 114.9398, zoom: 12, continent: "아시아" },
  { iso: "TLS", country: "동티모르", capital: "딜리", flag: "🇹🇱", lat: -8.5569, lng: 125.5603, zoom: 12, continent: "아시아" },
  { iso: "MNG", country: "몽골", capital: "울란바토르", flag: "🇲🇳", lat: 47.8864, lng: 106.9057, zoom: 12, continent: "아시아" },
  { iso: "PRK", country: "북한", capital: "평양", flag: "🇰🇵", lat: 39.0392, lng: 125.7625, zoom: 12, continent: "아시아" },
  { iso: "IND", country: "인도", capital: "뉴델리", flag: "🇮🇳", lat: 28.6139, lng: 77.209, zoom: 12, continent: "아시아" },
  { iso: "PAK", country: "파키스탄", capital: "이슬라마바드", flag: "🇵🇰", lat: 33.6844, lng: 73.0479, zoom: 12, continent: "아시아" },
  { iso: "BGD", country: "방글라데시", capital: "다카", flag: "🇧🇩", lat: 23.8103, lng: 90.4125, zoom: 12, continent: "아시아" },
  { iso: "LKA", country: "스리랑카", capital: "스리자야와르데네푸라코테", flag: "🇱🇰", lat: 6.8941, lng: 79.9025, zoom: 12, continent: "아시아" },
  { iso: "NPL", country: "네팔", capital: "카트만두", flag: "🇳🇵", lat: 27.7172, lng: 85.324, zoom: 12, continent: "아시아" },
  { iso: "BTN", country: "부탄", capital: "팀부", flag: "🇧🇹", lat: 27.4728, lng: 89.639, zoom: 12, continent: "아시아" },
  { iso: "MDV", country: "몰디브", capital: "말레", flag: "🇲🇻", lat: 4.1755, lng: 73.5093, zoom: 13, continent: "아시아" },
  { iso: "AFG", country: "아프가니스탄", capital: "카불", flag: "🇦🇫", lat: 34.5553, lng: 69.2075, zoom: 12, continent: "아시아" },
  { iso: "KAZ", country: "카자흐스탄", capital: "아스타나", flag: "🇰🇿", lat: 51.1605, lng: 71.4704, zoom: 12, continent: "아시아" },
  { iso: "UZB", country: "우즈베키스탄", capital: "타슈켄트", flag: "🇺🇿", lat: 41.2995, lng: 69.2401, zoom: 12, continent: "아시아" },
  { iso: "KGZ", country: "키르기스스탄", capital: "비슈케크", flag: "🇰🇬", lat: 42.8746, lng: 74.5698, zoom: 12, continent: "아시아" },
  { iso: "TJK", country: "타지키스탄", capital: "두샨베", flag: "🇹🇯", lat: 38.5598, lng: 68.787, zoom: 12, continent: "아시아" },
  { iso: "TKM", country: "투르크메니스탄", capital: "아시가바트", flag: "🇹🇲", lat: 37.9601, lng: 58.3261, zoom: 12, continent: "아시아" },
  { iso: "ARE", country: "아랍에미리트", capital: "아부다비", flag: "🇦🇪", lat: 24.4539, lng: 54.3773, zoom: 12, continent: "아시아" },
  { iso: "SAU", country: "사우디아라비아", capital: "리야드", flag: "🇸🇦", lat: 24.7136, lng: 46.6753, zoom: 12, continent: "아시아" },
  { iso: "QAT", country: "카타르", capital: "도하", flag: "🇶🇦", lat: 25.2854, lng: 51.531, zoom: 12, continent: "아시아" },
  { iso: "KWT", country: "쿠웨이트", capital: "쿠웨이트시티", flag: "🇰🇼", lat: 29.3759, lng: 47.9774, zoom: 12, continent: "아시아" },
  { iso: "BHR", country: "바레인", capital: "마나마", flag: "🇧🇭", lat: 26.2285, lng: 50.586, zoom: 12, continent: "아시아" },
  { iso: "OMN", country: "오만", capital: "무스카트", flag: "🇴🇲", lat: 23.588, lng: 58.3829, zoom: 12, continent: "아시아" },
  { iso: "YEM", country: "예멘", capital: "사나", flag: "🇾🇪", lat: 15.3694, lng: 44.191, zoom: 12, continent: "아시아" },
  { iso: "JOR", country: "요르단", capital: "암만", flag: "🇯🇴", lat: 31.9454, lng: 35.9284, zoom: 12, continent: "아시아" },
  { iso: "ISR", country: "이스라엘", capital: "예루살렘", flag: "🇮🇱", lat: 31.7683, lng: 35.2137, zoom: 12, continent: "아시아" },
  { iso: "PSX", country: "팔레스타인", capital: "라말라", flag: "🇵🇸", lat: 31.9038, lng: 35.2034, zoom: 12, continent: "아시아" },
  { iso: "LBN", country: "레바논", capital: "베이루트", flag: "🇱🇧", lat: 33.8938, lng: 35.5018, zoom: 12, continent: "아시아" },
  { iso: "SYR", country: "시리아", capital: "다마스쿠스", flag: "🇸🇾", lat: 33.5138, lng: 36.2765, zoom: 12, continent: "아시아" },
  { iso: "IRQ", country: "이라크", capital: "바그다드", flag: "🇮🇶", lat: 33.3152, lng: 44.3661, zoom: 12, continent: "아시아" },
  { iso: "IRN", country: "이란", capital: "테헤란", flag: "🇮🇷", lat: 35.6892, lng: 51.389, zoom: 12, continent: "아시아" },
  { iso: "TUR", country: "튀르키예", capital: "앙카라", flag: "🇹🇷", lat: 39.9334, lng: 32.8597, zoom: 12, continent: "아시아" },
  { iso: "GEO", country: "조지아", capital: "트빌리시", flag: "🇬🇪", lat: 41.7151, lng: 44.8271, zoom: 12, continent: "아시아" },
  { iso: "ARM", country: "아르메니아", capital: "예레반", flag: "🇦🇲", lat: 40.1792, lng: 44.4991, zoom: 12, continent: "아시아" },
  { iso: "AZE", country: "아제르바이잔", capital: "바쿠", flag: "🇦🇿", lat: 40.4093, lng: 49.8671, zoom: 12, continent: "아시아" },
  { iso: "CYP", country: "키프로스", capital: "니코시아", flag: "🇨🇾", lat: 35.1856, lng: 33.3823, zoom: 12, continent: "아시아" },

  // ── 유럽 (Europe) ──
  { iso: "GBR", country: "영국", capital: "런던", flag: "🇬🇧", lat: 51.5115, lng: -0.125, zoom: 13, continent: "유럽" },
  { iso: "FRA", country: "프랑스", capital: "파리", flag: "🇫🇷", lat: 48.86, lng: 2.352, zoom: 13, continent: "유럽" },
  { iso: "ITA", country: "이탈리아", capital: "로마", flag: "🇮🇹", lat: 41.9028, lng: 12.4964, zoom: 12, continent: "유럽" },
  { iso: "ESP", country: "스페인", capital: "마드리드", flag: "🇪🇸", lat: 40.4168, lng: -3.7038, zoom: 12, continent: "유럽" },
  { iso: "PRT", country: "포르투갈", capital: "리스본", flag: "🇵🇹", lat: 38.7223, lng: -9.1393, zoom: 12, continent: "유럽" },
  { iso: "DEU", country: "독일", capital: "베를린", flag: "🇩🇪", lat: 52.52, lng: 13.405, zoom: 12, continent: "유럽" },
  { iso: "CHE", country: "스위스", capital: "베른", flag: "🇨🇭", lat: 46.948, lng: 7.4474, zoom: 12, continent: "유럽" },
  { iso: "AUT", country: "오스트리아", capital: "빈", flag: "🇦🇹", lat: 48.2082, lng: 16.3738, zoom: 12, continent: "유럽" },
  { iso: "NLD", country: "네덜란드", capital: "암스테르담", flag: "🇳🇱", lat: 52.3676, lng: 4.9041, zoom: 12, continent: "유럽" },
  { iso: "BEL", country: "벨기에", capital: "브뤼셀", flag: "🇧🇪", lat: 50.8503, lng: 4.3517, zoom: 12, continent: "유럽" },
  { iso: "LUX", country: "룩셈부르크", capital: "룩셈부르크", flag: "🇱🇺", lat: 49.6116, lng: 6.1319, zoom: 12, continent: "유럽" },
  { iso: "IRL", country: "아일랜드", capital: "더블린", flag: "🇮🇪", lat: 53.3498, lng: -6.2603, zoom: 12, continent: "유럽" },
  { iso: "CZE", country: "체코", capital: "프라하", flag: "🇨🇿", lat: 50.0755, lng: 14.4378, zoom: 12, continent: "유럽" },
  { iso: "HUN", country: "헝가리", capital: "부다페스트", flag: "🇭🇺", lat: 47.4979, lng: 19.0402, zoom: 12, continent: "유럽" },
  { iso: "POL", country: "폴란드", capital: "바르샤바", flag: "🇵🇱", lat: 52.2297, lng: 21.0122, zoom: 12, continent: "유럽" },
  { iso: "SVK", country: "슬로바키아", capital: "브라티슬라바", flag: "🇸🇰", lat: 48.1486, lng: 17.1077, zoom: 12, continent: "유럽" },
  { iso: "GRC", country: "그리스", capital: "아테네", flag: "🇬🇷", lat: 37.9838, lng: 23.7275, zoom: 12, continent: "유럽" },
  { iso: "HRV", country: "크로아티아", capital: "자그레브", flag: "🇭🇷", lat: 45.815, lng: 15.9819, zoom: 12, continent: "유럽" },
  { iso: "SVN", country: "슬로베니아", capital: "류블랴나", flag: "🇸🇮", lat: 46.0569, lng: 14.5058, zoom: 12, continent: "유럽" },
  { iso: "SWE", country: "스웨덴", capital: "스톡홀름", flag: "🇸🇪", lat: 59.3293, lng: 18.0686, zoom: 12, continent: "유럽" },
  { iso: "NOR", country: "노르웨이", capital: "오슬로", flag: "🇳🇴", lat: 59.9139, lng: 10.7522, zoom: 12, continent: "유럽" },
  { iso: "DNK", country: "덴마크", capital: "코펜하겐", flag: "🇩🇰", lat: 55.6761, lng: 12.5683, zoom: 12, continent: "유럽" },
  { iso: "FIN", country: "핀란드", capital: "헬싱키", flag: "🇫🇮", lat: 60.1699, lng: 24.9384, zoom: 12, continent: "유럽" },
  { iso: "ISL", country: "아이슬란드", capital: "레이캬비크", flag: "🇮🇸", lat: 64.1466, lng: -21.9426, zoom: 12, continent: "유럽" },
  { iso: "EST", country: "에스토니아", capital: "탈린", flag: "🇪🇪", lat: 59.437, lng: 24.7536, zoom: 12, continent: "유럽" },
  { iso: "LVA", country: "라트비아", capital: "리가", flag: "🇱🇻", lat: 56.9496, lng: 24.1052, zoom: 12, continent: "유럽" },
  { iso: "LTU", country: "리투아니아", capital: "빌뉴스", flag: "🇱🇹", lat: 54.6872, lng: 25.2797, zoom: 12, continent: "유럽" },
  { iso: "ROU", country: "루마니아", capital: "부쿠레슈티", flag: "🇷🇴", lat: 44.4268, lng: 26.1025, zoom: 12, continent: "유럽" },
  { iso: "BGR", country: "불가리아", capital: "소피아", flag: "🇧🇬", lat: 42.6977, lng: 23.3219, zoom: 12, continent: "유럽" },
  { iso: "SRB", country: "세르비아", capital: "베오그라드", flag: "🇷🇸", lat: 44.7866, lng: 20.4489, zoom: 12, continent: "유럽" },
  { iso: "BIH", country: "보스니아 헤르체고비나", capital: "사라예보", flag: "🇧🇦", lat: 43.8563, lng: 18.4131, zoom: 12, continent: "유럽" },
  { iso: "MNE", country: "몬테네그로", capital: "포드고리차", flag: "🇲🇪", lat: 42.4304, lng: 19.2594, zoom: 12, continent: "유럽" },
  { iso: "ALB", country: "알바니아", capital: "티라나", flag: "🇦🇱", lat: 41.3275, lng: 19.8187, zoom: 12, continent: "유럽" },
  { iso: "MKD", country: "북마케도니아", capital: "스코페", flag: "🇲🇰", lat: 41.9981, lng: 21.4254, zoom: 12, continent: "유럽" },
  { iso: "KOS", country: "코소보", capital: "프리슈티나", flag: "🇽🇰", lat: 42.6629, lng: 21.1655, zoom: 12, continent: "유럽" },
  { iso: "MDA", country: "몰도바", capital: "키시너우", flag: "🇲🇩", lat: 47.0105, lng: 28.8638, zoom: 12, continent: "유럽" },
  { iso: "UKR", country: "우크라이나", capital: "키이우", flag: "🇺🇦", lat: 50.4501, lng: 30.5234, zoom: 12, continent: "유럽" },
  { iso: "BLR", country: "벨라루스", capital: "민스크", flag: "🇧🇾", lat: 53.9006, lng: 27.559, zoom: 12, continent: "유럽" },
  { iso: "RUS", country: "러시아", capital: "모스크바", flag: "🇷🇺", lat: 55.7558, lng: 37.6173, zoom: 11, continent: "유럽" },
  { iso: "MLT", country: "몰타", capital: "발레타", flag: "🇲🇹", lat: 35.8989, lng: 14.5146, zoom: 13, continent: "유럽" },
  { iso: "MCO", country: "모나코", capital: "모나코", flag: "🇲🇨", lat: 43.7384, lng: 7.4246, zoom: 14, continent: "유럽" },
  { iso: "VAT", country: "바티칸", capital: "바티칸", flag: "🇻🇦", lat: 41.9029, lng: 12.4534, zoom: 15, continent: "유럽" },
  { iso: "SMR", country: "산마리노", capital: "산마리노", flag: "🇸🇲", lat: 43.9356, lng: 12.4473, zoom: 13, continent: "유럽" },
  { iso: "AND", country: "안도라", capital: "안도라라베야", flag: "🇦🇩", lat: 42.5063, lng: 1.5218, zoom: 13, continent: "유럽" },
  { iso: "LIE", country: "리히텐슈타인", capital: "파두츠", flag: "🇱🇮", lat: 47.141, lng: 9.5209, zoom: 13, continent: "유럽" },

  // ── 북미·중미·카리브 (North & Central America) ──
  { iso: "USA", country: "미국", capital: "워싱턴 D.C.", flag: "🇺🇸", lat: 38.9072, lng: -77.0369, zoom: 12, continent: "북미" },
  { iso: "CAN", country: "캐나다", capital: "오타와", flag: "🇨🇦", lat: 45.4215, lng: -75.6972, zoom: 12, continent: "북미" },
  { iso: "MEX", country: "멕시코", capital: "멕시코시티", flag: "🇲🇽", lat: 19.4326, lng: -99.1332, zoom: 12, continent: "북미" },
  { iso: "CUB", country: "쿠바", capital: "아바나", flag: "🇨🇺", lat: 23.1136, lng: -82.3666, zoom: 12, continent: "북미" },
  { iso: "JAM", country: "자메이카", capital: "킹스턴", flag: "🇯🇲", lat: 17.9712, lng: -76.7928, zoom: 12, continent: "북미" },
  { iso: "HTI", country: "아이티", capital: "포르토프랭스", flag: "🇭🇹", lat: 18.5944, lng: -72.3074, zoom: 12, continent: "북미" },
  { iso: "DOM", country: "도미니카 공화국", capital: "산토도밍고", flag: "🇩🇴", lat: 18.4861, lng: -69.9312, zoom: 12, continent: "북미" },
  { iso: "BHS", country: "바하마", capital: "나소", flag: "🇧🇸", lat: 25.0443, lng: -77.3504, zoom: 12, continent: "북미" },
  { iso: "GTM", country: "과테말라", capital: "과테말라시티", flag: "🇬🇹", lat: 14.6349, lng: -90.5069, zoom: 12, continent: "북미" },
  { iso: "BLZ", country: "벨리즈", capital: "벨모판", flag: "🇧🇿", lat: 17.251, lng: -88.759, zoom: 12, continent: "북미" },
  { iso: "HND", country: "온두라스", capital: "테구시갈파", flag: "🇭🇳", lat: 14.0723, lng: -87.1921, zoom: 12, continent: "북미" },
  { iso: "SLV", country: "엘살바도르", capital: "산살바도르", flag: "🇸🇻", lat: 13.6929, lng: -89.2182, zoom: 12, continent: "북미" },
  { iso: "NIC", country: "니카라과", capital: "마나과", flag: "🇳🇮", lat: 12.115, lng: -86.2362, zoom: 12, continent: "북미" },
  { iso: "CRI", country: "코스타리카", capital: "산호세", flag: "🇨🇷", lat: 9.9281, lng: -84.0907, zoom: 12, continent: "북미" },
  { iso: "PAN", country: "파나마", capital: "파나마시티", flag: "🇵🇦", lat: 8.9824, lng: -79.5199, zoom: 12, continent: "북미" },
  { iso: "TTO", country: "트리니다드 토바고", capital: "포트오브스페인", flag: "🇹🇹", lat: 10.6596, lng: -61.5086, zoom: 12, continent: "북미" },
  { iso: "BRB", country: "바베이도스", capital: "브리지타운", flag: "🇧🇧", lat: 13.0969, lng: -59.6145, zoom: 13, continent: "북미" },
  { iso: "LCA", country: "세인트루시아", capital: "캐스트리스", flag: "🇱🇨", lat: 14.0101, lng: -60.9875, zoom: 13, continent: "북미" },
  { iso: "GRD", country: "그레나다", capital: "세인트조지스", flag: "🇬🇩", lat: 12.0561, lng: -61.7488, zoom: 13, continent: "북미" },
  { iso: "ATG", country: "앤티가 바부다", capital: "세인트존스", flag: "🇦🇬", lat: 17.1274, lng: -61.8468, zoom: 13, continent: "북미" },
  { iso: "DMA", country: "도미니카 연방", capital: "로조", flag: "🇩🇲", lat: 15.3017, lng: -61.3881, zoom: 13, continent: "북미" },
  { iso: "KNA", country: "세인트키츠 네비스", capital: "바스테르", flag: "🇰🇳", lat: 17.3026, lng: -62.7177, zoom: 13, continent: "북미" },
  { iso: "VCT", country: "세인트빈센트 그레나딘", capital: "킹스타운", flag: "🇻🇨", lat: 13.1587, lng: -61.2248, zoom: 13, continent: "북미" },

  // ── 남미 (South America) ──
  { iso: "BRA", country: "브라질", capital: "브라질리아", flag: "🇧🇷", lat: -15.7975, lng: -47.8919, zoom: 12, continent: "남미" },
  { iso: "ARG", country: "아르헨티나", capital: "부에노스아이레스", flag: "🇦🇷", lat: -34.6037, lng: -58.3816, zoom: 12, continent: "남미" },
  { iso: "CHL", country: "칠레", capital: "산티아고", flag: "🇨🇱", lat: -33.4489, lng: -70.6693, zoom: 12, continent: "남미" },
  { iso: "PER", country: "페루", capital: "리마", flag: "🇵🇪", lat: -12.0464, lng: -77.0428, zoom: 12, continent: "남미" },
  { iso: "COL", country: "콜롬비아", capital: "보고타", flag: "🇨🇴", lat: 4.711, lng: -74.0721, zoom: 12, continent: "남미" },
  { iso: "ECU", country: "에콰도르", capital: "키토", flag: "🇪🇨", lat: -0.1807, lng: -78.4678, zoom: 12, continent: "남미" },
  { iso: "BOL", country: "볼리비아", capital: "라파스", flag: "🇧🇴", lat: -16.4897, lng: -68.1193, zoom: 12, continent: "남미" },
  { iso: "PRY", country: "파라과이", capital: "아순시온", flag: "🇵🇾", lat: -25.2637, lng: -57.5759, zoom: 12, continent: "남미" },
  { iso: "URY", country: "우루과이", capital: "몬테비데오", flag: "🇺🇾", lat: -34.9011, lng: -56.1645, zoom: 12, continent: "남미" },
  { iso: "VEN", country: "베네수엘라", capital: "카라카스", flag: "🇻🇪", lat: 10.4806, lng: -66.9036, zoom: 12, continent: "남미" },
  { iso: "GUY", country: "가이아나", capital: "조지타운", flag: "🇬🇾", lat: 6.8013, lng: -58.1551, zoom: 12, continent: "남미" },
  { iso: "SUR", country: "수리남", capital: "파라마리보", flag: "🇸🇷", lat: 5.852, lng: -55.2038, zoom: 12, continent: "남미" },

  // ── 아프리카 (Africa) ──
  { iso: "EGY", country: "이집트", capital: "카이로", flag: "🇪🇬", lat: 30.0444, lng: 31.2357, zoom: 12, continent: "아프리카" },
  { iso: "MAR", country: "모로코", capital: "라바트", flag: "🇲🇦", lat: 34.0209, lng: -6.8416, zoom: 12, continent: "아프리카" },
  { iso: "ZAF", country: "남아프리카공화국", capital: "프리토리아", flag: "🇿🇦", lat: -25.7479, lng: 28.2293, zoom: 12, continent: "아프리카" },
  { iso: "KEN", country: "케냐", capital: "나이로비", flag: "🇰🇪", lat: -1.2921, lng: 36.8219, zoom: 12, continent: "아프리카" },
  { iso: "TZA", country: "탄자니아", capital: "도도마", flag: "🇹🇿", lat: -6.163, lng: 35.7516, zoom: 12, continent: "아프리카" },
  { iso: "ETH", country: "에티오피아", capital: "아디스아바바", flag: "🇪🇹", lat: 9.03, lng: 38.74, zoom: 12, continent: "아프리카" },
  { iso: "NGA", country: "나이지리아", capital: "아부자", flag: "🇳🇬", lat: 9.0765, lng: 7.3986, zoom: 12, continent: "아프리카" },
  { iso: "GHA", country: "가나", capital: "아크라", flag: "🇬🇭", lat: 5.6037, lng: -0.187, zoom: 12, continent: "아프리카" },
  { iso: "TUN", country: "튀니지", capital: "튀니스", flag: "🇹🇳", lat: 36.8065, lng: 10.1815, zoom: 12, continent: "아프리카" },
  { iso: "DZA", country: "알제리", capital: "알제", flag: "🇩🇿", lat: 36.7538, lng: 3.0588, zoom: 12, continent: "아프리카" },
  { iso: "LBY", country: "리비아", capital: "트리폴리", flag: "🇱🇾", lat: 32.8872, lng: 13.1913, zoom: 12, continent: "아프리카" },
  { iso: "SDN", country: "수단", capital: "하르툼", flag: "🇸🇩", lat: 15.5007, lng: 32.5599, zoom: 12, continent: "아프리카" },
  { iso: "SDS", country: "남수단", capital: "주바", flag: "🇸🇸", lat: 4.8594, lng: 31.5713, zoom: 12, continent: "아프리카" },
  { iso: "SEN", country: "세네갈", capital: "다카르", flag: "🇸🇳", lat: 14.7167, lng: -17.4677, zoom: 12, continent: "아프리카" },
  { iso: "CIV", country: "코트디부아르", capital: "야무수크로", flag: "🇨🇮", lat: 6.8276, lng: -5.2893, zoom: 12, continent: "아프리카" },
  { iso: "CMR", country: "카메룬", capital: "야운데", flag: "🇨🇲", lat: 3.848, lng: 11.5021, zoom: 12, continent: "아프리카" },
  { iso: "UGA", country: "우간다", capital: "캄팔라", flag: "🇺🇬", lat: 0.3476, lng: 32.5825, zoom: 12, continent: "아프리카" },
  { iso: "RWA", country: "르완다", capital: "키갈리", flag: "🇷🇼", lat: -1.9441, lng: 30.0619, zoom: 12, continent: "아프리카" },
  { iso: "BDI", country: "부룬디", capital: "기테가", flag: "🇧🇮", lat: -3.4264, lng: 29.9306, zoom: 12, continent: "아프리카" },
  { iso: "COD", country: "콩고민주공화국", capital: "킨샤사", flag: "🇨🇩", lat: -4.4419, lng: 15.2663, zoom: 12, continent: "아프리카" },
  { iso: "COG", country: "콩고공화국", capital: "브라자빌", flag: "🇨🇬", lat: -4.2634, lng: 15.2429, zoom: 12, continent: "아프리카" },
  { iso: "AGO", country: "앙골라", capital: "루안다", flag: "🇦🇴", lat: -8.839, lng: 13.2894, zoom: 12, continent: "아프리카" },
  { iso: "NAM", country: "나미비아", capital: "빈트후크", flag: "🇳🇦", lat: -22.5609, lng: 17.0658, zoom: 12, continent: "아프리카" },
  { iso: "BWA", country: "보츠와나", capital: "가보로네", flag: "🇧🇼", lat: -24.6282, lng: 25.9231, zoom: 12, continent: "아프리카" },
  { iso: "ZWE", country: "짐바브웨", capital: "하라레", flag: "🇿🇼", lat: -17.8252, lng: 31.0335, zoom: 12, continent: "아프리카" },
  { iso: "ZMB", country: "잠비아", capital: "루사카", flag: "🇿🇲", lat: -15.3875, lng: 28.3228, zoom: 12, continent: "아프리카" },
  { iso: "MWI", country: "말라위", capital: "릴롱궤", flag: "🇲🇼", lat: -13.9626, lng: 33.7741, zoom: 12, continent: "아프리카" },
  { iso: "MOZ", country: "모잠비크", capital: "마푸투", flag: "🇲🇿", lat: -25.9692, lng: 32.5732, zoom: 12, continent: "아프리카" },
  { iso: "MDG", country: "마다가스카르", capital: "안타나나리보", flag: "🇲🇬", lat: -18.8792, lng: 47.5079, zoom: 12, continent: "아프리카" },
  { iso: "MUS", country: "모리셔스", capital: "포트루이스", flag: "🇲🇺", lat: -20.1609, lng: 57.5012, zoom: 12, continent: "아프리카" },
  { iso: "SYC", country: "세이셸", capital: "빅토리아", flag: "🇸🇨", lat: -4.6191, lng: 55.4513, zoom: 13, continent: "아프리카" },
  { iso: "COM", country: "코모로", capital: "모로니", flag: "🇰🇲", lat: -11.7172, lng: 43.2473, zoom: 13, continent: "아프리카" },
  { iso: "SWZ", country: "에스와티니", capital: "음바바네", flag: "🇸🇿", lat: -26.3054, lng: 31.1367, zoom: 12, continent: "아프리카" },
  { iso: "LSO", country: "레소토", capital: "마세루", flag: "🇱🇸", lat: -29.3151, lng: 27.4869, zoom: 12, continent: "아프리카" },
  { iso: "MLI", country: "말리", capital: "바마코", flag: "🇲🇱", lat: 12.6392, lng: -8.0029, zoom: 12, continent: "아프리카" },
  { iso: "NER", country: "니제르", capital: "니아메", flag: "🇳🇪", lat: 13.5116, lng: 2.1254, zoom: 12, continent: "아프리카" },
  { iso: "TCD", country: "차드", capital: "은자메나", flag: "🇹🇩", lat: 12.1348, lng: 15.0557, zoom: 12, continent: "아프리카" },
  { iso: "BFA", country: "부르키나파소", capital: "와가두구", flag: "🇧🇫", lat: 12.3714, lng: -1.5197, zoom: 12, continent: "아프리카" },
  { iso: "MRT", country: "모리타니", capital: "누악쇼트", flag: "🇲🇷", lat: 18.0735, lng: -15.9582, zoom: 12, continent: "아프리카" },
  { iso: "GMB", country: "감비아", capital: "반줄", flag: "🇬🇲", lat: 13.4549, lng: -16.579, zoom: 12, continent: "아프리카" },
  { iso: "GIN", country: "기니", capital: "코나크리", flag: "🇬🇳", lat: 9.6412, lng: -13.5784, zoom: 12, continent: "아프리카" },
  { iso: "GNB", country: "기니비사우", capital: "비사우", flag: "🇬🇼", lat: 11.8817, lng: -15.6178, zoom: 12, continent: "아프리카" },
  { iso: "SLE", country: "시에라리온", capital: "프리타운", flag: "🇸🇱", lat: 8.4657, lng: -13.2317, zoom: 12, continent: "아프리카" },
  { iso: "LBR", country: "라이베리아", capital: "몬로비아", flag: "🇱🇷", lat: 6.3156, lng: -10.8074, zoom: 12, continent: "아프리카" },
  { iso: "TGO", country: "토고", capital: "로메", flag: "🇹🇬", lat: 6.1319, lng: 1.2228, zoom: 12, continent: "아프리카" },
  { iso: "BEN", country: "베냉", capital: "포르토노보", flag: "🇧🇯", lat: 6.4969, lng: 2.6289, zoom: 12, continent: "아프리카" },
  { iso: "CAF", country: "중앙아프리카공화국", capital: "방기", flag: "🇨🇫", lat: 4.3947, lng: 18.5582, zoom: 12, continent: "아프리카" },
  { iso: "GAB", country: "가봉", capital: "리브르빌", flag: "🇬🇦", lat: 0.4162, lng: 9.4673, zoom: 12, continent: "아프리카" },
  { iso: "GNQ", country: "적도기니", capital: "말라보", flag: "🇬🇶", lat: 3.7504, lng: 8.7371, zoom: 12, continent: "아프리카" },
  { iso: "SOM", country: "소말리아", capital: "모가디슈", flag: "🇸🇴", lat: 2.0469, lng: 45.3182, zoom: 12, continent: "아프리카" },
  { iso: "DJI", country: "지부티", capital: "지부티", flag: "🇩🇯", lat: 11.5886, lng: 43.1456, zoom: 12, continent: "아프리카" },
  { iso: "ERI", country: "에리트레아", capital: "아스마라", flag: "🇪🇷", lat: 15.3229, lng: 38.9251, zoom: 12, continent: "아프리카" },
  { iso: "CPV", country: "카보베르데", capital: "프라이아", flag: "🇨🇻", lat: 14.933, lng: -23.5133, zoom: 13, continent: "아프리카" },
  { iso: "STP", country: "상투메 프린시페", capital: "상투메", flag: "🇸🇹", lat: 0.3365, lng: 6.7273, zoom: 13, continent: "아프리카" },

  // ── 오세아니아 (Oceania) ──
  { iso: "AUS", country: "호주", capital: "캔버라", flag: "🇦🇺", lat: -35.2809, lng: 149.13, zoom: 12, continent: "오세아니아" },
  { iso: "NZL", country: "뉴질랜드", capital: "웰링턴", flag: "🇳🇿", lat: -41.2865, lng: 174.7762, zoom: 12, continent: "오세아니아" },
  { iso: "PNG", country: "파푸아뉴기니", capital: "포트모르즈비", flag: "🇵🇬", lat: -9.4438, lng: 147.1803, zoom: 12, continent: "오세아니아" },
  { iso: "FJI", country: "피지", capital: "수바", flag: "🇫🇯", lat: -18.1416, lng: 178.4419, zoom: 12, continent: "오세아니아" },
  { iso: "SLB", country: "솔로몬 제도", capital: "호니아라", flag: "🇸🇧", lat: -9.4456, lng: 159.9729, zoom: 12, continent: "오세아니아" },
  { iso: "VUT", country: "바누아투", capital: "포트빌라", flag: "🇻🇺", lat: -17.7333, lng: 168.3273, zoom: 12, continent: "오세아니아" },
  { iso: "WSM", country: "사모아", capital: "아피아", flag: "🇼🇸", lat: -13.8507, lng: -171.7514, zoom: 12, continent: "오세아니아" },
  { iso: "TON", country: "통가", capital: "누쿠알로파", flag: "🇹🇴", lat: -21.1393, lng: -175.2049, zoom: 13, continent: "오세아니아" },
  { iso: "PLW", country: "팔라우", capital: "응게룰무드", flag: "🇵🇼", lat: 7.5004, lng: 134.6243, zoom: 13, continent: "오세아니아" },
  { iso: "FSM", country: "미크로네시아 연방", capital: "팔리키르", flag: "🇫🇲", lat: 6.9248, lng: 158.1611, zoom: 13, continent: "오세아니아" },
  { iso: "MHL", country: "마셜 제도", capital: "마주로", flag: "🇲🇭", lat: 7.0897, lng: 171.3803, zoom: 13, continent: "오세아니아" },
  { iso: "KIR", country: "키리바시", capital: "타라와", flag: "🇰🇮", lat: 1.3291, lng: 172.979, zoom: 13, continent: "오세아니아" },
  { iso: "NRU", country: "나우루", capital: "야렌", flag: "🇳🇷", lat: -0.5477, lng: 166.9209, zoom: 14, continent: "오세아니아" },
  { iso: "TUV", country: "투발루", capital: "푸나푸티", flag: "🇹🇻", lat: -8.5211, lng: 179.1962, zoom: 13, continent: "오세아니아" },
];

export interface CountryMajorCity {
  country: string;
  city: string;
  lat: number;
  lng: number;
  zoom: number;
}

/**
 * Additional medium-to-large regional cities beyond national capitals.
 */
export const COUNTRY_MAJOR_CITIES: CountryMajorCity[] = [
  // ── 영국 (United Kingdom) 주요 도시 48곳 (런던·에든버러 포함 총 50곳) ──
  { country: "영국", city: "맨체스터", lat: 53.4808, lng: -2.2426, zoom: 12 },
  { country: "영국", city: "버밍엄", lat: 52.4862, lng: -1.8904, zoom: 12 },
  { country: "영국", city: "리버풀", lat: 53.4084, lng: -2.9916, zoom: 12 },
  { country: "영국", city: "브리스톨", lat: 51.4545, lng: -2.5879, zoom: 12 },
  { country: "영국", city: "글래스고", lat: 55.8642, lng: -4.2518, zoom: 12 },
  { country: "영국", city: "카디프", lat: 51.4816, lng: -3.1791, zoom: 12 },
  { country: "영국", city: "벨파스트", lat: 54.5973, lng: -5.9301, zoom: 12 },
  { country: "영국", city: "리즈", lat: 53.8008, lng: -1.5491, zoom: 12 },
  { country: "영국", city: "셰필드", lat: 53.3811, lng: -1.4701, zoom: 12 },
  { country: "영국", city: "뉴캐슬", lat: 54.9783, lng: -1.6178, zoom: 12 },
  { country: "영국", city: "옥스퍼드", lat: 51.752, lng: -1.2577, zoom: 13 },
  { country: "영국", city: "케임브리지", lat: 52.2053, lng: 0.1218, zoom: 13 },
  { country: "영국", city: "브라이튼", lat: 50.8225, lng: -0.1372, zoom: 13 },
  { country: "영국", city: "바스", lat: 51.3758, lng: -2.3599, zoom: 13 },
  { country: "영국", city: "요크", lat: 53.9591, lng: -1.0815, zoom: 13 },
  { country: "영국", city: "노팅엄", lat: 52.9548, lng: -1.1581, zoom: 12 },
  { country: "영국", city: "레스터", lat: 52.6369, lng: -1.1398, zoom: 12 },
  { country: "영국", city: "사우샘프턴", lat: 50.9097, lng: -1.4044, zoom: 12 },
  { country: "영국", city: "애버딘", lat: 57.1497, lng: -2.0943, zoom: 12 },
  { country: "영국", city: "인버네스", lat: 57.4778, lng: -4.2247, zoom: 12 },
  { country: "영국", city: "포츠머스", lat: 50.8198, lng: -1.088, zoom: 12 },
  { country: "영국", city: "플리머스", lat: 50.3755, lng: -4.1427, zoom: 12 },
  { country: "영국", city: "본머스", lat: 50.7192, lng: -1.8808, zoom: 12 },
  { country: "영국", city: "엑서터", lat: 50.7184, lng: -3.5339, zoom: 13 },
  { country: "영국", city: "레딩", lat: 51.4543, lng: -0.9781, zoom: 12 },
  { country: "영국", city: "캔터베리", lat: 51.2802, lng: 1.0789, zoom: 13 },
  { country: "영국", city: "윈체스터", lat: 51.0632, lng: -1.308, zoom: 13 },
  { country: "영국", city: "솔즈베리", lat: 51.0688, lng: -1.7945, zoom: 13 },
  { country: "영국", city: "윈저", lat: 51.4839, lng: -0.6044, zoom: 13 },
  { country: "영국", city: "길퍼드", lat: 51.2362, lng: -0.5704, zoom: 13 },
  { country: "영국", city: "첼트넘", lat: 51.8994, lng: -2.0783, zoom: 13 },
  { country: "영국", city: "글로스터", lat: 51.8642, lng: -2.2382, zoom: 13 },
  { country: "영국", city: "노리치", lat: 52.6309, lng: 1.2974, zoom: 12 },
  { country: "영국", city: "피터버러", lat: 52.5695, lng: -0.2405, zoom: 12 },
  { country: "영국", city: "밀턴케인스", lat: 52.0406, lng: -0.7594, zoom: 12 },
  { country: "영국", city: "코번트리", lat: 52.4068, lng: -1.5197, zoom: 12 },
  { country: "영국", city: "더비", lat: 52.9225, lng: -1.4746, zoom: 12 },
  { country: "영국", city: "링컨", lat: 53.2307, lng: -0.5406, zoom: 13 },
  { country: "영국", city: "스트랫퍼드어폰에이번", lat: 52.1917, lng: -1.7083, zoom: 13 },
  { country: "영국", city: "울버햄프턴", lat: 52.5862, lng: -2.1288, zoom: 12 },
  { country: "영국", city: "체스터", lat: 53.1934, lng: -2.8931, zoom: 13 },
  { country: "영국", city: "더럼", lat: 54.7753, lng: -1.5849, zoom: 13 },
  { country: "영국", city: "킹스턴어폰헐", lat: 53.7457, lng: -0.3367, zoom: 12 },
  { country: "영국", city: "브래드퍼드", lat: 53.796, lng: -1.7594, zoom: 12 },
  { country: "영국", city: "블랙풀", lat: 53.8175, lng: -3.0357, zoom: 12 },
  { country: "영국", city: "던디", lat: 56.462, lng: -2.9707, zoom: 12 },
  { country: "영국", city: "스완지", lat: 51.6214, lng: -3.9436, zoom: 12 },
  { country: "영국", city: "데리", lat: 54.9966, lng: -7.3086, zoom: 12 },
];

export const WORLD_COUNTRY_FLAGS: Record<string, string> = Object.fromEntries(
  WORLD_COUNTRY_CAPITALS.map((c) => [c.country, c.flag])
);

export const WORLD_CAPITAL_COORDS: Record<string, { lat: number; lng: number; zoom: number }> = {
  ...Object.fromEntries(
    WORLD_COUNTRY_CAPITALS.map((c) => [
      c.capital,
      { lat: c.lat, lng: c.lng, zoom: c.zoom },
    ])
  ),
  ...Object.fromEntries(
    COUNTRY_MAJOR_CITIES.map((c) => [
      c.city,
      { lat: c.lat, lng: c.lng, zoom: c.zoom },
    ])
  ),
};

export const WORLD_ISO_TO_NAME_KO: Record<string, string> = Object.fromEntries(
  WORLD_COUNTRY_CAPITALS.map((c) => [c.iso, c.country])
);
