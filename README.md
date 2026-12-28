# Veille des créations d'entreprises

Outil de prospection du réseau des agents généraux Nord & Est.

## Compteur d'utilisation

Chaque outil partagé avec les agents compte son utilisation par zone (feuille de suivi du réseau).

- `compteur.js` : compteur commun. Pour un nouvel outil, ajouter `<span data-compteur-zone></span>` là où le choix de la zone doit s'afficher, puis `<script src="compteur.js" data-outil="Nom de l'outil"></script>` avant `</body>`. Une action se compte avec `Compteur.envoyer("Action", "détail")`.
- `suivi-athena.html` : le choix de la zone, la mention « Suivi d'utilisation » et les deux balises de script en fin de page ont été ajoutés ici le 28/12/2026. Toute republication de cette page doit les conserver.
- `index.html` et `comparateur-perin.html` ont leur propre compteur ; ils respectent aussi l'exclusion `compteur_off` (appareils du responsable, activée par `?moi=1`).
- `comparateur-statut.html` : comparateur de statut du dirigeant (assimilé salarié / gérant majoritaire TNS), ajouté le 28/12/2026. Moteur contrôlé contre le module Comparatif Statuts de Maxirem. Il embarque le choix de la zone et le script du compteur en fin de page : toute republication doit les conserver. `pdf-lib.min.js` sert à l'export PDF de la page.
