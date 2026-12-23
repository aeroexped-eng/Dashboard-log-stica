import type { RegionName } from './types.ts';

const MS_PER_DAY = 86_400_000;
const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);

export function normalizeKey(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\u00A0/g, ' ')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

export function cleanText(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const s = String(value).replace(/\u00A0/g, ' ').trim();
  if (!s || s === '-' || s === ' - ') return null;

  // Strip currency markers like R$
  const cleaned = s.replace(/R\$/gi, '').replace(/\s+/g, '');

  // Handle Brazilian formatted numbers like "1.234,56" vs standard "1234.56"
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      normalized = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = cleaned.replace(/,/g, '');
    }
  } else if (cleaned.includes(',')) {
    normalized = cleaned.replace(',', '.');
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatUtcIsoDate(ms: number): string {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Converte valores de data do Excel (serial numérico, Date, ISO YYYY-MM-DD,
 * DD/MM/YYYY ou M/D/YYYY) em string ISO YYYY-MM-DD sem deslocamento de fuso.
 */
export function parseExcelDate(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // Use UTC components to match SheetJS / ExcelJS date reading
    const y = value.getUTCFullYear();
    const m = value.getUTCMonth() + 1;
    const d = value.getUTCDate();
    if (!isValidYmd(y, m, d)) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 20000 || value > 80000) return null;
    const ms = EXCEL_EPOCH_UTC + Math.floor(value) * MS_PER_DAY;
    return formatUtcIsoDate(ms);
  }

  const raw = String(value).replace(/\u00A0/g, ' ').trim();
  if (!raw || raw === '-' || raw === ' - ' || raw.toLowerCase() === 'null') return null;

  // Numeric string serial (ex.: "45839" or "45839.75")
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial >= 20000 && serial <= 80000) {
      return formatUtcIsoDate(EXCEL_EPOCH_UTC + Math.floor(serial) * MS_PER_DAY);
    }
  }

  // ISO YYYY-MM-DD (optionally with time)
  const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYmd(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Slash format: DD/MM/YYYY (BR default) or M/D/YYYY if second segment > 12
  const slashMatch = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s.*)?$/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;

    // Prefer DD/MM/YYYY unless b > 12 (explicit M/D/YYYY)
    let day = a;
    let month = b;
    if (b > 12 && a <= 12) {
      month = a;
      day = b;
    }
    if (isValidYmd(y, month, day)) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

export function isoToUtcMs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function calendarDaysDiff(startIso: string | null, endIso: string | null): number | null {
  if (!startIso || !endIso) return null;
  return Math.round((isoToUtcMs(endIso) - isoToUtcMs(startIso)) / MS_PER_DAY);
}

export function normalizeCarrier(rawName: unknown): string {
  const original = cleanText(rawName);
  const key = normalizeKey(original);
  if (!key) return 'Outras';
  if (key.includes('BRASPRESS')) return 'Braspress';
  if (key.includes('FAVORITA')) return 'Favorita';
  if (key.includes('RODONAVES') || key.includes('RTE')) return 'Rodonaves';
  if (key.includes('VITLOG')) return 'VitLog';
  if (key.includes('G5')) return 'G5 Log';
  if (key.includes('ACCERT')) return 'Accert';
  if (key.includes('CARVALIMA')) return 'CarvaLima';
  if (key.includes('TRANSPRESS')) return 'Transpress';
  if (key.includes('FEDEX')) return 'Fedex';
  if (key.includes('RTX')) return 'RTX Logistics';
  if (key.includes('AZUL')) return 'Azul Cargo';
  if (key.includes('CORREIOS')) return 'Correios';
  if (key.includes('BERTOLINI')) return 'Bertolini';
  return original;
}

const CENTRO_OESTE = new Set(['GO', 'DF', 'MT', 'MS']);
const SUDESTE = new Set(['SP', 'RJ', 'MG', 'ES']);
const SUL = new Set(['PR', 'SC', 'RS']);
const NORDESTE = new Set(['BA', 'SE', 'AL', 'CE', 'PB', 'RN', 'PE', 'PI', 'MA']);
const NORTE = new Set(['AM', 'PA', 'RR', 'AP', 'TO', 'AC', 'RO']);

export function regionByUf(ufRaw: unknown): RegionName {
  const uf = normalizeKey(ufRaw);
  if (CENTRO_OESTE.has(uf)) return 'Centro-Oeste';
  if (SUDESTE.has(uf)) return 'Sudeste';
  if (SUL.has(uf)) return 'Sul';
  if (NORDESTE.has(uf)) return 'Nordeste';
  if (NORTE.has(uf)) return 'Norte';
  return '';
}

export function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function titleCasePt(value: string): string {
  const clean = cleanText(value);
  if (!clean) return '';
  return clean
    .toLowerCase()
    .split(' ')
    .map((w, i) => {
      if (i > 0 && ['de', 'da', 'do', 'das', 'dos', 'e'].includes(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}
