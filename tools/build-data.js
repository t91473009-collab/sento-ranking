// raw.json（調べた事実）→ sentos.json（サイト用）。位置は Nominatim で求める
const fs = require('fs');
const raw = JSON.parse(fs.readFileSync('data/raw.json', 'utf8'));
const cache = fs.existsSync('data/geo-cache.json') ? JSON.parse(fs.readFileSync('data/geo-cache.json', 'utf8')) : {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const heatOf = t => t == null ? null : t >= 100 ? 5 : t >= 90 ? 4 : t >= 80 ? 3 : t >= 70 ? 2 : 1;
const waterOf = t => t == null ? null : t <= 10 ? 5 : t <= 14 ? 4 : t <= 17 ? 3 : t <= 20 ? 2 : 1;
const freshOf = y => y == null ? null : y >= 2020 ? 5 : y >= 2015 ? 4 : y >= 2008 ? 3 : y >= 2000 ? 2 : 1;
async function geocode(q) {
  if (cache[q]) return cache[q];
  const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=jp&q=' + encodeURIComponent(q), {headers: {'User-Agent': 'sento-ranking-site/1.0', 'Accept-Language': 'ja'}});
  const j = await r.json(); await sleep(1200);
  if (!j.length) return null;
  return cache[q] = {lat: +(+j[0].lat).toFixed(5), lng: +(+j[0].lon).toFixed(5), label: j[0].display_name};
}
(async () => {
  const items = [];
  for (const s of raw) {
    const P = s.pref.replace(/[都府県]$/, "");
    let g = null;
    for (const q of [s.geo, ...(s.geo2 || []), s.addr].filter(Boolean)) { g = await geocode(q); if (g && g.label.includes(P)) break; g = null; }
    let approx = false;
    if (!g && s.approx) { g = await geocode(s.approx); if (g && g.label.includes(P)) approx = true; else g = null; }
    console.log(g ? 'OK  ' : 'MISS', s.name, g ? g.label.slice(0, 60) : '');
    items.push({
      id: s.id, name: s.name, pref: s.pref, area: s.area, addr: s.addr || '', lat: g?.lat ?? null, lng: g?.lng ?? null, approx,
      walk: s.walk ?? null, shuttle: !!s.shuttle, price: s.price ?? null, towel: s.towel ?? null,
      fresh: freshOf(s.opened), opened: s.renewal ? null : s.opened ?? null,
      heat: s.heat ?? heatOf(s.saunaT), water: waterOf(s.waterT), saunaT: s.saunaT ?? null, waterT: s.waterT ?? null,
      chairs: null, oxygen: s.oxygen ?? null, baths: s.baths ?? null, size: null,
      silk: !!s.silk, kuro: !!s.kuro, neyu: !!s.neyu, tsubo: !!s.tsubo, onsen: !!s.onsen, tansan: !!s.tansan, roten: !!s.roten,
      ganban: s.ganban ?? null, books: s.books ?? null, work: null, wifi: false, taste: null, cheap: null,
      memo: s.memo, src: s.src, src2: s.src2 || null,
    });
  }
  fs.writeFileSync('data/geo-cache.json', JSON.stringify(cache, null, 1));
  writeSeo(items);
  fs.writeFileSync('data/sentos.json', JSON.stringify({updated: '2026-12-23', note: '公開情報から推定', items}, null, 1));
})();

// 検索エンジン向け：施設一覧をHTMLに直接書き込み、サイトマップを作る
function writeSeo(items) {
  const e = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const li = items.map(s => '<li><a href="#s-' + e(s.id) + '">' + e(s.name) + '</a>（' + e(s.pref) + (s.area ? '・' + e(s.area.split('・')[0]) : '') + '）</li>').join('');
  let h = fs.readFileSync('index.html', 'utf8');
  h = h.replace(/<!--LIST-->[\s\S]*?<!--\/LIST-->/, () => '<!--LIST--><ul>' + li + '</ul><!--/LIST-->');
  fs.writeFileSync('index.html', h);
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>https://t91473009-collab.github.io/sento-ranking/</loc><lastmod>' + today + '</lastmod></url>\n</urlset>\n');
}
