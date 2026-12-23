import { promises as fs } from "fs";
import path from "path";
import type { Course, DatabaseSchema, Spot } from "@/types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const GLOBAL_DIR = path.join(DATA_DIR, "global");

interface CombinedIndex {
  db: DatabaseSchema;
  allSpots: Spot[];
  spotsByCity: Map<string, Spot[]>;
  spotsById: Map<string, Spot>;
  citySpotCounts: Record<string, number>;
  signature: string;
}

let indexCache: CombinedIndex | null = null;
let lastStatCheckMs = 0;
const STAT_CHECK_TTL_MS = 2000;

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

async function readGlobalShardSpots(): Promise<Spot[]> {
  try {
    const entries = (await fs.readdir(GLOBAL_DIR))
      .filter((f) => f.endsWith(".json"))
      .sort((a, b) => {
        if (a === "curated_trendy.json") return -1;
        if (b === "curated_trendy.json") return 1;
        return a.localeCompare(b);
      });
    if (entries.length === 0) return [];
    const results = await Promise.all(
      entries.map(async (file) => {
        try {
          const raw = await fs.readFile(path.join(GLOBAL_DIR, file), "utf-8");
          const parsed = JSON.parse(raw) as Spot[] | { spots?: Spot[] };
          if (Array.isArray(parsed)) return parsed;
          if (parsed && Array.isArray(parsed.spots)) return parsed.spots;
          return [];
        } catch {
          return [];
        }
      })
    );
    return results.flat();
  } catch {
    return [];
  }
}

async function rebuildIndex(sig?: string): Promise<CombinedIndex> {
  const [signature, db, shardSpots] = await Promise.all([
    sig ? Promise.resolve(sig) : computeSignature(),
    readPrimaryDbFromDisk(),
    readGlobalShardSpots(),
  ]);

  const spotsById = new Map<string, Spot>();
  const spotsByCity = new Map<string, Spot[]>();
  const allSpots: Spot[] = [];

  const ingest = (list: Spot[]) => {
    for (const s of list) {
      if (!s || !s.id || spotsById.has(s.id)) continue;
      spotsById.set(s.id, s);
      allSpots.push(s);
      const arr = spotsByCity.get(s.city);
      if (arr) {
        arr.push(s);
      } else {
        spotsByCity.set(s.city, [s]);
      }
    }
  };

  // Primary db.json takes precedence over global shards
  ingest(db.spots);
  ingest(shardSpots);

  const citySpotCounts: Record<string, number> = {};
  for (const [city, arr] of spotsByCity.entries()) {
    citySpotCounts[city] = arr.length;
  }

  indexCache = {
    db,
    allSpots,
    spotsByCity,
    spotsById,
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
  return {
    spots: idx.allSpots,
    courses: idx.db.courses,
  };
}

export async function getSpots(): Promise<Spot[]> {
  const idx = await getIndex();
  return idx.allSpots;
}

export async function getSpotsByCity(city: string): Promise<Spot[]> {
  const idx = await getIndex();
  if (!city || city === "전체") return idx.allSpots;
  return idx.spotsByCity.get(city) ?? [];
}

export async function getSpotsByIds(ids: string[]): Promise<Spot[]> {
  const idx = await getIndex();
  const result: Spot[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    const spot = idx.spotsById.get(id);
    if (spot) {
      seen.add(id);
      result.push(spot);
    }
  }
  return result;
}

export async function getCitySpotCounts(): Promise<Record<string, number>> {
  const idx = await getIndex();
  return idx.citySpotCounts;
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
