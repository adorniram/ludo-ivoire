import './app.css';
import './features/dice/dice.css';
import { DiceComponent } from './features/dice/diceComponent';
import { DiceEngine } from './features/dice/diceEngine';
import { applyMove, cellOf, createGame, legalMoves, pickStarter, roll, stopGame } from './engine';
import { chooseComputerMove } from './engine/computerPlayer';
import { renderBoard } from './ui/boardView';
import { getOnlyLegalMove } from './ui/forcedMove';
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

type Screen = 'home' | 'setup' | 'game' | 'rules' | 'victory' | 'settings';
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
      <button class="home-action home-action-secondary" data-action="rules">Règles du jeu</button>
      <button class="home-action home-action-tertiary" data-action="settings">Réglages</button>
      ${saveNotice ? `<p class="storage-notice" role="status">${escapeHtml(saveNotice)}</p>` : ''}
      <p class="home-tagline">Le plaisir du jeu, la fierté de nos couleurs.</p>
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
    <p class="screen-copy">Choisis les couleurs. À partir de 2 places, tu peux compléter avec des bots.</p>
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
        Commencer la partie
      </button>
    </div>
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
    </div>
    ${settingsNotice ? `<p class="storage-notice" role="status">${escapeHtml(settingsNotice)}</p>` : ''}
    ${saveNotice ? `<p class="storage-notice" role="status">${escapeHtml(saveNotice)}</p>` : ''}
    ${clearSaveButton}
  </div>`;
}

function rollText(): string {
  if (rolling) return 'Secoue, puis laisse retomber.';
  if (moving) return 'Le pion se déplace.';
  if (computerThinking && isComputerTurn()) return 'L’ordinateur réfléchit à son prochain coup.';
  if (awaitingContinuation && game?.winner) {
    return `${COLOR_NAMES[game.winner]} a gagné. Continuer pour déterminer les places ?`;
  }
  if (!game || lastDie === null) return lastMessage || 'Lance le dé pour commencer.';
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
  if (rolling) return isComputerTurn() ? 'L’ordinateur lance le dé…' : 'Le dé roule…';
  if (moving) return 'Le pion avance…';
  if (computerThinking && isComputerTurn()) return 'L’ordinateur réfléchit…';
  if (lastDie === null) return 'À toi de jouer';
  const computerRolled = gameMode === 'computer' && lastMessage.startsWith('L’ordinateur :');
  return computerRolled ? `L’ordinateur a fait ${lastDie}` : `Tu as fait ${lastDie}`;
}

function renderRollPanel(): string {
  return `<section class="roll-panel${rolling ? ' is-rolling' : ''}">
    <div class="dice-control${lastDie === 6 ? ' is-six' : ''}" data-phase="idle"></div>
    <div class="roll-copy" aria-live="polite">
      <div class="roll-title">${rollTitle()}</div>
      <div class="roll-description">${rollText()}</div>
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
  const canRoll = game.phase === 'roll' && !rolling && !moving && !awaitingContinuation && !isComputerTurn();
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
      <div class="turn-label" style="${colorStyle(game.current)}" aria-live="polite" aria-atomic="true">
        <span class="turn-color-dot" aria-hidden="true"></span>
        <span>Tour de ${currentName}</span>
        <span class="turn-player-type">${isComputerTurn() ? 'BOT' : 'HUMAIN'}</span>
      </div>
      <button class="settings-pill" data-action="settings" ${rolling || moving ? 'disabled' : ''}>Réglages</button>
      <button class="quit-pill" data-action="quit" ${rolling || moving ? 'disabled' : ''}>Quitter</button>
    </header>
    ${renderBoard(game, isComputerTurn() ? [] : legalMoves(game))}
    ${renderRollPanel()}
    <button class="roll-button" data-action="roll" ${canRoll ? '' : 'disabled'}>
      ${rolling ? 'Le dé roule…' : moving ? 'Le pion avance…' : isComputerTurn() ? 'Tour de l’ordinateur' : 'Secouer le tube'}
    </button>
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
      : screen === 'game'
        ? renderGame()
        : screen === 'rules'
          ? renderRules()
          : screen === 'settings'
            ? renderSettings()
            : renderVictory();

  if (screen === 'game' && game) {
    const root = app.querySelector<HTMLElement>('.dice-control');
    if (!root) throw new Error('Zone de lancer du dé introuvable.');
    diceComponent = new DiceComponent(root, diceEngine, {
      initialResult: lastDie,
      soundEnabled,
      animationsEnabled: animationsAllowed(),
      canRoll: (automatic) => Boolean(
          game &&
          screen === 'game' &&
          game.phase === 'roll' &&
          !rolling &&
          !moving &&
          !awaitingContinuation &&
          (automatic || !isComputerTurn()),
      ),
      onRollStart: () => setRollingUi(true),
      onResult: applyDiceResult,
    });
    scheduleComputerTurn();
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
  lastMessage = result.value.message;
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

function startGame(): void {
  if (selectedColors.length < 2 || selectedColors.length > 4) return;
  if (gameMode === 'computer' && !selectedColors.some((color) => humanColors.includes(color))) return;
  if (gameMode === 'local') humanColors = [...selectedColors];
  cancelComputerTurn();
  const draw = pickStarter(selectedColors);
  game = createGame(selectedColors, { continueAfterWin: true }, draw.starter);
  screen = 'game';
  lastDie = null;
  rolling = false;
  moving = false;
  awaitingContinuation = false;
  const rounds = draw.rounds.map((round, index) => {
    const results = TURN_ORDER
      .filter((color) => round[color] !== undefined)
      .map((color) => `${COLOR_NAMES[color]} ${round[color]}`)
      .join(' · ');
    return draw.rounds.length > 1 ? `Tirage ${index + 1} : ${results}` : results;
  }).join(' / ');
  lastMessage = `${rounds}. ${COLOR_NAMES[draw.starter]} commence.`;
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

  const keyframes: Keyframe[] = [
    { transform: `translate(${startX - endX}px, ${startY - endY}px)` },
  ];
  for (const cell of route) {
    const point = cellCenter(cell);
    if (point) keyframes.push({ transform: `translate(${point.x - endX}px, ${point.y - endY}px)` });
  }
  keyframes.push({ transform: 'translate(0px, 0px)' });

  return pawn.animate(keyframes, {
    duration: Math.min(750, 130 + Math.max(1, steps) * 65),
    easing: 'linear',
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
  const button = app.querySelector<HTMLButtonElement>('.roll-button');
  const soundButton = app.querySelector<HTMLButtonElement>('.dice-sound-toggle');
  const quitButton = app.querySelector<HTMLButtonElement>('.quit-pill');
  if (title) title.textContent = rollTitle();
  if (description) description.textContent = value ? 'Secoue, puis laisse retomber.' : rollText();
  if (soundButton) soundButton.disabled = value;
  if (quitButton) quitButton.disabled = value || moving;
  if (button) {
    button.disabled = value || moving || awaitingContinuation || game?.phase !== 'roll' || isComputerTurn();
    button.textContent = value ? 'Le dé roule…' : isComputerTurn() ? 'Tour de l’ordinateur' : 'Secouer le tube';
  }
}

function handleRoll(): void {
  if (!game || isComputerTurn() || game.phase !== 'roll' || rolling || moving || awaitingContinuation) return;
  diceComponent?.startRoll();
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
      lastDie = null;
      lastMessage = '';
      rolling = false;
      moving = false;
      awaitingContinuation = false;
      break;
    case 'rules':
      openRules();
      return;
    case 'back':
      screen = previousScreen;
      break;
    case 'resume-game':
      resumeGame();
      return;
    case 'start-game':
    case 'replay':
      startGame();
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
