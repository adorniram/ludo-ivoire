# LUDO IVOIRE — moteur et maquette interactive

Moteur de règles en TypeScript pur, sans dépendance à l'interface, relié à la maquette web Vite/TypeScript. Les pions se déplacent case par case avec une animation; après un lancer, l'interface joue automatiquement le coup s'il n'existe qu'un seul coup légal, sinon le joueur choisit. La maquette propose le mode local ou une partie contre l'ordinateur, reprend une sauvegarde locale et mémorise les réglages de son et d'animation.

## Lancer les tests

```
npm install
npm test          # tests du moteur, du plateau et du module de dé
npm run typecheck
npm run dev       # démarrer LUDO IVOIRE
```

Pour préparer l’application Android Capacitor : `npm run android:sync`, puis
`npm run android:open`. Voir [GUIDE-ANDROID.md](./GUIDE-ANDROID.md) pour construire et installer l’APK.
Pour préparer une fiche et une publication Google Play, suivre le
[GUIDE-GOOGLE-PLAY.md](./GUIDE-GOOGLE-PLAY.md).

## Fichiers

- `src/engine/types.ts` : couleurs, pions, options, état de partie, événements.
- `src/engine/board.ts` : plateau 15×15 de la maquette (boucle de 52 cases, couloirs, départs).
- `src/engine/rules.ts` : création de partie, lancer, coups légaux, captures, libération, victoire.
- `src/engine/computerPlayer.ts` : choix tactique d'un coup parmi les coups légaux.
- `src/storage/localSave.ts` : validation de sauvegarde/reprise et préférences dans le stockage local du navigateur.
- `src/ui/forcedMove.ts` : détection du coup légal unique.
- `tests/` : tests automatiques du moteur, du plateau, de l'ordinateur, du stockage et du coup unique.
- `src/features/dice/` : moteur caché continu et animation du dé, intégrés au panneau de lancer de LUDO IVOIRE; le résultat capturé est transmis au moteur de règles.

## Utilisation

```ts
import { createGame, roll, legalMoves, applyMove } from './src/engine';

let state = createGame(['blue', 'yellow', 'green']);
let r = roll(state);                      // r.state + r.events (pour animer)
const moves = legalMoves(r.state);        // [{ kind: 'exit' | 'advance' | 'release', pawnId }]
if (moves.length) r = applyMove(r.state, moves[0]);
```

Chaque action renvoie l'état suivant et une liste d'événements (sortie, déplacement, capture,
libération, arrivée, victoire…) que l'interface utilisera pour les animations et les sons.

## Joueurs humains, bots et sauvegarde

Dans « Jouer », sélectionne les couleurs des 2 à 4 places. En mode « Humains + bots », chaque place
peut être attribuée à un joueur humain ou à l’ordinateur; au moins un humain est requis. Les bots
jouent automatiquement et privilégient l’arrivée, les captures et la progression. Le tour affiche
explicitement la couleur et le type de joueur. Les rôles sont conservés dans les sauvegardes, y
compris lors de la reprise d’une ancienne partie.

Les quatre photos du plateau sont importées depuis `src/assets/photos/`. Les polices Lilita One et
Nunito sont également intégrées localement; le jeu, ses images et ses polices ne nécessitent pas
de connexion réseau. Les licences des polices sont incluses sous `public/licenses/`.

Le résultat du dé est tiré indépendamment avec le générateur cryptographique du navigateur : les faces
peuvent se répéter naturellement, sans cycle forcé. L’animation révèle le même résultat que celui
transmis au moteur de règles.

La partie en cours est sauvegardée automatiquement dans le stockage local du navigateur; depuis
l’accueil, « Reprendre la partie » la restaure. Les réglages de son et d’animations sont également
enregistrés sur cet appareil. Si le navigateur refuse l’accès au stockage ou si la sauvegarde est
invalide, l’interface affiche un message au lieu de prétendre que l’enregistrement a réussi.
Sur Android, la sauvegarde système reste autorisée et peut inclure certaines données de l’application
selon les réglages du téléphone. La politique de confidentialité est consultable hors ligne dans
Réglages et son fichier publiable se trouve dans
[public/privacy-policy.html](./public/privacy-policy.html).

## Règles implémentées et choix retenus

1. **Libération** : les deux 6 sont cumulés, même à des tours différents (choix confirmé). Option `releaseMode: 'consecutive'` pour exiger deux 6 à la suite.
2. **Un 6 pour libérer** : c'est un coup au choix, comme sortir un pion ou avancer de 6.
3. **Pion prisonnier** : le capteur ne peut pas le jouer. Il reste dans sa zone jusqu'à sa libération (choix confirmé).
4. **Trois 6 d'affilée** : aucune pénalité; chaque 6 donne une relance. Option `maxConsecutiveSixes` pour une variante avec limite.
5. **Couleurs absentes** (2 ou 3 joueurs) : pas de pions, tours sautés.
6. **Capture** : tous les pions adverses présents sur la case sont capturés. Sortir sur une case de départ occupée capture aussi.
7. **Pion libéré** : il repart de sa zone et doit ressortir avec un 6.
8. **Après une victoire** : par défaut, la partie s'arrête au premier gagnant. Pour poursuivre et établir l'ordre des gagnants, activer `continueAfterWin: true`; les joueurs gagnants sont sautés et `state.winners` conserve l'ordre d'arrivée.

```ts
import { createGame, stopGame } from './src/engine';

let state = createGame(['blue', 'yellow', 'green'], { continueAfterWin: true });
if (state.options.continueAfterWin && state.winners.length > 0 && state.phase !== 'finished') {
  const result = stopGame(state); // l'interface peut proposer d'arrêter après une victoire
}
```
