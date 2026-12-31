import LocalAuthentication
import UIKit
import os

/// Covers the app until the iPhone says that its owner is there.
///
/// The cover is a window of its own, so it also lies over sheets, menus and alerts. It goes up while iOS is still
/// putting the app away, so the picture in the app switcher shows it too. Everything under it stays as it was.
///
/// Nobody can be locked out by a face that isn't recognized. iOS itself offers the passcode then, and a phone
/// that has no passcode opens the app and turns the lock off.
final class AppLock {
  static let shared = AppLock()

  enum Answer: String {
    /// `no` is a tap on Cancel or an app that went away. `failed` is anything else iOS says.
    case yes, no, noPasscode, failed
  }

  /// The widget and the live timer read this one too, so they leave the game's name out. Never rename it.
  private static let onKey = "appLock.isOn"
  private static let lookKey = "appLock.look"

  var onChange: ((_ isOn: Bool, _ isLocked: Bool) -> Void)?

  /// Read from other threads than the one that changes it.
  private let locked: OSAllocatedUnfairLock<Bool>
  private var window: UIWindow?
  private var context: LAContext?
  private var hasStarted = false
  /// Face ID can only be asked for once the app is in front, and once for each time it comes back.
  private var asksWhenInFront = true

  private init() {
    locked = OSAllocatedUnfairLock(initialState: UserDefaults.standard.bool(forKey: Self.onKey))
  }

  var isOn: Bool { UserDefaults.standard.bool(forKey: Self.onKey) }
  var isLocked: Bool { locked.withLock { $0 } }

  /// What the iPhone would ask for: "Face ID", "Touch ID", "passcode", or "none" without a passcode.
  static func asksFor() -> String {
    let context = LAContext()
    var problem: NSError?
    if !context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &problem),
      problem?.code == LAError.passcodeNotSet.rawValue
    {
      return "none"
    }
    let canUse = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &problem)
    guard canUse || problem?.code == LAError.biometryLockout.rawValue else { return "passcode" }
    switch context.biometryType {
    case .faceID: return "Face ID"
    case .touchID: return "Touch ID"
    default: return "passcode"
    }
  }

  /// Listens for the app going away and coming back. If it was locked, the cover is up before the journal
  /// shows.
  func start() {
    if !hasStarted {
      hasStarted = true
      let notes = NotificationCenter.default
      notes.addObserver(
        forName: UIApplication.didEnterBackgroundNotification, object: nil, queue: nil
      ) { [weak self] _ in self?.lock() }
      notes.addObserver(
        forName: UIApplication.didBecomeActiveNotification, object: nil, queue: nil
      ) { [weak self] _ in self?.inFront() }
    }
    guard isLocked else { return }
    cover()
    if UIApplication.shared.applicationState == .active { inFront() }
  }

  func dress(_ look: [String: String]) {
    UserDefaults.standard.set(look, forKey: Self.lookKey)
    (window?.rootViewController as? CoverController)?.look = look
  }

  /// Asks who it is first, both to turn the lock on and off.
  func setOn(_ on: Bool, reason: String, then: @escaping (Answer) -> Void) {
    ask(reason) { [weak self] answer in
      if answer == .yes, let self {
        UserDefaults.standard.set(on, forKey: Self.onKey)
        self.tell()
      }
      then(answer)
    }
  }

  /// The app went away: from here on the cover is over it.
  private func lock() {
    guard isOn else { return }
    // A question that is still open belongs to before.
    context?.invalidate()
    context = nil
    asksWhenInFront = true
    locked.withLock { $0 = true }
    cover()
    tell()
  }

  /// The app is back in front. It asks once by itself, and after that only when the button is tapped.
  private func inFront() {
    guard isLocked else { return }
    cover()
    guard asksWhenInFront else { return }
    asksWhenInFront = false
    unlock()
  }

  /// Asks, and takes the cover away when the answer is yes.
  private func unlock() {
    ask(look["reason"] ?? "Open your journal") { [weak self] answer in
      guard let self, self.isLocked, answer == .yes || answer == .noPasscode else { return }
      if answer == .noPasscode { UserDefaults.standard.set(false, forKey: Self.onKey) }
      self.locked.withLock { $0 = false }
      self.window?.isHidden = true
      self.window = nil
      UIAccessibility.post(notification: .screenChanged, argument: nil)
      self.tell()
    }
  }

  /// The question itself, which iOS shows. A newer question ends the one before.
  private func ask(_ reason: String, then: @escaping (Answer) -> Void) {
    context?.invalidate()
    let mine = LAContext()
    context = mine
    // Face ID or Touch ID first, and the iPhone's passcode when that doesn't work.
    mine.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { isOwner, problem in
      DispatchQueue.main.async { [weak self] in
        // The app went away in the meantime, so the answer comes too late.
        guard let self, self.context === mine else { return then(.no) }
        self.context = nil
        if isOwner { return then(.yes) }
        switch (problem as? LAError)?.code {
        case .passcodeNotSet: then(.noPasscode)
        case .userCancel, .systemCancel, .appCancel: then(.no)
        default:
          // Only the number, for when someone reports it.
          let code = (problem as NSError?)?.code ?? 0
          Logger().error("AppLock: iOS said \(code, privacy: .public)")
          then(.failed)
        }
      }
    }
  }

  private var look: [String: String] {
    UserDefaults.standard.dictionary(forKey: Self.lookKey) as? [String: String] ?? [:]
  }

  /// Puts up the window with the cover.
  private func cover() {
    guard window == nil else { return }
    let scenes = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .filter { $0.session.role == .windowApplication }
    // At the very start there may be none yet. Then it goes up when the app is in front.
    guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first else { return }
    // The keyboard lies over every window, and suggests words from what was written.
    UIView.performWithoutAnimation { scene.windows.forEach { $0.endEditing(true) } }
    let made = UIWindow(windowScene: scene)
    made.windowLevel = .alert + 1
    made.rootViewController = CoverController(look: look) { [weak self] in self?.unlock() }
    made.isHidden = false
    made.layoutIfNeeded()
    window = made
  }

  private func tell() {
    onChange?(isOn, isLocked)
  }
}
