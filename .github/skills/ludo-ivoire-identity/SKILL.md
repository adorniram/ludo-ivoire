---
name: ludo-ivoire-identity
description: >
  Référence visuelle et règles confirmées de LUDO IVOIRE. À consulter avant
  toute modification de l'interface, du plateau ou des règles.
---

# LUDO IVOIRE — identité visuelle et règles

## Identité visuelle

- Conserver le plateau vu de dessus, sans perspective photographique ni sol de carrelage.
- Le plateau comporte une grille de 15 × 15, quatre zones de départ de 6 × 6, un centre de 3 × 3, quatre bras de trois cases de large et quatre couloirs d'arrivée de cinq cases.
- Ordre des zones : bleu en haut à gauche, jaune en haut à droite, vert en bas à droite, rouge en bas à gauche.
- Cases blanches à contours noirs épais; couloirs et départs utilisent la couleur de leur joueur.
- Les quatre pions de chaque couleur restent alignés dans une réserve centrée au bas de leur zone; les pions capturés partagent cet espace sans le faire déborder.
- Les pions ronds ont un léger reflet et une ombre, tout en conservant les couleurs exactes des joueurs.
- Ne garder que les quatre flèches d'entrée des couloirs d'arrivée et les quatre flèches diagonales centrales, toutes orientées vers le centre.
- Le centre du plateau reste un carré jaune à contour noir avec un disque divisé en quatre quartiers : bleu en haut à gauche, jaune en haut à droite, rouge en bas à gauche et vert en bas à droite.
- Sur la page d'accueil, l'emblème circulaire affiche le drapeau ivoirien vertical orange-blanc-vert.
- Aucun symbole d'étoile ni aucune case protégée.
- Le cadre décoratif est un bois rouge épais, biseauté, veiné et légèrement usé, avec un petit anneau métallique au milieu du bord inférieur.
- Le dé interactif est un bouton cubique placé dans le panneau sous le plateau; au toucher, il tourne sur place et affiche le résultat. Ne pas afficher de tube.
- L'indicateur du joueur courant est centré dans l'espace entre le plateau et le panneau du dé.
- Les photos fournies et validées sont intégrées depuis `src/assets/photos/` : équipe ivoirienne en orange (bleu), monument-tour (jaune), basilique (vert) et cabosses de cacao (rouge). Vite les incorpore aux fichiers construits et à l’APK; ne pas les charger depuis un service externe. Les afficher dans leurs cadres arrondis à bordure noire, avec le drapeau en surimpression en haut à gauche. Ne pas ajouter de logo de sponsor ou de fédération sans accord.
- Sur petit écran, conserver les couleurs contrastées, les commandes tactiles confortables et les libellés en français.

### Échantillons de la photo de référence

Valeurs RGB exactes échantillonnées sur l'image de référence 1024 × 768; coordonnées (x, y) en pixels :

| Élément | Pixel échantillonné | HEX |
|---|---:|---|
| Bois du cadre | (500, 22) | `#E21A29` |
| Bleu | (445, 100) | `#0072FF` |
| Jaune | (700, 72) | `#FFD602` |
| Vert | (640, 390) | `#00A21D` |
| Rouge | (200, 385) | `#F81E27` |

La texture du bois peut varier autour de l'échantillon; ne pas remplacer les couleurs des joueurs par des teintes approximatives.

### Palette enregistrée dans la maquette HTML

Pour reproduire les écrans tels qu'ils sont dessinés dans le fichier de maquette, reprendre aussi ses valeurs CSS d'interface : fond/cadre `#D1010F`, bleu `#0070F4`, jaune `#FDDA01`, vert `#00A024`, rouge `#FB2122`, blanc de case `#F9F9F9`, noir `#111111`. Les zones-photo de remplacement utilisent orange `#E8731A`, bleu ciel `#8FC1EE`, beige `#D9CBB0` et cacao `#C98B2B`.

## Règles du jeu

- Deux à quatre joueurs, chacun avec quatre pions d'une couleur choisie.
- Pour déterminer le premier joueur, chaque couleur lance manuellement le dé à son tour; le plus haut commence et seules les couleurs ex æquo relancent. La partie suit ensuite le sens horaire à partir du gagnant du tirage.
- Il faut un 6 pour sortir un pion. Un 6 donne une relance; un joueur peut sortir un pion ou déplacer un pion déjà sorti de six cases.
- Un joueur peut déplacer un pion légal de son choix. Les cases protégées n'existent pas.
- Atterrir exactement sur un pion adverse le capture. Le pion capturé est transféré dans la zone du capteur et détenu par lui.
- Le propriétaire doit obtenir deux 6 cumulés pour libérer son pion. Le capteur ne peut pas jouer le pion détenu. Après libération, le pion retourne dans sa zone d'origine et doit ressortir avec un 6.
- Un pion doit terminer le parcours puis atteindre l'arrivée avec le compte exact; les pions arrivés ne bougent plus.
- Le premier joueur à faire arriver ses quatre pions est le grand vainqueur. Les autres peuvent continuer facultativement pour établir l'ordre d'arrivée.
- Choix confirmés pour l'implémentation : les deux 6 sont cumulés, aucune pénalité pour trois 6 consécutifs, et les couleurs inutilisées n'ont pas de pions et sont sautées.

## Convention technique

- Le moteur de règles TypeScript reste séparé de l'interface.
- Le plateau dessiné doit utiliser les coordonnées de `src/engine/board.ts`; l'affichage des pions ne doit pas créer une seconde définition du parcours.
- Toute animation ou tout son illustre une action déjà validée par le moteur; ne pas modifier les règles dans la couche d'affichage.
