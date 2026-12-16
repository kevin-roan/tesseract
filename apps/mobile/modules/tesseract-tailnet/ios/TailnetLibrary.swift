import Foundation
#if canImport(Tailnet)
import Tailnet
#endif

enum TailnetLibrary {
  static let missing =
    "This build has no tailnet library. Run native/tailnet/scripts/build-ios.sh on macOS, pod install and rebuild the app."

  #if canImport(Tailnet)
  static let linked = true

  static func start(stateDir: String, controlUrl: String, authKey: String, hostname: String) throws {
    var error: NSError?
    if !TailnetStart(stateDir, controlUrl, authKey, hostname, &error) {
      throw error ?? TailnetException("The tailnet node did not start")
    }
  }

  static func stop() throws {
    var error: NSError?
    if !TailnetStop(&error), let error {
      throw error
    }
  }

  static func logout() throws {
    var error: NSError?
    if !TailnetLogout(&error), let error {
      throw error
    }
  }

  static func statusJson() -> String {
    let json: String? = TailnetStatusJSON()
    return json ?? ""
  }

  static func forward(host: String, port: Int) throws -> Int {
    var local = 0
    var error: NSError?
    if !TailnetForward(host, port, &local, &error) {
      throw error ?? TailnetException("Could not forward to \(host):\(port)")
    }
    return local
  }

  static func closeForward(host: String, port: Int) {
    TailnetCloseForward(host, port)
  }

  static func claim(host: String, port: Int) throws -> String {
    var error: NSError?
    let json: String? = TailnetClaim(host, port, &error)
    if let error {
      throw error
    }
    guard let json, !json.isEmpty else {
      throw TailnetException("Could not reach \(host):\(port)")
    }
    return json
  }

  static func login() throws {
    var error: NSError?
    if !TailnetLogin(&error), let error {
      throw error
    }
  }

  static func fileTargets() throws -> String {
    var error: NSError?
    let json: String? = TailnetFileTargets(&error)
    if let error {
      throw error
    }
    return json ?? "[]"
  }

  static func sendFile(peerId: String, name: String, path: String) throws {
    var error: NSError?
    if !TailnetSendFile(peerId, name, path, &error) {
      throw error ?? TailnetException("Could not send \(name)")
    }
  }

  static func waitingFiles() throws -> String {
    var error: NSError?
    let json: String? = TailnetWaitingFiles(&error)
    if let error {
      throw error
    }
    return json ?? "[]"
  }

  static func receiveFile(name: String, destDir: String) throws -> String {
    var error: NSError?
    let path: String? = TailnetReceiveFile(name, destDir, &error)
    if let error {
      throw error
    }
    guard let path, !path.isEmpty else {
      throw TailnetException("Could not receive \(name)")
    }
    return path
  }

  static func deleteWaitingFile(name: String) throws {
    var error: NSError?
    if !TailnetDeleteWaitingFile(name, &error), let error {
      throw error
    }
  }
  #else
  static let linked = false

  static func start(stateDir: String, controlUrl: String, authKey: String, hostname: String) throws {
    throw TailnetException(missing)
  }

  static func stop() throws {}

  static func logout() throws {}

  static func statusJson() -> String {
    ""
  }

  static func forward(host: String, port: Int) throws -> Int {
    throw TailnetException(missing)
  }

  static func closeForward(host: String, port: Int) {}

  static func claim(host: String, port: Int) throws -> String {
    throw TailnetException(missing)
  }

  static func login() throws {
    throw TailnetException(missing)
  }

  static func fileTargets() throws -> String {
    throw TailnetException(missing)
  }

  static func sendFile(peerId: String, name: String, path: String) throws {
    throw TailnetException(missing)
  }

  static func waitingFiles() throws -> String {
    throw TailnetException(missing)
  }

  static func receiveFile(name: String, destDir: String) throws -> String {
    throw TailnetException(missing)
  }

  static func deleteWaitingFile(name: String) throws {
    throw TailnetException(missing)
  }
  #endif
}
