/* =====================================================================
   Le Grand Quiz du Réveillon — L'ÉCRAN TV
   La TV commande tout : elle garde les joueurs, les scores et le chrono.
   Les téléphones ne font qu'afficher ce que la TV leur envoie.
   ===================================================================== */
"use strict";

const CLE_ETAT = "reveillon-etat";
const CLE_DEJA = "reveillon-deja-posees";
const DUREES = [15, 20, 30];
const NOMBRES = [10, 20, 30, 40];
const T_ANNONCE = 3500;                 // annonce du thème avant chaque question
const T_REVELATION = 7000;              // bonne réponse affichée avant le classement

let etat = null;
let peerTele = null;
const liens = new Map();                // conn → { id, vu, hote }
let minuteurPhase = null;               // passage automatique à l'étape suivante
let finChrono = 0;                      // moment où le chrono atteint 0
let clicSon = false;
let dernierTic = null;
let cleDessin = "";
let avantClassement = {};               // rangs et scores d'avant, pour l'animation

/* =====================================================================
   QUESTIONS
   ===================================================================== */
let cacheQuestions = null;
function toutesLesQuestions() {
  if (cacheQuestions) return cacheQuestions;
  const brut = (typeof QUESTIONS !== "undefined" && Array.isArray(QUESTIONS)) ? QUESTIONS : [];
  const vues = new Set();
  const texte = (t) => typeof t === "string" && t.trim() !== "";
  cacheQuestions = brut.filter((q) => {
    const ok = q && THEMES[q.theme] && [1, 2, 3].includes(q.niveau) && texte(q.question) && texte(q.bonne)
      && Array.isArray(q.fausses) && [1, 3].includes(q.fausses.length) && q.fausses.every(texte)
      && new Set([q.bonne, ...q.fausses]).size === q.fausses.length + 1
      && (q.theme !== "musique" || texte(q.extrait));
    if (!ok || vues.has(cleQuestion(q))) return false;
    vues.add(cleQuestion(q));
    return true;
  });
  cacheQuestions.ignorees = brut.length - cacheQuestions.length;
  return cacheQuestions;
}
function cleQuestion(q) { return q.theme === "musique" ? "♪ " + q.extrait : q.question.trim(); }

function preparer(q) {
  const vf = q.fausses.length === 1;
  const choix = vf ? ["Vrai", "Faux"] : melanger([q.bonne, ...q.fausses]);
  return {
    cle: cleQuestion(q), theme: q.theme, niveau: q.niveau, question: q.question, choix,
    bonne: choix.indexOf(q.bonne), info: q.info || "", extrait: q.extrait || "", piste: q.piste || null,
  };
}
/* Tire n questions : thèmes équilibrés, un tiers de faciles, jamais posées d'abord */
function tirer(n, themes, exclus) {
  const ex = new Set(exclus || []);
  const pool = toutesLesQuestions().filter((q) => themes.includes(q.theme) && !ex.has(cleQuestion(q)));
  const deja = new Set(lire(CLE_DEJA, []));
  const parTheme = {}, parNiveau = {};
  const part = { 1: 1 / 3, 2: 0.42, 3: 0.25 };
  const choisies = [];
  let reste = melanger(pool);
  while (choisies.length < n && reste.length) {
    let meilleur = 0, score = Infinity;
    reste.forEach((q, i) => {
      const s = (deja.has(cleQuestion(q)) ? 1000 : 0) + (parTheme[q.theme] || 0) * 6
        + ((parNiveau[q.niveau] || 0) / part[q.niveau]) * 1.2 + Math.random();
      if (s < score) { score = s; meilleur = i; }
    });
    const q = reste.splice(meilleur, 1)[0];
    choisies.push(q);
    parTheme[q.theme] = (parTheme[q.theme] || 0) + 1;
    parNiveau[q.niveau] = (parNiveau[q.niveau] || 0) + 1;
  }
  // mélange sans deux fois de suite le même thème (quand c'est possible)
  const ordre = [];
  let vrac = melanger(choisies);
  while (vrac.length) {
    const prec = ordre[ordre.length - 1];
    const compte = {};
    vrac.forEach((q) => { compte[q.theme] = (compte[q.theme] || 0) + 1; });
    const possibles = vrac.filter((q) => !prec || q.theme !== prec.theme);
    const q = (possibles.length ? possibles : vrac).reduce((a, b) => (compte[b.theme] > compte[a.theme] ? b : a));
    ordre.push(q);
    vrac = vrac.filter((x) => x !== q);
  }
  return ordre.map(preparer);
}
function marquerPosee(q) {
  const deja = lire(CLE_DEJA, []);
  if (!deja.includes(q.cle)) { deja.push(q.cle); ecrire(CLE_DEJA, deja); }
}

/* =====================================================================
   ÉTAT DE LA PARTIE
   ===================================================================== */
