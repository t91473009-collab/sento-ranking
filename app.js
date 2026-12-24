{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (x, a = 0, b = 10) => Math.max(a, Math.min(b, x));
const lerp = (x, x0, y0, x1, y1) => clamp(y0 + (y1 - y0) * (x - x0) / (x1 - x0), Math.min(y0, y1), Math.max(y0, y1));
const has = v => v !== null && v !== undefined && v !== '';
const star = v => (v - 1) * 2.5; // 1〜5 → 0〜10
// 分かっている部分だけで重み付き平均。全部不明なら null
const mix = parts => { let s = 0, w = 0; for (const [v, k] of parts) if (has(v)) { s += v * k; w += k; } return w ? s / w : null; };

/* ---------- 採点（各項目0〜10点、不明は null） ---------- */
const CATS = [
  {k:'access', n:'アクセス', w:12, f:s => { if (s.shuttle) return Math.max(9, has(s.walk) ? (s.walk <= 5 ? 10 : lerp(s.walk, 5, 10, 25, 2)) : 9); return has(s.walk) ? (s.walk <= 5 ? 10 : lerp(s.walk, 5, 10, 25, 2)) : null; }},
  {k:'towel',  n:'タオル',   w:6,  f:s => !has(s.towel) ? null : s.towel <= 0 ? 10 : lerp(s.towel, 100, 8, 400, 1)},
  {k:'fresh',  n:'きれいさ', w:12, f:s => has(s.fresh) ? star(s.fresh) : null},
  {k:'sauna',  n:'サウナ',   w:18, f:s => !has(s.heat) && !has(s.water) ? null : mix([
      [has(s.heat) ? star(s.heat) : null, .3], [has(s.water) ? star(s.water) : null, .3],
      [!has(s.chairs) ? null : s.chairs <= 0 ? 0 : lerp(s.chairs, 1, 3, 20, 10), .25],
      [has(s.oxygen) ? (s.oxygen ? 10 : 3) : null, .15]])},
  {k:'bath',   n:'温泉',     w:19, f:s => {
      const feat = Math.min(10, (s.silk ? 4 : 0) + (s.kuro ? 4.5 : 0) + (s.neyu ? 2 : 0) + (s.tsubo ? 2 : 0) + (s.onsen ? 2 : 0) + (s.tansan ? 1.5 : 0) + (s.roten ? 1.5 : 0));
      return mix([[has(s.baths) ? lerp(s.baths, 2, 2, 10, 10) : null, .25], [has(s.size) ? star(s.size) : null, .3], [feat, .45]]); }},
  {k:'price',  n:'価格',     w:10, f:s => has(s.price) ? lerp(s.price, 700, 10, 2600, 0) : null},
  {k:'food',   n:'食事',     w:8,  f:s => mix([[has(s.taste) ? star(s.taste) : null, .6], [has(s.cheap) ? star(s.cheap) : null, .4]])},
  {k:'work',   n:'作業',     w:6,  f:s => has(s.work) ? [0, 5, 8.5][s.work] + (s.work && s.wifi ? 1.5 : 0) : null},
  {k:'ganban', n:'岩盤浴',   w:5,  f:s => has(s.ganban) ? [0, 6, 10][s.ganban] : null},
  {k:'books',  n:'本・漫画', w:4,  f:s => has(s.books) ? [0, 5, 10][s.books] : null},
];
const RANKS = [[90,'S','rS'],[84,'A+','rAp'],[78,'A','rA'],[72,'A-','rAm'],[66,'B+','rBp'],[60,'B','rB'],[54,'B-','rBm'],[45,'C','rC'],[0,'D','rD']];
const rankOf = p => RANKS.find(r => p >= r[0]);
const RCOL = {rS:'#e0492f',rAp:'#e0492f',rA:'#e0492f',rAm:'#e8714f',rBp:'#2f4d8f',rB:'#2f4d8f',rBm:'#5670a8',rC:'#7b8398',rD:'#9aa0ad'};

let W = {};
try { W = JSON.parse(localStorage.getItem('sento-weights') || '{}'); } catch { W = {}; }
CATS.forEach(c => { if (!(c.k in W)) W[c.k] = c.w; });
const saveW = () => { try { localStorage.setItem('sento-weights', JSON.stringify(W)); } catch {} };

// データが少ない店は、平均（PRIOR点）に重み PSEUDO 分だけ寄せる（公開ランキングのみ）
const PRIOR = 60, PSEUDO = 20, KARI_MAX = 77.9; // 仮（データ5項目未満）の店は A- まで
function score(s, shrink = false) {
  const parts = {}; let sum = 0, wt = 0, known = 0;
  for (const c of CATS) {
    const v = c.f(s); parts[c.k] = has(v) ? clamp(v) : null;
    if (has(v)) { sum += parts[c.k] * (W[c.k] || 0); wt += (W[c.k] || 0); known++; }
  }
  const raw = wt ? sum / wt * 10 : 0, all = CATS.reduce((a, c) => a + (W[c.k] || 0), 0) || 1;
  const k = PSEUDO * all / 100, w100 = wt;
  let total = shrink && wt ? (raw * w100 + PRIOR * k) / (w100 + k) : raw;
  if (shrink && known < 5) total = Math.min(total, KARI_MAX);
  return {total, raw, parts, known};
}

/* ---------- データ ---------- */
const DEF = {name:'',area:'',addr:'',lat:null,lng:null,walk:10,shuttle:false,price:1000,towel:200,fresh:3,heat:3,water:3,chairs:8,oxygen:false,baths:6,size:3,silk:false,kuro:false,neyu:false,tsubo:false,onsen:false,tansan:false,roten:false,ganban:0,books:0,work:0,wifi:false,taste:3,cheap:3,memo:''};
const MKEY = 'sento-mine';
let official = [], mine = [], tab = 'official', here = null;
try { mine = JSON.parse(localStorage.getItem(MKEY) || '[]'); } catch { mine = []; }
const saveMine = () => { try { localStorage.setItem(MKEY, JSON.stringify(mine)); } catch {} };

/* ---------- 地図 ---------- */
let map = null, layer = null;
const markers = {};
if (window.L) {
  map = L.map('map', {scrollWheelZoom: false}).setView([36.2, 138.2], 5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 18, attribution: '&copy; OpenStreetMap contributors'}).addTo(map);
  layer = L.layerGroup().addTo(map);
} else $('map').textContent = '地図を読み込めませんでした';

