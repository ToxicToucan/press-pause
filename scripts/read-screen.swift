import Foundation
import Vision

// Prints the words in a picture with their middle, from 0 to 1 across and down.
// scripts/tour.py uses it for pages of iOS that VoiceOver's list leaves out, such as the Files picker.
let request = VNRecognizeTextRequest()
request.usesLanguageCorrection = false
try VNImageRequestHandler(url: URL(fileURLWithPath: CommandLine.arguments[1])).perform([request])
let found = (request.results ?? []).compactMap { line -> [String: Any]? in
    guard let text = line.topCandidates(1).first?.string else { return nil }
    return ["text": text, "x": line.boundingBox.midX, "y": 1 - line.boundingBox.midY]
}
print(String(data: try JSONSerialization.data(withJSONObject: found), encoding: .utf8)!)