function etatInitial() {
  return {
    code: auHasard(4, "ABCDEFGHJKLMNPRSTUVWXYZ"),
    secret: auHasard(10, "abcdefghjkmnpqrstuvwxyz23456789"),
    hote: null,                          // identifiant du téléphone animateur
    phase: "accueil",                    // accueil → annonce → question → revelation → classement → fin
    reglages: { mode: "solo", nbEquipes: 2, duree: 20, nb: 20, themes: Object.keys(THEMES) },
    joueurs: {},
    prochainNumero: 1,
    tirage: [], index: 0,
    reponses: {}, gains: {},
    scoresEquipes: [0, 0, 0, 0], gainsEquipes: [0, 0, 0, 0],
    resteMs: 0, pause: false,
    wifi: null,
    minuit: null,                        // { cible, annee, essai }
    ordre: 0,                            // change à chaque étape (évite les doubles appuis)
  };
}
function sauver() { ecrire(CLE_ETAT, etat); }
function question() { return etat.tirage[etat.index] || null; }
function derniere() { return etat.index + 1 >= etat.tirage.length; }
function connecte(id) { for (const l of liens.values()) if (l.id === id) return true; return false; }
function hoteConnecte() { return !!etat.hote && connecte(etat.hote); }
function resteMaintenant() {
  return etat.phase === "question" && !etat.pause ? Math.max(0, finChrono - performance.now()) : etat.resteMs;
}
function listeJoueurs() {
  return Object.entries(etat.joueurs).map(([id, j]) => ({ id, ...j, enLigne: connecte(id) }));
}
/* Classement : à égalité de points, même rang */
function classer(liste) {
  const t = liste.slice().sort((a, b) => b.score - a.score || a.n - b.n);
  t.forEach((x, i) => { x.rang = i && t[i - 1].score === x.score ? t[i - 1].rang : i + 1; });
  return t;
}
function classementJoueurs() { return classer(listeJoueurs()); }
function classementEquipes() {
  const l = [];
  for (let i = 0; i < etat.reglages.nbEquipes; i++) {
    l.push({ n: i, ...EQUIPES[i], score: etat.scoresEquipes[i], membres: listeJoueurs().filter((j) => j.equipe === i) });
  }
  return classer(l);
}
function equipePlusPetite() {
  const c = Array(etat.reglages.nbEquipes).fill(0);
  Object.values(etat.joueurs).forEach((j) => { if (c[j.equipe] !== undefined) c[j.equipe]++; });
  return c.indexOf(Math.min(...c));
}

/* =====================================================================
   DÉROULEMENT
   ===================================================================== */
function etape(phase) {
  clearTimeout(minuteurPhase);
  etat.phase = phase;
  etat.ordre++;
}
function plusTard(ms, action) {
  clearTimeout(minuteurPhase);
  const ordre = etat.ordre;
  minuteurPhase = setTimeout(() => { if (etat.ordre === ordre && !etat.pause) action(); }, ms);
}

function demarrer() {
  if (etat.phase !== "accueil" && etat.phase !== "fin") return "La partie est déjà lancée";
  if (!Object.keys(etat.joueurs).length) return "Il faut au moins un joueur";
  const r = etat.reglages;
  const tirage = tirer(r.nb, r.themes);
  if (!tirage.length) return "Aucune question dans ces thèmes";
  Object.values(etat.joueurs).forEach((j) => { j.score = 0; j.serie = 0; j.bonnes = 0; });
  etat.scoresEquipes = [0, 0, 0, 0];
  etat.tirage = tirage;
  etat.index = 0;
  arreterFete();
  annoncer();
  return null;
}

function annoncer() {
  etape("annonce");
  etat.reponses = {}; etat.gains = {}; etat.pause = false;
  etat.gainsEquipes = [0, 0, 0, 0];
  etat.resteMs = etat.reglages.duree * 1000;
  jouer("annonce");
  lancerAnnonce();
  publier();
}
function lancerAnnonce() {
  const q = question();
  musique.arreter();
  if (q.theme === "musique") musique.charger(q);
  plusTard(T_ANNONCE, () => (q.theme === "musique" ? demarrerMusique() : ouvrirQuestion()));
}
async function demarrerMusique() {
  const ordre = etat.ordre;
  const ok = await musique.lancer(question());
  if (etat.ordre !== ordre || etat.pause) { musique.pause(); return; }
  if (ok) { ouvrirQuestion(); return; }
  // L'extrait ne marche pas : on remplace par une question d'un autre thème
  avertirHote("🎵 Extrait indisponible : question remplacée");
  const autres = etat.reglages.themes.filter((t) => t !== "musique");
  const [q] = tirer(1, autres.length ? autres : Object.keys(THEMES).filter((t) => t !== "musique"), etat.tirage.map((x) => x.cle));
  if (q) { etat.tirage[etat.index] = q; annoncer(); } else ouvrirQuestion();
}
function ouvrirQuestion() {
  etape("question");
  marquerPosee(question());
  finChrono = performance.now() + etat.resteMs;
  dernierTic = null;
  if (question().theme !== "musique") jouer("question");
  publier();
}

function repondre(id, choix, ordre) {
  const j = etat.joueurs[id];
  if (!j || etat.phase !== "question" || etat.pause || etat.reponses[id] || ordre !== etat.ordre) return;
  const reste = resteMaintenant();
  if (reste <= 0 || !Number.isInteger(choix) || !question().choix[choix]) return;
  etat.reponses[id] = { c: choix, reste };
  jouer("reponse");
  publier();
  verifierTousRepondu();
}
function verifierTousRepondu() {
  if (etat.phase !== "question" || etat.pause || !Object.keys(etat.reponses).length) return;
  const attendus = listeJoueurs().filter((j) => j.enLigne);
  if (attendus.every((j) => etat.reponses[j.id])) plusTard(500, clore);
}