/* ---------- 一覧 ---------- */
const filters = new Set();
const REGION_ORDER = ['北海道','東北','関東','北陸・甲信越','東海','関西','中国・四国','九州・沖縄'];
const REGION = {};
[['北海道',['北海道']],['東北',['青森県','岩手県','宮城県','秋田県','山形県','福島県']],['関東',['茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県']],
 ['北陸・甲信越',['新潟県','富山県','石川県','福井県','山梨県','長野県']],['東海',['岐阜県','静岡県','愛知県','三重県']],['関西',['滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県']],
 ['中国・四国',['鳥取県','島根県','岡山県','広島県','山口県','徳島県','香川県','愛媛県','高知県']],['九州・沖縄',['福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県','沖縄県']]]
 .forEach(([r, ps]) => ps.forEach(p => REGION[p] = r));
const TAGS = s => [
  s.silk && ['シルク湯', 1], s.kuro && ['黒湯', 1],
  s.shuttle && ['無料送迎バス'], s.towel === 0 && ['タオル無料'], has(s.walk) && s.walk <= 5 && ['駅ちか'],
  s.ganban > 0 && ['岩盤浴'], s.work > 0 && ['作業OK'], s.oxygen && ['外気浴'], s.onsen && ['天然温泉'], s.tansan && ['炭酸泉'],
  s.neyu && ['寝湯'], s.tsubo && ['壺湯'], s.roten && ['露天風呂'],
].filter(Boolean);
const barColor = v => v >= 8 ? 'var(--red)' : v >= 6 ? 'var(--ai2)' : '#8a93a8';
const yen = v => has(v) ? Number(v).toLocaleString() + '円' : '不明';
const km = (a, b) => { const R = 6371, r = x => x * Math.PI / 180, dLa = r(b.lat - a.lat), dLo = r(b.lng - a.lng); const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

function card(s) {
  const {total, parts} = s._sc, r = rankOf(total);
  const q = encodeURIComponent((s.name + ' ' + (s.addr || '')).trim());
  const facts = [
    `入館 ${yen(s.price)}`, `タオル ${s.towel === 0 ? '無料' : yen(s.towel)}`,
    has(s.saunaT) && `サウナ ${s.saunaT}℃`, has(s.waterT) && `水風呂 ${s.waterT}℃`, has(s.opened) && `${s.opened}年開業`,
    !s._mine && `${s._sc.known}/${CATS.length}項目のデータで採点`,
    s._d != null && `ここから ${s._d < 10 ? s._d.toFixed(1) : Math.round(s._d)}km`,
  ].filter(Boolean).join('・');
  return `<article class="c" id="c-${esc(s.id)}">
    <div class="hd"><div class="rank ${r[2]}" title="${!s._mine && s._sc.known < 5 ? 'データが少ないため仮のランクです' : ''}">${r[1]}<small>${total.toFixed(1)}点</small>${!s._mine && s._sc.known < 5 ? '<span class="kari">仮</span>' : ''}</div>
      <div><h3>${esc(s.name)}</h3><div class="sub">${esc([s.pref, s.area].filter(Boolean).join('・'))}</div></div></div>
    <div class="tags">${TAGS(s).map(([t, f]) => `<span class="tag${f ? ' fav' : ''}">${t}</span>`).join('')}</div>
    <div class="sub">${esc(facts)}</div>
    ${s.memo ? `<p class="memo">${esc(s.memo)}</p>` : ''}
    <div class="bars">${CATS.map(c => { const v = parts[c.k]; return v === null
      ? `<div class="b" title="${c.n}：未調査（計算から除外）"><span>${c.n}</span><i></i><em style="color:var(--mute)">?</em></div>`
      : `<div class="b" title="${c.n} ${v.toFixed(1)}/10"><span>${c.n}</span><i><b style="width:${v * 10}%;background:${barColor(v)}"></b></i><em>${rankOf(v * 10)[1]}</em></div>`; }).join('')}</div>
    <div class="foot">
      ${s.src && /^https:\/\//.test(s.src) ? `<a class="mapb" style="background:var(--soft);color:var(--ink)" href="${esc(s.src)}" target="_blank" rel="noopener">出典</a>` : ''}
      ${s.src2 && /^https:\/\//.test(s.src2) ? `<a class="mapb" style="background:var(--soft);color:var(--ink)" href="${esc(s.src2)}" target="_blank" rel="noopener">サウナ情報</a>` : ''}
      <a class="mapb" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">Googleマップ</a>
      ${s._mine ? '' : `<button type="button" data-share="${esc(s.id)}">リンクをコピー</button>`}
      ${s._mine ? `<button type="button" data-ed="${esc(s.id)}">編集</button>` : `<button type="button" data-copy="${esc(s.id)}">自分で評価する</button>`}
    </div>
  </article>`;
}

function view() {
  const src = tab === 'official' ? official : mine;
  const q = $('q').value.trim().toLowerCase(), so = $('sort').value;
  let v = src.map(s => ({...s, _mine: tab === 'mine', _sc: score(s, tab === 'official'), _d: here && has(s.lat) ? km(here, s) : null}));
  if (q) v = v.filter(s => [s.name, s.pref, s.area, s.addr, s.memo].join(' ').toLowerCase().includes(q));
  const pf = $('pref').value; if (pf) v = v.filter(s => (REGION[s.pref] || s.pref) === pf);
  if (filters.has('ganban')) v = v.filter(s => s.ganban > 0);
  if (filters.has('work')) v = v.filter(s => s.work > 0);
  if (filters.has('fav')) v = v.filter(s => s.silk || s.kuro);
  if (filters.has('near')) v = v.filter(s => (has(s.walk) && s.walk <= 10) || s.shuttle);
  const key = {total: s => s._sc.total, sauna: s => s._sc.parts.sauna ?? -1, bath: s => s._sc.parts.bath ?? -1, access: s => s._sc.parts.access ?? -1,
    price: s => has(s.price) ? -s.price : -1e9, new: s => s.t || 0, dist: s => s._d == null ? -1e9 : -s._d, known: s => s._sc.known * 1000 + s._sc.total}[so];
  v.sort((a, b) => key(b) - key(a));
  return v;
}

function render() {
  const v = view();
  $('count').textContent = v.length ? `${v.length}軒を表示中` : '';
  $('list').innerHTML = v.length ? v.map(card).join('')
    : `<div class="empty">${tab === 'mine'
      ? (mine.length ? '条件に合う銭湯がありません' : 'まだ自分の評価はありません。「＋ 自分で評価する」か、各店の「自分で評価する」から追加できます。<br><br><button type="button" id="ioOpen2">別の端末から読み込む</button>')
      : (official.length ? '条件に合う銭湯がありません' : 'データを読み込めませんでした')}</div>`;
  if (tab === 'mine' && mine.length) $('list').insertAdjacentHTML('beforeend', `<div class="foot"><button type="button" id="ioOpen">自分の評価を書き出す・読み込む</button></div>`);
  if (!layer) return;
  layer.clearLayers();
  const pts = [];
  for (const s of v) {
    if (!has(s.lat) || !has(s.lng)) continue;
    const r = rankOf(s._sc.total);
    const m = L.marker([s.lat, s.lng], {icon: L.divIcon({className: '', html: `<div class="pin" style="background:${RCOL[r[2]]}"><span>${r[1]}</span></div>`, iconSize: [34, 34], iconAnchor: [17, 34], popupAnchor: [0, -30]})});
    m.bindPopup(`<b>${esc(s.name)}</b><br>${r[1]}（${s._sc.total.toFixed(1)}点）${s.approx ? '<br><small>※位置はおおよそ</small>' : ''}<br><a href="#c-${esc(s.id)}" data-jump="${esc(s.id)}">一覧で見る</a>`);
    m.on('click', () => focusCard(s.id, false));
    m.addTo(layer); markers[s.id] = m; pts.push([s.lat, s.lng]);
  }
  if (here) pts.push([here.lat, here.lng]);
  if (pts.length && !render.fitted) { map.fitBounds(pts, {padding: [30, 30], maxZoom: 12}); render.fitted = true; }
}
function focusCard(id, pan = true) {
  document.querySelectorAll('.c.on').forEach(e => e.classList.remove('on'));
  const el = $('c-' + id); if (el) { el.classList.add('on'); el.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); }
  if (pan && markers[id]) { map.setView(markers[id].getLatLng(), Math.max(map.getZoom(), 12)); markers[id].openPopup(); }
}

