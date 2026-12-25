/**
 * Garbled transcript lines (D302): a YouTube transcript copied badly, or
 * auto-captions in the wrong encoding, would make a practice nobody can
 * dictate. Checked before translating (no AI spent on it) and again on
 * the server; a practice with any garbled line isn't made.
 *
 * A line is garbled when it has:
 * - the replacement character (U+FFFD) or control characters;
 * - mojibake, UTF-8 read as Latin-1 ("Ã©", "â€™", "Ã¢");
 * - mostly symbols: under half of its non-space characters are letters
 *   or digits (sound marks like "♪" alone, and "[Music]", are fine).
 */

const MOJIBAKE = /Ã[\u0080-\u00BF]|â€|Â[\u00A0-\u00BF]|ï¿½/;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;

export function isGarbledLine(line: string): boolean {
  if (line.includes("\uFFFD") || CONTROL.test(line) || MOJIBAKE.test(line)) {
    return true;
  }
  const text = line.replace(/\s+/g, "");
  if (text.length < 6) return false;
  const words = text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  const music = text.match(/[♪♫♬]/gu)?.length ?? 0;
  return words + music < text.length / 2;
}

/** The 1-based numbers of the garbled lines, for the message. */
export function garbledLines(lines: readonly string[]): number[] {
  return lines.flatMap((line, i) => (isGarbledLine(line) ? [i + 1] : []));
}
