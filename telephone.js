/* =====================================================================
   Le Grand Quiz du Réveillon — LE TÉLÉPHONE (joueur et animateur)
   Il affiche ce que la TV lui envoie et lui transmet les appuis.
   ===================================================================== */
"use strict";

const CLE_MOI = "reveillon-telephone";
let monId = null, codeTele = null, secretHote = null;
let peerTel = null, lien = null, dernierePong = 0, liaison = "attente", dejaRelie = false;
let vue = null, finLocale = 0, essaiEnCours = 0;
let brouillon = { pseudo: "", couleur: null, equipe: null };
let modifierProfil = false, menuOuvert = false, wifiOuvert = false, dernierEcran = "", aRedessiner = false;
let derniereVibration = "";
let brouillonWifi = null;                // ce qui est en train d'être tapé, pour ne jamais le perdre

/* ---------- Écran « tapez le code » ---------- */
function ecranCode(message) {
  document.body.className = "mode-tel";
  $("#app").innerHTML = `<main class="tel entree">
    <h1>Le Grand Quiz <span>du Réveillon</span></h1>
    <form id="form-code"><label for="code">Code affiché sur la TV</label>
      <input id="code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD">
      ${message ? `<p class="erreur">${esc(message)}</p>` : ""}
      <button class="gros or">Rejoindre</button></form>
    <p class="aide">C'est l'écran de la TV ? <a href="${esc(garderServeur(adresseJeu() + "?tele=1"))}">Afficher le jeu ici</a></p>
  </main>`;
  $("#form-code").onsubmit = (ev) => {
    ev.preventDefault();
    const c = $("#code").value.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(c)) { ecranCode("Le code fait 4 lettres"); return; }
    location.href = garderServeur(adresseJeu() + "?j=" + c);
  };
}

