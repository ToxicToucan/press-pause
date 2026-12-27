import CoreGraphics
import Foundation
import ImageIO
import Vision

// Only Apple's own frameworks and nothing of Expo, so a Mac can try this file by itself:
// scripts/read-screen.swift.

enum ScreenPictureError: LocalizedError {
  case unreadable

  var errorDescription: String? { "The picture can't be opened." }
}

/// A picture of a game's screen. Apple's Vision reads it on the phone, and it goes nowhere.
struct ScreenPicture {
  /// As large as an iPhone's usual photo. More takes memory and reads no better.
  private static let mostPixels = 4032
  /// Small words get larger before the second look.
  private static let closeUp: CGFloat = 3000

  private let image: CGImage

  init(address: String) throws {
    guard let source = ScreenPicture.source(address),
      let image = CGImageSourceCreateThumbnailAtIndex(
        source, 0,
        [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          // Photos say which way is up, and this turns them that way.
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceThumbnailMaxPixelSize: ScreenPicture.mostPixels,
        ] as CFDictionary)
    else { throw ScreenPictureError.unreadable }
    self.image = image
  }

  /// A file, or the picture itself in base64, which is what the clipboard gives.
  private static func source(_ address: String) -> CGImageSource? {
    if address.hasPrefix("data:") {
      guard let comma = address.firstIndex(of: ","),
        let data = Data(base64Encoded: String(address[address.index(after: comma)...]))
      else { return nil }
      return CGImageSourceCreateWithData(data as CFData, nil)
    }
    guard let url = URL(string: address), url.isFileURL else { return nil }
    return CGImageSourceCreateWithURL(url as CFURL, nil)
  }

  /// `looks` has the lines of each look at it. The first is at all of it, and the second closer, at where the
  /// words are, because that finds small numbers the first one misses. Vision can also pass over a whole list
  /// that way and read it well by itself, so the others are at one piece of the picture after the other.
  func read(part: [Double]?) throws -> [String: Any] {
    let all = CGRect(x: 0, y: 0, width: image.width, height: image.height)
    var looks: [[[String: Any]]] = []
    if let part, part.count == 4 {
      let box = CGRect(x: part[0], y: part[1], width: part[2], height: part[3]).intersection(all).integral
      if box.width >= 8, box.height >= 8 { looks.append(try look(at: box).map(\.said)) }
    } else {
      let first = try look(at: nil)
      looks.append(first.map(\.said))
      if let start = first.first?.box {
        let words: CGRect = first.reduce(start) { $0.union($1.box) }
        let edge = CGFloat(max(image.width, image.height)) * 0.03
        let box = words.insetBy(dx: -edge, dy: -edge).intersection(all).integral
        // The first look is good enough when this one fails.
        if let closer = try? look(at: box) { looks.append(closer.map(\.said)) }
      }
      for piece in ScreenPicture.pieces(of: all) {
        guard let found = try? look(at: piece) else { continue }
        looks.append(found.filter { !ScreenPicture.isCut($0.box, by: piece, in: all) }.map(\.said))
      }
    }
    return ["width": image.width, "height": image.height, "looks": looks]
  }

  /// Six pieces, three along the longer side. Each covers a third of the next, so a name that is cut in one
  /// is whole in another.
  private static func pieces(of all: CGRect) -> [CGRect] {
    let isWide = all.width >= all.height
    let shared: CGFloat = 0.35
    func parts(_ length: CGFloat, _ count: Int) -> (size: CGFloat, step: CGFloat) {
      let size = length / (CGFloat(count) - CGFloat(count - 1) * shared)
      return (size, size * (1 - shared))
    }
    let (columns, rows) = isWide ? (3, 2) : (2, 3)
    let across = parts(all.width, columns)
    let down = parts(all.height, rows)
    var pieces: [CGRect] = []
    for row in 0..<rows {
      for column in 0..<columns {
        let piece = CGRect(
          x: CGFloat(column) * across.step, y: CGFloat(row) * down.step,
          width: across.size, height: down.size)
        pieces.append(piece.intersection(all).integral.intersection(all))
      }
    }
    return pieces
  }

  /// Words that run into the edge of a piece go on beside it.
  private static func isCut(_ line: CGRect, by piece: CGRect, in all: CGRect) -> Bool {
    let near = min(line.width, line.height) * 0.5
    return (piece.minX > all.minX && line.minX - piece.minX < near)
      || (piece.maxX < all.maxX && piece.maxX - line.maxX < near)
      || (piece.minY > all.minY && line.minY - piece.minY < near / 2)
      || (piece.maxY < all.maxY && piece.maxY - line.maxY < near / 2)
  }

  private struct Line {
    let said: [String: Any]
    let box: CGRect
  }

  private func look(at box: CGRect?) throws -> [Line] {
    var part = image
    var scale: CGFloat = 1
    if let box, let cut = image.cropping(to: box) {
      part = cut
      let wanted = ScreenPicture.closeUp / CGFloat(max(cut.width, cut.height))
      if wanted > 1, let larger = ScreenPicture.enlarge(cut, by: min(wanted, 4)) {
        part = larger
        scale = CGFloat(larger.width) / CGFloat(cut.width)
      }
    }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    // Games make up their own words, and a dictionary would change them.
    request.usesLanguageCorrection = false
    request.automaticallyDetectsLanguage = true
    try VNImageRequestHandler(cgImage: part).perform([request])

    let origin: CGPoint = box?.origin ?? .zero
    // Vision counts from the bottom, and from 0 to 1.
    let toPicture = CGAffineTransform(
      a: CGFloat(part.width) / scale, b: 0,
      c: 0, d: -CGFloat(part.height) / scale,
      tx: origin.x, ty: origin.y + CGFloat(part.height) / scale)
    return (request.results ?? []).compactMap { ScreenPicture.line($0, toPicture) }
  }

  private static func line(_ found: VNRecognizedTextObservation, _ toPicture: CGAffineTransform) -> Line? {
    let tries: [VNRecognizedText] = found.topCandidates(3)
    guard let best = tries.first else { return nil }
    let corners: [CGPoint] = [found.topLeft, found.topRight, found.bottomRight, found.bottomLeft]
      .map { $0.applying(toPicture) }
    var numbers: [Double] = []
    for corner in corners { numbers += [Double(corner.x), Double(corner.y)] }
    let said: [String: Any] = [
      "tries": tries.map(\.string),
      "sureness": Double(best.confidence),
      "corners": numbers,
    ]
    let start = CGRect(origin: corners[0], size: .zero)
    let box: CGRect = corners.reduce(start) { $0.union(CGRect(origin: $1, size: .zero)) }
    return Line(said: said, box: box)
  }

  private static func enlarge(_ image: CGImage, by scale: CGFloat) -> CGImage? {
    let width = Int(CGFloat(image.width) * scale)
    let height = Int(CGFloat(image.height) * scale)
    guard
      let context = CGContext(
        data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
    else { return nil }
    context.interpolationQuality = .high
    context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    return context.makeImage()
  }
}
