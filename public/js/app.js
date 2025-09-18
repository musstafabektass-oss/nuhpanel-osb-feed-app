const $ = (s, el=document)=>el.querySelector(s);
const $$ = (s, el=document)=>[...el.querySelectorAll(s)];
const ONE_HOUR = 60 * 60 * 1000;

const ago = (date) => {
  const d = new Date(date); if (isNaN(d)) return "tarih yok";
  const diff = Date.now() - d.getTime();
  const sec = Math.floor(diff/1000), min=Math.floor(sec/60), hr=Math.floor(min/60), day=Math.floor(hr/24);
  if (sec<60) return `${sec} sn önce`;
  if (min<60) return `${min} dk önce`;
  if (hr<24) return `${hr} sa önce`;
  return `${day} gün önce`;
};
const fmt = (date) => {
  const d = new Date(date); if (isNaN(d)) return "—";
  return d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
};
const hash = (t) => btoa(unescape(encodeURIComponent(t))).slice(0,24);

const PIN_KEY = "nuhpanel.pins";
const state = {
  data: [],
  pins: new Set(JSON.parse(localStorage.getItem(PIN_KEY) || "[]")),
  showPinsOnly: false
};

function setStatus(msg, type="info"){
  const el = $("#status");
  el.textContent = msg;
  el.style.display = msg ? "inline-flex" : "none";
  el.classList.toggle("muted", type!=="error");
}

function renderSources(){
  const c = $("#sourceFilters"); c.innerHTML = "";
  const sources = [...new Set(state.data.map(x=>x.source))].sort();
  sources.forEach(src=>{
    const id = "src_"+hash(src);
    const label = document.createElement("label");
    label.className = "toggle"; label.title = "Bu kaynağı aç/kapat";
    label.innerHTML = `<input type="checkbox" id="${id}" checked /> ${src}`;
    label.querySelector("input").addEventListener("change", e=>{
      const on = e.target.checked;
      $$(".card").forEach(card=>{
        if(card.dataset.source === src) card.style.display = on ? "" : "none";
      });
    });
    c.appendChild(label);
  });
}

function render(){
  const list = $("#list");
  const q = $("#q").value.trim().toLowerCase();
  const sort = $("#sort").value;

  let arr = [...state.data];

  if(state.showPinsOnly){
    arr = arr.filter(x=>state.pins.has(hash(x.link || x.title)));
  }

  if(q){
    arr = arr.filter(x=>{
      const hay = (x.title + " " + (x.description||"") + " " + x.source).toLowerCase();
      return hay.includes(q);
    });
  }

  const safeDate = (d)=> (isNaN(new Date(d)) ? 0 : new Date(d).getTime());
  arr.sort((a,b)=>{
    if(sort==="time_asc") return safeDate(a.pubDate)-safeDate(b.pubDate);
    if(sort==="source_asc") return (a.source || "").localeCompare(b.source || "");
    if(sort==="score_desc") return (b.score||0)-(a.score||0);
    return safeDate(b.pubDate)-safeDate(a.pubDate);
  });

  list.classList.toggle("skeleton", false);
  list.innerHTML = "";
  if(arr.length===0){ $("#empty").style.display="block"; $("#count").textContent="0 kayıt"; return; }
  $("#empty").style.display="none"; $("#count").textContent = `${arr.length} kayıt`;

  arr.forEach(it=>{
    const id = hash(it.link || it.title);
    const pinned = state.pins.has(id);
    const card = document.createElement("div");
    card.className="card";
    card.dataset.source = it.source;

    const t = new Date(it.pubDate);
    const isNew = !isNaN(t) && (Date.now() - t.getTime()) < (6*ONE_HOUR); // 6 saatten yeni ise "Yeni"
    const timeTxt = isNaN(t) ? "tarih yok" : `${ago(it.pubDate)} · ${fmt(it.pubDate)}`;

    card.innerHTML = `
      <div class="row">
        <div class="chips">
          <span class="chip src">${it.source}</span>
          <span class="chip score" title="Öncelik skoru">${it.score||0}</span>
          ${(it.score||0) >= 85 ? `<span class="chip warn" title="Yüksek öncelik">Yüksek</span>`:""}
          ${isNew ? `<span class="chip new" title="Son 6 saat">Yeni</span>`:""}
        </div>
        <button class="ghost" data-pin="${id}" title="${pinned?'Pinden çıkar':'Pinle'}">${pinned?'📌':'📍'}</button>
      </div>
      <h3><a href="${it.link || '#'}" target="_blank" rel="noopener">${it.title}</a></h3>
      <p>${it.description ? it.description.slice(0,220) + (it.description.length>220?'…':'') : 'Özet yok'}</p>
      <div class="row">
        <span class="time">${timeTxt}</span>
        <a class="chip" href="${it.link || '#'}" target="_blank" rel="noopener">Kaynağa git ↗</a>
      </div>
    `;
    card.querySelector("button[data-pin]").addEventListener("click", (e)=>{
      const key = e.currentTarget.getAttribute("data-pin");
      if(state.pins.has(key)) state.pins.delete(key); else state.pins.add(key);
      localStorage.setItem(PIN_KEY, JSON.stringify([...state.pins]));
      render();
    });

    list.appendChild(card);
  });

  renderSources();
}

async function loadAll(force=false){
  const list = $("#list");
  list.classList.add("skeleton");
  list.innerHTML = `<div class="card"></div><div class="card"></div><div class="card"></div>
                    <div class="card"></div><div class="card"></div><div class="card"></div>`;
  setStatus("Yenileniyor…");

  try{
    const url = "/api/aggregate" + (force ? "?force=1" : "");
    const res = await fetch(url);
    if(!res.ok) throw new Error("API yanıtı başarısız");
    const data = await res.json();
    state.data = data.items || [];
    $("#lastUpdate").textContent = "Son güncelleme: " +
      new Date(data.lastUpdated).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
    setStatus(`Toplam ${state.data.length} kayıt`, "info");
    render();
  }catch(e){
    console.error(e);
    setStatus("Veri alınamadı", "error");
    $("#empty").style.display="block";
    $("#count").textContent="0 kayıt";
    $("#list").classList.remove("skeleton");
    $("#list").innerHTML="";
  }
}

$("#refreshBtn").addEventListener("click", ()=> loadAll(true));
$("#pinBtn").addEventListener("click", ()=>{
  state.showPinsOnly = !state.showPinsOnly;
  $("#pinBtn").textContent = state.showPinsOnly ? "Pin ✳︎" : "Pin";
  render();
});
$("#q").addEventListener("input", render);
$("#sort").addEventListener("change", render);

loadAll();
setInterval(()=> loadAll(true), ONE_HOUR);
