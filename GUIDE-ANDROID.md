# LUDO IVOIRE — Guide Android

## État de la livraison

Le projet Android Capacitor est préparé et conserve l’interface et le moteur TypeScript existants.
L’application est verrouillée en mode portrait et utilise l’identifiant `ci.ludoivoire.app`.

L’APK debug a été compilé, installé et essayé sur un téléphone Android physique (1080 × 2340) :
ouverture, configuration, tour de l’ordinateur, lancer tactile, quitter et reprendre la partie ont
été vérifiés. Il s’agit d’un APK de test, pas d’une version signée pour diffusion.

## Prérequis

- Windows 10 ou 11.
- Node.js 22 ou supérieur et npm.
- Android Studio, avec Android SDK Platform 36 et Android SDK Build-Tools installés dans le SDK Manager.
- JDK 21. Android Studio inclut habituellement un JDK intégré compatible avec le projet généré.
- Un téléphone Android 7.0/API 24 ou supérieur pour le test réel, avec câble USB.

## Préparer le projet

Dans PowerShell, depuis le dossier du projet :

```powershell
Set-Location C:\Users\Aké\Desktop\ludo-ivoire-engine
npm ci
npm test
npm run typecheck
npm run android:sync
npm run android:open
```

`android:sync` génère d’abord le site de production, puis le copie dans le projet Android. Relance-le
après chaque changement de l’interface ou du moteur avant de reconstruire l’application.

## Lancer sur un téléphone

1. Sur le téléphone, active les Options pour les développeurs, puis le Débogage USB.
2. Connecte le téléphone au PC et accepte l’autorisation de débogage affichée sur l’écran du téléphone.
3. Dans Android Studio, attends la synchronisation Gradle, sélectionne le téléphone dans la liste des appareils, puis clique sur **Run**.
4. Vérifie le jeu en portrait : démarrage, sélection des joueurs, lancer du dé, déplacement, son, réglages, puis fermeture/réouverture et reprise d’une partie interrompue.

## Construire et installer un APK de test

Dans Android Studio, utilise **Build > Build Bundle(s) / APK(s) > Build APK(s)**. Le fichier de test se trouvera normalement ici :

```text
android\app\build\outputs\apk\debug\app-debug.apk
```

Alternative en ligne de commande PowerShell, une fois Android Studio et le SDK installés. Adapte les
deux chemins si Android Studio ou le SDK sont installés ailleurs :

```powershell
Set-Location C:\Users\Aké\Desktop\ludo-ivoire-engine
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:Path = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:Path"
npm run android:sync
Set-Location .\android
.\gradlew.bat assembleDebug
```

Le chemin du projet contient un caractère accentué; `android\gradle.properties` active le contrôle
Gradle correspondant à ce cas Windows. Gradle marque cette option expérimentale. Si la compilation
échoue dans un autre environnement, déplace le projet vers un chemin ASCII, puis réessaie.

Copie `app-debug.apk` sur le téléphone, ouvre le fichier et autorise temporairement l’installation
depuis cette source si Android le demande. Cet APK debug est destiné aux essais; pour une diffusion,
crée un APK signé avec **Build > Generate Signed Bundle / APK**. Garde la clé de signature et son mot
de passe hors du dépôt et dans une sauvegarde sûre.

## Liste de vérification sur téléphone

- Le jeu reste en portrait et le plateau tient à l’écran sans éléments coupés.
- Les boutons sont utilisables au toucher et les pions sélectionnables sans zoom.
- Le tube lance le dé, puis le résultat déclenche les règles du jeu.
- Les réglages de son et d’animations sont conservés après fermeture/réouverture.
- Une partie inachevée peut être reprise; une partie terminée ne propose pas de reprise.
- La partie reste sauvegardée après mise en arrière-plan et retour dans l’application.
- Vérifier l’affichage sur au moins deux tailles d’écran et avec les préférences système de réduction des animations.

Le parcours principal ci-dessus a été vérifié sur un appareil physique. Les essais sur d’autres
tailles d’écran et la génération d’un APK release signé restent à effectuer.

Les polices de la maquette sont chargées depuis Google Fonts lorsqu’une connexion est disponible;
les polices système servent de remplacement hors ligne.
