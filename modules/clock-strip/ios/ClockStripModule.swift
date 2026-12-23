import ExpoModulesCore
import UIKit

public final class ClockStripModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ClockStrip")

    View(ClockStripView.self) {
      Events("onChange")
    }
  }
}

/// Covers the window and says where the clock, battery and any live activity end in the strip at its side.
/// The safe area stays the same when a live activity pushes the clock down, but this region moves.
final class ClockStripView: ExpoView {
  let onChange = EventDispatcher()
  private var sent: CGFloat?

  override class var requiresConstraintBasedLayout: Bool { true }

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
  }

  // iOS runs this again whenever the region moves.
  override func updateConstraints() {
    super.updateConstraints()
    read()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    read()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    setNeedsUpdateConstraints()
  }

  private func read() {
    #if canImport(UIKit, _version: 9127.0.85)
    guard #available(iOS 27.1, *), window != nil else { return }
    let edge: UIRectEdge
    switch traitCollection.verticalBarEdge {
    case .leading:
      edge = effectiveUserInterfaceLayoutDirection == .rightToLeft ? .right : .left
    case .trailing:
      edge = effectiveUserInterfaceLayoutDirection == .rightToLeft ? .left : .right
    default:
      return
    }
    let frame = layoutGuide(for: .bar(onEdge: edge, extent: 48)).layoutFrame
    guard frame.height > 0, frame.minY != sent else { return }
    sent = frame.minY
    onChange(["end": frame.minY])
    #endif
  }
}