/* Fin du temps : on compte les points */
function clore() {
  if (etat.phase !== "question") return;
  const q = question(), total = etat.reglages.duree * 1000, fois = derniere() ? 2 : 1;
  avantClassement = photoClassement();
  listeJoueurs().forEach(({ id, enLigne }) => {
    const j = etat.joueurs[id], r = etat.reponses[id];
    const juste = !!r && r.c === q.bonne;
    let points = 0, bonus = 0;
    if (juste) {
      j.serie++; j.bonnes++;
      points = Math.round((500 + 500 * Math.min(1, r.reste / total)) * fois);
      if (j.serie >= 3) bonus = 100;     // à partir de 3 bonnes réponses de suite
    } else j.serie = 0;
    j.score += points + bonus;
    etat.gains[id] = { points: points + bonus, bonus, juste, present: enLigne || !!r };
  });
  if (etat.reglages.mode === "equipes") {
    // Points d'équipe = moyenne des membres présents : le nombre de joueurs ne compte pas
    for (let i = 0; i < etat.reglages.nbEquipes; i++) {
      const m = Object.entries(etat.gains).filter(([id, g]) => g.present && etat.joueurs[id].equipe === i);
      etat.gainsEquipes[i] = m.length ? Math.round(m.reduce((s, [, g]) => s + g.points, 0) / m.length) : 0;
      etat.scoresEquipes[i] += etat.gainsEquipes[i];
    }
  }
  etat.resteMs = 0;
  etape("revelation");
  jouer("gong");
  setTimeout(() => jouer("bonne"), 350);
  publier();
  plusTard(T_REVELATION, montrerClassement);
}
function photoClassement() {
  const p = {};
  (etat.reglages.mode === "equipes" ? classementEquipes() : classementJoueurs())
    .forEach((x, i) => { p[x.n] = { place: i, score: x.score }; });
  return p;
}
function montrerClassement() {
  if (derniere()) return terminer();
  etape("classement");
  jouer("classement");
  publier();
}
function terminer() {
  etape("fin");
  musique.arreter();
  publier();
  jouer("victoire");
  feuArtifice(12000);
}
function suivante() {
  if (etat.pause) return reprendre();
  if (etat.phase === "question") clore();
  else if (etat.phase === "revelation") montrerClassement();
  else if (etat.phase === "classement") { etat.index++; annoncer(); }
  else if (etat.phase === "fin") retourAccueil();
}
function retourAccueil() {
  etape("accueil");
  etat.pause = false; etat.tirage = []; etat.reponses = {}; etat.gains = {};
  musique.arreter(); arreterFete();
  publier();
}
function mettrePause() {
  if (etat.pause || !["annonce", "question", "revelation"].includes(etat.phase)) return;
  etat.resteMs = resteMaintenant();
  etat.pause = true;
  clearTimeout(minuteurPhase);
  musique.pause();
  publier();
}
function reprendre() {
  if (!etat.pause) return;
  etat.pause = false;
  if (etat.phase === "annonce") lancerAnnonce();
  else if (etat.phase === "question") {
    finChrono = performance.now() + etat.resteMs;
    if (question().theme === "musique") musique.lancer(question());
    verifierTousRepondu();
  } else if (etat.phase === "revelation") plusTard(3000, montrerClassement);
  publier();
}

/* =====================================================================
   BLIND TEST : les extraits officiels sont lus directement chez Apple
   ===================================================================== */
const musique = {
  son: null, cle: null,
  charger(q) {
    if (this.cle === q.cle && this.son) return;
    this.arreter();
    this.cle = q.cle;
    this.son = new Audio();
    this.son.preload = "auto";
    this.son.src = q.extrait;
  },
  essayer(attente) {
    const s = this.son;
    return new Promise((ok) => {
      const fini = (v) => { clearTimeout(t); s.onerror = null; ok(v); };
      const t = setTimeout(() => fini(false), attente);
      s.onerror = () => fini(false);
      s.play().then(() => fini(true), () => fini(false));
    });
  },
  async lancer(q) {
    this.charger(q);
    if (await this.essayer(6000)) return true;
    if (!clicSon || !q.piste || this.cle !== q.cle) return false;
    // L'adresse de l'extrait a peut-être changé : on redemande la nouvelle à Apple
    try {
      const r = await fetch("https://itunes.apple.com/lookup?country=fr&id=" + q.piste, { signal: AbortSignal.timeout(5000) });
      const url = (await r.json()).results[0].previewUrl;
      if (!url || this.cle !== q.cle) return false;
      this.son.src = url;
      return await this.essayer(5000);
    } catch (e) { return false; }
  },
  pause() { if (this.son) this.son.pause(); },
  arreter() { if (this.son) { this.son.pause(); this.son.removeAttribute("src"); } this.son = null; this.cle = null; },
};

/* =====================================================================
   MINUIT
   ===================================================================== */
