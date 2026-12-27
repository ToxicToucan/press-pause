// Reads pictures the way the app does, and prints what was found as JSON, a line for each picture.
// Needs macOS 15. GitHub's macOS 27 runner can't read text at all.
//   swiftc modules/read-screen/ios/ScreenPicture.swift scripts/read-screen.swift -parse-as-library -o /tmp/read-screen
//   /tmp/read-screen menu.png photo.jpg
//   /tmp/read-screen --part 40,40,600,400 menu.png
import Foundation

@main
struct ReadScreen {
  static func main() throws {
    var paths = Array(CommandLine.arguments.dropFirst())
    var part: [Double]?
    if paths.first == "--part", paths.count > 1 {
      part = paths[1].split(separator: ",").compactMap { Double($0) }
      paths.removeFirst(2)
    }
    for path in paths {
      let url = URL(fileURLWithPath: path)
      var found = try ScreenPicture(address: url.absoluteString).read(part: part)
      found["picture"] = url.lastPathComponent
      let data = try JSONSerialization.data(withJSONObject: found, options: [.sortedKeys])
      print("READ \(String(data: data, encoding: .utf8) ?? "")")
    }
  }
}