function setTab(t) {
  tab = t; $('tabOfficial').setAttribute('aria-selected', t === 'official'); $('tabMine').setAttribute('aria-selected', t === 'mine');
  render.fitted = false; setMode(); render();
}
function setMode() {
  $('mode').textContent = tab === 'official'
    ? `全国 ${official.length}軒・公開情報からの推定（このランキングについて）`
    : `自分の評価 ${mine.length}軒（保存について）`;
  $('aboutText').textContent = tab === 'official'
    ? '料金・設備・サウナ温度などの公開情報から推定した点数です（実際に入った感想ではありません）。サウナ・水風呂の温度は施設の掲示や利用者の記録によるもので、日によって変わります。「?」の項目は未調査で、計算から外しています。データが5項目未満の店は「仮」のランクです。データが少ない店ほど点数が極端になりやすいため、分かっている項目の配点が少ない店は平均（60点）に少し寄せ、「仮」の店はA-までとしています。各店の「出典」から元の情報を確認できます。'
    : '自分の評価はこのブラウザだけに保存されています。別の端末に移すときは、一覧の下の「自分の評価を書き出す・読み込む」を使ってください。';
}

/* ---------- 入力フォーム ---------- */
const F = Object.keys(DEF);
const fld = k => $('f_' + k);
const RV = {fresh:['古い','やや古い','ふつう','きれい','新しくモダン'],heat:['ぬるい','やや低め','ふつう','熱い','激アツ'],water:['いまいち','やや微妙','ふつう','良い','最高'],size:['狭い','やや狭い','ふつう','広い','とても広い'],taste:['いまいち','やや微妙','ふつう','おいしい','絶品'],cheap:['高い','やや高い','ふつう','安い','とても安い']};
let editing = null, loc = null;
function readForm() {
  const s = {};
  for (const k of F) { const e = fld(k); if (!e) continue; s[k] = e.type === 'checkbox' ? e.checked : (typeof DEF[k] === 'number' ? Number(e.value) || 0 : e.value.trim()); }
  if (loc) { s.lat = loc.lat; s.lng = loc.lng; }
  return s;
}
function showLive() {
  for (const k in RV) $('v_' + k).textContent = RV[k][fld(k).value - 1];
  const t = score(readForm()).total;
  $('live').textContent = `${rankOf(t)[1]}  ${t.toFixed(1)}`;
}
function openForm(base, isEdit) {
  editing = isEdit ? base : null;
  const s = {...DEF};
  if (base) for (const k of F) if (has(base[k])) s[k] = base[k];
  for (const k of F) { const e = fld(k); if (!e) continue; if (e.type === 'checkbox') e.checked = !!s[k]; else e.value = s[k]; }
  loc = base && has(base.lat) ? {lat: base.lat, lng: base.lng} : null;
  $('locMsg').textContent = loc ? `位置：${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}` : '地図に表示するには位置が必要です';
  $('dTitle').textContent = isEdit ? '評価を編集' : base ? `${base.name} を自分で評価` : '銭湯を評価';
  $('delBtn').hidden = !isEdit; $('delBtn').textContent = '削除'; $('delBtn').dataset.arm = '';
  showLive(); $('dlg').showModal();
}
$('f').addEventListener('input', showLive);
$('f').addEventListener('submit', e => {
  e.preventDefault();
  const s = readForm(); if (!s.name) return;
  const it = {...s, id: editing ? editing.id : 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now()};
  const i = mine.findIndex(x => x.id === it.id); if (i >= 0) mine[i] = it; else mine.push(it);
  saveMine(); $('dlg').close(); setTab('mine');
});
$('cancel').addEventListener('click', () => $('dlg').close());
$('delBtn').addEventListener('click', () => {
  const b = $('delBtn');
  if (!b.dataset.arm) { b.dataset.arm = '1'; b.textContent = 'もう一度押すと削除'; return; }
  mine = mine.filter(x => x.id !== editing.id); saveMine(); $('dlg').close(); setMode(); render();
});
$('geoAddr').addEventListener('click', async () => {
  const a = $('f_addr').value.trim() || $('f_name').value.trim();
  if (!a) { $('locMsg').textContent = '先に住所か名前を入れてください'; return; }
  $('locMsg').textContent = '探しています…';
  try {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=jp&q=' + encodeURIComponent(a), {headers: {'Accept-Language': 'ja'}});
    const j = await r.json();
    if (!j.length) { $('locMsg').textContent = '見つかりませんでした。番地まで入れるか「いる場所を使う」を試してください'; return; }
    loc = {lat: +j[0].lat, lng: +j[0].lon}; $('locMsg').textContent = `位置：${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}（見つかりました）`;
  } catch { $('locMsg').textContent = '位置を調べられませんでした'; }
});
$('geoHere').addEventListener('click', () => {
  if (!navigator.geolocation) { $('locMsg').textContent = 'この端末では使えません'; return; }
  $('locMsg').textContent = '現在地を取得中…';
  navigator.geolocation.getCurrentPosition(p => { loc = {lat: p.coords.latitude, lng: p.coords.longitude}; $('locMsg').textContent = `位置：${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}（現在地）`; },
    () => { $('locMsg').textContent = '現在地を使えませんでした（位置情報の許可を確認してください）'; });
});

