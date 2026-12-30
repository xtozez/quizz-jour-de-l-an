# 🥂 Le Grand Quiz du Réveillon

**Un quiz gratuit pour animer le Nouvel An : les questions s'affichent sur la TV, chacun répond sur son téléphone.**

Rien à installer, pas de compte à créer. Jusqu'à 20 joueurs par partie, petits et grands.

> 🏠 **Réservé à un usage privé et non commercial** : voir la [licence](LICENSE.md).

### 👉 [Jouer maintenant](https://xtozez.github.io/quizz-jour-de-l-an/)
*(à ouvrir sur l'ordinateur branché à la TV)*

![L'écran d'accueil sur la TV, avec le QR code à scanner](images/accueil.png)

| Sur la TV | Sur le téléphone |
|---|---|
| ![Une question affichée sur la TV](images/question.png) | <img src="images/telephone.png" alt="La même question sur un téléphone" width="220"> |

## ✨ Ce qu'il y a dedans
- **318 questions**, avec pour chacune le lien de la page où la réponse a été vérifiée
- **8 thèmes** : Nouvel An & traditions, Rétro 2026, Blind test, Films & séries, Cuisine & boissons, Géographie & voyages, Sport, Vrai ou faux
- **Un blind test de 103 chansons**, d'ABBA aux tubes de 2026 (quelques-unes ont des paroles crues)
- **Chacun pour soi ou en équipes** (de 2 à 4)
- **Le compte à rebours de minuit**, avec feux d'artifice
- **Le partage du Wi-Fi** par QR code, pour que les invités n'aient rien à taper

## 🎮 Comment jouer
**Il faut** un ordinateur branché à la TV, un téléphone par joueur (ou par duo) et Internet.

1. Sur l'ordinateur, ouvrez [le jeu](https://xtozez.github.io/quizz-jour-de-l-an/) avec Chrome ou Edge.
2. **Cliquez une fois sur la page** : cela active le son et le plein écran.
3. L'animateur scanne le **petit QR code « Animateur »**, en bas à droite. Il joue aussi, et c'est lui qui commande la partie.
4. *(Facultatif)* Dans **Partager mon Wi-Fi**, l'animateur tape le nom et le mot de passe : un QR code Wi-Fi s'affiche sur la TV.
5. Les invités scannent le **grand QR code**, puis choisissent leur pseudo et leur couleur.
6. L'animateur choisit le mode, les thèmes et le nombre de questions, puis lance la partie.

### Les points
- Bonne réponse : de **500 à 1 000 points**, selon la rapidité
- Mauvaise réponse, ou pas de réponse : 0
- Dès 3 bonnes réponses de suite : **+100 points** 🔥 à chaque fois
- La **dernière question compte double**
- En équipes, le score est la **moyenne** des joueurs présents : une petite équipe a autant de chances qu'une grande

### À minuit
L'animateur touche **Lancer le compte à rebours**, à l'accueil ou dans le menu ☰. Le quiz se met en pause, puis reprend avec les scores.

## ❓ Questions fréquentes
**Peut-on jouer dans plusieurs maisons en même temps ?**
Oui. Chaque ordinateur crée sa propre partie, avec son code à 4 lettres, ses joueurs et ses scores. Ouvrez une seule partie par ordinateur.

**Un téléphone s'est déconnecté ?**
Il revient tout seul, avec son pseudo et ses points. Sinon, rescannez le QR code.

**Un téléphone n'arrive pas à se connecter ?**
Mettez-le sur le même Wi-Fi que l'ordinateur. Évitez le Wi-Fi « invité » de la box, qui empêche parfois les appareils de se parler.

**Le téléphone de l'animateur ne marche plus ?**
Le QR code « Animateur » réapparaît sur la TV : scannez-le avec un autre téléphone.

**La page de la TV a été rechargée ?**
La partie reprend où elle en était, en pause.

**Il n'y a pas de son ?**
Cliquez une fois sur la page, sur l'ordinateur.

**Peut-on se passer du téléphone de l'animateur ?**
Oui, avec le clavier de l'ordinateur : **Espace** = suite, **P** = pause, **M** = minuit, **A** = QR code animateur, **F** = plein écran.

**Et mes données ?**
Le Wi-Fi, les pseudos et les scores restent sur les appareils de la partie. Rien n'est enregistré sur GitHub. Le Wi-Fi s'affiche en clair sur la TV : attention aux photos !

## ✏️ Faire votre propre version
C'est autorisé pour un usage privé, en gardant la [licence](LICENSE.md).

1. Connectez-vous à GitHub et cliquez sur **Fork**, en haut à droite : vous obtenez votre copie du projet.
2. Modifiez les questions dans [`questions.js`](questions.js). Le mode d'emploi est écrit au début du fichier.
3. Dans votre copie, ouvrez **Settings**, puis **Pages**. Sous « Branch », choisissez **main** et **/(root)**, puis **Save**.
4. Après quelques minutes (parfois plus), votre version est en ligne.

| Fichier | À quoi il sert |
|---|---|
| `questions.js` | Les questions |
| `index.html` | La page du jeu (TV et téléphones) |
| `tele.js`, `telephone.js`, `commun.js`, `demarrage.js` | Le fonctionnement du jeu |
| `style.css` | Les couleurs et la mise en page |
| `outils/` | Les outils gratuits utilisés |

## 📜 Licence : usage privé uniquement
Ce jeu est gratuit **pour jouer en famille ou entre amis**. Vous pouvez partager le lien et adapter le jeu pour vos proches.

**Sont interdits sans accord :** la vente, l'usage commercial ou professionnel (bar, animation payante, événement d'entreprise…), les événements ouverts au public et la diffusion de parties en direct ou en vidéo.

Les musiques du blind test ne sont pas couvertes par cette licence : elles appartiennent à leurs auteurs. 👉 [Lire la licence complète](LICENSE.md)

## 🙏 Crédits
- Connexion entre la TV et les téléphones : [PeerJS](https://peerjs.com)
- QR codes : [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator)
- Confettis : [canvas-confetti](https://github.com/catdad/canvas-confetti)
- Les extraits du blind test sont les extraits officiels de 30 secondes d'Apple Music, lus directement chez Apple. Aucune musique n'est stockée ici, et les chansons appartiennent à leurs auteurs.

Une erreur dans une question ? Signalez-la dans l'onglet [Issues](https://github.com/xtozez/quizz-jour-de-l-an/issues).

**Bonne année ! 🎆**
