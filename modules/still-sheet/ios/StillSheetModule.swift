import ExpoModulesCore
import UIKit

public final class StillSheetModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StillSheet")

    View(StillSheetView.self) {}
  }
}

/// While this is on a sheet, the sheet doesn't follow the finger.
///
/// Turning off closing by a swipe is not enough: iOS still pulls the sheet down a little, and takes the
/// touch away from whatever was being dragged on it.
final class StillSheetView: ExpoView {
  private var stopped: [UIPanGestureRecognizer] = []

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    letGo()
    guard window != nil else { return }
    hold()
    // On a page that is still sliding up, iOS may add its drag at the end.
    controller()?.transitionCoordinator?.animate(alongsideTransition: nil) { [weak self] _ in
      if self?.window != nil { self?.hold() }
    }
  }

  deinit {
    letGo()
  }

  /// Turns off the drags that would move the sheet, and remembers them for later.
  private func hold() {
    guard let sheet = controller(), sheet.presentingViewController != nil else { return }
    // The sheet's own drag sits on what iOS puts around the page, never inside the page.
    var view: UIView? = sheet.viewIfLoaded
    while let now = view {
      for case let pan as UIPanGestureRecognizer in now.gestureRecognizers ?? []
      where pan.isEnabled && !(now is UIScrollView) {
        pan.isEnabled = false
        stopped.append(pan)
      }
      view = now.superview
    }
  }

  private func letGo() {
    stopped.forEach { $0.isEnabled = true }
    stopped = []
  }

  /// The outermost page this is in, which is the one that was presented.
  private func controller() -> UIViewController? {
    var next: UIResponder? = self
    while let now = next, !(now is UIViewController) { next = now.next }
    var found = next as? UIViewController
    while let parent = found?.parent { found = parent }
    return found
  }
}
