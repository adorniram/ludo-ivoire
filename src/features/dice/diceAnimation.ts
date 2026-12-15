import { secureRandomInt } from './diceRandom';

export class DiceAnimation {
  private motion: Animation | null = null;
  private rollX = 0;
  private rollY = 0;
  private disposed = false;

  constructor(
    private readonly tube: HTMLButtonElement,
    private readonly cube: HTMLDivElement,
    private readonly animationsEnabled = true,
  ) {}

  shakeTube(): void {
    if (this.disposed) return;
    this.motion?.cancel();
    this.cube.style.opacity = '0';
    this.cube.style.transform = 'translate(-50%, 44px) scale(.68)';
    if (this.prefersReducedMotion()) return;

    this.tube.animate(
      [
        { transform: 'translateX(0px) rotate(0deg)' },
        { transform: 'translateX(-4px) rotate(-4deg)' },
        { transform: 'translateX(4px) rotate(4deg)' },
        { transform: 'translateX(0px) rotate(0deg)' },
      ],
      { duration: 300, easing: 'ease-in-out' },
    );
  }

  startRolling(): void {
    if (this.disposed) return;
    this.motion?.cancel();
    if (this.prefersReducedMotion()) {
      this.rollX = 0;
      this.rollY = 0;
      this.cube.style.opacity = '1';
      this.cube.style.transform = 'translate(-50%, 0px)';
      return;
    }

    this.rollX = secureRandomInt(2, 4) * 360 + secureRandomInt(0, 3) * 90;
    this.rollY = secureRandomInt(2, 4) * 360 + secureRandomInt(0, 3) * 90;
    this.cube.style.opacity = '1';

    this.motion = this.cube.animate(
      [
        {
          transform: 'translate(-50%, 44px) scale(.68) rotateX(0deg) rotateY(0deg)',
          opacity: 0.35,
        },
        {
          transform: `translate(-50%, -28px) scale(1) rotateX(${this.rollX * 0.45}deg) rotateY(${this.rollY * 0.45}deg)`,
          opacity: 1,
          offset: 0.3,
        },
        {
          transform: `translate(-50%, 0px) scale(1) rotateX(${this.rollX}deg) rotateY(${this.rollY}deg)`,
          opacity: 1,
        },
      ],
      {
        duration: 1_200,
        easing: 'cubic-bezier(.15,.72,.2,1)',
        fill: 'forwards',
      },
    );
  }

  settle(): void {
    if (this.disposed || this.prefersReducedMotion()) return;
    const start = getComputedStyle(this.cube).transform;
    this.motion?.cancel();
    this.cube.style.transform = start;

    this.motion = this.cube.animate(
      [
        { transform: start },
        {
          transform: `translate(-50%, -8px) rotateX(${this.rollX + 8}deg) rotateY(${this.rollY - 6}deg)`,
          offset: 0.58,
        },
        {
          transform: `translate(-50%, 0px) rotateX(${this.rollX}deg) rotateY(${this.rollY}deg)`,
        },
      ],
      { duration: 300, easing: 'cubic-bezier(.28,.75,.32,1)', fill: 'forwards' },
    );
  }

  showResult(value: number): Promise<void> {
    if (!Number.isInteger(value) || value < 1 || value > 6) {
      throw new RangeError('Impossible d’afficher une face de dé invalide.');
    }
    if (this.disposed) return Promise.resolve();
    if (this.prefersReducedMotion()) {
      this.cube.style.transform = this.resultTransform();
      this.cube.style.opacity = '1';
      return Promise.resolve();
    }

    const start = getComputedStyle(this.cube).transform;
    const target = this.resultTransform();
    this.motion?.cancel();
    this.cube.style.transform = start;
    this.cube.style.opacity = '1';

    const animation = this.cube.animate(
      [{ transform: start }, { transform: target }],
      { duration: 190, easing: 'cubic-bezier(.2,.72,.25,1)', fill: 'forwards' },
    );
    this.motion = animation;

    return new Promise((resolve) => {
      const finish = () => {
        if (this.motion === animation) this.motion = null;
        if (!this.disposed) this.cube.style.transform = target;
        resolve();
      };
      animation.onfinish = finish;
      animation.oncancel = finish;
    });
  }

  setInitialResult(value: number | null): void {
    if (value === null) {
      this.cube.style.opacity = '0';
      return;
    }
    if (!Number.isInteger(value) || value < 1 || value > 6) {
      throw new RangeError('Impossible d’afficher une face de dé invalide.');
    }
    this.cube.style.transform = this.resultTransform();
    this.cube.style.opacity = '1';
  }

  dispose(): void {
    this.disposed = true;
    this.motion?.cancel();
    this.motion = null;
  }

  private resultTransform(): string {
    return 'translate(-50%, 0px) rotateX(0deg) rotateY(0deg)';
  }

  private prefersReducedMotion(): boolean {
    return (
      !this.animationsEnabled ||
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }
}
