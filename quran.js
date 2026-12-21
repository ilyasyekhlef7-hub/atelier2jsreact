const BASE_URL = "https://api.quran.com/api/v4";
const MAX_PARALLEL = 6; // limite de requêtes audio simultanées

const reciterSelect = document.getElementById("reciterSelect");
const searchInput = document.getElementById("searchInput");
const sortBtn = document.getElementById("sortBtn");
const randomBtn = document.getElementById("randomBtn");
const highlight = document.getElementById("highlight");
const statusMessage = document.getElementById("statusMessage");
const trackCount = document.getElementById("trackCount");
const tracksContainer = document.getElementById("tracksContainer");

let chapters = [];
let reciters = [];
let currentList = [];        // liste actuellement affichée
const audioCache = {};       // { "reciterId-chapterId": url ou null }
let loadToken = 0;           // pour annuler un chargement obsolète

// ---------- Messages ----------
function setStatus(message, isError = false) {
  statusMessage.textContent = message;
  statusMessage.className = isError ? "error" : "";
}

// ---------- Appels API ----------
async function loadChapters() {
  const response = await fetch(`${BASE_URL}/chapters?language=fr`);
  if (!response.ok) throw new Error("Erreur HTTP sourates : " + response.status);
  const data = await response.json();
  return data.chapters;
}

async function loadReciters() {
  const response = await fetch(`${BASE_URL}/resources/recitations?language=fr`);
  if (!response.ok) throw new Error("Erreur HTTP récitants : " + response.status);
  const data = await response.json();
  return data.recitations;
}

async function loadAudio(reciterId, chapterId) {
  const key = `${reciterId}-${chapterId}`;
  if (key in audioCache) return audioCache[key];
  try {
    const response = await fetch(`${BASE_URL}/chapter_recitations/${reciterId}/${chapterId}`);
    if (!response.ok) throw new Error("Erreur de récupération audio");
    const data = await response.json();
    let url = data.audio_file && data.audio_file.audio_url;
    if (url && url.startsWith("//")) url = "https:" + url;
    if (url && !url.startsWith("http")) url = "https://verses.quran.com/" + url;
    audioCache[key] = url || null;
  } catch (error) {
    audioCache[key] = null;
  }
  return audioCache[key];
}

// ---------- Affichage ----------
function renderTracks(list) {
  currentList = list;
  tracksContainer.innerHTML = "";
  list.forEach(chapter => {
    const { id, name_simple, verses_count } = chapter;
    const card = document.createElement("div");
    card.className = "track-card";
    card.id = "chapter-" + id;
    card.innerHTML = `
      <h3>${id}. ${name_simple}</h3>
      <p>${verses_count} versets</p>
      <div class="audio-zone"></div>
    `;
    tracksContainer.appendChild(card);
  });
  trackCount.textContent = `${list.length} sourate(s) affichée(s)`;
  if (list.length === 0) setStatus("Aucune sourate trouvée.");
  else setStatus("");
  fillAudio(list);
}

function showPlayer(chapterId, url) {
  const zone = document.querySelector(`#chapter-${chapterId} .audio-zone`);
  if (!zone) return;
  if (!url) {
    zone.innerHTML = `<span class="no-audio">Audio non disponible</span>`;
    return;
  }
  zone.innerHTML = `
    <audio controls preload="none">
      <source src="${url}" type="audio/mpeg">
      Votre navigateur ne prend pas en charge la lecture audio.
    </audio>`;
}

// Charge l'audio par paquets de MAX_PARALLEL requêtes en parallèle
async function fillAudio(list) {
  const reciterId = reciterSelect.value;
  if (!reciterId) return;
  const token = ++loadToken;
  for (let i = 0; i < list.length; i += MAX_PARALLEL) {
    if (token !== loadToken) return; // un nouveau chargement a commencé
    const batch = list.slice(i, i + MAX_PARALLEL);
    await Promise.all(batch.map(async chapter => {
      const url = await loadAudio(reciterId, chapter.id);
      if (token === loadToken) showPlayer(chapter.id, url);
    }));
  }
}

function populateReciters(list) {
  reciterSelect.innerHTML = "";
  list.forEach(reciter => {
    const name = reciter.reciter_name || reciter.name || "Récitant " + reciter.id;
    const option = document.createElement("option");
    option.value = reciter.id;
    option.textContent = name;
    reciterSelect.appendChild(option);
  });
}

// ---------- Initialisation ----------
async function init() {
  setStatus("Chargement en cours...");
  try {
    [chapters, reciters] = await Promise.all([loadChapters(), loadReciters()]);
    if (!chapters.length || !reciters.length) throw new Error("Données vides");
    populateReciters(reciters);
    renderTracks(chapters);
  } catch (error) {
    setStatus("Erreur : " + error.message, true);
  }
}

// ---------- Événements ----------
reciterSelect.addEventListener("change", () => fillAudio(currentList));

searchInput.addEventListener("input", () => {
  const keyword = searchInput.value.toLowerCase().trim();
  renderTracks(chapters.filter(c => c.name_simple.toLowerCase().includes(keyword)));
});

sortBtn.addEventListener("click", () => {
  const sorted = [...chapters].sort((a, b) => b.verses_count - a.verses_count);
  renderTracks(sorted);
});

randomBtn.addEventListener("click", () => {
  if (!chapters.length) return;
  const chapter = chapters[Math.floor(Math.random() * chapters.length)];
  highlight.innerHTML = `
    <h2>${chapter.name_simple}</h2>
    <p>${chapter.verses_count} versets</p>
  `;
});

init();
