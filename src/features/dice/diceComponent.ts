import { DiceAnimation } from './diceAnimation';
import { DiceEngine, type DiceSnapshot } from './diceEngine';
import { DiceSounds } from './diceSounds';

const FACE_LAYOUTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const FACES = [
  { side: 'front', value: 1 },
  { side: 'right', value: 2 },
  { side: 'top', value: 3 },
  { side: 'bottom', value: 4 },
  { side: 'left', value: 5 },
  { side: 'back', value: 6 },
];

export interface DiceComponentOptions {
  initialResult: number | null;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  canRoll: (automatic: boolean) => boolean;
  onRollStart: () => void;
  onResult: (value: number) => void;
}

export class DiceComponent {
  private readonly sounds = new DiceSounds();
  private readonly tube: HTMLButtonElement;
  private readonly cube: HTMLDivElement;
  private readonly animation: DiceAnimation;
  private readonly unsubscribe: () => void;
  private rolling = false;
  private disposed = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly engine: DiceEngine,
    private readonly options: DiceComponentOptions,
  ) {
    root.innerHTML = `
      <button class="tube-button dice-tube" type="button" aria-label="Secouer le tube pour lancer le dé">
        <span class="tube-hole"></span>
      </button>
      <div class="dice-cube" aria-hidden="true">
        ${FACES.map(({ side, value }) => this.renderFace(side, value)).join('')}
      </div>
    `;

    this.tube = this.requireElement<HTMLButtonElement>('.dice-tube');
    this.cube = this.requireElement<HTMLDivElement>('.dice-cube');
    this.animation = new DiceAnimation(this.tube, this.cube, options.animationsEnabled);
    this.sounds.setEnabled(options.soundEnabled);
    if (options.initialResult !== null) this.setFrontFace(options.initialResult);
    this.animation.setInitialResult(options.initialResult);
    this.tube.addEventListener('click', this.onTubeClick);
    this.unsubscribe = this.engine.subscribe((snapshot) => this.onStateChange(snapshot));
  }

  startRoll(automatic = false): boolean {
    if (this.disposed || this.rolling || !this.options.canRoll(automatic)) return false;
    this.rolling = true;
    if (!this.engine.startRoll()) {
      this.rolling = false;
      return false;
    }
    this.options.onRollStart();
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.tube.removeEventListener('click', this.onTubeClick);
    this.unsubscribe();
    this.animation.dispose();
    this.sounds.dispose();
    if (this.rolling) this.engine.cancelRoll();
    this.rolling = false;
    this.root.replaceChildren();
  }

  private onTubeClick = (): void => {
    this.startRoll();
  };

  private onStateChange(snapshot: DiceSnapshot): void {
    this.root.dataset.phase = snapshot.phase;
    this.tube.disabled = snapshot.phase !== 'idle' || !this.options.canRoll(false);

    switch (snapshot.phase) {
      case 'idle':
        break;
      case 'shaking':
        this.animation.shakeTube();
        this.sounds.playShake();
        break;
      case 'rolling':
        this.animation.startRolling();
        this.sounds.playRoll();
        break;
      case 'settling':
        this.animation.settle();
        break;
      case 'result':
        if (snapshot.result === null) throw new Error('Résultat absent à la fin du lancer.');
        void this.revealResult(snapshot.result);
        break;
    }
  }

  private async revealResult(value: number): Promise<void> {
    this.setFrontFace(value);
    await this.animation.showResult(value);
    if (this.disposed) return;

    const result = this.engine.consumeResult();
    if (result === null) throw new Error('Le résultat du lancer a déjà été consommé.');

    this.rolling = false;
    this.sounds.playLanding(result === 6);
    this.cube.setAttribute('aria-label', `Dé : ${result}`);
    this.options.onResult(result);
  }

  private renderFace(side: string, value: number): string {
    const activePips = new Set(FACE_LAYOUTS[value]);
    const pips = Array.from({ length: 9 }, (_, index) =>
      `<span class="die-pip${activePips.has(index) ? ' is-on' : ''}"></span>`,
    ).join('');
    return `<div class="die-face face-${side}">${pips}</div>`;
  }

  private setFrontFace(value: number): void {
    const activePips = new Set(FACE_LAYOUTS[value]);
    const pips = this.requireElement<HTMLDivElement>('.face-front').querySelectorAll('.die-pip');
    pips.forEach((pip, index) => pip.classList.toggle('is-on', activePips.has(index)));
  }

  private requireElement<T extends Element>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`Élément du lanceur de dé introuvable : ${selector}`);
    return element;
  }
}
