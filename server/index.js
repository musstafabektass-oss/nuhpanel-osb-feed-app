// server/index.js
const express = require("express");
const fetch = require("node-fetch");
const cheerio = require("cheerio");
const { XMLParser } = require("fast-xml-parser");
const cors = require("cors");
const path = require("path");
const { sources } = require("./sources");

const app = express();
const PORT = process.env.PORT || 5173;
app.use(cors());
app.use(express.json());
app.use("/", express.static(path.join(__dirname, "..", "public")));

let CACHE = { items: [], lastUpdated: 0 };
const TTL = 60 * 60 * 1000; // 1 saat

// --- FRESHNESS KONTROLLERİ ---
const ONE_HOUR = 60 * 60 * 1000;
const MAX_AGE_HOURS = parseInt(process.env.MAX_AGE_HOURS || "48", 10); // 48 saati aşanı at
const DROP_NO_DATE = (process.env.DROP_NO_DATE || "1") === "1";        // tarihi olmayanı at

const KW = [
  "OSB","Organize Sanayi","arsa tahsisi","ÇED","fabrika",
  "üretim tesisi","ek üretim","parsel","ruhsat","temel atma",
  "yatırım","kapasite artışı"
];

const scoreItem = (it, base = 50) => {
  const title = (it.title || "").toLowerCase();
  const desc = (it.description || "").toLowerCase();
  let s = base;
  for (const k of KW) {
    const kk = k.toLowerCase();
    if (title.includes(kk)) s += 12;
    if (desc.includes(kk)) s += 6;
  }
  const d = new Date(it.pubDate);
  if (!isNaN(d)) {
    const ageH = (Date.now() - d.getTime()) / ONE_HOUR;
    if (ageH < 6) s += 15;
    else if (ageH < 24) s += 8;
  }
  return Math.round(s);
};

const strip = (html = "") =>
  html.replace(/<\/?[^>]+(>|$)/g, " ").replace(/\s+/g, " ").trim();

const toAbs = (href, base) => {
  try {
    if (!href) return "";
    return new URL(href, base).toString();
  } catch {
    return href || "";
  }
};

// Basit TR tarih yakalayıcı: 01.09.2025 / 01/09/2025
function parseTurkishDate(text = "") {
  const m = text.match(/(\d{1,2})[./](\d{1,2})[./](\d{2,4})/);
  if (!m) return "";
  let [, d, M, y] = m;
  if (y.length === 2) y = "20" + y;
  const iso = `${y}-${String(M).padStart(2, "0")}-${String(d).padStart(2, "0")}T12:00:00Z`;
  return iso;
}

// Yardımcılar
const normArr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const normLink = (link) => {
  if (!link) return "";
  if (typeof link === "string") return link;
  if (Array.isArray(link)) {
    // Atom: [{ "@_href": "...", ... }]
    return link[0]?.["@_href"] || link[0]?.["#text"] || "";
  }
  // RSS objesi: { "@_href": "...", "#text": "..." }
  return link["@_href"] || link["#text"] || "";
};

// --- RSS (tek/çok öğe güvenli) ---
async function fetchRSS(src) {
  const res = await fetch(src.url, {
    headers: {
      // Daha az engellenen bir UA
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
    },
  });
  if (!res.ok) throw new Error(`RSS okunamadı: ${src.name}`);

  const xmlTxt = await res.text();
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    textNodeName: "#text",
    ignoreDeclaration: true,
    trimValues: true,
  });
  const xml = parser.parse(xmlTxt);

  let items = [];

  // RSS 2.0
  if (xml?.rss?.channel?.item) {
    const arr = normArr(xml.rss.channel.item);
    items = arr.map((it) => ({
      title:
        typeof it.title === "string"
          ? it.title
          : it.title?.["#text"] || "(başlık yok)",
      link: normLink(it.link) || it.guid || "",
      pubDate: it.pubDate || it.updated || it.published || "",
      description: strip(it.description || it["content:encoded"] || ""),
    }));
  }
  // Atom
  else if (xml?.feed?.entry) {
    const arr = normArr(xml.feed.entry);
    items = arr.map((it) => ({
      title:
        typeof it.title === "string"
          ? it.title
          : it.title?.["#text"] || "(başlık yok)",
      link: normLink(it.link),
      pubDate: it.updated || it.published || "",
      description: strip(it.summary || it.content || ""),
    }));
  } else {
    // Beklenmeyen yapı
    return [];
  }

  // normalize + kaynak adı
  return items
    .filter((x) => x.title && (x.link || x.description))
    .map((x) => ({ ...x, source: src.name, weight: src.weight || 50 }));
}

