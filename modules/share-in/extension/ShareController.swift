import UIKit
import UniformTypeIdentifiers

/// What iOS shows after a tap on Press Pause in a share sheet. It keeps what was shared, opens the app and goes
/// away. The app asks which game, so no name from the journal ever shows here, locked or not.
@objc(ShareController)
final class ShareController: UIViewController {
  private let words = UILabel()
  private let button = UIButton(type: .system)
  private let wheel = UIActivityIndicatorView(style: .medium)
  private var hasStarted = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = UIColor.black.withAlphaComponent(0.35)
    let isDark = traitCollection.userInterfaceStyle == .dark
    // The two themes the app starts with, Midnight and Beige.
    let (paper, ink, accent) =
      isDark
      ? (UIColor(hex: 0x1E1E28), UIColor(hex: 0xE6E6EC), UIColor(hex: 0xE8A33D))
      : (UIColor(hex: 0xF4EEDF), UIColor(hex: 0x2B2620), UIColor(hex: 0x2B2620))

    words.text = "Getting it ready…"
    words.numberOfLines = 0
    words.textAlignment = .center
    words.textColor = ink
    words.adjustsFontForContentSizeCategory = true
    words.font = font(16.5)
    wheel.color = ink
    wheel.startAnimating()
    button.setTitle("Close", for: .normal)
    button.setTitleColor(accent, for: .normal)
    button.titleLabel?.font = font(16.5)
    button.titleLabel?.adjustsFontForContentSizeCategory = true
    button.isHidden = true
    button.addAction(UIAction { [weak self] _ in self?.finish() }, for: .touchUpInside)

    let card = UIStackView(arrangedSubviews: [wheel, words, button])
    card.axis = .vertical
    card.spacing = 16
    card.isLayoutMarginsRelativeArrangement = true
    card.directionalLayoutMargins = NSDirectionalEdgeInsets(top: 22, leading: 22, bottom: 18, trailing: 22)
    card.backgroundColor = paper
    card.layer.borderColor = ink.cgColor
    card.layer.borderWidth = 2
    card.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(card)
    let width = card.widthAnchor.constraint(equalToConstant: 300)
    width.priority = .defaultHigh
    NSLayoutConstraint.activate([
      card.centerXAnchor.constraint(equalTo: view.centerXAnchor),
      card.centerYAnchor.constraint(equalTo: view.centerYAnchor),
      width,
      card.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, constant: -40),
      button.heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
    ])
  }

  override func viewDidAppear(_ animated: Bool) {
    super.viewDidAppear(animated)
    guard !hasStarted else { return }
    hasStarted = true
    Task { @MainActor in await self.take() }
  }

  private func font(_ size: CGFloat) -> UIFont {
    let base = UIFont(name: "DepartureMono-Regular", size: size) ?? .monospacedSystemFont(ofSize: size, weight: .regular)
    return UIFontMetrics(forTextStyle: .body).scaledFont(for: base)
  }

  /// Reads what was shared, puts it where the app finds it, and opens the app.
  @MainActor private func take() async {
    let id = UUID().uuidString.lowercased()
    let folder = FileManager.default.temporaryDirectory.appendingPathComponent(id, isDirectory: true)
    defer { try? FileManager.default.removeItem(at: folder) }
    let items = extensionContext?.inputItems.compactMap { $0 as? NSExtensionItem } ?? []
    guard let found = await Finder(folder: folder).look(through: items) else {
      return say("Press Pause can’t use this one.")
    }
    var item: [String: Any] = ["id": id, "at": Date().timeIntervalSince1970 * 1000, "pictures": found.pictures]
    item["names"] = found.names
    item["url"] = found.url
    item["title"] = found.title
    item["text"] = found.text
    let isSent: Bool
    do {
      try JSONSerialization.data(withJSONObject: item).write(to: folder.appendingPathComponent(Parcel.list))
      isSent = Parcel.send(folder)
    } catch {
      isSent = false
    }
    // Words are short enough to go along in the link, which always arrives.
    let goesInLink = !Parcel.hasShelf && found.pictures.isEmpty
    guard isSent || goesInLink else {
      return say("That didn’t arrive. Open the game in Press Pause and add it there.")
    }
    var link = URLComponents()
    link.scheme = Bundle.main.object(forInfoDictionaryKey: "ShareInScheme") as? String
    link.host = "shared"
    if goesInLink {
      let parts = [("id", id), ("url", found.url), ("title", found.title), ("text", found.text.map { String($0.prefix(4000)) })]
      link.queryItems = parts.compactMap { name, value in value.map { URLQueryItem(name: name, value: $0) } }
    }
    if let address = link.url, await open(address) { return finish() }
    // iOS may refuse to open the app from here. It then finds this by itself the next time it opens.
    say(isSent ? "Saved. Open Press Pause to pick the game." : "That didn’t arrive. Copy it and paste it in Press Pause.")
  }

  /// Apple has no official way to do this from a share sheet, so it can fail, and nothing may depend on it.
  @MainActor private func open(_ address: URL) async -> Bool {
    var next: UIResponder? = self
    while let responder = next {
      if let application = responder as? UIApplication {
        return await withCheckedContinuation { done in
          let once = Once { done.resume(returning: $0) }
          application.open(address, options: [:]) { once.answer($0) }
          DispatchQueue.main.asyncAfter(deadline: .now() + 4) { once.answer(false) }
        }
      }
      next = responder.next
    }
    return false
  }

  private func say(_ text: String) {
    words.text = text
    wheel.isHidden = true
    button.isHidden = false
    UIAccessibility.post(notification: .screenChanged, argument: words)
  }

  private func finish() {
    extensionContext?.completeRequest(returningItems: nil)
  }
}

