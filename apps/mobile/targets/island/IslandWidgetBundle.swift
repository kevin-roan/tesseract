import SwiftUI
import WidgetKit

@main
struct IslandWidgetBundle: WidgetBundle {
  var body: some Widget {
    IslandLiveActivity()
    if #available(iOS 18.0, *) {
      QuickChatControl()
    }
  }
}
