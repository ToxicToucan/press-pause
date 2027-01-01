/** Reads and writes Excel files. It knows nothing about games. */

import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import { ValidationError } from '@/domain/basics/errors';

/**
 * Just enough of Excel's file format to write tidy tables and read anyone's. An .xlsx file is a
 * zip of XML files. Nothing in here knows about games.
 */
export type ColumnKind = 'text' | 'long' | 'number' | 'percent' | 'date';
export type SheetColumn = {
  title: string;
  kind: ColumnKind;
  /** In characters, roughly. */
  width: number;
  /** Offered as a list in every cell. */
  choices?: readonly string[];
  /** Not for changing, so it's gray. */
  quiet?: boolean;
};
/** A percent is 0 to 100 and a date is a day such as 2026-12-24. */
export type SheetValue = string | number | null;
export type Sheet = { name: string; columns: SheetColumn[]; rows: SheetValue[][]; hidden?: boolean };

/** A cell as read. A number keeps its value, so a date or percentage can be told from its column. */
export type ReadCell = { text: string; number: number | null; isPercent: boolean };
export type ReadRow = {
  /** As Excel counts them, from 1. */ number: number;
  cells: (ReadCell | undefined)[];
};
export type ReadSheet = {
  name: string;
  hidden: boolean;
  rows: ReadRow[];
  /** Only its first rows were read. That is fine for a sheet nobody needs, such as thousands of notes. */
  isCut?: boolean;
};

/** The most Excel lets one cell hold. */
export const longestCell = 32_767;
const mostRows = 5_000;
const mostColumns = 200;
const mostFileBytes = 20_000_000;
const mostXmlBytes = 100_000_000;
const dayLength = 86_400_000;
const firstDay = Date.UTC(1899, 11, 30);

const toSerial = (day: string) => (Date.parse(`${day}T00:00:00Z`) - firstDay) / dayLength;