/// Takes only the first of two answers.
private final class Once {
  private var then: ((Bool) -> Void)?
  init(_ then: @escaping (Bool) -> Void) { self.then = then }
  func answer(_ value: Bool) {
    DispatchQueue.main.async {
      self.then?(value)
      self.then = nil
    }
  }
}

extension UIColor {
  fileprivate convenience init(hex: UInt32) {
    self.init(
      red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
      blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
  }
}

/// Reads what the other app handed over. Pictures are copied as they are, because opening a big one takes more
/// memory than an extension gets. The app makes them smaller.
private struct Finder {
  struct Found {
    var pictures: [String] = []
    /// What each one was called in the other app, by the name of its file here.
    var names: [String: String] = [:]
    var url: String?
    var title: String?
    var text: String?
  }

  let folder: URL

  /// Takes along everything it knows: pictures, a link and words. The app decides later what counts.
  func look(through items: [NSExtensionItem]) async -> Found? {
    guard (try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)) != nil
    else { return nil }
    var found = Found()
    for item in items {
      found.title = found.title ?? (item.attributedTitle ?? item.attributedContentText)?.string
      for provider in item.attachments ?? [] {
        if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
          if let name = await picture(from: provider, number: found.pictures.count + 1) {
            found.pictures.append(name)
            found.names[name] = provider.suggestedName
          }
        } else if provider.registeredTypeIdentifiers.contains(UTType.url.identifier) {
          if let url = await url(from: provider), !url.isFileURL { found.url = found.url ?? url.absoluteString }
        } else if provider.canLoadObject(ofClass: NSString.self), let text = await text(from: provider) {
          found.text = found.text ?? text
        }
      }
    }
    return found.pictures.isEmpty && found.url == nil && found.text == nil ? nil : found
  }

  private func picture(from provider: NSItemProvider, number: Int) async -> String? {
    let type =
      provider.registeredTypeIdentifiers.first { UTType($0)?.conforms(to: .image) == true } ?? UTType.image.identifier
    let copied: String? = await withCheckedContinuation { done in
      provider.loadFileRepresentation(forTypeIdentifier: type) { file, _ in
        // The file is gone as soon as this returns.
        guard let file else { return done.resume(returning: nil) }
        let ending = UTType(type)?.preferredFilenameExtension ?? (file.pathExtension.isEmpty ? "jpg" : file.pathExtension)
        let name = "\(number).\(ending)"
        let isCopied = (try? FileManager.default.copyItem(at: file, to: folder.appendingPathComponent(name))) != nil
        done.resume(returning: isCopied ? name : nil)
      }
    }
    if let copied { return copied }
    // A screenshot that was never saved comes as a picture in memory.
    return await withCheckedContinuation { done in
      provider.loadItem(forTypeIdentifier: type) { item, _ in
        let data = (item as? UIImage)?.jpegData(compressionQuality: 0.92) ?? (item as? Data) ?? (item as? URL).flatMap { try? Data(contentsOf: $0) }
        let name = "\(number).jpg"
        let isWritten = (try? data?.write(to: folder.appendingPathComponent(name))) != nil
        done.resume(returning: isWritten ? name : nil)
      }
    }
  }

  private func url(from provider: NSItemProvider) async -> URL? {
    await withCheckedContinuation { done in
      _ = provider.loadObject(ofClass: URL.self) { url, _ in done.resume(returning: url) }
    }
  }

  private func text(from provider: NSItemProvider) async -> String? {
    await withCheckedContinuation { done in
      _ = provider.loadObject(ofClass: String.self) { text, _ in done.resume(returning: text) }
    }
  }
}
