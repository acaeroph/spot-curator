import { promises as fs } from "fs";
import path from "path";
import type { Category, Course, DatabaseSchema, Spot } from "@/types";
import { rankCitySpots } from "@/lib/popularityRank";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const GLOBAL_DIR = path.join(DATA_DIR, "global");

/**
 * Compact tuple format for ultra-fast, low-memory storage of 200,000+ global spots:
 * [id, title, desc, catIdx(0=travel,1=food,2=beauty), srcIdx(0=instagram,1=xiaohongshu),
 *  country, city, lat, lng, subtype, searchKey, imagePathOrUrl]
 */
type CompactSpotTuple = [
  string, // 0: id
  string, // 1: title
  string, // 2: short description
  number, // 3: category index (0: travel, 1: food, 2: beauty)
  number, // 4: source index (0: instagram, 1: xiaohongshu)
  string, // 5: country
  string, // 6: city
  number, // 7: lat
  number, // 8: lng
  string, // 9: subtype
  string, // 10: search keyword (zh for xhs, en for ig)
  string, // 11: image filename (Commons Special:FilePath suffix) or full https URL or ""
];

interface CompactShardFile {
  v: 1;
  rows: CompactSpotTuple[];
}

const CAT_BY_IDX: Category[] = ["travel", "food", "beauty"];

function expandCompactTuple(row: CompactSpotTuple): Spot {
  const [id, title, desc, catIdx, srcIdx, country, city, lat, lng, subtype, searchKey, imgRaw] = row;
  const category: Category = CAT_BY_IDX[catIdx] ?? "travel";
  const source = srcIdx === 1 ? "xiaohongshu" : "instagram";
  const sourceUrl =
    source === "xiaohongshu"
      ? `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(searchKey || title)}`
      : `https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(searchKey || `${title} ${city}`)}`;

  let imageUrl = "";
  if (imgRaw) {
    if (imgRaw.startsWith("http://") || imgRaw.startsWith("https://") || imgRaw.startsWith("/")) {
      imageUrl = imgRaw;
    } else {
      imageUrl = `https://commons.wikimedia.org/wiki/Special:FilePath/${imgRaw}?width=900`;
    }
  }

  const subtitle = desc
    ? `${city} 대표 ${subtype} · ${desc.slice(0, 68)}`
    : `${city}에서 손꼽히는 인기 ${subtype}`;

  const summary =
    category === "food"
      ? [
          `${city} 여행자들이 즐겨 찾는 대표 ${subtype} 스팟입니다.`,
          desc || `${city} 중심권과 연계해 들르기 좋은 미식·휴식 명소입니다.`,
          "방문 전 현지 영업시간과 휴무일, 웨이팅 여부를 미리 확인하면 편리합니다.",
        ]
      : category === "beauty"
        ? [
            subtype.includes("쇼핑")
              ? `${city}에서 꼭 들러야 할 대표 ${subtype} 스팟입니다.`
              : `${city}에서 꼭 들러야 할 대표 ${subtype} 쇼핑 스팟입니다.`,
            desc || `${city} 핵심 상권·쇼핑 구역에 자리한 인기 공간입니다.`,
            "시즌별 한정 아이템이나 택스 리펀드(면세) 가능 여부를 확인하고 방문하세요.",
          ]
        : [
            `${city} 여행에서 빼놓을 수 없는 대표 ${subtype} 명소입니다.`,
            desc || `${city}의 역사와 풍경을 한눈에 담아갈 수 있는 핵심 스팟입니다.`,
            "주변 산책 코스·맛집과 묶어 반나절 일정으로 즐기기에 좋습니다.",
          ];

  const highlights =
    category === "food"
      ? [subtype, `${city} 미식`, "로컬 분위기"]
      : category === "beauty"
        ? [subtype, `${city} 쇼핑`, "인기 스팟"]
        : [subtype, `${city} 필수 코스`, "포토 스팟"];

  const tips =
    category === "food"
      ? "인기 시간대에는 대기가 생길 수 있어 오픈 직후 또는 식사 피크 전후 방문을 추천합니다."
      : category === "beauty"
        ? "주말 오후에는 혼잡할 수 있어 평일 오전~이른 오후 방문이 여유롭습니다."
        : "오전 일찍 또는 해 질 녘 시간대에 방문하면 한적하게 둘러보고 사진도 잘 나옵니다.";

  const tags = [city, subtype, category === "food" ? "맛집" : category === "beauty" ? "쇼핑" : "명소"];

  return {
    id,
    title,
    subtitle,
    category,
    source,
    sourceUrl,
    authorHandle: "",
    country,
    city,
    district: "",
    address: `${title}, ${city}, ${country}`,
    lat,
    lng,
    summary,
    highlights,
    tips,
    priceRange: "",
    tags,
    imageUrl,
    savedCount: 0,
    createdAt: "2026-12-24T00:00:00.000Z",
  };
}

