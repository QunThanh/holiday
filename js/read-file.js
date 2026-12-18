// Read a file picked by the user (.xlsx, .csv or a .json backup) into a trip.
import { parseCsv, decodeCsv } from './table.js';
import { rowsToTrip } from './trip-file.js';
import { fromBackup } from './trip.js';

const XLSX_URL = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';
// Loaded only when an Excel file is picked
const loadSheetJs = () => import(XLSX_URL);

const failed = (message) => ({ errors: [message], warnings: [], days: [], cards: [] });

async function readXlsx(file, opts, loadXlsx) {
  let XLSX = null;
  try {
    XLSX = await loadXlsx();
  } catch {
    return failed('Chưa tải được bộ đọc Excel. Kiểm tra mạng, hoặc lưu file thành CSV UTF-8.');
  }
  let sheets = [];
  try {
    const book = XLSX.read(await file.arrayBuffer());
    sheets = (book?.SheetNames ?? [])
      // range 0 and blankrows keep row numbers equal to the ones shown in Excel
      .map((name) => XLSX.utils.sheet_to_json(book?.Sheets?.[name], { header: 1, raw: true, defval: '', blankrows: true, range: 0 }))
      .filter((rows) => rows?.length);
  } catch {
    return failed('Không mở được file Excel này. Thử lưu lại dạng .xlsx.');
  }
  const trips = sheets.map((rows) => rowsToTrip(rows, opts));
  return trips.find((t) => t.cards.length) ?? trips[0] ?? failed('File Excel này trống.');
}

/**
 * @param {File} file
 * @param {{defaultTz: string}} opts
 * @returns {Promise<{name?: string, errors: string[], warnings: string[], days: Array, cards: Array}>}
 */
export async function readTripFile(file, opts, { loadXlsx = loadSheetJs } = {}) {
  if (!file) return failed('Chọn file lịch trình.');
  const extension = String(file?.name ?? '').toLowerCase().split('.').pop();
  try {
    if (extension === 'xlsx') return await readXlsx(file, opts, loadXlsx);
    if (extension === 'csv') return rowsToTrip(parseCsv(decodeCsv(await file.arrayBuffer())), opts);
    if (extension === 'json') return { errors: [], warnings: [], ...fromBackup(await file.text()) };
  } catch (err) {
    // The browser refuses to read a file that was edited after it was picked
    if (err?.name === 'NotReadableError') return failed('File vừa bị thay đổi, chọn lại file.');
    return failed(err?.message ?? 'Không đọc được file.');
  }
  return failed('Chỉ nhận file .xlsx, .csv hoặc file backup .json.');
}
