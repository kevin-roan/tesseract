import Foundation
import SwiftUI

enum IslandTheme {
  static let background = Color(hex: 0x0D0D0D)
  static let button = Color(hex: 0x222222)
  static let text = Color(hex: 0xEDEDED)
  static let secondary = Color(hex: 0x8F8F8F)
  static let hairline = Color.white.opacity(0.14)
  static let keyline = Color(hex: 0x6B6B6B)
  static let glyph = "cube.fill"
}

enum IslandFont {
  static func regular(_ size: CGFloat) -> Font {
    .custom("Inter-Regular", fixedSize: size)
  }

  static func medium(_ size: CGFloat) -> Font {
    .custom("Inter-Medium", fixedSize: size)
  }

  static func semibold(_ size: CGFloat) -> Font {
    .custom("Inter-SemiBold", fixedSize: size)
  }

  static func bold(_ size: CGFloat) -> Font {
    .custom("Inter-Bold", fixedSize: size)
  }
}

private extension Color {
  init(hex: UInt32) {
    self.init(
      red: Double((hex >> 16) & 0xFF) / 255,
      green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255
    )
  }
}

enum IslandLinks {
  static let open = URL(string: "tesseract://island/open")!

  static let chat = URL(string: "tesseract://island/chat")!
  static let photos = URL(string: "tesseract://island/chat?attach=photos")!
  static let voice = URL(string: "tesseract://island/chat?attach=voice")!

  static func run(_ id: String) -> URL {
    URL(string: "tesseract://island/run/\(id)") ?? open
  }
}

enum IslandFormat {
  static func date(_ iso: String) -> Date {
    let withFraction = ISO8601DateFormatter()
    withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    let plain = ISO8601DateFormatter()
    plain.formatOptions = [.withInternetDateTime]
    return withFraction.date(from: iso) ?? plain.date(from: iso) ?? Date()
  }
}
