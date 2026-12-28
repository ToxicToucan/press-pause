import Compression
import Foundation

/// Reads a ZIP file a piece at a time, so a large one never has to fit in memory. It knows only what
/// the voice's file uses, and the app has checked that file's fingerprint before it gets here.
struct ZipFile {
  struct Entry {
    let name: String
    fileprivate let isPacked: Bool
    fileprivate let size: Int
    fileprivate let content: Data
  }

  let entries: [Entry]

  init(_ file: URL) throws {
    let data = try Data(contentsOf: file, options: .alwaysMapped)
    // The list of files is at the end, and the very end says where the list begins.
    let endSize = 22
    guard let end = data.range(of: Data([0x50, 0x4b, 0x05, 0x06]), options: .backwards)?.lowerBound, end + endSize <= data.count else {
      throw PhononProblem("The download can't be unpacked.")
    }
    var at = data.number(at: end + 16, bytes: 4)
    var found: [Entry] = []
    for _ in 0..<data.number(at: end + 10, bytes: 2) {
      guard at + 46 <= data.count, data.number(at: at, bytes: 4) == 0x0201_4b50 else {
        throw PhononProblem("The download can't be unpacked.")
      }
      let nameSize = data.number(at: at + 28, bytes: 2)
      let packedSize = data.number(at: at + 20, bytes: 4)
      // The header in front of the content can be longer than the one in the list.
      let header = data.number(at: at + 42, bytes: 4)
      let start = header + 30 + data.number(at: header + 26, bytes: 2) + data.number(at: header + 28, bytes: 2)
      let method = data.number(at: at + 10, bytes: 2)
      guard start + packedSize <= data.count, method == 0 || method == 8 else {
        throw PhononProblem("The download can't be unpacked.")
      }
      found.append(
        Entry(
          name: String(decoding: data[(at + 46)..<(at + 46 + nameSize)], as: UTF8.self),
          isPacked: method == 8,
          size: data.number(at: at + 24, bytes: 4),
          content: data[start..<(start + packedSize)]))
      at += 46 + nameSize + data.number(at: at + 30, bytes: 2) + data.number(at: at + 32, bytes: 2)
    }
    entries = found
  }
}

extension ZipFile.Entry {
  func write(to file: URL) throws {
    guard FileManager.default.createFile(atPath: file.path, contents: nil) else {
      throw PhononProblem("There is no room to unpack the voice.")
    }
    let output = try FileHandle(forWritingTo: file)
    defer { try? output.close() }
    var written = 0
    let keep = { (piece: Data) in
      written += piece.count
      try output.write(contentsOf: piece)
    }
    let filter: OutputFilter? =
      try isPacked ? OutputFilter(.decompress, using: .zlib) { if let piece = $0 { try keep(piece) } } : nil
    var at = content.startIndex
    while at < content.endIndex {
      let next = min(at + (1 << 20), content.endIndex)
      try autoreleasepool {
        if let filter { try filter.write(content[at..<next]) } else { try keep(content[at..<next]) }
      }
      at = next
    }
    try filter?.finalize()
    guard written == size else { throw PhononProblem("The download can't be unpacked.") }
  }
}

extension Data {
  /// A whole number with its smallest byte first, as ZIP files have them.
  fileprivate func number(at start: Int, bytes: Int) -> Int {
    guard start >= 0, start + bytes <= count else { return 0 }
    return (0..<bytes).reduce(0) { $0 | Int(self[start + $1]) << (8 * $1) }
  }
}