/* ---------- イベント ---------- */
$('addBtn').addEventListener('click', () => openForm(null, false));
$('tabOfficial').addEventListener('click', () => setTab('official'));
$('tabMine').addEventListener('click', () => setTab('mine'));
$('list').addEventListener('click', e => {
  const ed = e.target.closest('[data-ed]'); if (ed) return openForm(mine.find(x => x.id === ed.dataset.ed), true);
  const cp = e.target.closest('[data-copy]'); if (cp) { const o = official.find(x => x.id === cp.dataset.copy); return openForm({...o, memo: ''}, false); }
  const sh = e.target.closest('[data-share]'); if (sh) {
    const url = location.origin + location.pathname + '#s-' + sh.dataset.share;
    history.replaceState(null, '', '#s-' + sh.dataset.share);
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { sh.textContent = 'コピーしました'; }, () => { sh.textContent = 'アドレス欄のURLを共有してください'; });
    setTimeout(() => { sh.textContent = 'リンクをコピー'; }, 2500); return;
  }
  if (e.target.closest('#ioOpen,#ioOpen2')) return $('iodlg').showModal();
  const c = e.target.closest('.c'); if (c && !e.target.closest('a,button')) focusCard(c.id.slice(2));
});
document.addEventListener('click', e => { const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); focusCard(j.dataset.jump, false); } });
$('q').addEventListener('input', render);
$('pref').addEventListener('change', () => { render.fitted = false; render(); });
$('sort').addEventListener('change', () => {
  if ($('sort').value === 'dist' && !here) {
    if (!navigator.geolocation) { $('mode').textContent = 'この端末では現在地を使えません'; return; }
    $('mode').textContent = '現在地を取得中…';
    navigator.geolocation.getCurrentPosition(p => { here = {lat: p.coords.latitude, lng: p.coords.longitude}; setMode(); render.fitted = false; render(); },
      () => { $('mode').textContent = '現在地を使えませんでした（位置情報の許可を確認してください）'; });
    return;
  }
  render();
});
document.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
  const f = b.dataset.f; filters.has(f) ? filters.delete(f) : filters.add(f);
  b.setAttribute('aria-pressed', filters.has(f)); render();
}));

