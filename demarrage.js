/* =====================================================================
   DÉMARRAGE : cette page est-elle la TV ou un téléphone ?
     ?j=CODE          → un joueur          ?a=CODE-SECRET → l'animateur
     (rien) sur un ordinateur → la TV      (rien) sur un téléphone → taper le code
   ===================================================================== */
"use strict";
(function () {
  const p = parametres();
  const joueur = (p.get("j") || "").toUpperCase(), anim = (p.get("a") || "").split("-");
  if (/^[A-Z]{4}$/.test(joueur)) modeTelephone(joueur);
  else if (/^[A-Za-z]{4}$/.test(anim[0]) && anim[1]) modeTelephone(anim[0].toUpperCase(), anim[1]);
  else if (p.has("rejoindre")) ecranCode();
  else if (!p.has("tele") && matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 700) ecranCode();
  else modeTele();
})();