/* ---------- Connexion ---------- */
function relier() {
  const moi = ++essaiEnCours;
  if (peerTel) peerTel.destroy();
  lien = null;
  afficherLiaison(dejaRelie ? "coupe" : "attente");
  const p = peerTel = new Peer(optionsPeer());
  const secours = setTimeout(() => recommencer(moi, 500), 12000);
  p.on("open", () => {
    if (moi !== essaiEnCours) return;
    const c = p.connect(PREFIXE + codeTele, { reliable: true, serialization: "json" });
    c.on("open", () => {
      if (moi !== essaiEnCours) return;
      clearTimeout(secours);
      lien = c; dernierePong = Date.now(); dejaRelie = true;
      c.send({ t: "salut", id: monId, secret: secretHote });
      afficherLiaison("ok");
    });
    c.on("data", (m) => {
      if (moi !== essaiEnCours) return;
      dernierePong = Date.now();
      if (m.t === "vue") recevoirVue(m.v);
      else if (m.t === "toast") toast(m.m);
    });
    c.on("close", () => recommencer(moi, 800));
    c.on("error", () => recommencer(moi, 1500));
  });
  p.on("error", (err) => {
    if (err.type === "peer-unavailable" && !dejaRelie) afficherLiaison("introuvable");
    recommencer(moi, 2500);
  });
}
function recommencer(moi, delai) {
  if (moi !== essaiEnCours) return;
  essaiEnCours++;                        // cette tentative est terminée
  const suivant = essaiEnCours;
  lien = null;
  if (dejaRelie) afficherLiaison("coupe");
  setTimeout(() => { if (suivant === essaiEnCours) relier(); }, delai);
}
function envoyer(m) {
  if (!lien || !lien.open) { toast("Reconnexion en cours, réessaie dans un instant"); return false; }
  lien.send(m);
  return true;
}
function commande(action, plus) { return envoyer(Object.assign({ t: "cmd", action }, plus)); }
function afficherLiaison(s) {
  if (liaison === "introuvable" && s === "attente") s = "introuvable";
  liaison = s;
  const b = $("#barre-connexion");
  b.hidden = s === "ok" || !vue;
  b.textContent = "📡 Reconnexion à la TV…";
  if (!vue) {
    $("#app").innerHTML = `<main class="tel entree"><h1>Le Grand Quiz <span>du Réveillon</span></h1>
      <p class="patience">${s === "introuvable" ? `La TV avec le code <b>${esc(codeTele)}</b> ne répond pas. J'essaie encore…` : "Connexion à la TV…"}</p>
      ${s === "introuvable" ? `<a class="gros gris" href="${esc(garderServeur(adresseJeu() + "?rejoindre=1"))}">Taper un autre code</a>` : ""}</main>`;
  }
}

/* ---------- Réception de l'affichage ---------- */
function recevoirVue(v) {
  const premiere = !vue;
  vue = v;
  finLocale = performance.now() + v.resteMs;
  if (premiere) $("#barre-connexion").hidden = true;
  if (v.moi) { brouillon.pseudo = v.moi.pseudo; ecrire(CLE_MOI + "-profil", { pseudo: v.moi.pseudo, couleur: v.moi.couleur }); }
  if (v.phase !== "accueil" && v.phase !== "fin") modifierProfil = false;
  if (v.phase === "revelation" && v.gain && derniereVibration !== v.ordre && navigator.vibrate) {
    derniereVibration = v.ordre;
    navigator.vibrate(v.gain.juste ? [60, 60, 120] : 250);
  }
  dessinerTel();
}
function saisieEnCours() {
  const a = document.activeElement;
  return a && a.tagName === "INPUT" && a.type !== "checkbox" && $("#app").contains(a);
}
function dessinerTel() {
  if (!vue) return;
  document.body.className = "mode-tel";
  const v = vue;
  const profil = (!v.moi || modifierProfil);
  const ecran = v.minuit ? "minuit" : profil && !(v.hote && v.phase !== "accueil" && !v.moi) ? "profil" : v.phase;
  // On ne redessine pas pendant que quelqu'un tape au clavier (sauf changement d'écran)
  if (saisieEnCours() && ecran === dernierEcran) { aRedessiner = true; majCouleurs(); return; }
  aRedessiner = false;
  const haut = ecran === dernierEcran ? window.scrollY : 0;
  dernierEcran = ecran;
  let html = "";
  if (ecran === "minuit") html = v.minuit.passe ? `<div class="etat or"><p class="grand">🎆</p><h2>Bonne année ${v.minuit.annee} !</h2></div>` : `<div class="etat"><p class="grand">🕛</p><h2>Tout le monde regarde la TV !</h2></div>`;
  else if (ecran === "profil") html = htmlProfil();
  else html = ({ accueil: telAccueil, annonce: telAnnonce, question: telQuestion, revelation: telResultat, classement: telResultat, fin: telFin })[ecran]();
  const moi = v.moi && ecran !== "profil" ? `<header class="moi">${pastille(v.moi)}<b>${esc(v.moi.pseudo)}</b>
    ${v.mode === "equipes" ? `<span class="puce" style="background:${EQUIPES[v.moi.equipe].couleur};color:${encre(EQUIPES[v.moi.equipe].couleur)}">${EQUIPES[v.moi.equipe].nom}</span>` : ""}
    <span class="score">${nombre(v.moi.score)} pts</span></header>` : "";
  const barre = v.hote && (v.phase !== "accueil" || v.minuit) ? htmlBarreHote() : "";
  $("#app").innerHTML = `<main class="tel ${barre ? "avec-barre" : ""}" data-ecran="${ecran}">${moi}${html}${v.hote && v.phase === "accueil" && !v.minuit ? htmlHote() : ""}</main>${barre}${menuOuvert && v.hote ? htmlMenu() : ""}`;
  window.scrollTo(0, haut);
}

/* ---------- Pseudo, couleur, équipe ---------- */
function htmlProfil() {
  const v = vue;
  if (brouillon.couleur === null || (v.prises.includes(brouillon.couleur) && !(v.moi && v.moi.couleur === brouillon.couleur))) {
    const libres = COULEURS.map((_, i) => i).filter((i) => !v.prises.includes(i));
    brouillon.couleur = libres.length ? libres[Math.floor(Math.random() * libres.length)] : null;
  }
  return `<form id="form-profil" class="profil">
    <h2>${v.moi ? "Modifier mon profil" : v.hote ? "Toi aussi, tu joues !" : "Qui es-tu ?"}</h2>
    <label for="pseudo">Prénom ou pseudo</label>
    <input id="pseudo" maxlength="14" autocomplete="off" value="${esc(brouillon.pseudo)}" placeholder="Ex. : Mamie & Léo">
    <p class="titre">Ta couleur</p>
    <div class="couleurs">${COULEURS.map((c, i) => `<button type="button" class="couleur" data-couleur="${i}" style="background:${c}" aria-label="Couleur ${i + 1}"></button>`).join("")}</div>
    ${v.mode === "equipes" ? `<p class="titre">Ton équipe</p><div class="equipes">${EQUIPES.slice(0, v.nbEquipes).map((q, i) =>
      `<button type="button" class="btn-equipe ${(brouillon.equipe === null ? (v.moi ? v.moi.equipe : -1) : brouillon.equipe) === i ? "choisi" : ""}" data-equipe="${i}" style="--c:${q.couleur}">${q.icone} ${q.nom.replace("Équipe ", "")}</button>`).join("")}</div>` : ""}
    <button class="gros or">${v.moi ? "Enregistrer" : "C'est parti !"}</button>
    ${v.moi ? `<button type="button" class="gros gris" data-local="annuler">Annuler</button>` : ""}
  </form>`;
}
function majCouleurs() {
  document.querySelectorAll(".couleur").forEach((b) => {
    const i = Number(b.dataset.couleur);
    b.disabled = vue.prises.includes(i);
    b.classList.toggle("choisi", i === brouillon.couleur);
    b.setAttribute("aria-pressed", i === brouillon.couleur);
  });
}

/* ---------- Écrans du joueur ---------- */
function telAccueil() {
  return `<div class="etat"><p class="grand">🥂</p><h2>Tu es dans la partie !</h2>
    <p>${vue.hote ? "Lance le quiz quand tout le monde est là." : "Regarde la TV, ça va bientôt commencer."}</p>
    <button class="lien" data-local="modifier">Changer mon pseudo ou ma couleur</button></div>`;
}
function telAnnonce() {
  if (vue.pause) return telPause();
  const t = THEMES[vue.q.theme];
  return `<div class="etat plein" style="background:${t.couleur}"><p>Question ${vue.q.num} / ${vue.q.total}</p><p class="grand">${t.icone}</p><h2>${esc(t.nom)}</h2>${vue.q.double ? "<p><b>Points doublés !</b></p>" : ""}</div>`;
}
function telPause() { return `<div class="etat"><p class="grand">⏸️</p><h2>Pause</h2><p>On reprend dans un instant.</p></div>`; }
function telQuestion() {
  const v = vue, fait = v.choisi !== undefined;
  if (v.pause) return telPause();
  if (!v.moi) return `<div class="etat"><h2>${esc(v.q.question)}</h2></div>`;
  return `<div class="jeu-tel"><div class="temps"><i id="temps-tel"></i></div>
    <p class="q">${v.q.theme === "musique" ? "🎵 " : ""}${esc(v.q.question)}</p>
    <div class="boutons n${v.q.choix.length}">${v.q.choix.map((c, i) =>
      `<button class="rep r${i} ${fait ? (v.choisi === i ? "choisi" : "eteint") : ""}" data-rep="${i}" ${fait ? "disabled" : ""}><span class="lettre">${LETTRES[i]}</span><span class="texte">${esc(c)}</span></button>`).join("")}</div>
    <p class="attente-rep">${fait ? "Réponse envoyée ! On attend les autres…" : "&nbsp;"}</p></div>`;
}
function telResultat() {
  const v = vue, g = v.gain;
  if (v.pause) return telPause();
  if (!v.moi) return `<div class="etat"><h2>Réponse : ${esc(v.q.choix[v.q.bonne])}</h2></div>`;
  const rang = v.mode === "equipes" ? `Ton équipe est ${ordinal(v.rangEquipe).replace("1er", "1re")}` : `Tu es ${ordinal(v.rang)} sur ${v.nbJoueurs}`;
  const genre = g && g.juste ? "juste" : "rate";
  return `<div class="etat plein ${genre}"><p class="grand">${g && g.juste ? "✅" : v.choisi === undefined ? "⏰" : "❌"}</p>
    <h2>${g && g.juste ? "Bravo !" : v.choisi === undefined ? "Pas de réponse" : "Raté !"}</h2>
    ${g && g.juste ? `<p class="gain">+${nombre(g.points)}</p>` : `<p>C'était : <b>${esc(v.q.choix[v.q.bonne])}</b></p>`}
    ${g && g.bonus ? `<p>🔥 ${v.moi.serie} de suite : +${g.bonus} de bonus</p>` : ""}
    <p class="rang-tel">${rang}</p></div>`;
}
function telFin() {
  const v = vue;
  if (!v.moi) return `<div class="etat"><h2>Partie terminée</h2></div>`;
  const r = v.mode === "equipes" ? v.rangEquipe : v.rang;
  return `<div class="etat ${r === 1 ? "or" : ""}"><p class="grand">${["🏆", "🥈", "🥉"][r - 1] || "🎉"}</p>
    <h2>${v.mode === "equipes" ? `Ton équipe finit ${ordinal(r).replace("1er", "1re")}` : `Tu finis ${ordinal(r)} sur ${v.nbJoueurs}`}</h2>
    <p>${nombre(v.moi.score)} points · ${pluriel(v.moi.bonnes, "bonne")} ${v.moi.bonnes > 1 ? "réponses" : "réponse"} sur ${v.q ? v.q.total : ""}</p></div>`;
}

/* ---------- Commandes de l'animateur ---------- */
function htmlBarreHote() {
  const v = vue;
  if (v.minuit) return `<nav class="barre-hote"><button class="gros gris" data-cmd="minuit-fermer">Fermer et revenir au quiz</button></nav>`;
  const libelle = v.pause ? "▶️ Reprendre" : ({ annonce: "…", question: "⏹️ Montrer la réponse", revelation: "📊 Classement", classement: "⏭️ Question suivante", fin: "🔄 Retour à l'accueil" })[v.phase];
  const pause = ["annonce", "question", "revelation"].includes(v.phase) && !v.pause;
  return `<nav class="barre-hote"><button class="gros gris carre" data-local="menu" aria-label="Menu animateur">☰</button>
    ${pause ? `<button class="gros gris carre" data-cmd="pause" aria-label="Pause">⏸️</button>` : ""}
    <button class="gros or" data-cmd="suivante" ${v.phase === "annonce" && !v.pause ? "disabled" : ""}>${libelle}</button></nav>`;
}
function htmlMenu() {
  return `<div class="voile" data-local="menu"></div><aside class="menu"><h2>Menu animateur</h2>
    ${htmlMinuit()}${htmlBlocWifi()}${htmlListeJoueurs()}
    <button class="gros rouge" data-cmd="arreter" data-confirmer="Arrêter la partie ? Les scores seront perdus.">🚪 Arrêter la partie</button>
    <button class="gros gris" data-local="menu">Fermer le menu</button></aside>`;
}
function htmlMinuit() {
  return `<section class="bloc"><h3>🕛 Minuit</h3><p>Affiche le compte à rebours sur la TV. Le quiz se met en pause tout seul.</p>
    <button class="gros or" data-cmd="minuit">Lancer le compte à rebours</button>
    <button class="lien" data-cmd="minuit" data-essai="1">Faire un essai de 15 secondes</button></section>`;
}
function htmlBlocWifi() {
  const w = vue.h.wifi;
  if (w && !wifiOuvert) {
    return `<section class="bloc"><h3>📶 Wi-Fi : ${esc(w.nom)}</h3>
      <div class="qr-tel">${dessinQR(texteWifi(w))}</div>
      <p>Il est affiché sur l'accueil de la TV. Tes amis peuvent aussi scanner ce QR code sur ton téléphone.</p>
      <button class="lien" data-local="wifi">Modifier</button> <button class="lien" data-cmd="wifi" data-confirmer="Ne plus afficher le Wi-Fi ?">Retirer</button></section>`;
  }
  const m = brouillonWifi || w || lire(CLE_MOI + "-wifi", null) || { nom: "", mdp: "" };
  return `<section class="bloc"><h3>📶 Partager mon Wi-Fi</h3>
    <form id="form-wifi"><label for="wifi-nom">Nom du réseau, écrit exactement pareil</label>
      <input id="wifi-nom" maxlength="32" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(m.nom)}">
      <label for="wifi-mdp">Mot de passe</label>
      <input id="wifi-mdp" maxlength="63" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(m.mdp)}">
      <button class="gros or">Afficher sur la TV</button></form>
    <p class="petit">Gardé seulement sur ce téléphone et sur l'ordinateur de la TV.</p></section>`;
}
function htmlListeJoueurs() {
  const v = vue, l = v.h.joueurs;
  if (!l.length) return "";
  return `<section class="bloc"><h3>👥 Joueurs (${l.length})</h3><ul class="liste">${l.map((j) => `<li class="${j.enLigne ? "" : "absent"}">${pastille(j)}<span>${esc(j.pseudo)}${j.enLigne ? "" : " <small>(déconnecté)</small>"}</span>
    ${v.mode === "equipes" ? `<select data-deplacer="${j.n}" aria-label="Équipe de ${esc(j.pseudo)}">${EQUIPES.slice(0, v.nbEquipes).map((q, i) => `<option value="${i}" ${i === j.equipe ? "selected" : ""}>${q.icone} ${q.nom.replace("Équipe ", "")}</option>`).join("")}</select>` : ""}
    <button class="croix" data-cmd="retirer" data-n="${j.n}" data-confirmer="Retirer ${esc(j.pseudo)} de la partie ?" aria-label="Retirer ${esc(j.pseudo)}">✕</button></li>`).join("")}</ul></section>`;
}
function htmlHote() {
  const v = vue, r = v.h.reglages;
  const groupe = (nom, valeurs, actuel, texte) => `<div class="groupe">${valeurs.map((x) => `<button class="opt ${x === actuel ? "choisi" : ""}" data-reglage="${nom}" data-valeur="${x}" aria-pressed="${x === actuel}">${texte ? texte(x) : x}</button>`).join("")}</div>`;
  return `<div class="hote">
    ${v.h.sonActif ? "" : `<p class="alerte">🔇 Le son de la TV est coupé : clique une fois sur l'écran de l'ordinateur.</p>`}
    <button class="gros or enorme" data-cmd="demarrer" ${v.h.joueurs.length ? "" : "disabled"}>▶️ Commencer le quiz</button>
    ${htmlBlocWifi()}
    <section class="bloc"><h3>⚙️ La partie</h3>
      <p class="titre">Mode</p>${groupe("mode", ["solo", "equipes"], r.mode, (x) => (x === "solo" ? "Chacun pour soi" : "Équipes"))}
      ${r.mode === "equipes" ? `<p class="titre">Nombre d'équipes</p>${groupe("nbEquipes", [2, 3, 4], r.nbEquipes)}` : ""}
      <p class="titre">Nombre de questions</p>${groupe("nb", [10, 20, 30, 40], r.nb)}
      <p class="titre">Secondes par question</p>${groupe("duree", [15, 20, 30], r.duree)}
      <p class="titre">Thèmes</p><div class="themes">${Object.entries(THEMES).map(([k, t]) => `<button class="opt ${r.themes.includes(k) ? "choisi" : ""}" data-theme="${k}" aria-pressed="${r.themes.includes(k)}">${t.icone} ${esc(t.nom)}</button>`).join("")}</div>
      <p class="petit">Encore ${v.h.restantes} questions jamais posées sur ${v.h.total}. <button class="lien" data-cmd="remettre" data-confirmer="Remettre toutes les questions ? Certaines pourront revenir.">Tout remettre</button></p>
    </section>
    ${htmlListeJoueurs()}${htmlMinuit()}
  </div>`;
}

/* ---------- Appuis ---------- */
function brancherAppuis() {
  document.addEventListener("click", (ev) => {
    const b = ev.target.closest("button, .voile"); if (!b || b.disabled || !vue) return;
    const d = b.dataset;
    if (d.rep !== undefined) {
      if (vue.choisi !== undefined || finLocale <= performance.now()) return;
      if (envoyer({ t: "rep", c: Number(d.rep), ordre: vue.ordre })) { vue.choisi = Number(d.rep); vue.resteMs = finLocale - performance.now(); dessinerTel(); if (navigator.vibrate) navigator.vibrate(30); }
    } else if (d.couleur !== undefined) { brouillon.couleur = Number(d.couleur); majCouleurs(); }
    else if (d.equipe !== undefined) { brouillon.equipe = Number(d.equipe); document.querySelectorAll(".btn-equipe").forEach((x) => x.classList.toggle("choisi", x === b)); }
    else if (d.reglage) commande("reglages", { valeurs: { [d.reglage]: d.reglage === "mode" ? d.valeur : Number(d.valeur) } });
    else if (d.theme) {
      const t = vue.h.reglages.themes, n = t.includes(d.theme) ? t.filter((x) => x !== d.theme) : t.concat(d.theme);
      if (n.length) commande("reglages", { valeurs: { themes: n } }); else toast("Garde au moins un thème");
    } else if (d.cmd) {
      if (d.confirmer && !confirm(d.confirmer)) return;
      const plus = { ordre: vue.ordre };
      if (d.n) plus.n = Number(d.n);
      if (d.essai) plus.essai = true;
      if (d.cmd === "wifi") { wifiOuvert = false; ecrire(CLE_MOI + "-wifi", null); }
      if (commande(d.cmd, plus) && ["arreter", "minuit"].includes(d.cmd)) menuOuvert = false;
    } else if (d.local === "menu") { menuOuvert = !menuOuvert; dessinerTel(); }
    else if (d.local === "wifi") { wifiOuvert = true; dessinerTel(); }
    else if (d.local === "modifier") { modifierProfil = true; brouillon.couleur = vue.moi.couleur; brouillon.equipe = null; dessinerTel(); majCouleurs(); }
    else if (d.local === "annuler") { modifierProfil = false; dessinerTel(); }
  });
  document.addEventListener("submit", (ev) => {
    if (ev.target.id === "form-profil") {
      ev.preventDefault();
      const pseudo = $("#pseudo").value.trim();
      if (!pseudo) { toast("Écris ton pseudo"); return; }
      $("#pseudo").blur();
      if (envoyer({ t: "profil", pseudo, couleur: brouillon.couleur, equipe: brouillon.equipe })) modifierProfil = false;
    } else if (ev.target.id === "form-wifi") {
      ev.preventDefault();
      const nom = $("#wifi-nom").value.trim(), mdp = $("#wifi-mdp").value;
      if (!nom) { toast("Écris le nom du Wi-Fi"); return; }
      if (mdp && mdp.length < 8) { toast("Un mot de passe Wi-Fi a au moins 8 caractères"); return; }
      document.activeElement.blur();
      if (commande("wifi", { nom, mdp })) { wifiOuvert = false; brouillonWifi = null; ecrire(CLE_MOI + "-wifi", { nom, mdp }); toast("Wi-Fi affiché sur la TV"); }
    }
  });
  document.addEventListener("input", (ev) => { if (ev.target.id === "pseudo") brouillon.pseudo = ev.target.value;
    else if (ev.target.id.startsWith("wifi-")) brouillonWifi = { nom: $("#wifi-nom").value, mdp: $("#wifi-mdp").value };
  });
  document.addEventListener("change", (ev) => { if (ev.target.dataset.deplacer) commande("deplacer", { n: Number(ev.target.dataset.deplacer), equipe: Number(ev.target.value) }); });
  document.addEventListener("focusout", () => setTimeout(() => { if (aRedessiner && !saisieEnCours()) dessinerTel(); }, 250));
  new MutationObserver(() => { if (vue && document.querySelector(".couleur")) majCouleurs(); }).observe($("#app"), { childList: true });
}

function modeTelephone(code, secret) {
  codeTele = code; secretHote = secret || null;
  monId = lire(CLE_MOI, null);
  if (!monId) { monId = auHasard(20, "abcdefghjkmnpqrstuvwxyz23456789"); ecrire(CLE_MOI, monId); }
  const p = lire(CLE_MOI + "-profil", null);
  if (p) { brouillon.pseudo = p.pseudo || ""; brouillon.couleur = COULEURS[p.couleur] ? p.couleur : null; }
  document.body.className = "mode-tel";
  brancherAppuis();
  relier();
  setInterval(() => {
    if (lien && lien.open) {
      if (Date.now() - dernierePong > 9000) recommencer(essaiEnCours, 100);
      else lien.send({ t: "ping" });
    }
  }, 2500);
  (function temps() {
    const i = $("#temps-tel");
    if (i && vue) {
      const r = Math.max(0, finLocale - performance.now());
      i.style.transform = `scaleX(${r / vue.dureeMs})`;
      i.classList.toggle("urgent", r < 5000);
    }
    requestAnimationFrame(temps);
  })();
  const reveil = () => {
    garderEcranAllume();
    if (document.visibilityState !== "visible") return;
    // Retour de veille : si la TV ne répond pas vite, on se reconnecte
    if (!lien || !lien.open) recommencer(essaiEnCours, 50);
    else { lien.send({ t: "ping" }); dernierePong = Math.min(dernierePong, Date.now() - 6500); }
  };
  document.addEventListener("visibilitychange", reveil);
  document.addEventListener("click", garderEcranAllume);
}
