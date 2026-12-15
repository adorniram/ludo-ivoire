import './app.css';
import './features/dice/dice.css';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { DiceComponent } from './features/dice/diceComponent';
import { DiceEngine } from './features/dice/diceEngine';
import { applyMove, cellOf, createGame, legalMoves, roll, stopGame } from './engine';
import { chooseComputerMove } from './engine/computerPlayer';
import { renderBoard } from './ui/boardView';
import { getOnlyLegalMove } from './ui/forcedMove';
import {
  createStarterDraw,
  getActiveStarterColor,
  getClockwisePlayerOrder,
  recordStarterRoll,
  type StarterDraw,
} from './ui/starterDraw';
import { TURN_ORDER, type Color, type GameEvent, type GameState, type Move } from './engine/types';
import type { Cell } from './engine/board';
import {
  clearGameSave,
  loadGameSave,
  loadSettings,
  saveGame,
  saveSettings,
  type GameMode,
} from './storage/localSave';

const COLOR_NAMES: Record<Color, string> = {
  blue: 'Bleu',
  yellow: 'Jaune',
  green: 'Vert',
  red: 'Rouge',
};
const COLOR_HEX: Record<Color, string> = {
  blue: '#0070F4',
  yellow: '#FDDA01',
  green: '#00A024',
  red: '#FB2122',
};

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('Élément #app introuvable.');
const diceEngine = new DiceEngine();

type Screen = 'home' | 'setup' | 'starter' | 'game' | 'rules' | 'victory' | 'settings' | 'privacy';
let screen: Screen = 'home';
let previousScreen: Screen = 'home';
let selectedColors: Color[] = [...TURN_ORDER];
let gameMode: GameMode = 'local';
let humanColors: Color[] = [...TURN_ORDER];
const settingsLoad = loadSettings();
let soundEnabled = settingsLoad.status === 'loaded' ? settingsLoad.value.soundEnabled : true;
let animationsEnabled = settingsLoad.status === 'loaded' ? settingsLoad.value.animationsEnabled : true;
let settingsNotice = settingsLoad.status === 'invalid' || settingsLoad.status === 'unavailable'
  ? settingsLoad.message
  : '';
const startupSave = loadGameSave();
const finishedStartupSaveCleanup = startupSave.status === 'loaded' &&
  startupSave.value.game.phase === 'finished'
  ? clearGameSave()
  : null;
let saveAvailable = startupSave.status === 'loaded' && startupSave.value.game.phase !== 'finished';
let saveNeedsClear = startupSave.status === 'invalid' ||
  (finishedStartupSaveCleanup !== null && !finishedStartupSaveCleanup.ok);
let saveNotice = startupSave.status === 'invalid' || startupSave.status === 'unavailable'
  ? startupSave.message
  : finishedStartupSaveCleanup && !finishedStartupSaveCleanup.ok
    ? `La partie terminée n’a pas pu être supprimée : ${finishedStartupSaveCleanup.message}`
    : '';
let game: GameState | null = null;
let starterDraw: StarterDraw | null = null;
let starterDieValue: number | null = null;
let lastDie: number | null = null;
let lastMessage = '';
let rolling = false;
let moving = false;
let computerThinking = false;
let awaitingContinuation = false;
let audioContext: AudioContext | null = null;
let diceComponent: DiceComponent | null = null;
let computerTimer: ReturnType<typeof setTimeout> | null = null;

diceEngine.setAnimationsEnabled(animationsEnabled && !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function isComputerTurn(): boolean {
  return gameMode === 'computer' && game !== null && !humanColors.includes(game.current);
}

function animationsAllowed(): boolean {
  return animationsEnabled && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character] ?? character);
}

function clearFinishedGameSave(): void {
  const result = clearGameSave();
  saveAvailable = false;
  if (result.ok) {
    saveNeedsClear = false;
    saveNotice = '';
  } else {
    saveNeedsClear = true;
    saveNotice = `La partie terminée n’a pas pu être supprimée : ${result.message}`;
  }
}

function colorStyle(color: Color): string {
  return `--player-color:${COLOR_HEX[color]}`;
}

function renderHome(): string {
  return `<div class="app-shell home-page">
    <div class="home-brand">
      <span class="ivory-flag" aria-label="Drapeau ivoirien"></span>
      <h1 class="home-title">LUDO<br>IVOIRE</h1>
      <p class="home-subtitle">Le jeu traditionnel ivoirien.</p>
    </div>
    <div class="home-emblem" aria-hidden="true">
      <div class="home-emblem-disc"></div>
    </div>
    <div class="home-actions">
      ${saveAvailable ? '<button class="home-action home-resume" data-action="resume-game">Reprendre la partie</button>' : ''}
      <button class="home-action" data-action="setup">Jouer</button>
      <button class="home-action home-action-tertiary" data-action="settings">Réglages</button>
      ${saveNotice ? `<p class="storage-notice" role="status">${escapeHtml(saveNotice)}</p>` : ''}
      <div class="home-footer">
        <p class="home-tagline">Le plaisir du jeu, la fierté de nos couleurs.</p>
        <button class="home-rules-link" data-action="rules">Règles du jeu</button>
      </div>
    </div>
  </div>`;
}

