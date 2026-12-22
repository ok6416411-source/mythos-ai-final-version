// Fernseher, Tasten und Apps: alles, was die Oberfläche, die Treiber und die Kurzbefehle gemeinsam nutzen.
import Foundation

enum TVKind: String, Codable, CaseIterable, Identifiable {
    case googleTV, samsung, lg, philips, sony, panasonic, fireTV, roku

    var id: String { rawValue }

    var title: String {
        switch self {
        case .googleTV: return "Google TV / Android TV"
        case .samsung: return "Samsung"
        case .lg: return "LG"
        case .philips: return "Philips"
        case .sony: return "Sony Bravia"
        case .panasonic: return "Panasonic Viera"
        case .fireTV: return "Fire TV"
        case .roku: return "Roku"
        }
    }

    /// Offene Leitung, an der man erkennt, ob der Fernseher gerade erreichbar ist.
    var ports: [UInt16] {
        switch self {
        case .googleTV: return [6466]
        case .samsung: return [8001]
        case .lg: return [3001, 3000]
        case .philips: return [1925, 1926]
        case .sony: return [80]
        case .panasonic: return [55000]
        case .fireTV: return [8009, 8080]
        case .roku: return [8060]
        }
    }

    var hint: String {
        switch self {
        case .googleTV: return "Viele Modelle von Sony, Philips, TCL und Xiaomi, dazu Chromecast und Shield"
        case .samsung: return "Smart-TVs ab etwa 2016 (Tizen)"
        case .lg: return "Smart-TVs mit webOS"
        case .philips: return "Modelle ohne Google TV"
        case .sony: return "Modelle ohne Google TV"
        case .panasonic: return "Viera-Smart-TVs"
        case .fireTV: return "Fire-TV-Stick, Cube und Fernseher mit Fire TV"
        case .roku: return "Roku-Stick und Roku TV"
        }
    }
}

struct TV: Codable, Identifiable, Hashable, Sendable {
    var id = UUID().uuidString
    var name: String
    var kind: TVKind
    var host: String
    /// Hardware-Adressen (für das Aufwecken), mehrere mit Komma getrennt.
    var mac: String?
}

enum RemoteKey: String, CaseIterable {
    case up, down, left, right, ok, back, home, menu
    case power, volumeUp, volumeDown, mute, channelUp, channelDown
    case playPause, rewind, forward, previous, next
    case info, guide, input, settings
    case n0, n1, n2, n3, n4, n5, n6, n7, n8, n9
    case red, green, yellow, blue
    case enter, delete

    /// Ziffer dieser Taste, sonst nil.
    var digit: String? {
        rawValue.count == 2 && rawValue.hasPrefix("n") ? String(rawValue.dropFirst()) : nil
    }
}

/// Kurz drücken, gedrückt halten oder loslassen.
enum PressPhase { case tap, down, up }

enum TVApp: String, CaseIterable, Identifiable {
    case youtube, netflix, prime, disney, spotify, appletv, ard, zdf, twitch

    var id: String { rawValue }

    var title: String {
        switch self {
        case .youtube: return "YouTube"
        case .netflix: return "Netflix"
        case .prime: return "Prime Video"
        case .disney: return "Disney+"
        case .spotify: return "Spotify"
        case .appletv: return "Apple TV"
        case .ard: return "ARD"
        case .zdf: return "ZDF"
        case .twitch: return "Twitch"
        }
    }

    /// Kennung auf dem jeweiligen Fernseher. nil: Diese App kann dort nicht direkt gestartet werden.
    func launchID(on kind: TVKind) -> String? {
        switch kind {
        case .googleTV:
            switch self {
            case .youtube: return "https://www.youtube.com"
            case .netflix: return "https://www.netflix.com/title"
            case .prime: return "https://app.primevideo.com"
            case .disney: return "https://www.disneyplus.com"
            case .spotify: return "market://launch?id=com.spotify.tv.android"
            case .appletv: return "https://tv.apple.com"
            case .ard: return "https://www.ardmediathek.de"
            case .zdf: return "market://launch?id=com.zdf.android.mediathek"
            case .twitch: return "market://launch?id=tv.twitch.android.app"
            }
        case .samsung:
            switch self {
            case .youtube: return "111299001912"
            case .netflix: return "3201907018807"
            case .prime: return "3201910019365"
            case .disney: return "3201901017640"
            case .spotify: return "3201606009684"
            case .appletv: return "3201807016597"
            default: return nil
            }
        case .lg:
            // LG nennt seine installierten Apps selbst; der Name reicht, die Kennung ist nur der schnelle Weg.
            switch self {
            case .youtube: return "youtube.leanback.v4"
            case .netflix: return "netflix"
            case .prime: return "amazon"
            case .disney: return "com.disney.disneyplus-prod"
            case .spotify: return "spotify-beehive"
            case .appletv: return "com.apple.appletv"
            case .ard, .zdf, .twitch: return title
            }
        case .panasonic:
            switch self {
            case .youtube: return "0070000200180001"
            case .netflix: return "0010000200000001"
            case .prime: return "0010000100180001"
            default: return nil
            }
        case .sony:
            // Sony nennt seine installierten Apps selbst, gesucht wird nach dem Namen.
            return title
        case .philips:
            return nil
        case .fireTV:
            switch self {
            case .youtube: return "com.amazon.firetv.youtube"
            case .netflix: return "com.netflix.ninja"
            case .prime: return "com.amazon.firebat"
            case .disney: return "com.disney.disneyplus"
            case .appletv: return "com.apple.atve.amazon.appletv"
            default: return nil
            }
        case .roku:
            switch self {
            case .youtube: return "837"
            case .netflix: return "12"
            case .prime: return "13"
            case .disney: return "291097"
            case .spotify: return "22297"
            case .appletv: return "551012"
            default: return nil
            }
        }
    }

    static func available(on kind: TVKind) -> [TVApp] {
        allCases.filter { $0.launchID(on: kind) != nil }
    }
}

struct ZapError: LocalizedError, CustomLocalizedStringResourceConvertible {
    let text: String
    init(_ text: String) { self.text = text }
    var errorDescription: String? { text }
    /// So steht der Grund auch in Siri und in der Kurzbefehle-App.
    var localizedStringResource: LocalizedStringResource { "\(text)" }

    static let notReachable = ZapError("Der Fernseher antwortet nicht. Ist er an und im selben WLAN wie dein iPhone?")
    static let pairAgain = ZapError("Der Fernseher kennt dein iPhone nicht mehr. Bitte neu koppeln.")
}
