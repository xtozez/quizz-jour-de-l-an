/* =====================================================================
   Le Grand Quiz du Réveillon — outils partagés par la TV et les téléphones
   ===================================================================== */
"use strict";

/* ---------- Les thèmes : nom, icône et couleur ---------- */
const THEMES = {
  nouvelan: { nom: "Nouvel An & traditions", icone: "🎆", couleur: "#7a4be0" },
  retro:    { nom: "Rétro 2026",             icone: "📰", couleur: "#0f8a9d" },
  musique:  { nom: "Blind test",             icone: "🎵", couleur: "#c2327f" },
  cinema:   { nom: "Films & séries",         icone: "🎬", couleur: "#b3372b" },
  cuisine:  { nom: "Cuisine & boissons",     icone: "🍾", couleur: "#a8620c" },
  geo:      { nom: "Géographie & voyages",   icone: "🌍", couleur: "#1d7f4e" },
  sport:    { nom: "Sport",                  icone: "⚽", couleur: "#2563c9" },
  insolite: { nom: "Vrai ou faux ?",         icone: "🤪", couleur: "#8a3fb0" },
};

/* ---------- Les 20 couleurs de joueur ---------- */
const COULEURS = [
  "#e6324b", "#ff7a1a", "#ffc61a", "#b4d92b", "#2fb344",
  "#12b5a0", "#29b6f6", "#2f6df6", "#5a3fe0", "#9b3fe0",
  "#e03fc0", "#ff8fb8", "#a0522d", "#d9a066", "#f4f1e4",
  "#9aa4b8", "#556080", "#0e6b50", "#8c1d40", "#c7b6ff",
];
const EQUIPES = [
  { nom: "Équipe Or",      couleur: "#f2c14e", icone: "🥂" },
  { nom: "Équipe Rubis",   couleur: "#e6324b", icone: "🎈" },
  { nom: "Équipe Saphir",  couleur: "#3f8cff", icone: "🎩" },
  { nom: "Équipe Émeraude", couleur: "#1fb57a", icone: "🎉" },
];
const LETTRES = ["A", "B", "C", "D"];
const MAX_JOUEURS = 20;
const PREFIXE = "quiz-reveillon27-";   // préfixe de connexion

