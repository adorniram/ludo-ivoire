# Tutoriel — préparer LUDO IVOIRE pour Google Play

Guide adapté au projet Capacitor/Android, vérifié le 15 décembre 2026. Il prépare les éléments et
les tests; il ne publie pas l’application.

## Situation actuelle

- Identifiant Android : `ci.ludoivoire.app` (à conserver).
- Cible API 36, minimum API 24; le build debug fonctionne.
- L’icône générique Android a été remplacée par le logo LUDO IVOIRE; l’emblème au drapeau de
  l’accueil reste inchangé.
- L’icône Play 512 × 512 est disponible dans `public/branding/ludo-ivoire-play-icon-512.png`.
- La politique est intégrée à l’application et accessible dans **Réglages > Confidentialité**.
- Le compte Play Console est personnel et a été créé après le 13 novembre 2023.
- Le public choisi est « tous âges à partir de 5 ans ». Attention : la tranche Google Play « 5 ans et
  moins » peut inclure les moins de 5 ans.
- Les photos sont autorisées par l’éditeur; aucun ancien jeu de clés d’envoi n’a été fourni.
- Il n’existe pas encore d’AAB de production signé. L’APK debug n’est pas publiable.

## 1. Publier la politique de confidentialité

Google demande une page HTTPS publique, accessible sans compte ni restriction, et un lien à la fois
dans la fiche Play et dans l’application. Le lien dans l’application est déjà présent.

Avec le dépôt GitHub `adorniram/ludo-ivoire` :

1. Ouvre le dépôt sur GitHub, puis **Settings > Pages**.
2. Sous **Build and deployment**, choisis **Deploy from a branch**.
3. Sélectionne la branche principale du dépôt (souvent `main`) et le dossier **/(root)**, puis clique
   sur **Save**.
4. Attends que GitHub indique que le site est publié. Copie l’adresse HTTPS affichée; ne suppose pas
   le nom de domaine si GitHub en montre un autre.
5. Ouvre directement le fichier dans une fenêtre privée, sans être connecté à GitHub. Avec la
   configuration de branche à la racine, son chemin devrait se terminer par
   `/public/privacy-policy.html`.
6. Vérifie que le texte s’affiche comme une page web, que l’adresse commence par `https://`, que
   l’e-mail de contact est correct et que la page ne demande aucune connexion.
7. Dans Play Console, ouvre l’application, puis **App content > Privacy policy** et colle cette URL.

Le fichier à publier est [`public/privacy-policy.html`](./public/privacy-policy.html). Si tu modifies
les fonctionnalités (par exemple ajout de comptes, publicité, statistiques ou jeu en ligne), mets
à jour cette politique et les déclarations Play avant de distribuer la nouvelle version.

## 2. Créer la fiche de l’application

Dans Play Console, sélectionne **Create app** :

1. Nom : **LUDO IVOIRE**.
2. Langue par défaut : français.
3. Type : jeu.
4. Choisis gratuit ou payant selon ton modèle réel.
5. Confirme les déclarations initiales et la propriété des éléments visuels.

Lors du premier téléversement, conserve l’identifiant `ci.ludoivoire.app`. Il ne faut pas le changer
après la création de l’application.

Dans **Main store listing**, prépare :

- L’icône de fiche Play prête à téléverser :
  `public/branding/ludo-ivoire-play-icon-512.png` (PNG 512 × 512; vérifier qu’elle respecte la limite
  Play de 1 Mo).
- Un visuel de présentation : PNG 24 bits ou JPEG, 1024 × 500.
- Au moins 2 captures d’écran de téléphone (jusqu’à 8); elles doivent montrer le vrai jeu et ses
  fonctionnalités actuelles.
- Un nom et une description exacte, en français. La description courte est limitée à 80 caractères.

N’utilise pas de badge Google Play, de classement ou de promesse trompeuse. N’ajoute aucun logo de
fédération ou sponsor sans autorisation. Les quatre photos ont été déclarées autorisées par toi.

## 3. Remplir les déclarations de contenu

Dans **Policy and programs > App content**, réponds selon la version réellement téléversée :

1. **Privacy policy** : indique l’URL publique vérifiée à l’étape 1.
2. **Ads** : déclare l’absence de publicité uniquement tant qu’aucune publicité ou SDK publicitaire
   n’est ajouté.
3. **Target audience and content** : sélectionne les tranches qui correspondent réellement au jeu.
   Tu as indiqué « tous âges à partir de 5 ans ». La catégorie **5 ans et moins** inclut aussi les
   enfants plus jeunes; vérifie que le jeu leur convient avant de la sélectionner. Comme des enfants
   sont concernés, les exigences **Families** de Google Play s’appliquent.
4. **Data safety** : remplis le formulaire après avoir revérifié les données et les SDK du build
   final. Le jeu n’a actuellement ni compte, ni publicité, ni outil d’analyse, ni service de jeu en
   ligne; la partie et les préférences sont stockées localement. La sauvegarde Android est autorisée
   et peut inclure certaines données selon le système et ses réglages. Ne coche pas automatiquement
   « aucune donnée » sans tenir compte de cette sauvegarde et des définitions Play.
