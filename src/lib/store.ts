import { promises as fs } from "fs";
import path from "path";
import type { Course, DatabaseSchema, Spot } from "@/types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");

let memoryCache: DatabaseSchema | null = null;
let cachedMtimeMs = 0;

async function readDbFromDisk(): Promise<DatabaseSchema> {
  try {
    const [stat, raw] = await Promise.all([
      fs.stat(DB_PATH),
      fs.readFile(DB_PATH, "utf-8"),
    ]);
    const parsed = JSON.parse(raw) as DatabaseSchema;
    memoryCache = {
      spots: Array.isArray(parsed.spots) ? parsed.spots : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
    };
    cachedMtimeMs = stat.mtimeMs;
    return memoryCache;
  } catch {
    const empty: DatabaseSchema = { spots: [], courses: [] };
    memoryCache = empty;
    cachedMtimeMs = 0;
    return empty;
  }
}

async function writeDbToDisk(db: DatabaseSchema): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempPath = `${DB_PATH}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(db, null, 2), "utf-8");
  await fs.rename(tempPath, DB_PATH);
  const stat = await fs.stat(DB_PATH);
  memoryCache = db;
  cachedMtimeMs = stat.mtimeMs;
}

export async function getDb(): Promise<DatabaseSchema> {
  if (memoryCache) {
    try {
      const stat = await fs.stat(DB_PATH);
      if (stat.mtimeMs === cachedMtimeMs) {
        return memoryCache;
      }
    } catch {
      return memoryCache;
    }
  }
  return readDbFromDisk();
}

export async function getSpots(): Promise<Spot[]> {
  const db = await getDb();
  return db.spots;
}

export async function addSpot(spot: Spot): Promise<Spot> {
  const db = await getDb();
  const nextDb: DatabaseSchema = {
    ...db,
    spots: [spot, ...db.spots],
  };
  await writeDbToDisk(nextDb);
  return spot;
}

export async function addSpotsBatch(newSpots: Spot[]): Promise<Spot[]> {
  const db = await getDb();
  const existingIds = new Set(db.spots.map((s) => s.id));
  const uniqueNew = newSpots.filter((s) => !existingIds.has(s.id));
  const nextDb: DatabaseSchema = {
    ...db,
    spots: [...uniqueNew, ...db.spots],
  };
  await writeDbToDisk(nextDb);
  return uniqueNew;
}

export async function updateSpotImage(id: string, imageUrl: string): Promise<Spot | null> {
  const db = await getDb();
  let updated: Spot | null = null;
  const nextSpots = db.spots.map((s) => {
    if (s.id === id) {
      updated = { ...s, imageUrl };
      return updated;
    }
    return s;
  });
  if (!updated) return null;
  await writeDbToDisk({ ...db, spots: nextSpots });
  return updated;
}

export async function deleteSpot(id: string): Promise<boolean> {
  const db = await getDb();
  const filtered = db.spots.filter((s) => s.id !== id);
  if (filtered.length === db.spots.length) return false;
  const nextCourses = db.courses.map((c) => ({
    ...c,
    spotIds: c.spotIds.filter((sid) => sid !== id),
  }));
  await writeDbToDisk({ spots: filtered, courses: nextCourses });
  return true;
}

export async function getCourses(): Promise<Course[]> {
  const db = await getDb();
  return db.courses;
}

export async function addCourse(course: Course): Promise<Course> {
  const db = await getDb();
  const nextDb: DatabaseSchema = {
    ...db,
    courses: [course, ...db.courses],
  };
  await writeDbToDisk(nextDb);
  return course;
}

export async function deleteCourse(id: string): Promise<boolean> {
  const db = await getDb();
  const filtered = db.courses.filter((c) => c.id !== id);
  if (filtered.length === db.courses.length) return false;
  await writeDbToDisk({ ...db, courses: filtered });
  return true;
}