/* ---------- Petits outils ---------- */
const $ = (s) => document.querySelector(s);
function esc(t) {
  return String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function lire(cle, defaut) {
  try { const v = localStorage.getItem(cle); return v === null ? defaut : JSON.parse(v); } catch (e) { return defaut; }
}
function ecrire(cle, valeur) {
  try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) { /* stockage indisponible */ }
}
function melanger(t) {
  const a = t.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function auHasard(n, lettres) {
  const v = crypto.getRandomValues(new Uint32Array(n));
  return Array.from(v, (x) => lettres[x % lettres.length]).join("");
}
function nombre(n) { return Math.round(n).toLocaleString("fr-FR"); }
function pluriel(n, mot) { return n + " " + mot + (n > 1 ? "s" : ""); }
function ordinal(n) { return n === 1 ? "1er" : n + "e"; }
/* Texte noir ou blanc selon la couleur de fond */
function encre(hex) {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + v * 0.587 + b * 0.114 > 150 ? "#14122b" : "#ffffff";
}
function pastille(j) {
  const c = COULEURS[j.couleur] || "#888888";
  const l = Array.from(j.pseudo || "?")[0].toUpperCase();
  return `<span class="pastille" style="background:${c};color:${encre(c)}">${esc(l)}</span>`;
}
function toast(message) {
  const t = $("#toast");
  t.textContent = message;
  t.classList.add("visible");
  clearTimeout(toast.minuteur);
  toast.minuteur = setTimeout(() => t.classList.remove("visible"), 3000);
}
function parametres() { return new URLSearchParams(location.search); }
function adresseJeu() {
  const a = location.href.split(/[?#]/)[0];
  // Hors GitHub Pages, certains hébergements ont besoin de « index.html » à la fin
  return /\.github\.io$/.test(location.hostname) ? a.replace(/index\.html$/, "") : a;
}

/* Réglage de la connexion (« ?serveur=… » ne sert qu'aux essais) */
function optionsPeer() {
  const s = parametres().get("serveur");
  if (!s) return { debug: 1 };
  const [host, port] = s.split(":");
  return { host, port: Number(port), path: "/", secure: false, debug: 1, config: { iceServers: [] } };
}
function garderServeur(url) {
  const s = parametres().get("serveur");
  return s ? url + "&serveur=" + encodeURIComponent(s) : url;
}

/* ---------- QR codes ---------- */
qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
function dessinQR(texte) {
  try {
    const q = qrcode(0, "M");
    q.addData(texte);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  } catch (e) { return "<p>QR code indisponible</p>"; }
}
/* Texte spécial que les téléphones comprennent comme « se connecter à ce Wi-Fi » */
function texteWifi(w) {
  const p = (t) => String(t).replace(/([\\;,:"])/g, "\\$1");
  return w.mdp ? `WIFI:T:WPA;S:${p(w.nom)};P:${p(w.mdp)};;` : `WIFI:T:nopass;S:${p(w.nom)};;`;
}

/* ---------- Garder l'écran allumé (si le navigateur le permet) ---------- */
let verrouEcran = null;
async function garderEcranAllume() {
  try {
    if ("wakeLock" in navigator && document.visibilityState === "visible" && !verrouEcran) {
      verrouEcran = await navigator.wakeLock.request("screen");
      verrouEcran.addEventListener("release", () => { verrouEcran = null; });
    }
  } catch (e) { /* pas grave */ }
}

/* ---------- Sons fabriqués par le navigateur ---------- */
let ctxAudio = null;
function audio() {
  if (!ctxAudio) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctxAudio = new C();
  }
  return ctxAudio;
}
function note(freq, debut, duree, options) {
  const a = audio(); if (!a || a.state !== "running") return;
  const o = Object.assign({ type: "sine", volume: 0.25, glisse: null }, options);
  const t = a.currentTime + debut;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = o.type;
  osc.frequency.setValueAtTime(freq, t);
  if (o.glisse) osc.frequency.exponentialRampToValueAtTime(o.glisse, t + duree);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.volume, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + duree + 0.05);
}
function cloche(base, debut, force) {
  [[1, 0.32, 2.2], [2.32, 0.14, 1.3], [4.25, 0.08, 0.7], [6.63, 0.04, 0.4]]
    .forEach(([r, v, d]) => note(base * r, debut, d, { volume: v * (force || 1) }));
}
const SONS = {
  arrivee()  { note(660, 0, 0.12, { type: "triangle", volume: 0.15 }); note(990, 0.09, 0.2, { type: "triangle", volume: 0.15 }); },
  annonce()  { [392, 523, 659].forEach((f, i) => note(f, i * 0.09, 0.25, { type: "triangle", volume: 0.2 })); },
  question() { note(880, 0, 0.18, { type: "triangle", volume: 0.2 }); note(1175, 0.12, 0.3, { type: "triangle", volume: 0.2 }); },
  reponse()  { note(1320, 0, 0.07, { volume: 0.12 }); },
  tic()      { note(1000, 0, 0.06, { type: "square", volume: 0.08 }); },
  gong()     { cloche(330, 0, 0.9); },
  bonne()    { [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.1, 0.35, { type: "triangle", volume: 0.25 })); },
  classement() { [523, 587, 659, 784].forEach((f, i) => note(f, i * 0.07, 0.2, { type: "triangle", volume: 0.15 })); },
  minuit()   { cloche(262, 0, 1.4); },
  victoire() {
    [[523, 0, .18], [523, .2, .18], [523, .4, .18], [698, .6, .9], [880, 1.0, .3], [1047, 1.3, 1.2]]
      .forEach(([f, d, l]) => { note(f, d, l, { type: "square", volume: 0.08 }); note(f / 2, d, l, { type: "triangle", volume: 0.2 }); });
  },
  petard() {
    const a = audio(); if (!a || a.state !== "running") return;
    const longueur = Math.floor(a.sampleRate * 0.7);
    const buf = a.createBuffer(1, longueur, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < longueur; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / longueur, 4);
    const src = a.createBufferSource(); src.buffer = buf;
    const filtre = a.createBiquadFilter(); filtre.type = "lowpass"; filtre.frequency.value = 700 + Math.random() * 1600;
    const g = a.createGain(); g.gain.value = 0.4;
    src.connect(filtre).connect(g).connect(a.destination);
    src.start();
  },
};
function jouer(nom) { try { SONS[nom](); } catch (e) { /* pas de son */ } }

/* ---------- Confettis et feux d'artifice ---------- */
const OR = ["#f2c14e", "#ffe9a8", "#ffffff", "#ff7a59", "#7fb2ff"];
let numFete = 0;
function arreterFete() { numFete++; if (typeof confetti === "function") confetti.reset(); }
function feuArtifice(dureeMs, couleurs) {
  if (typeof confetti !== "function") return;
  const moi = ++numFete, fin = Date.now() + dureeMs, c = couleurs || OR;
  (function fusee() {
    if (moi !== numFete || Date.now() > fin) return;
    const x = 0.12 + Math.random() * 0.76, y = 0.12 + Math.random() * 0.3;
    confetti({ particleCount: 10, angle: 90, spread: 8, startVelocity: 55, gravity: 1.2, ticks: 40, scalar: 0.6, zIndex: 80, origin: { x, y: 1 }, colors: ["#ffffff", "#ffe9a8"] });
    setTimeout(() => {
      if (moi !== numFete) return;
      confetti({ particleCount: 100, spread: 360, startVelocity: 34, gravity: 0.7, decay: 0.91, ticks: 110, scalar: 1.2, zIndex: 80, shapes: ["star", "circle"], origin: { x, y }, colors: c });
      jouer("petard");
    }, 450);
    setTimeout(fusee, 550 + Math.random() * 700);
  })();
}