/** The day behind Excel's number for it. */
export const dayOfSerial = (serial: number): string | null => {
  const date = new Date(firstDay + Math.floor(serial) * dayLength);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

// Writing

const escapeXml = (text: string) =>
  text
    // Excel reads _x0041_ as a letter, so a text that has it is written another way.
    .replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_')
    // XML can't hold these at all.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r/g, '&#13;');

function columnName(index: number): string {
  const rest = Math.floor(index / 26);
  return (rest > 0 ? columnName(rest - 1) : '') + String.fromCharCode(65 + (index % 26));
}

const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${body}`;
const main = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const links = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const packageLinks = 'http://schemas.openxmlformats.org/package/2006/relationships';
const types = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Places in `cellXfs` below. */
const styleOf: Record<ColumnKind, number> = { text: 0, long: 2, number: 3, percent: 4, date: 5 };
const headerStyle = 1;
const quietStyle = 6;

const styles = xml(`<styleSheet ${main}>
<numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="yyyy\\-mm\\-dd"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF808080"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF2F3B52"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`);

/** One sheet as the XML that Excel reads. */
function sheetXml({ columns, rows }: Sheet, isFirst: boolean, textId: (text: string) => number): string {
  const cell = (value: SheetValue, row: number, column: number, style: number, kind: ColumnKind) => {
    const at = `r="${columnName(column)}${row}" s="${style}"`;
    if (value === null || value === '') {
      // Keeps the format, so 50% typed here later still means 50%.
      return kind === 'percent' || kind === 'date' ? `<c ${at}/>` : '';
    }
    // A month or a year alone is no day, so it goes in as words.
    if (kind === 'date' && String(value).length === 10)
      return `<c ${at}><v>${toSerial(String(value))}</v></c>`;
    if (typeof value === 'number') {
      return `<c ${at}><v>${kind === 'percent' ? Number((value / 100).toFixed(6)) : value}</v></c>`;
    }
    return `<c ${at} t="s"><v>${textId(value)}</v></c>`;
  };
  const last = `${columnName(columns.length - 1)}${rows.length + 1}`;
  const lists = columns.flatMap(({ choices }, index) => {
    const name = columnName(index);
    return choices
      ? [
          `<dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="${name}2:${name}${mostRows + 1}"><formula1>${escapeXml(`"${choices.join(',')}"`)}</formula1></dataValidation>`,
        ]
      : [];
  });
  return xml(
    [
      `<worksheet ${main}><dimension ref="A1:${last}"/>`,
      `<sheetViews><sheetView workbookViewId="0"${isFirst ? ' tabSelected="1"' : ''}><pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>`,
      '<sheetFormatPr defaultRowHeight="15"/><cols>',
      ...columns.map(
        ({ width, kind, quiet }, index) =>
          `<col min="${index + 1}" max="${index + 1}" width="${width}" style="${quiet ? quietStyle : styleOf[kind]}" customWidth="1"/>`,
      ),
      '</cols><sheetData><row r="1">',
      ...columns.map(({ title }, index) => cell(title, 1, index, headerStyle, 'text')),
      '</row>',
      ...rows.map(
        (values, row) =>
          `<row r="${row + 2}">${columns
            .map(({ kind, quiet }, index) =>
              cell(values[index] ?? null, row + 2, index, quiet ? quietStyle : styleOf[kind], kind),
            )
            .join('')}</row>`,
      ),
      `</sheetData><autoFilter ref="A1:${last}"/>`,
      lists.length > 0 ? `<dataValidations count="${lists.length}">${lists.join('')}</dataValidations>` : '',
      '</worksheet>',
    ].join(''),
  );
}

/** Text is always written as text, so one that starts with = never runs as a formula. */
export function writeWorkbook(sheets: Sheet[]): Uint8Array {
  const texts = new Map<string, number>();
  const textId = (value: string) => {
    const text = value.length > longestCell ? `${value.slice(0, longestCell - 1)}…` : value;
    const id = texts.get(text) ?? texts.size;
    texts.set(text, id);
    return id;
  };
  const files: Record<string, string> = {};
  sheets.forEach((sheet, index) => {
    files[`xl/worksheets/sheet${index + 1}.xml`] = sheetXml(sheet, index === 0, textId);
  });
  const numbered = sheets.map(({ name, hidden }, index) => ({
    name: escapeXml(name),
    hidden,
    id: index + 1,
  }));
  files['[Content_Types].xml'] = xml(
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${types}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${types}.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${types}.sharedStrings+xml"/>${numbered.map(({ id }) => `<Override PartName="/xl/worksheets/sheet${id}.xml" ContentType="${types}.worksheet+xml"/>`).join('')}</Types>`,
  );
  files['_rels/.rels'] = xml(
    `<Relationships xmlns="${packageLinks}"><Relationship Id="rId1" Type="${links}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
  );
  files['xl/workbook.xml'] = xml(
    `<workbook ${main} xmlns:r="${links}"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${numbered.map(({ name, hidden, id }) => `<sheet name="${name}" sheetId="${id}"${hidden ? ' state="hidden"' : ''} r:id="rId${id}"/>`).join('')}</sheets></workbook>`,
  );
  files['xl/_rels/workbook.xml.rels'] = xml(
    `<Relationships xmlns="${packageLinks}">${numbered.map(({ id }) => `<Relationship Id="rId${id}" Type="${links}/worksheet" Target="worksheets/sheet${id}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${links}/styles" Target="styles.xml"/><Relationship Id="rId${sheets.length + 2}" Type="${links}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
  );
  files['xl/styles.xml'] = styles;
  files['xl/sharedStrings.xml'] = xml(
    `<sst ${main} uniqueCount="${texts.size}">${[...texts.keys()].map((text) => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`).join('')}</sst>`,
  );
  return zipSync(Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])));
}

// Reading