5. **Content rating** : remplis le questionnaire IARC en décrivant le jeu tel qu’il est. Réponds
   notamment avec exactitude aux questions sur le hasard, les achats et le contenu destiné aux
   enfants.
6. **App access** : le jeu n’exige pas de compte. Indique que toutes les fonctions sont accessibles
   sans identifiants, si le formulaire le demande.

Si tu ajoutes plus tard des publicités destinées aux enfants, relis d’abord les exigences Families
et la liste des SDK publicitaires certifiés.

## 4. Préparer une clé d’envoi et l’AAB

Une nouvelle application doit être envoyée au format **Android App Bundle (`.aab`)**. Google Play
App Signing permet à Google de conserver la clé qui signe les APK distribués; toi, tu conserves une
clé d’envoi qui signe l’AAB téléversé.

1. Ouvre le dossier `android` dans Android Studio et attends la synchronisation Gradle.
2. Avant de créer la clé, choisis un emplacement sécurisé **hors du dépôt**, par exemple un dossier
   personnel non synchronisé publiquement. Prévois une copie de secours protégée.
3. Dans Android Studio, choisis **Build > Generate Signed Bundle / APK**.
4. Sélectionne **Android App Bundle**, le module `app`, puis **Create new** pour créer le keystore
   d’envoi.
5. Note l’emplacement, l’alias et les mots de passe dans un gestionnaire sécurisé. Ne les colle pas
   dans le chat, ne les ajoute pas à Git, et ne partage pas le fichier `.jks`.
6. Choisis la variante **release**, termine l’assistant et conserve le chemin de l’AAB généré.
   Utilise **Android App Bundle**, pas l’APK debug.
7. Lors de la première mise en ligne, accepte **Play App Signing** et suis les instructions de
   Play Console.

Le projet utilise actuellement `versionCode 1` et `versionName "1.0"` dans
[`android/app/build.gradle`](./android/app/build.gradle). Si aucun bundle n’a déjà été téléversé,
le premier peut utiliser ce numéro. Pour chaque téléversement suivant, augmente `versionCode`;
Play Console refuse de réutiliser un code déjà utilisé. Ne partage jamais la clé ni ses mots de
passe.

## 5. Tester avant la production

1. Fais d’abord un test interne pour vérifier l’installation du bundle et l’ouverture du jeu.
2. Comme ton compte est un compte **personnel créé après le 13 novembre 2023**, crée ensuite un test
   fermé dans Play Console.
3. Recrute au moins **12 testeurs**; ajoute leurs comptes Google dans la liste du test et partage le
   lien d’inscription Play.
4. Demande à chacun de s’inscrire et de rester inscrit sans interruption pendant **14 jours
   consécutifs**. Recrute quelques personnes de plus si possible pour compenser les désistements.
5. Demande-leur de tester le démarrage, les tours humains et bots, les sauvegardes, les règles, les
   animations, le bouton Retour et l’affichage sur plusieurs téléphones.
6. Quand les conditions sont remplies, demande l’accès à la production depuis le tableau de bord
   Play Console et réponds aux questions sur le test. L’accès n’est pas automatique.

Le téléphone A55 a déjà servi à tester une version précédente, mais l’installation du build actuel
reste à refaire lorsque la connexion ADB sera stable.

## 6. Vérifications avant l’envoi en production

- [ ] `npm test` et `npm run typecheck` réussissent.
- [ ] `npm run android:sync` est exécuté après les derniers changements.
- [ ] Le build release est un AAB signé avec la clé d’envoi, pas un APK debug.
- [ ] `versionCode` est supérieur à tout code déjà téléversé.
- [ ] Le jeu a été testé sur appareil réel après installation du build courant.
- [ ] La politique HTTPS fonctionne sans connexion, et le même lien est saisi dans Play Console.
- [ ] Les réponses Ads, Data safety, Target audience, Families et IARC reflètent le build exact.
- [ ] L’icône, le visuel 1024 × 500 et les captures correspondent à l’application.
- [ ] Les photos et autres éléments utilisés sont autorisés pour la diffusion.

Ne lance pas le déploiement en production tant que tu n’as pas vérifié ces points et que tu n’es pas
prêt à rendre le jeu public. Ce guide ne publie rien automatiquement.

## Liens officiels

- [Exigences d’API cible Google Play](https://support.google.com/googleplay/android-developer/answer/11926878?hl=fr)
- [Politique de confidentialité et déclarations de l’application](https://support.google.com/googleplay/android-developer/answer/9859455?hl=fr)
- [Formulaire Data safety](https://support.google.com/googleplay/android-developer/answer/10787469?hl=fr)
- [Règles Families](https://support.google.com/googleplay/android-developer/answer/9893335?hl=fr)
- [Public cible et contenu](https://support.google.com/googleplay/android-developer/answer/9867159?hl=fr)
- [Tests obligatoires des nouveaux comptes personnels](https://support.google.com/googleplay/android-developer/answer/14151465?hl=fr)
- [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756?hl=fr)
- [Android App Bundle](https://developer.android.com/guide/app-bundle)
- [Icône, visuel et captures d’écran](https://support.google.com/googleplay/android-developer/answer/9866151?hl=fr)
