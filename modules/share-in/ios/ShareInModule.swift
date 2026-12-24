import ExpoModulesCore

/// Takes in what the share extension left for the app.
public final class ShareInModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ShareIn")

    /// Moves everything that waits into a folder of the app.
    AsyncFunction("collect") { (folder: String) in
      guard let url = URL(string: folder), url.isFileURL else { return }
      try Parcel.collect(into: url)
    }
  }
}
