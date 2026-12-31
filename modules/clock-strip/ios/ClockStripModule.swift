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
///
/// iOS keeps the marker on the region with ordinary constraints. The region is asked for once for each side,
/// and never from inside a layout pass: asking changes the layout, and iOS closes an app that keeps doing that.
final class ClockStripView: ExpoView {
  let onChange = EventDispatcher()
  private let marker = MarkerView()
  private var side: UIRectEdge?
  private var constraintsOnRegion: [NSLayoutConstraint] = []
  private var isWaiting = false
  private var sent: CGFloat?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
    marker.isUserInteractionEnabled = false
    marker.translatesAutoresizingMaskIntoConstraints = false
    marker.onLayout = { [weak self] in self?.lookSoon() }
    addSubview(marker)
  }

  // Folding, unfolding and turning the phone all change the size, and with it the side.
  override func layoutSubviews() {
    super.layoutSubviews()
    lookSoon()
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    lookSoon()
  }

  /// Looks a moment later, because asking from inside a layout pass is not allowed.
  private func lookSoon() {
    guard !isWaiting else { return }
    isWaiting = true
    DispatchQueue.main.async { [weak self] in
      guard let self else { return }
      self.isWaiting = false
      self.follow()
      self.tell()
    }
  }

  /// Finds the side with the clock, and puts the marker on the free part of it.
  private func follow() {
    #if canImport(UIKit, _version: 9127.0.85)
    guard #available(iOS 27.1, *), window != nil else { return }
    let isMirrored = effectiveUserInterfaceLayoutDirection == .rightToLeft
    let now: UIRectEdge?
    switch traitCollection.verticalBarEdge {
    case .leading: now = isMirrored ? .right : .left
    case .trailing: now = isMirrored ? .left : .right
    default: now = nil
    }
    guard now != side else { return }
    side = now
    sent = nil
    NSLayoutConstraint.deactivate(constraintsOnRegion)
    constraintsOnRegion = []
    guard let now else { return }
    let region = layoutGuide(for: .bar(onEdge: now, extent: 48))
    constraintsOnRegion = [
      marker.topAnchor.constraint(equalTo: region.topAnchor),
      marker.bottomAnchor.constraint(equalTo: region.bottomAnchor),
      marker.leftAnchor.constraint(equalTo: region.leftAnchor),
      marker.rightAnchor.constraint(equalTo: region.rightAnchor),
    ]
    NSLayoutConstraint.activate(constraintsOnRegion)
    #endif
  }

  private func tell() {
    let end = marker.frame.minY
    guard side != nil, marker.frame.height > 0, end != sent else { return }
    sent = end
    onChange(["end": end])
  }
}

/// Lies on the free part of the strip. iOS gives it a new size when that part gets longer or shorter.
private final class MarkerView: UIView {
  var onLayout: (() -> Void)?

  override func layoutSubviews() {
    super.layoutSubviews()
    onLayout?()
  }
}