function renderSetup(): string {
  const count = selectedColors.length;
  const humanCount = selectedColors.filter((color) => humanColors.includes(color)).length;
  const botCount = count - humanCount;
  const colors = TURN_ORDER.map((color) => {
    const active = selectedColors.includes(color);
    const textColor = color === 'blue' || color === 'red' ? '#fff' : '#111';
    const human = humanColors.includes(color);
    return `<div class="color-player-option">
      <button class="color-option${active ? ' is-active' : ''}" data-color="${color}" aria-pressed="${active}"
        style="--player-color:${COLOR_HEX[color]};--color-ink:${textColor}">
        <span class="color-player-dot" aria-hidden="true"></span>
        <span>${COLOR_NAMES[color]}</span>
        <small>${active ? 'Sélectionnée' : 'Ajouter'}</small>
      </button>
      ${active ? gameMode === 'computer'
        ? `<button class="player-role${human ? ' is-human' : ' is-bot'}" data-role-color="${color}" aria-pressed="${human}"
            ${human && humanCount === 1 ? 'disabled' : ''}
            aria-label="${COLOR_NAMES[color]} : ${human ? 'joueur humain' : 'ordinateur'}. Toucher pour changer.">
            ${human ? 'Humain' : 'Bot'}
          </button>`
        : '<span class="player-role is-human">Humain</span>'
        : ''}
    </div>`;
  }).join('');
  const participants = gameMode === 'computer'
    ? `${humanCount} humain${humanCount === 1 ? '' : 's'} · ${botCount} bot${botCount === 1 ? '' : 's'}`
    : `${count} joueur${count === 1 ? '' : 's'} humains`;

  return `<div class="app-shell setup-page">
    <button class="back-pill" data-action="home">Retour</button>
    <h1 class="screen-heading">Qui joue ?</h1>
    <p class="screen-copy">Choisis les couleurs et les participants. Le tirage du premier joueur se fera ensuite au dé.</p>
    <div class="mode-options" aria-label="Mode de jeu">
      <button class="mode-option${gameMode === 'local' ? ' is-selected' : ''}" data-mode="local" aria-pressed="${gameMode === 'local'}">
        Même téléphone
      </button>
      <button class="mode-option${gameMode === 'computer' ? ' is-selected' : ''}" data-mode="computer" aria-pressed="${gameMode === 'computer'}">
        Humains + bots
      </button>
    </div>
    <div class="color-options" aria-label="Couleurs et participants">${colors}</div>
    ${gameMode === 'computer' ? '<p class="role-hint">Touche « Humain » ou « Bot » pour changer chaque place. Il faut garder au moins un humain.</p>' : ''}
    <p class="selected-count" aria-live="polite">${count} places · ${participants}</p>
    <div class="setup-bottom">
      <button class="start-button" data-action="start-game" ${count < 2 || humanCount < 1 ? 'disabled' : ''}>
        Commencer le tirage
      </button>
    </div>
  </div>`;
}

function activeStarterColor(): Color | null {
  return starterDraw ? getActiveStarterColor(starterDraw) : null;
}

function renderStarterPlayers(): string {
  const draw = starterDraw;
  if (!draw) throw new Error('Le tirage de départ est absent.');
  const firstRound = draw.rounds[0];
  const currentRound = draw.rounds[draw.rounds.length - 1];
  if (!firstRound || !currentRound) throw new Error('Le tirage de départ ne contient aucun tour.');
  const activeColor = getActiveStarterColor(draw);
  const orderedPlayers = draw.winner
    ? getClockwisePlayerOrder(firstRound.colors, draw.winner)
    : firstRound.colors;

  return orderedPlayers.map((color) => {
    const scores = draw.rounds.flatMap((round) => {
      const score = round.results[color];
      return score === undefined ? [] : [score];
    });
    const isInCurrentRound = currentRound.colors.includes(color);
    let status = 'En attente';
    if (draw.winner === color) {
      status = 'Commence';
    } else if (currentRound.results[color] !== undefined) {
      status = draw.rounds.length > 1 ? 'Relancé' : 'Lancé';
    } else if (isInCurrentRound && color === activeColor) {
      status = draw.rounds.length > 1 ? 'À relancer' : 'À lancer';
    } else if (!isInCurrentRound && draw.rounds.length > 1) {
      status = 'Terminé';
    }
    const scoreText = scores.length
      ? scores.map((score, index) => `${index === 0 ? 'Lancé' : 'Relance'} : ${score}`).join(' · ')
      : 'Aucun lancer';
    const isBot = gameMode === 'computer' && !humanColors.includes(color);
    return `<article class="starter-player${color === activeColor ? ' is-active' : ''}${draw.winner === color ? ' is-winner' : ''}"
        style="${colorStyle(color)}">
      <span class="starter-player-dot" aria-hidden="true"></span>
      <span class="starter-player-info">
        <strong>${COLOR_NAMES[color]} <small class="${isBot ? 'is-bot' : 'is-human'}">${isBot ? 'BOT' : 'HUMAIN'}</small></strong>
        <span>${scoreText}</span>
      </span>
      <span class="starter-player-status">${status}</span>
    </article>`;
  }).join('');
}

