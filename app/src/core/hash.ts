/**
 * Deterministický 32bit hash. Stejný výpočet je v SQL (funkce gg_hash3),
 * takže klient i server vidí stejné bedny na stejných místech.
 *
 * Konstanty jsou < 2^30, aby se v SQL násobení vešlo do bigint bez přetečení.
 * Vstupy musí být nezáporná celá čísla < 2^32.
 */
const C1 = 0x2c1b3c6d;
const C2 = 0x297a2d39;
const C3 = 0x1b873593;

const mul32 = (a: number, c: number) => Math.imul(a, c) >>> 0;

export function hash3(a: number, b: number, c: number): number {
  let h = (mul32(a, C1) ^ mul32(b, C2) ^ mul32(c, C3)) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  h = mul32(h, C1);
  h = (h ^ (h >>> 13)) >>> 0;
  h = mul32(h, C2);
  h = (h ^ (h >>> 16)) >>> 0;
  return h;
}
