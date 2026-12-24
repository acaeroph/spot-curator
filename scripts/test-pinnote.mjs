import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BASE_URL = process.env.PINNOTE_TEST_URL || "http://localhost:3000";

test("Dataset integrity: 200,000+ global spots, valid coords, zero dup IDs, zero dup images, zero Yasukuni/forbid words", () => {
  const db = JSON.parse(fs.readFileSync(path.join(ROOT, "data/db.json"), "utf8"));
  const curated = JSON.parse(
    fs.readFileSync(path.join(ROOT, "data/global/curated_trendy.json"), "utf8")
  );
  const shardFiles = fs
    .readdirSync(path.join(ROOT, "data/global"))
    .filter((f) => /^c_\d+\.json$/.test(f))
    .sort();

  assert.ok(shardFiles.length >= 10, "Expected at least 10 compact shard files");

  const FORBID_RE = /(샤오홍슈|인스타|틱톡|SNS|바이럴|좋아요|릴스)/i;
  const BLOCK_RE = /(yasukuni|야스쿠니|yushukan|유슈칸|closed landfill)/i;

  const seenIds = new Set();
  const seenImages = new Set();
  const cityCounts = new Map();
  let total = 0;

  const checkSpotObj = (s, checkForbid) => {
    total += 1;
    assert.ok(s.id && !seenIds.has(s.id), `Duplicate or empty id: ${s.id}`);
    seenIds.add(s.id);
    assert.ok(
      typeof s.lat === "number" && s.lat >= -90 && s.lat <= 90,
      `Invalid lat on ${s.id}`
    );
    assert.ok(
      typeof s.lng === "number" && s.lng >= -180 && s.lng <= 180,
      `Invalid lng on ${s.id}`
    );
    assert.ok(!BLOCK_RE.test(s.title), `Blocklisted spot leaked: ${s.title}`);
    if (checkForbid) {
      const text = [
        s.title,
        s.subtitle,
        s.tips,
        ...(s.summary || []),
        ...(s.highlights || []),
        ...(s.tags || []),
      ].join(" ");
      assert.ok(!FORBID_RE.test(text), `Forbidden copy in ${s.id}: ${s.title}`);
    }
    if (s.imageUrl) {
      assert.ok(!/\.svg(\?|$|\/)/i.test(s.imageUrl), `SVG logo URL in ${s.id}: ${s.imageUrl}`);
      assert.ok(!seenImages.has(s.imageUrl), `Duplicate imageUrl on ${s.id}: ${s.imageUrl}`);
      seenImages.add(s.imageUrl);
    }
    cityCounts.set(s.city, (cityCounts.get(s.city) || 0) + 1);
  };

  for (const s of db.spots) checkSpotObj(s, true);
  for (const s of curated) checkSpotObj(s, true);

  for (const file of shardFiles) {
    const shard = JSON.parse(fs.readFileSync(path.join(ROOT, "data/global", file), "utf8"));
    assert.equal(shard.v, 1);
    for (const r of shard.rows) {
      total += 1;
      const [id, title, , , , , city, lat, lng, , , img] = r;
      assert.ok(id && !seenIds.has(id), `Duplicate shard id: ${id}`);
      seenIds.add(id);
      assert.ok(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180, `Bad coords: ${id}`);
      assert.ok(!BLOCK_RE.test(title), `Blocklisted shard spot: ${title}`);
      if (img) {
        assert.ok(!/\.svg(\?|$|\/)/i.test(img), `SVG logo in shard ${id}: ${img}`);
        const fullImg =
          img.startsWith("http") || img.startsWith("/")
            ? img
            : `https://commons.wikimedia.org/wiki/Special:FilePath/${img}?width=900`;
        assert.ok(!seenImages.has(fullImg), `Duplicate shard image on ${id}`);
        seenImages.add(fullImg);
      }
      cityCounts.set(city, (cityCounts.get(city) || 0) + 1);
    }
  }

  assert.ok(total >= 200_000, `Expected >= 200,000 total spots, got ${total}`);
  assert.ok(seenImages.size >= 150_000, `Expected >= 150,000 unique photos, got ${seenImages.size}`);
  for (const mustCity of ["런던", "에든버러", "파리", "도쿄", "서울", "상하이", "뉴욕", "꼬모", "에보라", "낭트", "카타니아", "살라망카"]) {
    assert.ok((cityCounts.get(mustCity) || 0) > 0, `Missing spots for expected city: ${mustCity}`);
  }
});

test("Live HTTP & API endpoints: SSR home, icon, counts, city fetch, fast global search, ids lookup", async () => {
  const homeRes = await fetch(`${BASE_URL}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes("PinNote"), "Home SSR HTML should contain PinNote");

  const iconRes = await fetch(`${BASE_URL}/icon.svg`);
  assert.equal(iconRes.status, 200);

  const manifestRes = await fetch(`${BASE_URL}/manifest.webmanifest`);
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert.equal(manifest.short_name, "PinNote");
  assert.equal(manifest.display, "standalone");

  const countsRes = await fetch(`${BASE_URL}/api/spots?counts=1`);
  assert.equal(countsRes.status, 200);
  const { citySpotCounts } = await countsRes.json();
  assert.ok(Object.keys(citySpotCounts).length >= 2500);
  assert.ok(citySpotCounts["에든버러"] > 300);
  assert.ok(citySpotCounts["파리"] > 800);

  const parisRes = await fetch(`${BASE_URL}/api/spots?city=${encodeURIComponent("파리")}`);
  assert.equal(parisRes.status, 200);
  const { spots: parisSpots } = await parisRes.json();
  assert.ok(parisSpots.length > 800);
  const citypharmas = parisSpots.filter((s) => /citypharma|시티파르마/i.test(s.title));
  assert.equal(citypharmas.length, 1, "Citypharma should not be duplicated in Paris");

  const tokyoRes = await fetch(`${BASE_URL}/api/spots?city=${encodeURIComponent("도쿄")}`);
  assert.equal(tokyoRes.status, 200);
  const { spots: tokyoSpots } = await tokyoRes.json();
  assert.equal(
    tokyoSpots.filter((s) => /yasukuni|야스쿠니/i.test(s.title)).length,
    0,
    "Yasukuni Shrine must not appear in Tokyo"
  );

  // Fast global search across 202K+ spots
  const t0 = Date.now();
  const globalRes = await fetch(
    `${BASE_URL}/api/spots?q=${encodeURIComponent("에펠탑")}&limit=10&excludeCity=${encodeURIComponent("런던")}`
  );
  const elapsedMs = Date.now() - t0;
  assert.equal(globalRes.status, 200);
  const { spots: globalSpots } = await globalRes.json();
  assert.ok(globalSpots.length > 0, "Global search for 에펠탑 should return results");
  assert.ok(
    globalSpots.some((s) => s.city === "파리"),
    "Global search for 에펠탑 should locate Paris"
  );
  assert.ok(elapsedMs < 1500, `Global search should be fast (took ${elapsedMs}ms)`);

  // Lookup by IDs
  const idsRes = await fetch(
    `${BASE_URL}/api/spots?ids=${encodeURIComponent("spot-uk-ig-pierre-marcolini,spot-paris-vosges")}`
  );
  assert.equal(idsRes.status, 200);
  const { spots: idSpots } = await idsRes.json();
  assert.equal(idSpots.length, 2);
});