const notExcel = () =>
  new ValidationError("This isn't an Excel file the app can read. Save it as .xlsx or .csv and try again.");
export const tooBig = () =>
  new ValidationError(`That spreadsheet is too big. Keep it under ${mostRows.toLocaleString('en')} rows.`);

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/**
 * Turns codes such as `&amp;` and `&#233;` back into the letters they stand for. A code this doesn't know
 * stays as it is.
 */
const unescapeXml = (text: string) =>
  text.replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|(\w+));/g, (all, decimal, hex, name) => {
    if (name) return entities[name] ?? all;
    const code = decimal ? parseInt(decimal, 10) : parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });

type Tag = { name: string; attributes: Record<string, string>; opens: boolean; closes: boolean };

/** Goes through an XML file from start to end. Prefixes such as x: are left out. */
function walk(source: string, onTag: (tag: Tag) => void, onText: (text: string) => void = () => undefined) {
  const parts =
    /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<(\/?)([^\s<>/]+)((?:[^<>"'/]|"[^"<]*"|'[^'<]*')*)(\/?)>|([^<]+)/g;
  for (const [, cdata, slash, name, attributes, empty, text] of source.matchAll(parts)) {
    if (cdata !== undefined) onText(cdata);
    else if (text !== undefined) onText(unescapeXml(text));
    else if (name !== undefined) {
      const found: Record<string, string> = {};
      for (const [, key, double, single] of attributes.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        found[key.slice(key.indexOf(':') + 1)] = unescapeXml(double ?? single);
      }
      onTag({
        name: name.slice(name.indexOf(':') + 1),
        attributes: found,
        opens: slash === '',
        closes: slash !== '' || empty !== '',
      });
    }
  }
}

const unescapeExcel = (text: string) =>
  text.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));

/**
 * Excel keeps all words of a file in one list, and a cell only says which one it has. This reads
 * the list.
 */
function readTexts(source: string): string[] {
  const texts: string[] = [];
  let [text, inText, inReading] = ['', false, false];
  walk(
    source,
    ({ name, opens, closes }) => {
      if (name === 'si' && opens) text = '';
      if (name === 'si' && closes) texts.push(unescapeExcel(text));
      // How to say Japanese text, which isn't part of it.
      if (name === 'rPh') inReading = opens && !closes;
      if (name === 't') inText = opens && !closes;
    },
    (part) => {
      if (inText && !inReading) text += part;
    },
  );
  return texts;
}

/** For each style, whether it shows a percentage. */
function readPercentStyles(source: string): boolean[] {
  const percents = new Set(['9', '10']);
  const found: boolean[] = [];
  let inCells = false;
  walk(source, ({ name, attributes, opens, closes }) => {
    if (name === 'numFmt' && attributes.formatCode?.includes('%')) percents.add(attributes.numFmtId);
    if (name === 'cellXfs') inCells = opens && !closes;
    if (name === 'xf' && opens && inCells) found.push(percents.has(attributes.numFmtId));
  });
  return found;
}

function columnIndex(reference: string): number {
  const letters = /^[A-Z]+/.exec(reference)?.[0] ?? '';
  return Array.from(letters).reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

const plain = (text: string): ReadCell => ({ text, number: null, isPercent: false });

/** Reads the cells of one sheet, row by row. */
function readSheet(
  source: string,
  texts: string[],
  percents: boolean[],
  dayShift: number,
): Pick<ReadSheet, 'rows' | 'isCut'> {
  const rows: ReadRow[] = [];
  let isCut = false;
  let row: ReadRow = { number: 0, cells: [] };
  let cell = { column: -1, type: 'n', style: 0 };
  let [value, inValue, inReading] = ['', false, false];

  /** A cell is complete. Its type says what the value in it means. */
  const finish = () => {
    if (value === '' || cell.column < 0 || cell.column >= mostColumns) return;
    const { type } = cell;
    if (type === 's') row.cells[cell.column] = plain(texts[Number(value)] ?? '');
    else if (type === 'inlineStr' || type === 'str') row.cells[cell.column] = plain(unescapeExcel(value));
    else if (type === 'b') row.cells[cell.column] = plain(value === '1' ? 'yes' : 'no');
    else if (type === 'd') row.cells[cell.column] = plain(value.slice(0, 10));
    else if (type !== 'e' && Number.isFinite(Number(value))) {
      const number = Number(value);
      const isPercent = percents[cell.style] ?? false;
      row.cells[cell.column] = {
        text: isPercent ? `${Number((number * 100).toFixed(4))}%` : String(number),
        number,
        isPercent,
      };
    }
  };

  walk(
    source,
    ({ name, attributes, opens, closes }) => {
      if (name === 'row') {
        if (opens) {
          row = { number: Number(attributes.r) || row.number + 1, cells: [] };
          cell = { ...cell, column: -1 };
        }
        if (closes && row.cells.some((one) => one?.text.trim())) {
          if (rows.length > mostRows) isCut = true;
          else rows.push(row);
        }
      } else if (name === 'c') {
        if (opens) {
          value = '';
          cell = {
            // Some programs leave out where a cell is when it comes right after the last one.
            column: attributes.r ? columnIndex(attributes.r) : cell.column + 1,
            type: attributes.t ?? 'n',
            style: Number(attributes.s) || 0,
          };
        }
        if (closes) finish();
      } else if (name === 'rPh') inReading = opens && !closes;
      else if (name === 'v' || name === 't') inValue = opens && !closes;
    },
    (part) => {
      if (inValue && !inReading) value += part;
    },
  );
  if (dayShift > 0) for (const { cells } of rows) for (const one of cells) shiftDay(one, dayShift);
  return { rows, isCut };
}

/** Old Excel for Mac counted days from 1904. Only whole numbers that large can be recent days. */
function shiftDay(cell: ReadCell | undefined, by: number) {
  if (cell?.number && cell.number > 16_000 && cell.number < 60_000) cell.number += by;
}

/** Unpacks an Excel file and reads the sheets in it. */
function readZip(bytes: Uint8Array): ReadSheet[] {
  let files: Record<string, Uint8Array>;
  let total = 0;
  try {
    files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!/\.(xml|rels)$/i.test(name)) return false;
        total += originalSize;
        // A small file can unpack to something enormous.
        if (total > mostXmlBytes) throw tooBig();
        return true;
      },
    });
  } catch (error) {
    throw error instanceof ValidationError ? error : notExcel();
  }
  // An Excel file is a ZIP of small XML files. `workbook.xml` lists the sheets, and a file beside it says
  // where each one is kept.
  const read = (path: string) => (files[path] ? strFromU8(files[path]) : '');
  const book = read('xl/workbook.xml');
  if (!book) throw notExcel();

  const targets = new Map<string, string>();
  const found: { type: string; path: string }[] = [];
  walk(read('xl/_rels/workbook.xml.rels'), ({ name, attributes: { Id, Type = '', Target = '' } }) => {
    if (name !== 'Relationship' || !Id) return;
    const path = Target.startsWith('/') ? Target.slice(1) : `xl/${Target.replace(/^\.\//, '')}`;
    targets.set(Id, path);
    found.push({ type: Type.slice(Type.lastIndexOf('/') + 1), path });
  });
  const pathOf = (type: string) => found.find((one) => one.type === type)?.path ?? '';
  // Cells don't hold their text. They hold its number in one shared list, which has to be read first.
  const texts = readTexts(read(pathOf('sharedStrings')));
  const percents = readPercentStyles(read(pathOf('styles')));

  const sheets: { name: string; hidden: boolean; path: string }[] = [];
  // Excel counts days from 1900, and files from old Macs from 1904. That is 1,462 days apart.
  let dayShift = 0;
  walk(book, ({ name, attributes, opens }) => {
    if (name === 'workbookPr' && /^(1|true)$/.test(attributes.date1904 ?? '')) dayShift = 1_462;
    if (name === 'sheet' && opens) {
      const { name: title = '', state = 'visible', id = '' } = attributes;
      sheets.push({ name: title, hidden: state !== 'visible', path: targets.get(id) ?? '' });
    }
  });
  return sheets.map(({ path, ...sheet }) => ({
    ...sheet,
    ...readSheet(read(path), texts, percents, dayShift),
  }));
}

