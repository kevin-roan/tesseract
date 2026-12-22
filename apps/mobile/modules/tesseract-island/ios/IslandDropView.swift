import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

/// Takes system drag and drop from any app and hands over copies the app can read.
final class IslandDropView: ExpoView, UIDropInteractionDelegate {
  let onDropActive = EventDispatcher()
  let onDropItems = EventDispatcher()

  var isDropEnabled = true

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    addInteraction(UIDropInteraction(delegate: self))
  }

  func dropInteraction(_ interaction: UIDropInteraction, canHandle session: UIDropSession) -> Bool {
    isDropEnabled && session.hasItemsConforming(toTypeIdentifiers: [
      UTType.image.identifier,
      UTType.text.identifier,
      UTType.url.identifier,
      UTType.data.identifier,
    ])
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidEnter session: UIDropSession) {
    onDropActive(["active": true])
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidUpdate session: UIDropSession) -> UIDropProposal {
    UIDropProposal(operation: isDropEnabled ? .copy : .cancel)
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidExit session: UIDropSession) {
    onDropActive(["active": false])
  }

  func dropInteraction(_ interaction: UIDropInteraction, sessionDidEnd session: UIDropSession) {
    onDropActive(["active": false])
  }

  func dropInteraction(_ interaction: UIDropInteraction, performDrop session: UIDropSession) {
    onDropActive(["active": false])
    IslandDropLoader.load(session.items.map(\.itemProvider)) { [weak self] items in
      guard !items.isEmpty else { return }
      self?.onDropItems(["items": items])
    }
  }
}

enum IslandDropLoader {
  /// Loads every provider, keeps their order and answers on the main queue.
  static func load(_ providers: [NSItemProvider], completion: @escaping ([[String: Any]]) -> Void) {
    let group = DispatchGroup()
    let lock = NSLock()
    var loaded: [Int: [String: Any]] = [:]
    for (index, provider) in providers.enumerated() {
      group.enter()
      load(provider) { item in
        if let item {
          lock.lock()
          loaded[index] = item
          lock.unlock()
        }
        group.leave()
      }
    }
    group.notify(queue: .main) {
      completion(loaded.sorted { $0.key < $1.key }.map(\.value))
    }
  }

  private static func load(_ provider: NSItemProvider, completion: @escaping ([String: Any]?) -> Void) {
    let types = provider.registeredTypeIdentifiers.compactMap { UTType($0) }
    let isFile = provider.suggestedName != nil || types.contains { $0.conforms(to: .fileURL) }

    if let image = types.first(where: { $0.conforms(to: .image) }) {
      loadFile(provider, type: image, completion: completion)
    } else if types.contains(where: { $0.conforms(to: .url) && !$0.conforms(to: .fileURL) }) {
      _ = provider.loadObject(ofClass: NSURL.self) { value, _ in
        guard let url = value as? NSURL, let link = url.absoluteString else {
          completion(nil)
          return
        }
        completion(textItem(link, kind: "url", name: url.host ?? "link", mimeType: "text/uri-list"))
      }
    } else if !isFile, provider.canLoadObject(ofClass: NSString.self) {
      _ = provider.loadObject(ofClass: NSString.self) { value, _ in
        guard let text = value as? NSString else {
          completion(nil)
          return
        }
        completion(textItem(text as String, kind: "text", name: "text.txt", mimeType: "text/plain"))
      }
    } else if let file = types.first(where: { $0.conforms(to: .data) && !$0.conforms(to: .url) }) {
      loadFile(provider, type: file, completion: completion)
    } else {
      completion(nil)
    }
  }

  private static func loadFile(_ provider: NSItemProvider, type: UTType, completion: @escaping ([String: Any]?) -> Void) {
    _ = provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, _ in
      // The file is deleted when this block returns, so it is copied right here.
      guard let url else {
        completion(nil)
        return
      }
      completion(try? copy(url, type: type, suggestedName: provider.suggestedName))
    }
  }

  private static func copy(_ source: URL, type: UTType, suggestedName: String?) throws -> [String: Any] {
    let id = UUID().uuidString
    let ext = source.pathExtension.isEmpty ? (type.preferredFilenameExtension ?? "") : source.pathExtension
    let suggested = ((suggestedName ?? source.lastPathComponent) as NSString).lastPathComponent
    let named = suggested.isEmpty ? "file" : suggested
    let name = ext.isEmpty || (named as NSString).pathExtension.lowercased() == ext.lowercased() ? named : "\(named).\(ext)"
    let fileName = ext.isEmpty ? id : "\(id).\(ext)"
    let target = try IslandImaging.outputDirectory("shared").appendingPathComponent(fileName)
    try FileManager.default.copyItem(at: source, to: target)
    let size = (try? FileManager.default.attributesOfItem(atPath: target.path))?[.size] as? Int
    return [
      "id": id,
      "kind": type.conforms(to: .image) ? "image" : "file",
      "uri": target.absoluteString,
      "text": NSNull(),
      "name": name,
      "mimeType": type.preferredMIMEType ?? "application/octet-stream",
      "sizeBytes": size.map { $0 as Any } ?? NSNull(),
      "createdAt": now(),
    ]
  }

  private static func textItem(_ text: String, kind: String, name: String, mimeType: String) -> [String: Any] {
    [
      "id": UUID().uuidString,
      "kind": kind,
      "uri": NSNull(),
      "text": text,
      "name": name,
      "mimeType": mimeType,
      "sizeBytes": text.utf8.count,
      "createdAt": now(),
    ]
  }

  private static func now() -> String {
    ISO8601DateFormatter().string(from: Date())
  }
}