function nouvelAn() {
  const d = new Date();
  // Le 1er janvier au matin, on fête l'année qui vient de commencer
  const annee = d.getMonth() === 0 && d.getDate() === 1 && d.getHours() < 12 ? d.getFullYear() : d.getFullYear() + 1;
  return { cible: new Date(annee, 0, 1).getTime(), annee };
}
function lancerMinuit(essai) {
  mettrePause();
  const n = nouvelAn();
  if (essai) n.cible = Date.now() + 15000;
  etat.minuit = { ...n, essai: !!essai };
  minuitFete = false; dernierBip = null;
  publier();
}
function fermerMinuit() { etat.minuit = null; minuitFete = false; arreterFete(); publier(); }
let minuitFete = false, dernierBip = null;
function battreMinuit() {
  const boite = $("#minuit"), m = etat.minuit;
  boite.hidden = !m;
  if (!m) { boite.dataset.etat = ""; return; }
  const s = Math.ceil((m.cible - Date.now()) / 1000);
  if (s <= 0) {
    if (boite.dataset.etat !== "fete") {
      boite.dataset.etat = "fete";
      boite.innerHTML = `<div class="bonne-annee"><p>Bonne année</p><b>${m.annee}</b><p class="petit">Santé, bonheur et bonnes réponses ! 🥂</p></div>`;
    }
    if (!minuitFete) {
      minuitFete = true;
      musique.pause();
      jouer("minuit"); setTimeout(() => jouer("victoire"), 700);
      feuArtifice(m.essai ? 12000 : 75000);
      diffuser();
    }
    return;
  }
  const final = s <= 10;
  const j = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, mn = Math.floor(s / 60) % 60, sec = s % 60;
  const deux = (n) => String(n).padStart(2, "0");
  const texte = final ? String(s) : (j ? j + " j " : "") + (j || h ? deux(h) + ":" : "") + deux(mn) + ":" + deux(sec);
  if (boite.dataset.etat === texte) return;
  boite.dataset.etat = texte;
  boite.innerHTML = `<div class="${final ? "dix" : "attente"}"><p>${final ? "Tous ensemble !" : m.annee + " arrive dans"}</p><b class="${final ? "pop" : ""}">${texte}</b>${m.essai ? '<p class="petit">(essai)</p>' : ""}</div>`;
  if (final && dernierBip !== s) { dernierBip = s; jouer("minuit"); }
}

/* =====================================================================
   COMMANDES DE L'ANIMATEUR
   ===================================================================== */
function commander(cmd) {
  const e = etat, enPartie = !["accueil", "fin"].includes(e.phase);
  const parNumero = (n) => Object.keys(e.joueurs).find((id) => e.joueurs[id].n === n);
  switch (cmd.action) {
    case "demarrer": return demarrer();
    case "suivante": if (cmd.ordre === undefined || cmd.ordre === e.ordre) suivante(); return null;
    case "pause": if (e.pause) reprendre(); else mettrePause(); return null;
    case "arreter": retourAccueil(); return null;
    case "reglages": {
      if (enPartie) return "Les réglages se changent entre deux parties";
      const r = e.reglages, v = cmd.valeurs || {};
      if (["solo", "equipes"].includes(v.mode)) r.mode = v.mode;
      if ([2, 3, 4].includes(v.nbEquipes)) r.nbEquipes = v.nbEquipes;
      if (DUREES.includes(v.duree)) r.duree = v.duree;
      if (NOMBRES.includes(v.nb)) r.nb = v.nb;
      if (Array.isArray(v.themes)) { const t = v.themes.filter((x) => THEMES[x]); if (t.length) r.themes = t; }
      Object.values(e.joueurs).forEach((j) => { if (j.equipe >= r.nbEquipes) j.equipe = -1; });
      Object.values(e.joueurs).forEach((j) => { if (j.equipe < 0) j.equipe = equipePlusPetite(); });
      break;
    }
    case "deplacer": {
      const id = parNumero(cmd.n);
      if (id && Number.isInteger(cmd.equipe) && cmd.equipe >= 0 && cmd.equipe < e.reglages.nbEquipes) e.joueurs[id].equipe = cmd.equipe;
      break;
    }
    case "retirer": {
      const id = parNumero(cmd.n);
      if (id) { delete e.joueurs[id]; delete e.reponses[id]; delete e.gains[id]; }
      break;
    }
    case "wifi": {
      const nom = String(cmd.nom || "").trim().slice(0, 32);
      e.wifi = nom ? { nom, mdp: String(cmd.mdp || "").slice(0, 63) } : null;
      break;
    }
    case "minuit": lancerMinuit(cmd.essai); return null;
    case "minuit-fermer": fermerMinuit(); return null;
    case "remettre": ecrire(CLE_DEJA, []); break;
    default: return null;
  }
  publier();
  return null;
}

/* =====================================================================
   CONNEXION DES TÉLÉPHONES
   ===================================================================== */
let essaisCode = 0;
function ouvrirConnexion() {
  const p = peerTele = new Peer(PREFIXE + etat.code, optionsPeer());
  p.on("open", () => { essaisCode = 0; etatReseau(true); });
  p.on("connection", (c) => {
    c.on("open", () => liens.set(c, { id: null, vu: Date.now(), hote: false }));
    c.on("data", (m) => { try { recevoir(c, m); } catch (e) { console.error(e); } });
    c.on("close", () => couper(c));
    c.on("error", () => couper(c));
  });
  p.on("disconnected", () => { etatReseau(false); setTimeout(() => { if (p === peerTele && !p.destroyed && p.disconnected) p.reconnect(); }, 2000); });
  p.on("error", (err) => {
    if (err.type === "unavailable-id") {
      // Après un rechargement, l'ancien code met parfois quelques secondes à se libérer
      p.destroy();
      if (++essaisCode > 15 && !Object.keys(etat.joueurs).length) { etat.code = etatInitial().code; essaisCode = 0; publier(); }
      setTimeout(ouvrirConnexion, 3000);
    } else if (["network", "server-error", "socket-error", "socket-closed"].includes(err.type)) {
      etatReseau(false);
      if (p.destroyed) setTimeout(ouvrirConnexion, 3000);
    }
  });
}
let reseauOk = false;
function etatReseau(ok) { reseauOk = ok; const s = $("#etat-reseau"); if (s) s.hidden = ok; }

