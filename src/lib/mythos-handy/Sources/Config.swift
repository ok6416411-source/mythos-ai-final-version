// Fest eingesetzte Adressen. scripts/build-ios.py und der ZIP-Export ersetzen die Platzhalter.
import Foundation

enum Config {
    static let site = URL(string: "__SITE__")!
    static let supabaseURL = "__SUPABASE_URL__"
    /// Öffentlicher (publishable) Schlüssel: darf in der App stehen, Zugriff regelt die Datenbank.
    static let supabaseKey = "__SUPABASE_KEY__"

    static func api(_ path: String) -> URL {
        URL(string: supabaseURL + path)!
    }

    static func page(_ path: String) -> URL {
        URL(string: site.absoluteString + path) ?? site
    }
}
