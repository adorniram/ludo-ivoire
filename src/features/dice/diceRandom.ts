export type Uint32Source = (buffer: Uint32Array) => void;
export type RandomInt = (minimum: number, maximum: number) => number;

const UINT32_RANGE = 0x1_0000_0000;

function fillWithCrypto(buffer: Uint32Array): void {
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.getRandomValues) {
    throw new Error('crypto.getRandomValues est indisponible dans ce navigateur.');
  }
  cryptoApi.getRandomValues(buffer);
}

export function secureRandomInt(
  minimum: number,
  maximum: number,
  fillRandomValues: Uint32Source = fillWithCrypto,
): number {
  if (!Number.isSafeInteger(minimum) || !Number.isSafeInteger(maximum) || maximum < minimum) {
    throw new RangeError('Les bornes du tirage doivent être des entiers valides.');
  }

  const range = maximum - minimum + 1;
  if (range > UINT32_RANGE) {
    throw new RangeError('La plage demandée dépasse la capacité du générateur.');
  }

  const limit = Math.floor(UINT32_RANGE / range) * range;
  const buffer = new Uint32Array(1);

  // Rejeter la petite tranche excédentaire évite le biais du modulo.
  do {
    fillRandomValues(buffer);
  } while (buffer[0] >= limit);

  return minimum + (buffer[0] % range);
}