function couper(c) {
  if (!liens.delete(c)) return;
  try { c.close(); } catch (e) { /* déjà fermé */ }
  publier();
  verifierTousRepondu();
}
function recevoir(c, m) {
  if (!m || typeof m !== "object") return;
  const l = liens.get(c) || { id: null, vu: 0, hote: false };
  liens.set(c, l);
  l.vu = Date.now();
  if (m.t === "ping") { c.send({ t: "pong" }); return; }
  if (m.t === "salut") {
    if (typeof m.id !== "string" || m.id.length < 8 || m.id.length > 40) return;
    // Un même téléphone n'a qu'un lien : on ferme l'ancien
    for (const [autre, x] of [...liens]) if (autre !== c && x.id === m.id) { liens.delete(autre); autre.close(); }
    l.id = m.id;
    if (m.secret && m.secret === etat.secret) etat.hote = m.id;
    l.hote = etat.hote === m.id;
    for (const x of liens.values()) x.hote = x.id === etat.hote;
    publier();
    return;
  }
  if (!l.id) return;
  if (m.t === "profil") {
    const erreur = enregistrer(l.id, m);
    if (erreur) c.send({ t: "toast", m: erreur }); else publier();
  } else if (m.t === "rep") repondre(l.id, m.c, m.ordre);
  else if (m.t === "cmd" && l.id === etat.hote) {
    const erreur = commander(m);
    if (erreur) c.send({ t: "toast", m: erreur });
  }
}
function enregistrer(id, m) {
  const ancien = etat.joueurs[id];
  const pseudo = String(m.pseudo || "").replace(/\s+/g, " ").trim().slice(0, 14);
  if (!pseudo) return "Écris ton pseudo";
  if (!ancien && Object.keys(etat.joueurs).length >= MAX_JOUEURS) return "La partie est complète (20 joueurs)";
  const autres = Object.entries(etat.joueurs).filter(([x]) => x !== id).map(([, j]) => j);
  if (autres.some((j) => j.pseudo.toLowerCase() === pseudo.toLowerCase())) return "Ce pseudo est déjà pris";
  if (!COULEURS[m.couleur]) return "Choisis une couleur";
  if (autres.some((j) => j.couleur === m.couleur)) return "Cette couleur vient d'être prise, choisis-en une autre";
  const enPartie = !["accueil", "fin"].includes(etat.phase);
  let equipe = ancien ? ancien.equipe : equipePlusPetite();
  // En pleine partie, seul l'animateur peut changer quelqu'un d'équipe
  if (Number.isInteger(m.equipe) && m.equipe >= 0 && m.equipe < etat.reglages.nbEquipes && !(ancien && enPartie)) equipe = m.equipe;
  etat.joueurs[id] = Object.assign({ n: 0, score: 0, serie: 0, bonnes: 0 }, ancien, { pseudo, couleur: m.couleur, equipe });
  if (!ancien) { etat.joueurs[id].n = etat.prochainNumero++; jouer("arrivee"); }
  return null;
}
function avertirHote(texte) { for (const [c, l] of liens) if (l.id === etat.hote && c.open) c.send({ t: "toast", m: texte }); }

/* Ce que chaque téléphone a le droit de voir (jamais la bonne réponse à l'avance) */
function vuePour(id) {
  const e = etat, q = question(), j = e.joueurs[id];
  const hote = id === e.hote, r = e.reglages;
  const v = {
    phase: e.phase, ordre: e.ordre, pause: e.pause, hote, mode: r.mode, nbEquipes: r.nbEquipes,
    moi: j ? { n: j.n, pseudo: j.pseudo, couleur: j.couleur, equipe: j.equipe, score: j.score, serie: j.serie, bonnes: j.bonnes } : null,
    prises: Object.entries(e.joueurs).filter(([x]) => x !== id).map(([, x]) => x.couleur),
    nbJoueurs: Object.keys(e.joueurs).length,
    dureeMs: r.duree * 1000, resteMs: resteMaintenant(),
    minuit: e.minuit ? { annee: e.minuit.annee, passe: Date.now() >= e.minuit.cible } : null,
  };
  if (e.phase !== "accueil" && q) {
    v.q = { num: e.index + 1, total: e.tirage.length, theme: q.theme, double: derniere() };
    if (e.phase !== "annonce" && !(e.phase === "question" && e.pause)) { v.q.question = q.question; v.q.choix = q.choix; }
    if (e.reponses[id]) v.choisi = e.reponses[id].c;
    if (["revelation", "classement", "fin"].includes(e.phase)) { v.q.bonne = q.bonne; v.gain = e.gains[id] || null; }
  }
  if (j && ["revelation", "classement", "fin"].includes(e.phase)) {
    v.rang = classementJoueurs().find((x) => x.id === id).rang;
    if (r.mode === "equipes") v.rangEquipe = classementEquipes().find((x) => x.n === j.equipe).rang;
  }
  if (hote) {
    const deja = new Set(lire(CLE_DEJA, []));
    const toutes = toutesLesQuestions();
    v.h = {
      code: e.code, reglages: r, wifi: e.wifi, sonActif: clicSon,
      joueurs: listeJoueurs().map((x) => ({ n: x.n, pseudo: x.pseudo, couleur: x.couleur, equipe: x.equipe, enLigne: x.enLigne })),
      restantes: toutes.filter((x) => !deja.has(cleQuestion(x))).length, total: toutes.length,
    };
  }
  return v;
}
function diffuser() {
  for (const [c, l] of liens) if (l.id && c.open) { try { c.send({ t: "vue", v: vuePour(l.id) }); } catch (e) { /* lien coupé */ } }
}
function publier() { sauver(); dessinerTele(); diffuser(); }