/** What Excel on Windows writes for 0x80 to 0x9F in a CSV file that isn't UTF-8. */
const windowsLetters = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';

/** Excel on Windows can also save CSV files in an older alphabet, which breaks these rules at the first accent. */
function isUtf8(bytes: Uint8Array): boolean {
  let more = 0;
  for (const byte of bytes) {
    if (more > 0) {
      if (byte >> 6 !== 0b10) return false;
      more--;
    } else if (byte >= 0xf0 && byte < 0xf5) more = 3;
    else if (byte >= 0xe0 && byte < 0xf0) more = 2;
    else if (byte >= 0xc2 && byte < 0xe0) more = 1;
    else if (byte > 0x7f) return false;
  }
  return more === 0;
}

/** Text from bytes. Older programs on Windows don't write UTF-8. */
function decodeText(bytes: Uint8Array): string {
  if ((bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff)) {
    const [low, high] = bytes[0] === 0xff ? [0, 1] : [1, 0];
    let text = '';
    for (let at = 2; at + 1 < bytes.length; at += 2) {
      text += String.fromCharCode(bytes[at + low] | (bytes[at + high] << 8));
    }
    return text;
  }
  if (isUtf8(bytes)) return strFromU8(bytes).replace(/^\uFEFF/, '');
  return strFromU8(bytes, true).replace(
    /[\u0080-\u009F]/g,
    (letter) => windowsLetters[letter.charCodeAt(0) - 0x80],
  );
}

