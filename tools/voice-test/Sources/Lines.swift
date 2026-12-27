import Foundation

/// One line of the story, with what Kokoro gets for it. Written by make-lines.mjs.
struct Line: Decodable, Sendable {
  let text: String
  let numbers: [[Int64]]
  /// The same in shorter pieces, for the Core ML version.
  let pieces: [[Int64]]

  static let all: [Line] = {
    let data = try! Data(contentsOf: Bundle.main.url(forResource: "lines", withExtension: "json")!)
    return try! JSONDecoder().decode([Line].self, from: data)
  }()
}

/// Kokoro's Heart, with a row for each length of text.
enum Heart {
  private static let rows: [Float] = {
    let data = try! Data(contentsOf: Bundle.main.url(forResource: "heart", withExtension: "f32")!)
    return data.withUnsafeBytes { Array($0.bindMemory(to: Float.self)) }
  }()

  static func style(for count: Int) -> [Float] {
    let row = min(count, rows.count / 256 - 1) * 256
    return Array(rows[row..<(row + 256)])
  }
}

struct Problem: LocalizedError {
  let errorDescription: String?
  init(_ words: String) { errorDescription = words }
}