/* =====================================================================
   AFFICHAGE
   ===================================================================== */
function lienJoueur() { return garderServeur(adresseJeu() + "?j=" + etat.code); }
function lienAnimateur() { return garderServeur(adresseJeu() + "?a=" + etat.code + "-" + etat.secret); }
let forcerQRAnimateur = false;

function dessinerTele() {
  const e = etat, app = $("#app");
  const cle = [e.phase, e.ordre, e.pause].join("|");
  const nouveau = cle !== cleDessin;
  cleDessin = cle;
  if (nouveau) {
    document.body.dataset.phase = e.phase;
    app.innerHTML = ({ accueil: htmlAccueil, annonce: htmlAnnonce, question: htmlQuestion, revelation: htmlQuestion, classement: htmlClassement, fin: htmlFin })[e.phase]();
    if (e.phase === "classement") animerClassement();
  }
  // Petites mises à jour, sans tout redessiner
  if (e.phase === "accueil") {
    remplir("#acc-joueurs", htmlJoueursAccueil());
    remplir("#acc-wifi", htmlWifi());
    remplir("#acc-info", htmlInfoPartie());
    $("#acc-qr").dataset.code !== e.code && Object.assign($("#acc-qr").dataset, { code: e.code }) && ($("#acc-qr").innerHTML = dessinQR(lienJoueur()));
    remplir("#acc-code", esc(e.code));
  }
  if (e.phase === "question" && !e.pause) {
    const n = Object.keys(e.reponses).length, tot = listeJoueurs().filter((j) => j.enLigne || e.reponses[j.id]).length;
    remplir("#nb-reponses", `<b>${n}</b> / ${tot} réponses`);
  }
  dessinerCoins();
  etatReseau(reseauOk);
}
function remplir(sel, html) { const x = $(sel); if (x && x._html !== html) { x.innerHTML = html; x._html = html; } }

function dessinerCoins() {
  const montrer = !hoteConnecte() || forcerQRAnimateur;
  const coin = $("#coin-animateur");
  coin.hidden = !montrer;
  if (montrer) remplir("#coin-animateur", `<div class="mini-qr">${dessinQR(lienAnimateur())}</div><p><b>Animateur</b>${etat.hote ? "Téléphone déconnecté : rescannez" : "Un seul téléphone"}</p>`);
  $("#voile-son").hidden = clicSon;
  document.body.classList.toggle("sans-son", !clicSon);
}

