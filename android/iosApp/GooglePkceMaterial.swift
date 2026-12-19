import Foundation
import Security
import CryptoKit

/// Memory-only PKCE material; never log or persist.
struct GooglePkceMaterial {
    let verifier: String
    let challenge: String
    let nonce: String
    enum MaterialError: Error { case randomFailure(OSStatus) }

    private static func encode(_ data: Data) -> String {
        data.base64EncodedString().replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
    private static func randomValue() throws -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        let status = bytes.withUnsafeMutableBytes { buffer in
            SecRandomCopyBytes(kSecRandomDefault, buffer.count, buffer.baseAddress!)
        }
        guard status == errSecSuccess else { throw MaterialError.randomFailure(status) }
        return encode(Data(bytes))
    }
    static func create() throws -> GooglePkceMaterial {
        let verifier = try randomValue()
        let nonce = try randomValue()
        let challenge = encode(Data(SHA256.hash(data: Data(verifier.utf8))))
        return GooglePkceMaterial(verifier: verifier, challenge: challenge, nonce: nonce)
    }
}
