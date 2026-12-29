// Prints how much faster Apple's own voices really talk at each rate, compared with rate 0.5,
// the usual one. src/domain/listen/voice.ts uses it, because the rate is not a plain multiple.
//   swift scripts/speech-rates.swift
import AVFoundation

let text = "You stopped in Lantern Hollow. Next, ask the ferryman about the moon symbol on the old gate, then find the last three lanterns across the river."
let synthesizer = AVSpeechSynthesizer()

func seconds(_ voice: AVSpeechSynthesisVoice, _ rate: Float) -> Double {
  let line = AVSpeechUtterance(string: text)
  line.voice = voice
  line.rate = rate
  var total = 0.0
  var isDone = false
  synthesizer.write(line) { buffer in
    guard let sound = buffer as? AVAudioPCMBuffer, sound.frameLength > 0 else {
      isDone = true
      return
    }
    total += Double(sound.frameLength) / sound.format.sampleRate
  }
  let end = Date().addingTimeInterval(20)
  while !isDone && Date() < end { RunLoop.current.run(until: Date().addingTimeInterval(0.02)) }
  return total
}

let english = AVSpeechSynthesisVoice.speechVoices().filter { $0.language == "en-US" }
for voice in english.filter({ !$0.identifier.contains("speech.synthesis") }).prefix(4) {
  let usual = seconds(voice, 0.5)
  let speeds = stride(from: Float(0.35), through: 0.7, by: 0.025).map { rate in
    String(format: "%.3f=%.2f", rate, usual / seconds(voice, rate))
  }
  print(voice.identifier, String(format: "%.1fs", usual), speeds.joined(separator: " "))
}