function htmlAccueil() {
  return `<main class="tele accueil">
    <header><h1>Le Grand Quiz <span>du Réveillon</span></h1><p id="acc-info"></p></header>
    <section class="acc-centre">
      <div id="acc-wifi" class="bloc-wifi"></div>
      <div class="bloc-jeu">
        <div class="carte-qr" id="acc-qr"></div>
        <div class="acc-texte">
          <p class="etape">Scannez pour jouer</p>
          <p class="ou">ou ouvrez <b>${esc(adresseJeu().replace(/^https?:\/\//, "").replace(/\/$/, ""))}</b><br>et tapez le code</p>
          <p class="code" id="acc-code"></p>
        </div>
      </div>
    </section>
    <section id="acc-joueurs" class="acc-joueurs"></section>
    <p id="etat-reseau" class="alerte" hidden>📡 Connexion à Internet en cours…</p>
  </main>`;
}
function htmlWifi() {
  const w = etat.wifi;
  if (!w) return "";
  return `<div class="carte-qr">${dessinQR(texteWifi(w))}</div>
    <div class="acc-texte"><p class="etape">D'abord le Wi-Fi</p>
    <p class="ligne">Réseau <b>${esc(w.nom)}</b></p>${w.mdp ? `<p class="ligne">Mot de passe <b class="mdp">${esc(w.mdp)}</b></p>` : `<p class="ligne">Sans mot de passe</p>`}</div>`;
}
function htmlInfoPartie() {
  const r = etat.reglages, ign = toutesLesQuestions().ignorees;
  return `${r.nb} questions · ${r.duree} secondes · ${r.mode === "equipes" ? r.nbEquipes + " équipes" : "chacun pour soi"}${ign ? ` · ⚠️ ${pluriel(ign, "question")} mal écrite(s)` : ""}`;
}
function jeton(j) { return `<span class="jeton ${j.enLigne ? "" : "absent"}">${pastille(j)}${esc(j.pseudo)}</span>`; }
function htmlJoueursAccueil() {
  const l = listeJoueurs();
  if (etat.reglages.mode === "equipes") {
    return `<div class="acc-equipes">${classementEquipes().sort((a, b) => a.n - b.n).map((q) =>
      `<div class="acc-equipe" style="--c:${q.couleur}"><h2>${q.icone} ${q.nom}</h2><div class="jetons">${q.membres.map(jeton).join("") || "<i>En attente…</i>"}</div></div>`).join("")}</div>`;
  }
  return l.length ? `<h2>${pluriel(l.length, "joueur")} dans la salle</h2><div class="jetons">${l.map(jeton).join("")}</div>`
    : `<h2>Les joueurs apparaîtront ici</h2>`;
}
function entete() {
  const q = question(), t = THEMES[q.theme];
  return `<header class="haut"><span class="num">Question ${etat.index + 1}<small> / ${etat.tirage.length}</small></span>
    <span class="theme" style="background:${t.couleur}">${t.icone} ${esc(t.nom)}</span>
    ${derniere() ? '<span class="double">Points doublés</span>' : ""}</header>`;
}
function ecranPause() {
  return `<main class="tele pause"><h1>Pause</h1><p>🥂 On se ressert, on reprend dans un instant</p></main>`;
}
function htmlAnnonce() {
  if (etat.pause) return ecranPause();
  const t = THEMES[question().theme];
  return `<main class="tele annonce" style="--theme:${t.couleur}">
    <p class="num">Question ${etat.index + 1} / ${etat.tirage.length}</p>
    <div class="icone pop">${t.icone}</div><h1>${esc(t.nom)}</h1>
    ${derniere() ? '<p class="double">Dernière question : points doublés !</p>' : ""}</main>`;
}
function tailleTexte(t) { return t.length > 130 ? "tres-longue" : t.length > 75 ? "longue" : ""; }
function htmlQuestion() {
  if (etat.pause) return ecranPause();
  const q = question(), fini = etat.phase === "revelation";
  const votes = q.choix.map((_, i) => Object.entries(etat.reponses).filter(([, r]) => r.c === i).map(([id]) => ({ ...etat.joueurs[id] })).filter((j) => j.pseudo));
  const rapide = Object.entries(etat.reponses).filter(([id, r]) => r.c === q.bonne && etat.joueurs[id]).sort((a, b) => b[1].reste - a[1].reste)[0];
  return `<main class="tele jeu ${fini ? "fini" : ""}">
    ${entete()}
    <section class="zone-question">
      ${q.theme === "musique" ? `<div class="vinyle" aria-hidden="true"></div>` : ""}
      <p class="question ${tailleTexte(q.question)}">${esc(q.question)}</p>
      ${fini && q.info ? `<p class="info">${esc(q.info)}</p>` : ""}
    </section>
    ${fini ? `<div class="bilan">${rapide ? `⚡ Le plus rapide : <b>${esc(etat.joueurs[rapide[0]].pseudo)}</b>` : "Personne n'a trouvé !"}</div>`
      : `<div class="chrono"><div class="barre"><i id="barre-temps"></i></div><b id="secondes"></b><span id="nb-reponses"></span></div>`}
    <section class="choix n${q.choix.length}">${q.choix.map((c, i) =>
      `<div class="rep r${i} ${fini ? (i === q.bonne ? "bonne" : "fausse") : ""}"><span class="lettre">${LETTRES[i]}</span><span class="texte">${esc(c)}</span>
      ${fini ? `<span class="votes">${votes[i].map(pastille).join("")}</span>` : ""}</div>`).join("")}</section>
  </main>`;
}
/* --- Classement : les barres partent de l'ancienne place et glissent vers la nouvelle --- */
function lignesClassement() { return etat.reglages.mode === "equipes" ? classementEquipes().filter((x) => x.membres.length) : classementJoueurs(); }
function htmlClassement() {
  const l = lignesClassement(), eq = etat.reglages.mode === "equipes";
  const col = l.length > 10 ? 2 : 1, parCol = Math.ceil(l.length / col);
  return `<main class="tele classement">
    <header class="haut"><h1>Classement</h1><span class="num">après ${pluriel(etat.index + 1, "question")} <small>/ ${etat.tirage.length}</small></span></header>
    <section class="lignes col${col}" style="--n:${Math.max(parCol, 5)}">${l.map((x) => {
      const c = eq ? x.couleur : COULEURS[x.couleur];
      return `<div class="ligne-cl" data-n="${x.n}" style="--c:${c}"><span class="rang">${x.rang}</span>${eq ? `<span class="pastille" style="background:${c}">${x.icone}</span>` : pastille(x)}
        <span class="nom">${esc(eq ? x.nom : x.pseudo)}${!eq && x.serie >= 3 ? ` <small>🔥 ${x.serie}</small>` : ""}${eq ? `<small>${x.membres.map((m) => esc(m.pseudo)).join(", ")}</small>` : ""}</span><b class="pts">${nombre(x.score)}</b></div>`;
    }).join("")}</section>
    <footer class="rejoindre"><div class="mini-qr">${dessinQR(lienJoueur())}</div><p>Vous venez d'arriver ?<br>Rejoignez avec le code <b>${esc(etat.code)}</b></p></footer>
  </main>`;
}
function placerLignes(places) {
  const col = document.querySelector(".lignes.col2") ? 2 : 1;
  const nb = places.length, parCol = Math.ceil(nb / col);
  places.forEach(({ n, place }) => {
    const x = document.querySelector(`.ligne-cl[data-n="${n}"]`); if (!x) return;
    x.style.setProperty("--y", place % parCol); x.style.setProperty("--x", Math.floor(place / parCol));
  });
}
function animerClassement() {
  const l = lignesClassement(), ordre = etat.ordre;
  const anciens = l.map((x) => ({ n: x.n, place: avantClassement[x.n] ? avantClassement[x.n].place : 99, score: avantClassement[x.n] ? avantClassement[x.n].score : x.score }))
    .sort((a, b) => a.place - b.place).map((x, i) => ({ ...x, place: i }));
  placerLignes(anciens);
  anciens.forEach((a) => { document.querySelector(`.ligne-cl[data-n="${a.n}"] .pts`).textContent = nombre(a.score); });
  setTimeout(() => {
    if (etat.ordre !== ordre) return;
    document.querySelector(".lignes").classList.add("anime");
    placerLignes(l.map((x, i) => ({ n: x.n, place: i })));
    const debut = performance.now();
    (function compter() {
      if (etat.ordre !== ordre) return;
      const p = Math.min(1, (performance.now() - debut) / 900);
      l.forEach((x) => {
        const a = anciens.find((y) => y.n === x.n), el = document.querySelector(`.ligne-cl[data-n="${x.n}"] .pts`);
        if (el) el.textContent = nombre(a.score + (x.score - a.score) * p);
      });
      if (p < 1) requestAnimationFrame(compter);
    })();
  }, 700);
}
function htmlFin() {
  const eq = etat.reglages.mode === "equipes", l = lignesClassement();
  const podium = l.slice(0, 3), reste = l.slice(3);
  const nom = (x) => esc(eq ? x.nom : x.pseudo);
  const premiers = l.filter((x) => x.rang === 1);
  const meilleur = eq ? classementJoueurs()[0] : null;
  return `<main class="tele fin ${reste.length > 7 ? "dense" : ""}">
    <h1>${premiers.length > 1 ? "Égalité au sommet !" : (eq ? "L'" + nom(l[0]) + " l'emporte !" : nom(l[0]) + " gagne le quiz !")}</h1>
    <section class="podium">${[1, 0, 2].map((i) => podium[i]).map((x, k) => !x ? "<div></div>" : `
      <div class="marche m${[2, 1, 3][k]}" style="--c:${eq ? x.couleur : COULEURS[x.couleur]}">
        ${eq ? `<span class="pastille" style="background:${x.couleur}">${x.icone}</span>` : pastille(x)}
        <b class="nom">${nom(x)}</b><span class="pts">${nombre(x.score)} pts</span><div class="bloc">${x.rang}</div></div>`).join("")}</section>
    ${meilleur ? `<p class="mvp">⭐ Meilleur joueur : <b>${esc(meilleur.pseudo)}</b>, ${nombre(meilleur.score)} pts</p>` : ""}
    ${reste.length ? `<section class="suite">${reste.map((x) => `<span class="jeton"><b>${ordinal(x.rang)}</b> ${eq ? x.icone : pastille(x)} ${nom(x)} <small>${nombre(x.score)}</small></span>`).join("")}</section>` : ""}
  </main>`;
}