type StoredEntry = { kind: "spot"; spot: Spot } | { kind: "tuple"; row: CompactSpotTuple };

function materialize(entry: StoredEntry): Spot {
  return entry.kind === "spot" ? entry.spot : expandCompactTuple(entry.row);
}

interface CombinedIndex {
  db: DatabaseSchema;
  entriesByCity: Map<string, StoredEntry[]>;
  entryById: Map<string, StoredEntry>;
  citySpotCounts: Record<string, number>;
  signature: string;
}

let indexCache: CombinedIndex | null = null;
let lastStatCheckMs = 0;
const STAT_CHECK_TTL_MS = 3000;

async function computeSignature(): Promise<string> {
  const parts: string[] = [];
  try {
    const st = await fs.stat(DB_PATH);
    parts.push(`db:${st.mtimeMs}:${st.size}`);
  } catch {
    parts.push("db:missing");
  }
  try {
    const entries = (await fs.readdir(GLOBAL_DIR)).filter((f) => f.endsWith(".json")).sort();
    for (const file of entries) {
      const st = await fs.stat(path.join(GLOBAL_DIR, file));
      parts.push(`${file}:${st.mtimeMs}:${st.size}`);
    }
  } catch {
    // data/global does not exist yet
  }
  return parts.join("|");
}

async function readPrimaryDbFromDisk(): Promise<DatabaseSchema> {
  try {
    const raw = await fs.readFile(DB_PATH, "utf-8");
    const parsed = JSON.parse(raw) as DatabaseSchema;
    return {
      spots: Array.isArray(parsed.spots) ? parsed.spots : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
    };
  } catch {
    return { spots: [], courses: [] };
  }
}