/** Reads a CSV file. What stands between the values is found from the first line. */
function readCsv(bytes: Uint8Array): ReadSheet[] {
  const text = decodeText(bytes);
  // A picture or some other file has zeros in it. Text never does.
  if (text.includes('\0')) throw notExcel();
  const firstLine = text.slice(0, text.search(/[\r\n]|$/)).replace(/"[^"]*"/g, '');
  const between = [',', ';', '\t'].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  const rows: ReadRow[] = [];
  let [cells, value, quoted, number]: [string[], string, boolean, number] = [[], '', false, 1];
  const endRow = () => {
    cells.push(value);
    if (cells.some((one) => one.trim())) {
      if (rows.length > mostRows) throw tooBig();
      rows.push({ number, cells: cells.slice(0, mostColumns).map(plain) });
    }
    [cells, value] = [[], ''];
    number++;
  };
  for (let at = 0; at < text.length; at++) {
    const letter = text[at];
    if (quoted) {
      if (letter !== '"') value += letter;
      else if (text[at + 1] === '"') value += text[++at];
      else quoted = false;
    } else if (letter === '"' && value === '') quoted = true;
    else if (letter === between) {
      cells.push(value);
      value = '';
    } else if (letter === '\n' || letter === '\r') {
      if (letter === '\r' && text[at + 1] === '\n') at++;
      endRow();
    } else value += letter;
  }
  endRow();
  return [{ name: '', hidden: false, rows }];
}

/** Reads .xlsx and .csv files, from Excel or anything else that makes them. */
export function readWorkbook(bytes: Uint8Array): ReadSheet[] {
  if (bytes.length > mostFileBytes) throw tooBig();
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readZip(bytes);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    throw new ValidationError(
      'This file is in the old Excel format or has a password. In Excel, save it as .xlsx without a password.',
    );
  }
  return readCsv(bytes);
}
