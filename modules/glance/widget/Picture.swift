import SwiftUI
import UIKit

/// The game's own cover, or the pixel art that stands in for one.
struct GamePicture {
  var cover: UIImage?
  /// Across. src/components/pictures/widget-art.ts makes 122 by 57 shades, with the subject on the right.
  private static let columns = 122

  var art: UIImage?
  /// Square, with the subject in the middle.
  var middle: UIImage?
  /// Square, with the subject to the right of the time.
  var corner: UIImage?

  init(cover: UIImage?, scene: String?, colors: GlanceColors) {
    self.cover = cover
    guard cover == nil, let scene, let image = Self.draw(scene, colors: colors.scene) else { return }
    art = UIImage(cgImage: image)
    let square = { (left: Int) in
      image.cropping(to: CGRect(x: left, y: 0, width: image.height, height: image.height)).map { UIImage(cgImage: $0) }
    }
    middle = square(image.width - image.height)
    corner = square(57)
  }

  var isEmpty: Bool { cover == nil && art == nil }

  /// One pixel for each cell. Making it larger without smoothing keeps the edges sharp.
  private static func draw(_ scene: String, colors: [String]) -> CGImage? {
    let shades = scene.utf8.map { Int($0) - 48 }
    let rows = shades.count / columns
    let palette = colors.map { UInt32($0.dropFirst(), radix: 16) ?? 0 }
    guard rows > 0, palette.count == 4, shades.allSatisfy((0..<4).contains) else { return nil }
    var bytes: [UInt8] = []
    bytes.reserveCapacity(columns * rows * 4)
    for shade in shades.prefix(columns * rows) {
      let color = palette[shade]
      bytes += [UInt8(color >> 16 & 0xff), UInt8(color >> 8 & 0xff), UInt8(color & 0xff), 255]
    }
    guard let provider = CGDataProvider(data: Data(bytes) as CFData), let space = CGColorSpace(name: CGColorSpace.sRGB)
    else { return nil }
    return CGImage(
      width: columns, height: rows, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: columns * 4, space: space,
      bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.noneSkipLast.rawValue), provider: provider, decode: nil,
      shouldInterpolate: false, intent: .defaultIntent)
  }
}

/// Fills its place and cuts off the rest, without pushing what is around it.
struct FilledImage: View {
  let image: UIImage
  var isPixels = false
  var alignment = Alignment.center

  var body: some View {
    Color.clear
      .overlay(alignment: alignment) {
        Image(uiImage: image).resizable().interpolation(isPixels ? .none : .medium).scaledToFill()
      }
      .clipped()
      .accessibilityHidden(true)
  }
}

extension SharedFolder {
  static func readCover() -> UIImage? {
    url.flatMap { UIImage(contentsOfFile: $0.appendingPathComponent(coverFile).path) }
  }

  /// Nil without a shared folder, and when the app has moved on to another game.
  static func readPicture(of gameId: String?, colors: GlanceColors) -> GamePicture? {
    guard let content = readContent(), let gameId, content.gameId == gameId else { return nil }
    return GamePicture(cover: readCover(), scene: content.scene, colors: colors)
  }
}