function renderStarter(): string {
  if (!starterDraw) throw new Error('Le tirage de départ est absent.');
  const activeColor = activeStarterColor();
  const winner = starterDraw.winner;
  const currentRound = starterDraw.rounds[starterDraw.rounds.length - 1];
  if (!currentRound) throw new Error('Le tirage de départ ne contient aucun tour.');

  const prompt = winner
    ? `${COLOR_NAMES[winner]} a obtenu le meilleur résultat et commence.`
    : currentRound.colors.length < starterDraw.rounds[0].colors.length
      ? `Égalité : ${currentRound.colors.map((color) => COLOR_NAMES[color]).join(' et ')} relancent. À ${activeColor ? COLOR_NAMES[activeColor] : 'un joueur'} de lancer.`
      : `À ${activeColor ? COLOR_NAMES[activeColor] : 'un joueur'} de lancer le dé.`;
  const order = winner
    ? getClockwisePlayerOrder(starterDraw.rounds[0].colors, winner)
        .map((color) => COLOR_NAMES[color])
        .join(' → ')
    : '';
  const finalWinnerRoll = winner ? currentRound.results[winner] : undefined;
  const title = rolling
    ? 'Le dé tourne…'
    : winner
      ? 'Tirage terminé'
      : `Lancer pour ${activeColor ? COLOR_NAMES[activeColor] : 'le joueur suivant'}`;
  const description = rolling
    ? `Résultat en cours pour ${activeColor ? COLOR_NAMES[activeColor] : 'le joueur'}.`
    : winner
      ? `Touchez « Commencer la partie » pour jouer.`
      : `Touchez le dé pour lancer pour ${activeColor ? COLOR_NAMES[activeColor] : 'la couleur indiquée'}.`;

  return `<div class="app-shell starter-page">
    <button class="back-pill" data-action="back-to-setup" ${rolling ? 'disabled' : ''}>Modifier les joueurs</button>
    <h1 class="screen-heading">Tirage au sort</h1>
    <p class="screen-copy starter-copy">Chaque couleur lance à son tour. Touchez le dé pour lancer pour la couleur indiquée. Le meilleur résultat commence; en cas d’égalité, les couleurs à égalité relancent.</p>
    <p class="starter-prompt" aria-live="polite">${prompt}${winner && finalWinnerRoll !== undefined ? ` Résultat : ${finalWinnerRoll}.` : ''}</p>
    <div class="starter-player-list" aria-label="Résultats du tirage">${renderStarterPlayers()}</div>
    ${winner ? `<p class="starter-order">Sens horaire : ${order}</p>` : ''}
    ${renderRollPanel(title, description)}
    ${winner ? '<button class="start-button" data-action="begin-game">Commencer la partie</button>' : ''}
  </div>`;
}

function renderSettings(): string {
  const clearSaveButton = (saveAvailable || saveNeedsClear) && !(game && previousScreen === 'game')
    ? '<button class="settings-danger-button" data-action="clear-save">Supprimer la sauvegarde</button>'
    : '';
  return `<div class="app-shell settings-page">
    <button class="back-pill" data-action="back">Retour</button>
    <h1 class="screen-heading">Réglages</h1>
    <p class="screen-copy">Ces choix sont enregistrés sur cet appareil.</p>
    <div class="settings-list">
      <button class="setting-row" data-action="toggle-sound" aria-pressed="${soundEnabled}">
        <span><strong>Sons</strong><small>Effets du dé et des déplacements</small></span>
        <span class="setting-state">${soundEnabled ? 'Activés' : 'Désactivés'}</span>
      </button>
      <button class="setting-row" data-action="toggle-animations" aria-pressed="${animationsEnabled}">
        <span><strong>Animations</strong><small>Dé et déplacement des pions</small></span>
        <span class="setting-state">${animationsEnabled ? 'Activées' : 'Désactivées'}</span>
      </button>
      <button class="setting-row" data-action="privacy-policy">
        <span><strong>Confidentialité</strong><small>Lire la politique de confidentialité</small></span>
        <span class="setting-state">Ouvrir</span>
      </button>
    </div>
    ${settingsNotice ? `<p class="storage-notice" role="status">${escapeHtml(settingsNotice)}</p>` : ''}
    ${saveNotice ? `<p class="storage-notice" role="status">${escapeHtml(saveNotice)}</p>` : ''}
    ${clearSaveButton}
  </div>`;
}

function renderPrivacy(): string {
  return `<div class="app-shell privacy-page">
    <button class="back-pill" data-action="back">Retour aux réglages</button>
    <h1 class="screen-heading">Politique de confidentialité</h1>
    <iframe class="privacy-frame" src="/privacy-policy.html" title="Politique de confidentialité"></iframe>
  </div>`;
}

function rollText(): string {
  if (rolling) return 'Le dé tourne…';
  if (moving) return 'Le pion se déplace.';
  if (computerThinking && isComputerTurn()) return 'L’ordinateur réfléchit à son prochain coup.';
  if (awaitingContinuation && game?.winner) {
    return `${COLOR_NAMES[game.winner]} a gagné. Continuer pour déterminer les places ?`;
  }
  if (game && lastDie === null) {
    return lastMessage || `${COLOR_NAMES[game.current]} commence. Touchez le dé pour jouer.`;
  }
  if (!game) return lastMessage || 'Lance le dé pour commencer.';
  if (game.phase === 'move') {
    if (isComputerTurn()) {
      return lastDie === 6
        ? 'L’ordinateur peut sortir un pion ou avancer de 6, puis relancer.'
        : `L’ordinateur avance un pion de ${lastDie} cases.`;
    }
    return lastDie === 6
      ? 'Sors un pion ou avance de 6, puis relance.'
      : `Avance un de tes pions de ${lastDie} cases.`;
  }
  return lastMessage;
}

function rollTitle(): string {
  if (rolling) return isComputerTurn() ? 'L’ordinateur lance le dé…' : 'Le dé tourne…';
  if (moving) return 'Le pion avance…';
  if (computerThinking && isComputerTurn()) return 'L’ordinateur réfléchit…';
  if (lastDie === null) return 'La partie commence';
  const computerRolled = gameMode === 'computer' && lastMessage.startsWith('L’ordinateur :');
  return computerRolled ? `L’ordinateur a fait ${lastDie}` : `Tu as fait ${lastDie}`;
}

function renderRollPanel(title = rollTitle(), description = rollText()): string {
  return `<section class="roll-panel${rolling ? ' is-rolling' : ''}">
    <div class="dice-control${lastDie === 6 ? ' is-six' : ''}" data-phase="idle"
      data-animations="${animationsAllowed()}"></div>
    <div class="roll-copy" aria-live="polite">
      <div class="roll-title">${title}</div>
      <div class="roll-description">${description}</div>
    </div>
    <button class="dice-sound-toggle" data-action="toggle-sound" type="button" ${rolling ? 'disabled' : ''}
      aria-label="${soundEnabled ? 'Désactiver les sons' : 'Activer les sons'}"
      aria-pressed="${soundEnabled}" title="${soundEnabled ? 'Sons activés' : 'Sons désactivés'}">
      ${soundEnabled
        ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4.04v8.08a4.5 4.5 0 0 0 2.5-4.04zM14 3.23v2.06a7 7 0 0 1 0 13.42v2.06a9 9 0 0 0 0-17.54z"/></svg>'
        : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13.59 3 2.7 2.71-1.42 1.41-2.7-2.7-2.7 2.7-1.42-1.41 2.71-2.71-2.71-2.7 1.42-1.42 2.7 2.71 2.7-2.71 1.42 1.42-2.7 2.7z"/></svg>'}
    </button>
  </section>`;
}