// --- HTML ---
async function fetchHTML(src) {
  const res = await fetch(src.url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
    },
  });
  if (!res.ok) throw new Error(`HTML okunamadı: ${src.name}`);

  const html = await res.text();
  const $ = cheerio.load(html);
  const {
    list = "a",
    title = "text",
    linkAttr = "href",
    dateAttr = null,
    dateSelector = null,
    filter = [],
    rewrite = {},
  } = src.adapter || {};
  const nodes = $(list).toArray();

  let out = [];
  for (const n of nodes) {
    const a = $(n);
    const ttl =
      title === "text" ? a.text().trim() : (a.attr(title) || "").trim();
    const href = (a.attr(linkAttr) || "").trim();
    const link = toAbs(href, rewrite.linkBase || src.url);
    let pub = dateAttr ? a.attr(dateAttr) || "" : "";

    if (!pub && dateSelector) {
      const container = a.closest("li, article, .card, .item");
      const dateEl = container.find(dateSelector).first();
      const t = (dateEl.text() || "").trim();
      const guessed = parseTurkishDate(t);
      if (guessed) pub = guessed;
    }

    if (!ttl || !link) continue;
    out.push({ title: ttl, link, pubDate: pub, description: "" });
  }

  const lfilters = (filter || []).map((f) => f.toLowerCase());
  if (lfilters.length) {
    out = out.filter((x) => {
      const hay = (x.title + " " + x.description).toLowerCase();
      return lfilters.some((f) => hay.includes(f));
    });
  }

  // uniq by link
  const seen = new Set();
  out = out.filter((x) =>
    seen.has(x.link) ? false : (seen.add(x.link), true)
  );

  return out.map((x) => ({ ...x, source: src.name, weight: src.weight || 50 }));
}

// --- AGGREGATE ---
async function aggregate(force = false) {
  const now = Date.now();
  if (!force && now - CACHE.lastUpdated < TTL && CACHE.items.length) {
    return CACHE;
  }

  let items = [];
  for (const src of sources) {
    try {
      const chunk =
        src.type === "rss"
          ? await fetchRSS(src)
          : src.type === "html"
          ? await fetchHTML(src)
          : [];
      items.push(...chunk);
    } catch (e) {
      console.error("Kaynak hatası:", src.name, e.message);
    }
  }

  // uniq by link (fallback: title hash)
  const seen = new Set();
  items = items.filter((x) => {
    const key = x.link || Buffer.from((x.title || "").slice(0, 200)).toString(
      "base64"
    );
    if (!key) return false;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // --- YAŞ FİLTRESİ ---
  const nowMs = Date.now();
  items = items.filter((x) => {
    const t = Date.parse(x.pubDate);
    if (isNaN(t)) return !DROP_NO_DATE; // tarih yoksa ayara göre at
    const ageH = (nowMs - t) / ONE_HOUR;
    return ageH <= MAX_AGE_HOURS;
  });

  // skor + sıralama (en yeni > skor)
  items = items.map((x) => ({ ...x, score: scoreItem(x, x.weight || 50) }));
  const safeTime = (d) => (isNaN(new Date(d)) ? 0 : new Date(d).getTime());
  items.sort(
    (a, b) => safeTime(b.pubDate) - safeTime(a.pubDate) || (b.score - a.score)
  );

  CACHE = { items, lastUpdated: now };
  return CACHE;
}

app.get("/api/aggregate", async (req, res) => {
  try {
    const force = String(req.query.force || "") === "1";
    const data = await aggregate(force);
    res.json({
      ok: true,
      lastUpdated: new Date(data.lastUpdated).toISOString(),
      items: data.items,
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get("/", (req, res) =>
  res.sendFile(path.join(__dirname, "..", "public", "index.html"))
);

app.listen(PORT, () =>
  console.log(`NUHPANEL Feed server → http://localhost:${PORT}`)
);