/* ---------- 配点 ---------- */
function drawW() {
  $('wrows').innerHTML = CATS.map(c => `<label class="w"><span style="color:var(--ink)">${c.n}</span><input type="range" min="0" max="30" id="w_${c.k}" value="${W[c.k]}"><span class="rv" id="wv_${c.k}">${W[c.k]}</span></label>`).join('');
  sumW();
}
const sumW = () => { $('wsum').textContent = '合計 ' + CATS.reduce((a, c) => a + Number(W[c.k]), 0); };
$('wrows').addEventListener('input', e => { const k = e.target.id.slice(2); W[k] = Number(e.target.value); $('wv_' + k).textContent = W[k]; sumW(); saveW(); markPreset(); render(); });
$('wBtn').addEventListener('click', () => { drawW(); $('wdlg').showModal(); });
$('wreset').addEventListener('click', () => { CATS.forEach(c => W[c.k] = c.w); saveW(); drawW(); markPreset(); render(); });
$('wf').addEventListener('submit', e => { e.preventDefault(); $('wdlg').close(); });

/* ---------- 書き出し・読み込み ---------- */
$('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(mine, null, 1)], {type: 'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-sento.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); $('ioMsg').textContent = `${mine.length}軒を書き出しました`;
});
$('importFile').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const arr = JSON.parse(await file.text()); if (!Array.isArray(arr)) throw 0;
    let n = 0;
    for (const x of arr) { if (!x || typeof x.name !== 'string' || !x.id) continue; const i = mine.findIndex(m => m.id === x.id); if (i >= 0) mine[i] = x; else mine.push(x); n++; }
    saveMine(); $('ioMsg').textContent = `${n}軒を読み込みました`; setMode(); render();
  } catch { $('ioMsg').textContent = '読み込めませんでした（このサイトで書き出したファイルを選んでください）'; }
  e.target.value = '';
});
$('iof').addEventListener('submit', e => { e.preventDefault(); $('iodlg').close(); });