function renderGame(): string {
  if (!game) return renderHome();
  const currentName = COLOR_NAMES[game.current];
  const turnPlayerType = isComputerTurn() ? 'BOT' : 'HUMAIN';
  const continuationPrompt = awaitingContinuation && game.winner
    ? `<div class="winner-notice">${COLOR_NAMES[game.winner]} a fait arriver ses quatre pions.</div>
       <div class="continue-choice-row">
         <button class="continue-button" data-action="continue-game" ${moving ? 'disabled' : ''}>Continuer</button>
         <button class="stop-button" data-action="stop-game" ${moving ? 'disabled' : ''}>Terminer</button>
       </div>`
    : '';
  const stopButton = game.winners.length > 0 && !awaitingContinuation
    ? `<button class="continue-game-button" data-action="stop-game" ${moving ? 'disabled' : ''}>Terminer et voir le classement</button>`
    : '';

  return `<div class="app-shell game-page${rolling ? ' is-rolling' : ''}${isComputerTurn() ? ' is-computer-turn' : ' is-human-turn'}">
    <header class="game-header">
      <button class="settings-pill" data-action="settings" ${rolling || moving ? 'disabled' : ''}>Réglages</button>
      <button class="quit-pill" data-action="quit" ${rolling || moving ? 'disabled' : ''}>Quitter</button>
    </header>
    ${renderBoard(game, isComputerTurn() ? [] : legalMoves(game))}
    <div class="game-middle">
      <div class="turn-label" style="${colorStyle(game.current)}" aria-live="polite" aria-atomic="true">
        <span class="turn-color-dot" aria-hidden="true"></span>
        <span>Tour de ${currentName}</span>
        <span class="turn-player-type">${turnPlayerType}</span>
      </div>
    </div>
    ${renderRollPanel()}
    ${saveNotice ? `<p class="storage-notice game-storage-notice" role="status">${escapeHtml(saveNotice)}</p>` : ''}
    ${continuationPrompt}
    ${stopButton}
  </div>`;
}

function renderRules(): string {
  const rules: Array<{ color: Color; title: string; description: string }> = [
    { color: 'blue', title: 'Sortir un pion', description: 'Il faut un 6 pour quitter la zone de départ.' },
    { color: 'yellow', title: 'Relancer', description: 'Chaque 6 donne un lancer supplémentaire.' },
    { color: 'green', title: 'Capturer', description: 'Arrive pile sur un pion adverse : il rejoint ta zone de départ.' },
    { color: 'red', title: 'Libérer un pion', description: 'Deux 6 libèrent ton pion prisonnier. Il repart du début.' },
    { color: 'blue', title: 'Aucune case protégée', description: 'Même ta case de départ n’est pas sûre.' },
    { color: 'yellow', title: 'Arriver', description: 'Nombre exact requis pour finir. Un pion arrivé ne peut plus être pris.' },
  ];
  return `<div class="app-shell rules-page">
    <h1 class="screen-heading">Règles du jeu</h1>
    <p class="rules-intro">Le premier à faire arriver ses 4 pions gagne.</p>
    <div class="rules-list">
      ${rules.map((rule) => `<article class="rule-card">
        <span class="rule-marker" style="--rule-color:${COLOR_HEX[rule.color]}"></span>
        <div>
          <div class="rule-title">${rule.title}</div>
          <div class="rule-description">${rule.description}</div>
        </div>
      </article>`).join('')}
    </div>
    <button class="rules-back" data-action="back">Retour à l’accueil</button>
  </div>`;
}

function renderVictory(): string {
  if (!game?.winner) return renderHome();
  const ordered = [...game.winners, ...game.players.filter((color) => !game!.winners.includes(color))];
  const ranking = ordered.map((color, index) => {
    const arrived = game!.pawns.filter((pawn) => pawn.color === color && pawn.state === 'finished').length;
    const status = `${arrived} pion${arrived === 1 ? '' : 's'} arrivé${arrived === 1 ? '' : 's'}`;
    const playerType = gameMode === 'computer' && !humanColors.includes(color) ? 'Bot' : 'Humain';
    return `<div class="ranking-row">
      <span class="ranking-place">${index + 1}</span>
      <span class="ranking-dot" style="${colorStyle(color)}"></span>
      <span class="ranking-name">${COLOR_NAMES[color]}</span>
      <span class="ranking-type${playerType === 'Bot' ? ' is-bot' : ''}">${playerType}</span>
      <span class="ranking-score">${arrived === 4 ? '4 pions arrivés' : status}</span>
    </div>`;
  }).join('');

  return `<div class="app-shell victory-page">
    <h1 class="victory-heading">Grand vainqueur !</h1>
    <div class="victory-medal" style="--winner-color:${COLOR_HEX[game.winner]}" aria-hidden="true"></div>
    <p class="victory-name">${COLOR_NAMES[game.winner]}</p>
    <div class="ranking-list" aria-label="Classement">${ranking}</div>
    ${saveNotice ? `<p class="storage-notice" role="status">${escapeHtml(saveNotice)}</p>` : ''}
    <div class="victory-actions">
      <button class="victory-action" data-action="replay">Rejouer</button>
      <button class="victory-action victory-action-secondary" data-action="home">Accueil</button>
    </div>
  </div>`;
}

