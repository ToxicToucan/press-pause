// Cuts a film from the simulator into sheets of small frames, because a screenshot is too slow for something that moves.
// swift scripts/film-frames.swift <film> <folder/name>
import AppKit
import AVFoundation

let film = AVURLAsset(url: URL(fileURLWithPath: CommandLine.arguments[1]))
let frames = AVAssetImageGenerator(asset: film)
frames.requestedTimeToleranceBefore = .zero
frames.requestedTimeToleranceAfter = .zero
let long = try await film.load(.duration).seconds
let (across, down, step) = (6, 3, 0.05)

var pictures: [CGImage] = []
var last: Data?
for at in stride(from: 0, to: long, by: step) {
  guard let (picture, _) = try? await frames.image(at: CMTime(seconds: at, preferredTimescale: 600)) else { continue }
  // What stands still is one frame.
  let data = picture.dataProvider?.data as Data?
  if data != last { pictures.append(picture) }
  last = data
}
print("\(pictures.count) different frames in \(long) seconds")
for (sheet, start) in stride(from: 0, to: min(pictures.count, 6 * across * down), by: across * down).enumerated() {
  let some = pictures[start..<min(start + across * down, pictures.count)]
  let wide = 300
  let high = wide * some.first!.height / some.first!.width
  let page = CGContext(
    data: nil, width: wide * across, height: high * down, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  for (at, picture) in some.enumerated() {
    page.draw(picture, in: CGRect(x: at % across * wide, y: (down - 1 - at / across) * high, width: wide - 4, height: high - 4))
  }
  let png = NSBitmapImageRep(cgImage: page.makeImage()!).representation(using: .png, properties: [:])!
  try png.write(to: URL(fileURLWithPath: "\(CommandLine.arguments[2])-\(sheet).png"))
}