async function rebuildIndex(sig?: string): Promise<CombinedIndex> {
  const [signature, db] = await Promise.all([
    sig ? Promise.resolve(sig) : computeSignature(),
    readPrimaryDbFromDisk(),
  ]);

  const entryById = new Map<string, StoredEntry>();
  const entriesByCity = new Map<string, StoredEntry[]>();

  const addSpotEntry = (s: Spot) => {
    if (!s || !s.id || entryById.has(s.id)) return;
    const entry: StoredEntry = { kind: "spot", spot: s };
    entryById.set(s.id, entry);
    const arr = entriesByCity.get(s.city);
    if (arr) arr.push(entry);
    else entriesByCity.set(s.city, [entry]);
  };

  const addTupleEntry = (row: CompactSpotTuple) => {
    const id = row[0];
    const city = row[6];
    if (!id || !city || entryById.has(id)) return;
    const entry: StoredEntry = { kind: "tuple", row };
    entryById.set(id, entry);
    const arr = entriesByCity.get(city);
    if (arr) arr.push(entry);
    else entriesByCity.set(city, [entry]);
  };

  // 1. Primary db.json takes highest precedence
  for (const s of db.spots) addSpotEntry(s);

  // 2. Global shards (curated_trendy.json first, then compact & standard shards)
  try {
    const files = (await fs.readdir(GLOBAL_DIR))
      .filter((f) => f.endsWith(".json"))
      .sort((a, b) => {
        if (a === "curated_trendy.json") return -1;
        if (b === "curated_trendy.json") return 1;
        return a.localeCompare(b);
      });

    for (const file of files) {
      try {
        const raw = await fs.readFile(path.join(GLOBAL_DIR, file), "utf-8");
        const parsed = JSON.parse(raw) as Spot[] | { spots?: Spot[] } | CompactShardFile;
        if (parsed && !Array.isArray(parsed) && "v" in parsed && parsed.v === 1 && Array.isArray(parsed.rows)) {
          for (const row of parsed.rows) addTupleEntry(row);
        } else if (Array.isArray(parsed)) {
          for (const s of parsed) addSpotEntry(s);
        } else if (parsed && "spots" in parsed && Array.isArray(parsed.spots)) {
          for (const s of parsed.spots) addSpotEntry(s);
        }
      } catch {
        // Skip malformed shard gracefully
      }
    }
  } catch {
    // data/global missing
  }

  const citySpotCounts: Record<string, number> = {};
  for (const [city, arr] of entriesByCity.entries()) {
    citySpotCounts[city] = arr.length;
  }

  indexCache = {
    db,
    entriesByCity,
    entryById,
    citySpotCounts,
    signature,
  };
  lastStatCheckMs = Date.now();
  return indexCache;
}

async function getIndex(): Promise<CombinedIndex> {
  const now = Date.now();
  if (indexCache && now - lastStatCheckMs < STAT_CHECK_TTL_MS) {
    return indexCache;
  }
  const sig = await computeSignature();
  if (indexCache && indexCache.signature === sig) {
    lastStatCheckMs = now;
    return indexCache;
  }
  return rebuildIndex(sig);
}

async function writePrimaryDbToDisk(db: DatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${DB_PATH}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(db, null, 2), "utf-8");
  await fs.rename(tempPath, DB_PATH);
  indexCache = null;
  await rebuildIndex();
}

export async function getDb(): Promise<DatabaseSchema> {
  const idx = await getIndex();
  const allSpots: Spot[] = [];
  for (const entry of idx.entryById.values()) {
    allSpots.push(materialize(entry));
  }
  return {
    spots: allSpots,
    courses: idx.db.courses,
  };
}

export async function getSpots(): Promise<Spot[]> {
  const idx = await getIndex();
  const allSpots: Spot[] = [];
  for (const entry of idx.entryById.values()) {
    allSpots.push(materialize(entry));
  }
  return allSpots;
}

export async function getSpotsByCity(city: string): Promise<Spot[]> {
  const idx = await getIndex();
  if (!city || city === "전체") return getSpots();
  const entries = idx.entriesByCity.get(city);
  if (!entries) return [];
  return rankCitySpots(entries.map(materialize));
}

export async function getSpotsByIds(ids: string[]): Promise<Spot[]> {
  const idx = await getIndex();
  const result: Spot[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    const entry = idx.entryById.get(id);
    if (entry) {
      seen.add(id);
      result.push(materialize(entry));
    }
  }
  return result;
}

export async function getCitySpotCounts(): Promise<Record<string, number>> {
  const idx = await getIndex();
  return idx.citySpotCounts;
}

/**
 * Fast global search across all 200,000+ spots without materializing non-matching tuples.
 * Prioritizes curated db/trendy spots and title matches, returning at most `limit` Spots.
 */