function render(): void {
  if (!app) return;
  if (screen === 'game' && game) {
    if (game.phase === 'finished') {
      clearFinishedGameSave();
    } else {
      const saved = saveGame({
        version: 1,
        game,
        mode: gameMode,
        humanColors: gameMode === 'local' ? [...game.players] : [...humanColors],
        lastDie,
        message: lastMessage,
        awaitingContinuation,
      });
      if (saved.ok) {
        saveAvailable = true;
        saveNeedsClear = false;
        saveNotice = '';
      } else {
        saveNotice = `Sauvegarde impossible : ${saved.message}`;
      }
    }
  } else if (screen === 'victory') {
    clearFinishedGameSave();
  }

  diceComponent?.dispose();
  diceComponent = null;
  app.innerHTML = screen === 'home'
    ? renderHome()
    : screen === 'setup'
      ? renderSetup()
      : screen === 'starter'
        ? renderStarter()
      : screen === 'game'
        ? renderGame()
        : screen === 'rules'
          ? renderRules()
          : screen === 'settings'
            ? renderSettings()
            : screen === 'privacy'
              ? renderPrivacy()
            : renderVictory();

  const isStarterScreen = screen === 'starter' && starterDraw !== null;
  if (isStarterScreen || (screen === 'game' && game)) {
    const root = app.querySelector<HTMLElement>('.dice-control');
    if (!root) throw new Error('Zone de lancer du dé introuvable.');
    diceComponent = new DiceComponent(root, diceEngine, {
      initialResult: isStarterScreen ? starterDieValue : lastDie,
      soundEnabled,
      animationsEnabled: animationsAllowed(),
      canRoll: (automatic) => isStarterScreen
        ? screen === 'starter' && !rolling && activeStarterColor() !== null
        : Boolean(
            game &&
            screen === 'game' &&
            game.phase === 'roll' &&
            !rolling &&
            !moving &&
            !awaitingContinuation &&
            (automatic || !isComputerTurn()),
          ),
      onRollStart: () => isStarterScreen ? setStarterRollingUi(true) : setRollingUi(true),
      onResult: (value) => isStarterScreen ? finishStarterRoll(value) : applyDiceResult(value),
    });
    if (!isStarterScreen) scheduleComputerTurn();
  }
}

function cancelComputerTurn(): void {
  if (computerTimer !== null) clearTimeout(computerTimer);
  computerTimer = null;
  computerThinking = false;
}

function scheduleComputerTurn(): void {
  if (
    screen !== 'game' ||
    !game ||
    !isComputerTurn() ||
    game.phase === 'finished' ||
    awaitingContinuation ||
    rolling ||
    moving ||
    computerThinking ||
    computerTimer !== null
  ) return;

  computerTimer = setTimeout(() => {
    computerTimer = null;
    if (screen !== 'game' || !game || !isComputerTurn() || awaitingContinuation) return;
    computerThinking = true;
    render();

    if (game.phase === 'roll') {
      if (!diceComponent?.startRoll(true)) {
        computerThinking = false;
        throw new Error('Impossible de démarrer le lancer automatique de l’ordinateur.');
      }
      return;
    }

    computerTimer = setTimeout(() => {
      computerTimer = null;
      if (screen !== 'game' || !game || !isComputerTurn() || awaitingContinuation) return;
      const move = chooseComputerMove(game);
      if (!move) {
        computerThinking = false;
        throw new Error('Le moteur de règles demande un coup, mais aucun coup légal n’est disponible.');
      }
      handlePawn(move.pawnId, true);
    }, 350);
  }, 650);
}

function persistSettings(): void {
  const result = saveSettings({ soundEnabled, animationsEnabled });
  settingsNotice = result.ok ? '' : `Réglages non enregistrés : ${result.message}`;
}

function resumeGame(): void {
  const result = loadGameSave();
  if (result.status !== 'loaded') {
    saveAvailable = false;
    saveNeedsClear = result.status === 'invalid';
    saveNotice = result.status === 'empty'
      ? 'Aucune partie enregistrée.'
      : result.message;
    render();
    return;
  }
  if (result.value.game.phase === 'finished') {
    clearFinishedGameSave();
    screen = 'home';
    render();
    return;
  }

  game = result.value.game;
  gameMode = result.value.mode;
  humanColors = [...result.value.humanColors];
  selectedColors = [...game.players];
  lastDie = result.value.lastDie;
  lastMessage = lastDie === null
    ? `${COLOR_NAMES[game.current]} commence. Touchez le dé pour jouer.`
    : result.value.message;
  starterDraw = null;
  starterDieValue = null;
  awaitingContinuation = result.value.awaitingContinuation;
  rolling = false;
  moving = false;
  cancelComputerTurn();
  saveAvailable = true;
  saveNeedsClear = false;
  saveNotice = '';
  screen = 'game';
  render();
}

function startStarterDraw(): void {
  if (selectedColors.length < 2 || selectedColors.length > 4) return;
  if (gameMode === 'computer' && !selectedColors.some((color) => humanColors.includes(color))) return;
  if (gameMode === 'local') humanColors = [...selectedColors];
  cancelComputerTurn();
  game = null;
  starterDraw = createStarterDraw(selectedColors);
  starterDieValue = null;
  screen = 'starter';
  lastDie = null;
  lastMessage = '';
  rolling = false;
  moving = false;
  awaitingContinuation = false;
  render();
}

function beginGameAfterStarterDraw(): void {
  const firstPlayer = starterDraw?.winner;
  if (!firstPlayer || !selectedColors.includes(firstPlayer)) return;
  cancelComputerTurn();
  game = createGame(selectedColors, { continueAfterWin: true }, firstPlayer);
  starterDraw = null;
  starterDieValue = null;
  screen = 'game';
  lastDie = null;
  lastMessage = `${COLOR_NAMES[firstPlayer]} commence. Touchez le dé pour jouer son premier tour.`;
  rolling = false;
  moving = false;
  awaitingContinuation = false;
  render();
}

