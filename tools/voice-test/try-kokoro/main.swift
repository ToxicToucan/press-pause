import AVFoundation
import Foundation
struct Piece: Decodable { let numbers: [Int32]; let style: [Float] }
if #available(macOS 15, *) {
  let folder = URL(fileURLWithPath: "work/kokoro")
  let lines = try JSONDecoder().decode([String: [Piece]].self, from: Data(contentsOf: URL(fileURLWithPath: "work/lines.json")))
  print("whole before:", CompiledModels.areWhole(in: folder))
  try await Kokoro.prepare(folder)
  print("whole after:", CompiledModels.areWhole(in: folder))
  let kokoro = try await Kokoro(folder)
  for (id, pieces) in lines.sorted(by: { $0.key < $1.key }) {
    let begun = Date()
    let sound = try await kokoro.say(Line(pieces: pieces.map { .init(numbers: $0.numbers, style: $0.style) }), until: Ending())
    let took = Date().timeIntervalSince(begun), seconds = Double(sound.count) / 24_000
    print(id, String(format: "%.1f s of sound, %.2f s of work for each, loudest %.2f", seconds, took / seconds, sound.map(abs).max() ?? 0))
    let format = AVAudioFormat(standardFormatWithSampleRate: 24_000, channels: 1)!
    let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(sound.count))!
    buffer.frameLength = buffer.frameCapacity
    for (i, one) in sound.enumerated() { buffer.floatChannelData![0][i] = one }
    try AVAudioFile(forWriting: URL(fileURLWithPath: "work/\(id).wav"), settings: [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: 24_000, AVNumberOfChannelsKey: 1, AVLinearPCMBitDepthKey: 16]).write(from: buffer)
  }
}