export async function searchGlobalSpots(
  rawQuery: string,
  options: { limit?: number; category?: string | null; excludeCity?: string | null } = {}
): Promise<Spot[]> {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const limit = Math.max(1, Math.min(options.limit ?? 24, 60));
  const category = options.category && options.category !== "all" ? options.category : null;
  const excludeCity = options.excludeCity || null;

  const idx = await getIndex();
  const scored: { entry: StoredEntry; score: number }[] = [];

  for (const entry of idx.entryById.values()) {
    if (entry.kind === "spot") {
      const s = entry.spot;
      if (category && s.category !== category) continue;
      if (excludeCity && s.city === excludeCity) continue;
      const titleL = s.title.toLowerCase();
      let score = 0;
      if (titleL === q) score = 200;
      else if (titleL.startsWith(q)) score = 160;
      else if (titleL.includes(q)) score = 130;
      else {
        const hay = `${s.subtitle} ${s.city} ${s.country} ${s.district ?? ""} ${s.tags.join(" ")} ${s.highlights.join(" ")}`.toLowerCase();
        if (hay.includes(q)) score = 85;
      }
      if (score > 0) {
        if (s.imageUrl) score += 12;
        scored.push({ entry, score: score + 25 }); // Curated boost
      }
    } else {
      const row = entry.row;
      const cat = CAT_BY_IDX[row[3]] ?? "travel";
      if (category && cat !== category) continue;
      if (excludeCity && row[6] === excludeCity) continue;
      const titleL = row[1].toLowerCase();
      let score = 0;
      if (titleL === q) score = 180;
      else if (titleL.startsWith(q)) score = 140;
      else if (titleL.includes(q)) score = 110;
      else if (
        row[2].toLowerCase().includes(q) ||
        row[9].toLowerCase().includes(q) ||
        row[10].toLowerCase().includes(q)
      ) {
        score = 65;
      }
      if (score > 0) {
        if (row[11]) score += 10;
        scored.push({ entry, score });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => materialize(x.entry));
}

export async function addSpot(spot: Spot): Promise<Spot> {
  const db = await readPrimaryDbFromDisk();
  const nextDb: DatabaseSchema = {
    ...db,
    spots: [spot, ...db.spots],
  };
  await writePrimaryDbToDisk(nextDb);
  return spot;
}

export async function addSpotsBatch(newSpots: Spot[]): Promise<Spot[]> {
  const db = await readPrimaryDbFromDisk();
  const existingIds = new Set(db.spots.map((s) => s.id));
  const uniqueNew = newSpots.filter((s) => !existingIds.has(s.id));
  const nextDb: DatabaseSchema = {
    ...db,
    spots: [...uniqueNew, ...db.spots],
  };
  await writePrimaryDbToDisk(nextDb);
  return uniqueNew;
}

export async function updateSpotImage(id: string, imageUrl: string): Promise<Spot | null> {
  const db = await readPrimaryDbFromDisk();
  let updated: Spot | null = null;
  const nextSpots = db.spots.map((s) => {
    if (s.id === id) {
      updated = { ...s, imageUrl };
      return updated;
    }
    return s;
  });
  if (!updated) return null;
  await writePrimaryDbToDisk({ ...db, spots: nextSpots });
  return updated;
}

export async function deleteSpot(id: string): Promise<boolean> {
  const db = await readPrimaryDbFromDisk();
  const filtered = db.spots.filter((s) => s.id !== id);
  if (filtered.length === db.spots.length) return false;
  const nextCourses = db.courses.map((c) => ({
    ...c,
    spotIds: c.spotIds.filter((sid) => sid !== id),
  }));
  await writePrimaryDbToDisk({ spots: filtered, courses: nextCourses });
  return true;
}

export async function getCourses(): Promise<Course[]> {
  const idx = await getIndex();
  return idx.db.courses;
}

export async function addCourse(course: Course): Promise<Course> {
  const db = await readPrimaryDbFromDisk();
  const nextDb: DatabaseSchema = {
    ...db,
    courses: [course, ...db.courses],
  };
  await writePrimaryDbToDisk(nextDb);
  return course;
}

export async function deleteCourse(id: string): Promise<boolean> {
  const db = await readPrimaryDbFromDisk();
  const filtered = db.courses.filter((c) => c.id !== id);
  if (filtered.length === db.courses.length) return false;
  await writePrimaryDbToDisk({ ...db, courses: filtered });
  return true;
}