function playTone(kind: 'move' | 'capture' | 'release' | 'win'): void {
  if (!soundEnabled || !window.AudioContext) return;
  audioContext ??= new AudioContext();
  if (audioContext.state === 'suspended') void audioContext.resume();

  const tones: Record<typeof kind, number[]> = {
    move: [520],
    capture: [240, 180],
    release: [440, 620],
    win: [523, 659, 784],
  };
  const start = audioContext.currentTime;
  tones[kind].forEach((frequency, index) => {
    const oscillator = audioContext!.createOscillator();
    const gain = audioContext!.createGain();
    const beginsAt = start + index * 0.1;
    const duration = kind === 'win' ? 0.18 : 0.12;
    oscillator.type = kind === 'capture' ? 'sawtooth' : 'triangle';
    oscillator.frequency.setValueAtTime(frequency, beginsAt);
    gain.gain.setValueAtTime(0.0001, beginsAt);
    gain.gain.exponentialRampToValueAtTime(0.12, beginsAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, beginsAt + duration);
    oscillator.connect(gain);
    gain.connect(audioContext!.destination);
    oscillator.start(beginsAt);
    oscillator.stop(beginsAt + duration);
  });
}

function getPawnRects(): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  if (!app) return rects;
  app.querySelectorAll<HTMLButtonElement>('[data-pawn-id]').forEach((pawn) => {
    if (pawn.dataset.pawnId) rects.set(pawn.dataset.pawnId, pawn.getBoundingClientRect());
  });
  return rects;
}

function cellCenter(cell: Cell): { x: number; y: number } | null {
  if (!app) return null;
  const grid = app.querySelector<HTMLDivElement>('.board-grid');
  if (!grid) return null;

  const rect = grid.getBoundingClientRect();
  const style = window.getComputedStyle(grid);
  const borderLeft = Number.parseFloat(style.borderLeftWidth);
  const borderRight = Number.parseFloat(style.borderRightWidth);
  const borderTop = Number.parseFloat(style.borderTopWidth);
  const borderBottom = Number.parseFloat(style.borderBottomWidth);
  const cellWidth = (rect.width - borderLeft - borderRight) / 15;
  const cellHeight = (rect.height - borderTop - borderBottom) / 15;

  return {
    x: rect.left + borderLeft + (cell.col + 0.5) * cellWidth,
    y: rect.top + borderTop + (cell.row + 0.5) * cellHeight,
  };
}

function animatePawn(
  pawnId: string,
  previous: DOMRect | undefined,
  route: Cell[],
  steps: number,
): Animation | null {
  if (!app || !previous || !animationsAllowed()) return null;
  const pawn = Array.from(app.querySelectorAll<HTMLButtonElement>('[data-pawn-id]'))
    .find((element) => element.dataset.pawnId === pawnId);
  if (!pawn) return null;

  const destination = pawn.getBoundingClientRect();
  const startX = previous.left + previous.width / 2;
  const startY = previous.top + previous.height / 2;
  const endX = destination.left + destination.width / 2;
  const endY = destination.top + destination.height / 2;
  if (route.length === 0 && Math.hypot(startX - endX, startY - endY) < 1) return null;

  const points = [{ x: startX, y: startY }];
  for (const cell of route) {
    const point = cellCenter(cell);
    if (point) points.push(point);
  }
  points.push({ x: endX, y: endY });

  const grid = app.querySelector<HTMLDivElement>('.board-grid');
  const lift = grid ? Math.max(3, Math.min(7, grid.getBoundingClientRect().height / 15 * 0.35)) : 5;
  const keyframes: Keyframe[] = [{
    transform: `translate(${points[0].x - endX}px, ${points[0].y - endY}px)`,
    offset: 0,
  }];
  const segments = points.length - 1;
  for (let index = 0; index < segments; index += 1) {
    const from = points[index];
    const to = points[index + 1];
    const middleOffset = (index + 0.5) / segments;
    const endOffset = (index + 1) / segments;
    keyframes.push(
      {
        transform: `translate(${(from.x + to.x) / 2 - endX}px, ${(from.y + to.y) / 2 - endY - lift}px) scale(1.12)`,
        offset: middleOffset,
        easing: 'ease-out',
      },
      {
        transform: `translate(${to.x - endX}px, ${to.y - endY}px) scale(1)`,
        offset: endOffset,
        easing: 'ease-in',
      },
    );
  }

  return pawn.animate(keyframes, {
    duration: Math.min(1_250, 220 + Math.max(1, steps) * 115),
    easing: 'ease-in-out',
  });
}

function finishPawnAnimations(animations: Animation[], showVictory: boolean): void {
  const finish = () => {
    moving = false;
    if (showVictory && screen === 'game' && game?.phase === 'finished') screen = 'victory';
    render();
  };
  if (animations.length === 0) {
    finish();
    return;
  }

  const completed = new Set<Animation>();
  let remaining = animations.length;
  for (const animation of animations) {
    const onEnd = () => {
      if (completed.has(animation)) return;
      completed.add(animation);
      remaining -= 1;
      if (remaining === 0) finish();
    };
    animation.onfinish = onEnd;
    animation.oncancel = onEnd;
  }
}

function rollMessage(events: GameEvent[], value: number): string {
  if (events.some((event) => event.type === 'forfeit')) return 'Trois 6 de suite : le tour passe.';
  if (events.some((event) => event.type === 'no-move')) {
    return value === 6
      ? 'Aucun coup possible avec ce 6 : le lancer supplémentaire est conservé.'
      : 'Aucun coup possible : le tour passe.';
  }
  if (value === 6) return 'Sors un pion ou avance de 6, puis relance.';
  return `Avance un de tes pions de ${value} cases.`;
}

