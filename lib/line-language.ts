/**
 * Whether a transcript line is English (D301): a bilingual video's other
 * language is shown, translated, but not practiced — the video just plays
 * through it. Decided from the text alone, with no AI call:
 *
 * - More non-Latin letters (Chinese, Japanese, Korean, Cyrillic, Arabic,
 *   Thai, …) than Latin words: not English.
 * - Latin letters: English unless the line has three or more words, none
 *   of them a common English word, and an accented letter (é, ñ, ü, …),
 *   as Spanish, French, or German lines do. Short or unclear lines stay
 *   English, so nothing English is ever skipped by mistake.
 */

const COMMON = new Set(
  (
    "a an the and or but if of to in on at by for with from as is are was were be been being am " +
    "i you he she it we they me him her us them my your his its our their this that these those " +
    "do does did done have has had not no yes so what who how why when where which there here " +
    "can could will would should may might must just very really all some any one two more most " +
    "about up out over then than now well oh okay ok like know think go get got make see say said " +
    "good right thank thanks please hello hi let us"
  ).split(" "),
);

const LETTER = /\p{L}/gu;
const LATIN = /\p{Script=Latin}/u;
const ACCENTED = /[À-ÖØ-öø-ÿĀ-ž]/u;

export function isEnglishLine(text: string): boolean {
  // Sound labels ([Music], (laughs)) say nothing about the language.
  const words = text.replace(/[[(（【][^\])）】]*[\])）】]/g, " ").trim();
  const letters = words.match(LETTER) ?? [];
  if (letters.length === 0) return true;
  const tokens = words
    .toLowerCase()
    .split(/[^\p{L}']+/u)
    .filter((token) => LATIN.test(token));
  // A Chinese character is about a word; a Latin word is a word.
  const other = letters.filter((ch) => !LATIN.test(ch)).length;
  if (other > tokens.length) return false;
  if (tokens.length < 3) return true;
  if (tokens.some((token) => COMMON.has(token.replace(/'.*$/, "")))) {
    return true;
  }
  return !ACCENTED.test(words);
}
