/**
 * French number-to-words for Tunisian invoices ("Arrêtée la présente facture à la somme de …").
 * Pure module (no server-only imports) so it can be unit-tested.
 *
 * Rules implemented (traditional spelling):
 *  - 21, 31, 41, 51, 61, 71 take "et" (vingt et un, soixante et onze); 81 and 91 do not.
 *  - "quatre-vingts" and "deux cents" take an "s" only when they end the number or are
 *    followed by "millions"/"milliards" (nouns), never before "mille".
 *  - "mille" is invariable and never preceded by "un".
 *  - million/milliard are nouns: "un million", "deux millions", "un million de dinars".
 */
import { Decimal } from "@wiievent/shared/money";

const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante"];

/** 0–99. `terminal` = nothing (or a noun) follows; controls the plural of "quatre-vingts". */
function below100(n: number, terminal: boolean): string {
  if (n < 20) return UNITS[n]!;
  if (n < 70) {
    const t = Math.floor(n / 10), u = n % 10;
    if (u === 0) return TENS[t]!;
    if (u === 1) return `${TENS[t]} et un`;
    return `${TENS[t]}-${UNITS[u]}`;
  }
  if (n < 80) {
    const r = n - 60;
    return r === 11 ? "soixante et onze" : `soixante-${UNITS[r]}`;
  }
  const r = n - 80;
  if (r === 0) return terminal ? "quatre-vingts" : "quatre-vingt";
  return `quatre-vingt-${UNITS[r]}`;
}

/** 0–999 (0 returns ""). */
function below1000(n: number, terminal: boolean): string {
  const h = Math.floor(n / 100), r = n % 100;
  const parts: string[] = [];
  if (h > 0) {
    if (h === 1) parts.push("cent");
    else parts.push(r === 0 && terminal ? `${UNITS[h]} cents` : `${UNITS[h]} cent`);
  }
  if (r > 0) parts.push(below100(r, terminal));
  return parts.join(" ");
}

/** Integer to French words. Supports up to 999 999 999 999 999. */
export function integerToFrenchWords(value: number | bigint): string {
  let n = BigInt(value);
  if (n < 0n) return `moins ${integerToFrenchWords(-n)}`;
  if (n === 0n) return "zéro";
  if (n >= 1_000_000_000_000_000n) throw new RangeError("Number too large");
  const groups: { size: bigint; one: string; many: string; noun: boolean }[] = [
    { size: 1_000_000_000_000n, one: "billion", many: "billions", noun: true },
    { size: 1_000_000_000n, one: "milliard", many: "milliards", noun: true },
    { size: 1_000_000n, one: "million", many: "millions", noun: true },
  ];
  const words: string[] = [];
  for (const g of groups) {
    const q = n / g.size;
    if (q > 0n) {
      words.push(q === 1n ? `un ${g.one}` : `${below1000(Number(q), true)} ${g.many}`);
      n %= g.size;
    }
  }
  const thousands = Number(n / 1000n);
  const rest = Number(n % 1000n);
  if (thousands > 0) words.push(thousands === 1 ? "mille" : `${below1000(thousands, false)} mille`);
  if (rest > 0) words.push(below1000(rest, true));
  return words.join(" ");
}

export interface AmountWordsOptions {
  /** Major unit, singular/plural. Default dinar/dinars. */
  major?: [string, string];
  /** Minor unit, singular/plural. Default millime/millimes. */
  minor?: [string, string];
  /** Minor units per major unit expressed as decimal places. Default 3 (TND). */
  scale?: number;
}

/**
 * Amount (decimal string or number) to French words, e.g.
 * "1234.567" → "mille deux cent trente-quatre dinars et cinq cent soixante-sept millimes".
 */
export function amountToFrenchWords(amount: string | number, opts: AmountWordsOptions = {}): string {
  const [majorOne, majorMany] = opts.major ?? ["dinar", "dinars"];
  const [minorOne, minorMany] = opts.minor ?? ["millime", "millimes"];
  const scale = opts.scale ?? 3;
  const d = new Decimal(amount).toDecimalPlaces(scale, Decimal.ROUND_HALF_UP);
  const negative = d.isNegative() && !d.isZero();
  const abs = d.abs();
  const major = BigInt(abs.floor().toFixed(0));
  const minor = Number(abs.minus(abs.floor()).times(new Decimal(10).pow(scale)).toFixed(0));

  const parts: string[] = [];
  if (major > 0n || minor === 0) {
    const words = integerToFrenchWords(major);
    const plural = major > 1n;
    // "un million de dinars", "deux milliards de dinars"
    const needsDe = major >= 1_000_000n && major % 1_000_000n === 0n;
    parts.push(`${words} ${needsDe ? "de " : ""}${plural ? majorMany : majorOne}`);
  }
  if (minor > 0) parts.push(`${integerToFrenchWords(minor)} ${minor > 1 ? minorMany : minorOne}`);
  const text = parts.join(" et ");
  return negative ? `moins ${text}` : text;
}

/** Capitalised sentence fragment for documents. */
export function amountInWordsSentence(amount: string | number, opts?: AmountWordsOptions): string {
  const s = amountToFrenchWords(amount, opts);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