function setRollingUi(value: boolean): void {
  if (!app) return;
  rolling = value;
  const gamePage = app.querySelector<HTMLElement>('.game-page');
  if (!gamePage) return;

  gamePage.classList.toggle('is-rolling', value);
  if (value) app.querySelector('.dice-control')?.classList.remove('is-six');
  const title = app.querySelector<HTMLElement>('.roll-title');
  const description = app.querySelector<HTMLElement>('.roll-description');
  const soundButton = app.querySelector<HTMLButtonElement>('.dice-sound-toggle');
  const quitButton = app.querySelector<HTMLButtonElement>('.quit-pill');
  if (title) title.textContent = rollTitle();
  if (description) description.textContent = value ? 'Le dé tourne…' : rollText();
  if (soundButton) soundButton.disabled = value;
  if (quitButton) quitButton.disabled = value || moving;
}

function setStarterRollingUi(value: boolean): void {
  if (!app) return;
  rolling = value;
  const starterPage = app.querySelector<HTMLElement>('.starter-page');
  if (!starterPage) return;

  starterPage.classList.toggle('is-rolling', value);
  if (value) app.querySelector('.dice-control')?.classList.remove('is-six');
  const title = app.querySelector<HTMLElement>('.roll-title');
  const description = app.querySelector<HTMLElement>('.roll-description');
  const soundButton = app.querySelector<HTMLButtonElement>('.dice-sound-toggle');
  const backButton = app.querySelector<HTMLButtonElement>('[data-action="back-to-setup"]');
  const activeColor = activeStarterColor();
  if (title) title.textContent = value
    ? 'Le dé tourne…'
    : starterDraw?.winner
      ? 'Tirage terminé'
      : `Lancer pour ${activeColor ? COLOR_NAMES[activeColor] : 'le joueur suivant'}`;
  if (description) description.textContent = value
    ? `Résultat en cours pour ${activeColor ? COLOR_NAMES[activeColor] : 'le joueur'}.`
    : starterDraw?.winner
      ? 'Touchez « Commencer la partie » pour jouer.'
      : `Touchez le dé pour lancer pour ${activeColor ? COLOR_NAMES[activeColor] : 'la couleur indiquée'}.`;
  if (soundButton) soundButton.disabled = value;
  if (backButton) backButton.disabled = value;
}

function handleRoll(): void {
  if (!game || isComputerTurn() || game.phase !== 'roll' || rolling || moving || awaitingContinuation) return;
  diceComponent?.startRoll();
}

function finishStarterRoll(value: number): void {
  if (screen !== 'starter' || !starterDraw || !rolling) return;
  const color = activeStarterColor();
  if (!color) throw new Error('Aucune couleur n’attend un lancer.');
  starterDraw = recordStarterRoll(starterDraw, color, value);
  starterDieValue = value;
  rolling = false;
  render();
}

function applyDiceResult(value: number): void {
  if (!game || game.phase !== 'roll' || !rolling) return;
  const computerRolled = isComputerTurn();
  rolling = false;
  computerThinking = false;
  const result = roll(game, value);
  game = result.state;
  lastDie = value;
  lastMessage = `${computerRolled ? 'L’ordinateur : ' : ''}${rollMessage(result.events, value)}`;
  if (game.phase === 'move') {
    const forcedMove = getOnlyLegalMove(game);
    if (forcedMove) {
      handlePawn(forcedMove.pawnId, true);
      return;
    }
  }
  render();
}

function moveMessage(move: Move, events: GameEvent[]): string {
  const pawn = game?.pawns.find((piece) => piece.id === move.pawnId);
  if (!pawn) return 'Le pion a bougé.';
  const name = COLOR_NAMES[pawn.color];
  if (events.some((event) => event.type === 'capture')) return `${name} capture un pion adverse.`;
  if (events.some((event) => event.type === 'released')) return `Le pion ${name.toLowerCase()} est libéré et repart du début.`;
  if (events.some((event) => event.type === 'win')) return `${name} a gagné.`;
  if (events.some((event) => event.type === 'finish')) return `Un pion ${name.toLowerCase()} est arrivé.`;
  if (move.kind === 'exit') return `Un pion ${name.toLowerCase()} sort de sa zone.`;
  if (move.kind === 'release') return 'Un 6 compte pour la libération du pion.';
  return `Le pion ${name.toLowerCase()} avance de ${lastDie ?? ''} cases.`;
}

function handlePawn(pawnId: string, automatic = false): void {
  const computerMove = isComputerTurn() && automatic;
  if (!game || (isComputerTurn() && !automatic) || awaitingContinuation || moving || game.phase !== 'move') return;
  const move = legalMoves(game).find((candidate) => candidate.pawnId === pawnId);
  if (!move) return;
  const pawnBefore = game.pawns.find((piece) => piece.id === pawnId);
  if (!pawnBefore) return;
  const previousRects = getPawnRects();
  const result = applyMove(game, move);
  game = result.state;
  const message = moveMessage(move, result.events);
  computerThinking = false;
  lastMessage = computerMove ? `L’ordinateur : ${message}` : automatic ? `Coup automatique : ${message}` : message;
  if (result.events.some((event) => event.type === 'capture')) playTone('capture');
  else if (result.events.some((event) => event.type === 'win')) playTone('win');
  else if (result.events.some((event) => event.type === 'released')) playTone('release');
  else playTone('move');

  if (result.events.some((event) => event.type === 'win') && game.phase !== 'finished') {
    awaitingContinuation = true;
  }
  const showVictory = game.phase === 'finished';
  moving = animationsAllowed() &&
    screen === 'game' &&
    previousRects.has(pawnId);
  render();

  const pawnAfter = game.pawns.find((piece) => piece.id === pawnId);
  const route: Cell[] = [];
  let steps = 1;
  if (move.kind === 'advance' && pawnBefore.state === 'track' && pawnAfter) {
    steps = pawnAfter.progress - pawnBefore.progress;
    for (let progress = pawnBefore.progress + 1; progress < pawnAfter.progress; progress += 1) {
      const cell = cellOf(pawnBefore.color, progress);
      if (cell) route.push(cell);
    }
  }

  const animations: Animation[] = [];
  const movingAnimation = animatePawn(pawnId, previousRects.get(pawnId), route, steps);
  if (movingAnimation) animations.push(movingAnimation);
  for (const event of result.events) {
    if (event.type !== 'capture') continue;
    const captureAnimation = animatePawn(event.victim, previousRects.get(event.victim), [], 1);
    if (captureAnimation) animations.push(captureAnimation);
  }
  finishPawnAnimations(animations, showVictory);
}

