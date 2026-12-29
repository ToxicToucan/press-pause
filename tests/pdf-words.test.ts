import { findOnPage, type PdfPiece } from '@/domain/files/pdf-words';

const piece = (text: string, y: number): PdfPiece => ({
  text,
  x: 0.1,
  y,
  width: text.length / 100,
  height: 0.02,
});

it('finds words over the end of a line, whatever the spaces and capitals are', () => {
  const page = [piece('Take the Brass', 0.2), piece('key to the mill. The brass  key', 0.3)];
  const found = findOnPage(page, 'brass key');
  expect(found).toHaveLength(2);
  const [[first, second], rest] = found;
  expect([first.y, second.y]).toEqual([0.2, 0.3]);
  expect(first.x).toBeCloseTo(0.1 + 9 / 100);
  expect(first.width).toBeCloseTo(5 / 100);
  expect(second).toMatchObject({ x: 0.1 });
  expect(second.width).toBeCloseTo(3 / 100);
  expect(rest).toHaveLength(1);
});

it('keeps its places beside letters that change their length', () => {
  const [[spot]] = findOnPage([piece('İİ lamp', 0.5)], 'LAMP');
  expect(spot.x).toBeCloseTo(0.1 + 3 / 100);
  expect(findOnPage([piece('lamp', 0.5)], '  ')).toEqual([]);
  expect(findOnPage([], 'lamp')).toEqual([]);
});
