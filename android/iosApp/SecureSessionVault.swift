import Foundation
import Security

/// Review-only vault. Not called by production or prototype login.
final class SecureSessionVault {
    enum VaultError: Error {
        case invalidSize
        case invalidData
        case keychain(OSStatus)
    }

    private let lock = NSLock()
    private var query: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "online.krishansir.app.student.session.v1",
            kSecAttrAccount as String: "session",
            kSecAttrSynchronizable as String: false
        ]
    }

    func write(_ value: Data) throws {
        guard !value.isEmpty, value.count <= 32768 else { throw VaultError.invalidSize }
        lock.lock()
        defer { lock.unlock() }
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