function openRules(): void {
  previousScreen = screen;
  screen = 'rules';
  render();
}

function endGame(): void {
  if (!game) return;
  cancelComputerTurn();
  game = stopGame(game).state;
  screen = 'victory';
  awaitingContinuation = false;
  render();
}

function handleAction(action: string): void {
  switch (action) {
    case 'setup':
      screen = 'setup';
      break;
    case 'settings':
      previousScreen = screen;
      cancelComputerTurn();
      screen = 'settings';
      break;
    case 'home':
    case 'quit':
      cancelComputerTurn();
      screen = 'home';
      game = null;
      starterDraw = null;
      starterDieValue = null;
      lastDie = null;
      lastMessage = '';
      rolling = false;
      moving = false;
      awaitingContinuation = false;
      break;
    case 'rules':
      openRules();
      return;
    case 'privacy-policy':
      previousScreen = screen;
      screen = 'privacy';
      break;
    case 'back':
      screen = previousScreen;
      break;
    case 'resume-game':
      resumeGame();
      return;
    case 'start-game':
      startStarterDraw();
      return;
    case 'begin-game':
      beginGameAfterStarterDraw();
      return;
    case 'back-to-setup':
      if (rolling) return;
      starterDraw = null;
      starterDieValue = null;
      screen = 'setup';
      break;
    case 'replay':
      startStarterDraw();
      return;
    case 'roll':
      void handleRoll();
      return;
    case 'toggle-sound':
      if (rolling) return;
      soundEnabled = !soundEnabled;
      persistSettings();
      break;
    case 'toggle-animations':
      animationsEnabled = !animationsEnabled;
      diceEngine.setAnimationsEnabled(animationsAllowed());
      persistSettings();
      break;
    case 'clear-save': {
      const result = clearGameSave();
      if (result.ok) {
        saveAvailable = false;
        saveNeedsClear = false;
        saveNotice = 'Sauvegarde supprimée.';
      } else {
        saveNotice = `Suppression impossible : ${result.message}`;
      }
      break;
    }
    case 'continue-game':
      awaitingContinuation = false;
      lastMessage = 'La partie continue pour déterminer les places.';
      break;
    case 'stop-game':
      endGame();
      return;
    default:
      return;
  }
  render();
}

function handleSystemBack(): void {
  if (rolling || moving) return;
  if (screen === 'home') {
    void CapacitorApp.exitApp().catch((error: unknown) => {
      console.error('Impossible de fermer LUDO IVOIRE.', error);
    });
    return;
  }
  if (screen === 'setup') {
    handleAction('home');
    return;
  }
  if (screen === 'starter') {
    handleAction('back-to-setup');
    return;
  }
  if (screen === 'game' || screen === 'victory') {
    handleAction(screen === 'game' ? 'quit' : 'home');
    return;
  }
  handleAction('back');
}

async function registerAndroidBackButton(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await CapacitorApp.addListener('backButton', handleSystemBack);
  } catch (error) {
    console.error('Impossible d’activer le bouton Retour Android.', error);
  }
}

app.addEventListener('click', (event) => {
  const target = (event.target as Element).closest<HTMLElement>(
    '[data-action], [data-color], [data-pawn-id], [data-mode], [data-role-color]',
  );
  if (!target) return;

  if (target.dataset.action) {
    handleAction(target.dataset.action);
  } else if (target.dataset.color) {
    const color = target.dataset.color as Color;
    const active = selectedColors.includes(color);
    if (active) {
      if (selectedColors.length > 2) {
        selectedColors = selectedColors.filter((chosen) => chosen !== color);
        humanColors = humanColors.filter((chosen) => chosen !== color);
        if (gameMode === 'computer' && humanColors.length === 0) humanColors = [selectedColors[0]];
      }
    } else if (selectedColors.length < 4) {
      selectedColors = [...selectedColors, color];
      if (gameMode === 'local' || humanColors.length === 0) humanColors = [...humanColors, color];
    }
    render();
  } else if (target.dataset.mode) {
    gameMode = target.dataset.mode === 'computer' ? 'computer' : 'local';
    humanColors = gameMode === 'local'
      ? [...selectedColors]
      : [selectedColors[0]];
    render();
  } else if (target.dataset.roleColor) {
    const color = target.dataset.roleColor as Color;
    if (!selectedColors.includes(color)) return;
    if (humanColors.includes(color)) {
      if (humanColors.length > 1) humanColors = humanColors.filter((chosen) => chosen !== color);
    } else {
      humanColors = [...humanColors, color];
    }
    render();
  } else if (target.dataset.pawnId) {
    handlePawn(target.dataset.pawnId);
  }
});

app.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const target = (event.target as Element).closest<HTMLElement>('[data-pawn-id]');
  if (!target?.dataset.pawnId) return;
  event.preventDefault();
  handlePawn(target.dataset.pawnId);
});

render();
void registerAndroidBackButton();
