import ExpoModulesCore
import UIKit

public final class PencilModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Pencil")

    View(PencilView.self) {
      Events("onPencil")
    }
  }
}

/// Says what an Apple Pencil does on what is inside it. React Native reports a Pencil as one more finger,
/// so a hand that rests on the screen would look the same as the tip.
///
/// It only listens: every touch still goes where it went before.
final class PencilView: ExpoView {
  let onPencil = EventDispatcher()

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    let listener = PencilListener()
    listener.tell = { [weak self] phase, points in
      self?.onPencil(["phase": phase, "points": points])
    }
    addGestureRecognizer(listener)
  }
}

private final class PencilListener: UIGestureRecognizer, UIGestureRecognizerDelegate {
  var tell: (_ phase: String, _ points: [Double]) -> Void = { _, _ in }
  private var pencil: UITouch?

  init() {
    super.init(target: nil, action: nil)
    allowedTouchTypes = [NSNumber(value: UITouch.TouchType.pencil.rawValue)]
    requiresExclusiveTouchType = false
    cancelsTouchesInView = false
    delaysTouchesEnded = false
    delegate = self
  }

  override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
    guard pencil == nil, let touch = touches.first else { return }
    pencil = touch
    tell("down", points(of: touch, in: event))
  }

  override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
    guard let pencil, touches.contains(pencil) else { return }
    tell("move", points(of: pencil, in: event))
  }

  override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) {
    guard let pencil, touches.contains(pencil) else { return }
    tell("up", points(of: pencil, in: event))
    finish()
  }

  override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) {
    guard let pencil, touches.contains(pencil) else { return }
    tell("cancel", [])
    finish()
  }

  override func reset() {
    super.reset()
    pencil = nil
  }

  private func finish() {
    pencil = nil
    // It never takes a touch for itself, and this makes it ready for the next one.
    state = .failed
  }

  /// A Pencil is read more often than the screen is drawn, and the spots in between make a line smooth.
  private func points(of touch: UITouch, in event: UIEvent) -> [Double] {
    (event.coalescedTouches(for: touch) ?? [touch]).flatMap { one -> [Double] in
      let at = one.preciseLocation(in: view)
      return [Double(at.x), Double(at.y)]
    }
  }

  func gestureRecognizer(
    _ recognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
  ) -> Bool {
    true
  }
}