const PRESETS = [
  ['バランス', null],
  ['サウナ重視', {sauna:32,bath:12,access:10,price:8,fresh:10,towel:5,food:5,work:3,ganban:3,books:2}],
  ['温泉重視', {bath:32,sauna:12,fresh:12,access:10,price:8,towel:5,food:6,work:2,ganban:9,books:2}],
  ['コスパ重視', {price:26,towel:16,access:12,sauna:14,bath:14,fresh:8,food:6,work:2,ganban:1,books:1}],
  ['長居・作業', {work:22,books:14,food:14,ganban:12,sauna:10,bath:10,fresh:8,price:5,towel:3,access:2}],
];
function markPreset() {
  document.querySelectorAll('#presets button').forEach((b, i) => {
    const p = PRESETS[i][1] || Object.fromEntries(CATS.map(c => [c.k, c.w]));
    b.setAttribute('aria-pressed', CATS.every(c => Number(W[c.k]) === p[c.k]));
  });
}
$('presets').insertAdjacentHTML('beforeend', PRESETS.map(([n], i) => `<button type="button" data-p="${i}" aria-pressed="false">${n}</button>`).join(''));
$('presets').addEventListener('click', e => {
  const b = e.target.closest('[data-p]'); if (!b) return;
  const p = PRESETS[b.dataset.p][1]; CATS.forEach(c => W[c.k] = p ? p[c.k] : c.w);
  saveW(); markPreset(); render();
});
markPreset();
$('ladder').innerHTML = RANKS.map(([p, n, c]) => `<span class="${c}">${n} ${p ? p + '点〜' : ''}</span>`).join('');

/* ---------- 起動 ---------- */
function fillPref() {
  const have = [...new Set(official.map(s => REGION[s.pref] || s.pref))];
  $('pref').insertAdjacentHTML('beforeend', REGION_ORDER.filter(r => have.includes(r)).map(r => `<option>${esc(r)}</option>`).join(''));
}
function openHash() {
  const m = location.hash.match(/^#s-([\w-]+)$/); if (!m || !official.some(s => s.id === m[1])) return;
  if (tab !== 'official') setTab('official');
  setTimeout(() => focusCard(m[1]), 50);
}
addEventListener('hashchange', openHash);
fetch('data/sentos.json').then(r => r.json()).then(d => { official = d.items || []; fillPref(); setMode(); render(); openHash(); })
  .catch(() => { setMode(); render(); });
}
