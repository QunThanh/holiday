// Read CSV text into rows of cells. Pure.

const SEPARATORS = [',', ';', '\t'];
const NOT_UTF8 = 'File không phải UTF-8. Trong Excel chọn Lưu thành "CSV UTF-8" hoặc lưu .xlsx rồi thử lại.';

/** The separator used most in the first record, ignoring quoted text (Vietnamese Excel writes ";"). */
function detectSeparator(text) {
  const counts = new Map(SEPARATORS.map((s) => [s, 0]));
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    if (quoted) continue;
    if (ch === '\n') break;
    if (counts.has(ch)) counts.set(ch, counts.get(ch) + 1);
  }
  return SEPARATORS.reduce((best, s) => (counts.get(s) > counts.get(best) ? s : best), SEPARATORS[0]);
}

/** @returns {string[][]} one array of cells per record; blank lines are kept so row numbers match the file */
export function parseCsv(raw) {
  const text = String(raw ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!text) return [];
  const separator = detectSeparator(text);

  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted && ch === '"' && text[i + 1] === '"') {
      cell += '"';
      i += 1;
      continue;
    }
    if (ch === '"' && (quoted || cell === '')) {
      quoted = !quoted;
      continue;
    }
    if (!quoted && ch === separator) {
      endCell();
      continue;
    }
    if (!quoted && ch === '\n') {
      endRow();
      continue;
    }
    cell += ch;
  }
  if (cell || row.length) endRow();
  return rows;
}

/** Bytes of a CSV file as text; anything that is not UTF-8 would turn Vietnamese and Chinese names into garbage. */
export function decodeCsv(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error(NOT_UTF8);
  }
}
