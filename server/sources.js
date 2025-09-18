// server/sources.js
// GN penceresi: 1h, 12h, 1d, 7d, 30d...
const WINDOW = process.env.NEWS_WINDOW || "1d";
const GN = (q) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`${q} when:${WINDOW}`)}&hl=tr&gl=TR&ceid=TR:tr`;

const sources = [
  // ---- Google News (hep taze pencere ile) ----
  { type: "rss", name: "GN: OSB arsa tahsisi",   url: GN(`"arsa tahsisi" (OSB OR "Organize Sanayi")`), weight: 90 },
  { type: "rss", name: "GN: ÇED + fabrika/OSB",  url: GN(`ÇED (fabrika OR "üretim tesisi" OR OSB)`),  weight: 85 },
  { type: "rss", name: "GN: OSB temel atma",     url: GN(`"temel atma" (OSB OR "Organize Sanayi")`),  weight: 80 },
  { type: "rss", name: "GN: OSB ruhsat/parsel",  url: GN(`(ruhsat OR parsel OR tahsis) (OSB OR "Organize Sanayi")`), weight: 75 },
  { type: "rss", name: "GN: OSB kapasite artışı",url: GN(`"kapasite artışı" (OSB OR "Organize Sanayi")`), weight: 75 },

  // ---- (İstersen) HTML kaynaklar: dateSelector varsa server/index.js tarih çıkarmayı dener ----
  // {
  //   type: "html",
  //   name: "İstanbul – ÇED Duyuruları",
  //   url: "https://www.istanbul.csb.gov.tr/duyurular",
  //   weight: 85,
  //   adapter: {
  //     list: "a", title: "text", linkAttr: "href",
  //     dateSelector: ".date, time, .tarih",   // VARSA tarih elemanı
  //     filter: ["ÇED","fabrika","OSB","Organize Sanayi","kapasite","yatırım"],
  //     rewrite: { linkBase: "https://www.istanbul.csb.gov.tr/" }
  //   }
  // },
];

module.exports = { sources };
