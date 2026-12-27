import ExpoModulesCore

public final class ReadScreenModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReadScreen")

    /// The words in a picture. `part` is left, top, width and height in it, or nothing for all of it.
    AsyncFunction("read") { (address: String, part: [Double]?, promise: Promise) in
      // Expo runs the calls of all modules one after another, and this one takes seconds.
      DispatchQueue.global(qos: .userInitiated).async {
        do {
          let picture = try ScreenPicture(address: address)
          promise.resolve(try picture.read(part: part))
        } catch {
          promise.reject("ERR_READ_SCREEN", error.localizedDescription)
        }
      }
    }
  }
}
