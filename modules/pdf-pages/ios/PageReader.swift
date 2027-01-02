import ExpoModulesCore
import PDFKit
import UIKit
import Vision

/// Turns places on a page into shares of it, from the top left, and back. A PDF counts from the bottom left,
/// and can say that it is shown turned.
struct PageSpace {
  let size: CGSize
  private let turn: CGAffineTransform

  init(_ page: PDFPage) {
    let box = page.bounds(for: .cropBox)
    size = page.rotation % 180 != 0 ? CGSize(width: box.height, height: box.width) : box.size
    turn = page.transform(for: .cropBox)
  }

  func fromPage(_ rect: CGRect) -> CGRect {
    let turned = rect.applying(turn)
    return CGRect(
      x: turned.minX / size.width, y: 1 - turned.maxY / size.height,
      width: turned.width / size.width, height: turned.height / size.height)
  }

  func toPage(_ share: CGRect) -> CGRect {
    CGRect(
      x: share.minX * size.width, y: (1 - share.maxY) * size.height,
      width: share.width * size.width, height: share.height * size.height
    ).applying(turn.inverted())
  }
}

/// Gives the words of a page with their places, and pictures of parts of it. All of it happens on the iPhone.
/// It is used from one queue only.
final class PageReader {
  /// The PDF that was asked for last stays open, because its pages are asked for one after another.
  private var opened: (address: URL, document: PDFDocument)?

  func words(_ file: URL, _ number: Int) throws -> [String: Any] {
    let page = try page(file, number)
    let space = PageSpace(page)
    return try autoreleasepool {
      var rows = words(on: page, space)
      // A scan has no words of its own, so they are read off its picture.
      if rows.isEmpty {
        let whole = CGRect(x: 0, y: 0, width: 1, height: 1)
        rows = try look(at: draw(page, whole, scale: min(3, max(1, 1600 / space.size.width))), space.size)
      }
      return ["width": space.size.width, "height": space.size.height, "rows": rows]
    }
  }

  func piece(_ file: URL, _ number: Int, _ box: CGRect, _ to: URL) throws {
    let page = try page(file, number)
    let size = PageSpace(page).size
    let longest = max(box.width * size.width, box.height * size.height)
    guard longest > 0 else { throw PageProblem("That part is empty.") }
    try autoreleasepool {
      let image = draw(page, box, scale: min(4, 1800 / longest))
      try image.jpegData(compressionQuality: 0.9)?.write(to: to, options: .atomic)
    }
  }

  private func page(_ file: URL, _ number: Int) throws -> PDFPage {
    if opened?.address != file {
      guard let document = PDFDocument(url: file), !document.isLocked else {
        throw PageProblem("That PDF can't be opened.")
      }
      opened = (file, document)
    }
    guard let page = opened?.document.page(at: number - 1), PageSpace(page).size.width > 0 else {
      throw PageProblem("That page isn't there.")
    }
    return page
  }

  /// A part of a page on white.
  private func draw(_ page: PDFPage, _ part: CGRect, scale: CGFloat) -> UIImage {
    let size = PageSpace(page).size
    let format = UIGraphicsImageRendererFormat()
    format.scale = scale
    format.opaque = true
    let area = CGSize(width: max(1, part.width * size.width), height: max(1, part.height * size.height))
    return UIGraphicsImageRenderer(size: area, format: format).image { context in
      UIColor.white.setFill()
      context.fill(CGRect(origin: .zero, size: area))
      context.cgContext.translateBy(x: -part.minX * size.width, y: size.height - part.minY * size.height)
      context.cgContext.scaleBy(x: 1, y: -1)
      page.draw(with: .cropBox, to: context.cgContext)
    }
  }

  /// The words of a PDF, row by row. Each word is asked for its place as a selection. `characterBounds` counts
  /// letters another way than the text of the page does, so it would be a few more letters off with every row.
  private func words(on page: PDFPage, _ space: PageSpace) -> [[[String: Any]]] {
    guard let text = page.string as NSString?, text.length > 0 else { return [] }
    var rows: [[[String: Any]]] = []
    var last = CGRect.null
    var from = 0
    while from < text.length {
      let rest = NSRange(location: from, length: text.length - from)
      let first = text.rangeOfCharacter(from: CharacterSet.whitespacesAndNewlines.inverted, options: [], range: rest)
      guard first.location != NSNotFound else { break }
      let after = NSRange(location: first.location, length: text.length - first.location)
      let gap = text.rangeOfCharacter(from: .whitespacesAndNewlines, options: [], range: after)
      let end = gap.location == NSNotFound ? text.length : gap.location
      from = end
      let range = NSRange(location: first.location, length: end - first.location)
      guard let bounds = page.selection(for: range)?.bounds(for: page), !bounds.isEmpty else { continue }
      let share = space.fromPage(bounds).intersection(CGRect(x: 0, y: 0, width: 1, height: 1))
      guard !share.isNull, !share.isEmpty else { continue }
      let place = CGRect(
        x: share.minX * space.size.width, y: share.minY * space.size.height,
        width: share.width * space.size.width, height: share.height * space.size.height)
      // The same row goes on while the next word stands beside the last one.
      let beside = min(last.maxY, place.maxY) - max(last.minY, place.minY)
      let isSameRow = !last.isNull && beside > min(last.height, place.height) / 2 && place.minX >= last.maxX - 2
      let word = Self.word(text.substring(with: range), place)
      if isSameRow { rows[rows.count - 1].append(word) } else { rows.append([word]) }
      last = place
    }
    return rows
  }

  private static func word(_ text: String, _ box: CGRect) -> [String: Any] {
    ["text": text, "x": box.minX, "y": box.minY, "w": box.width, "h": box.height]
  }

  /// The words on a picture, found by Apple's Vision on the iPhone itself.
  private func look(at image: UIImage, _ size: CGSize) throws -> [[[String: Any]]] {
    guard let picture = image.cgImage else { return [] }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.automaticallyDetectsLanguage = true
    try VNImageRequestHandler(cgImage: picture).perform([request])
    return (request.results ?? []).compactMap { row -> [[String: Any]]? in
      guard let best = row.topCandidates(1).first else { return nil }
      let found = best.string.split(whereSeparator: \.isWhitespace).map { part -> [String: Any] in
        // Vision counts from the bottom, and from 0 to 1.
        let box = (try? best.boundingBox(for: part.startIndex..<part.endIndex))??.boundingBox ?? row.boundingBox
        let place = CGRect(
          x: box.minX * size.width, y: (1 - box.maxY) * size.height,
          width: box.width * size.width, height: box.height * size.height)
        return Self.word(String(part), place)
      }
      return found.isEmpty ? nil : found
    }
  }
}

private struct PageProblem: LocalizedError {
  let errorDescription: String?
  init(_ words: String) { errorDescription = words }
}
