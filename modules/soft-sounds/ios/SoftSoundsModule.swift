import AudioToolbox
import ExpoModulesCore
import os

/// Plays the rustles and taps of the app the way iOS plays its own keyboard clicks.
///
/// Such sounds are quiet in silent mode, start at once, and leave the app's audio session alone. A player
/// from AVFoundation would share that session with Listen and the microphone, and could stop music.
public final class SoftSoundsModule: Module {
  private let queue = DispatchQueue(label: "SoftSounds", qos: .userInteractive)
  /// Only used on the queue. Nil for a file iOS can't play.
  private var sounds: [SystemSoundID?] = []

  public func definition() -> ModuleDefinition {
    Name("SoftSounds")

    AsyncFunction("load") { (files: [URL]) -> Int in
      self.letGo()
      self.sounds = files.map { file in
        var sound: SystemSoundID = 0
        return AudioServicesCreateSystemSoundID(file as CFURL, &sound) == kAudioServicesNoError ? sound : nil
      }
      let taken = self.sounds.compactMap { $0 }.count
      // The simulator check reads this.
      Logger(subsystem: "SoftSounds", category: "load").notice("\(taken) of \(files.count) ready")
      return taken
    }.runOnQueue(queue)

    Function("play") { (index: Int) in
      self.queue.async {
        guard self.sounds.indices.contains(index), let sound = self.sounds[index] else { return }
        AudioServicesPlaySystemSoundWithCompletion(sound, nil)
      }
    }

    OnDestroy {
      self.queue.async { self.letGo() }
    }
  }

  private func letGo() {
    sounds.compactMap { $0 }.forEach { AudioServicesDisposeSystemSoundID($0) }
    sounds = []
  }
}