/* Le battement : chrono, minuit et téléphones silencieux */
function battre() {
  battreMinuit();
  if (etat.phase === "question" && !etat.pause) {
    const reste = resteMaintenant(), s = Math.ceil(reste / 1000);
    const barre = $("#barre-temps"), sec = $("#secondes");
    if (barre) { barre.style.transform = `scaleX(${reste / (etat.reglages.duree * 1000)})`; barre.classList.toggle("urgent", s <= 5); }
    if (sec) { sec.textContent = s; sec.classList.toggle("urgent", s <= 5); }
    if (s <= 5 && s > 0 && s !== dernierTic) { dernierTic = s; jouer("tic"); }
    if (reste <= 0) clore();
  }
}
function surveiller() {
  const t = Date.now();
  for (const [c, l] of [...liens]) if (t - l.vu > 12000) couper(c);
}

function modeTele() {
  document.body.className = "mode-tele";
  const garde = lire(CLE_ETAT, null);
  etat = Object.assign(etatInitial(), garde || {});
  if (etat.minuit && etat.minuit.essai) etat.minuit = null;
  if (["annonce", "question", "revelation"].includes(etat.phase)) {
    // La page a été rechargée en pleine question : on la rejoue, en commençant par une pause
    if (etat.phase === "revelation") etat.phase = "classement";
    else { etat.phase = "annonce"; etat.reponses = {}; etat.resteMs = etat.reglages.duree * 1000; etat.pause = true; }
  }
  etat.ordre++;
  publier();
  ouvrirConnexion();
  setInterval(battre, 100);
  setInterval(surveiller, 3000);
  garderEcranAllume();
  document.addEventListener("visibilitychange", garderEcranAllume);

  const activer = () => {
    if (clicSon) return;
    clicSon = true;
    const a = audio(); if (a) a.resume();
    if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
    publier();
  };
  document.addEventListener("click", activer);
  document.addEventListener("keydown", (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.repeat) return;
    activer();
    // Secours au clavier si le téléphone de l'animateur tombe en panne
    const k = ev.key.toLowerCase();
    if (k === " " || k === "arrowright") { ev.preventDefault(); if (etat.minuit) fermerMinuit(); else if (etat.phase === "accueil") { const m = demarrer(); if (m) toast(m); } else suivante(); }
    else if (k === "p") commander({ action: "pause" });
    else if (k === "m") { if (etat.minuit) fermerMinuit(); else lancerMinuit(false); }
    else if (k === "a") { forcerQRAnimateur = !forcerQRAnimateur; dessinerCoins(); }
    else if (k === "f") { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); }
  });
}
