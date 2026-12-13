import Foundation
import CryptoKit
import Security
import KSOLShared

/// Device-local vault for the explicitly enabled student authentication pilot.
final class SecureSessionVault: NSObject, StudentRefreshVault {
    enum VaultError: Error {
        case invalidSize
        case invalidData
        case keychain(OSStatus)
    }

    private let lessonKey: String?
    override init() { lessonKey = nil; super.init() }
    fileprivate init(lessonKey: String) { self.lessonKey = lessonKey; super.init() }
    private let lock = NSLock()
    private var query: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: lessonKey.map { "online.krishansir.app.video.v1." + $0 } ?? "online.krishansir.app.student.session.v1",
            kSecAttrAccount as String: "session",
            kSecAttrSynchronizable as String: false
        ]
    }

    /// A Keychain item can outlive an uninstall. A non-backed-up sandbox marker
    /// must exist for this installation before any saved credential may be used.
    /// An unreadable marker (for example on a locked device) is not a reinstall.
    private func ensureCurrentInstallationLocked() throws {
        let fm = FileManager.default
        let root = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask,
                              appropriateFor: nil, create: true)
        var folder = root.appendingPathComponent("KSOLSessionInstallation", isDirectory: true)
        try fm.createDirectory(at: folder, withIntermediateDirectories: true, attributes: nil)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try folder.setResourceValues(values)
        let marker = folder.appendingPathComponent(lessonKey.map { "video-v1-" + $0 } ?? "installation-v1")
        let expected = Data("KSOL-installation-v1".utf8)
        do {
            let attributes = try fm.attributesOfItem(atPath: marker.path)
            guard let size = attributes[.size] as? NSNumber, size.intValue == expected.count else {
                throw VaultError.invalidData
            }
            guard try Data(contentsOf: marker) == expected else { throw VaultError.invalidData }
            return
        } catch let error as NSError {
            guard error.domain == NSCocoaErrorDomain &&
                (error.code == NSFileNoSuchFileError || error.code == NSFileReadNoSuchFileError) else {
                throw error
            }
        }
        // Only confirmed absence may clear a previous installation's Keychain.
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw VaultError.keychain(status)
        }
        try expected.write(to: marker, options: [.atomic, .completeFileProtection])
    }

    func readEncoded() -> String? {
        do {
            guard var data = try read() else { return "" }
            defer { data.resetBytes(in: 0..<data.count) }
            return String(data: data, encoding: .utf8)
        } catch { return nil }
    }

    func writeEncoded(value: String) -> Bool {
        var data = Data(value.utf8)
        defer { data.resetBytes(in: 0..<data.count) }
        do { try write(data); return true } catch { return false }
    }

    func clearEncoded() -> Bool {
        do { try clear(); return true } catch { return false }
    }

    func write(_ value: Data) throws {
        guard !value.isEmpty, value.count <= 32768 else { throw VaultError.invalidSize }
        lock.lock()
        defer { lock.unlock() }
        try ensureCurrentInstallationLocked()
        var item = query
        item[kSecValueData as String] = value
        item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        var status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(query as CFDictionary, [
                kSecValueData as String: value,
                kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            ] as CFDictionary)
        }
        guard status == errSecSuccess else { throw VaultError.keychain(status) }
    }

    func read() throws -> Data? {
        lock.lock()
        defer { lock.unlock() }
        try ensureCurrentInstallationLocked()
        var request = query
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess else { throw VaultError.keychain(status) }
        guard let data = result as? Data, !data.isEmpty, data.count <= 32768 else {
            throw VaultError.invalidData
        }
        return data
    }

    func clear() throws {
        lock.lock()
        defer { lock.unlock() }
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw VaultError.keychain(status)
        }
    }
}

final class IOSLessonStorage: NSObject, LessonStorage {
    private func vault(_ owner: String) -> SecureSessionVault {
        let key = SHA256.hash(data: Data(owner.utf8)).map { String(format: "%02x", $0) }.joined()
        return SecureSessionVault(lessonKey: key)
    }
    func readLessons(owner: String) -> String? { vault(owner).readEncoded() }
    func writeLessons(owner: String, value: String) -> Bool {
        let target = vault(owner)
        return value.isEmpty ? target.clearEncoded() : target.writeEncoded(value: value)
    }
}
