// Wetter-Hinweise für den Server: gemerkter Ort und, nur wenn freigegeben, der ungefähre Standort.
// Ob eine Frage wirklich eine Wetterfrage ist, entscheidet der Server selbst.
import CoreLocation
import Foundation

enum WeatherPrefs {
    static let placeKey = "mythos.weatherPlace"
    static let locationKey = "mythos.weatherUseLocation"

    static var place: String {
        get { UserDefaults.standard.string(forKey: placeKey) ?? "" }
        set {
            let p = String(newValue.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
            if p.isEmpty { UserDefaults.standard.removeObject(forKey: placeKey) } else { UserDefaults.standard.set(p, forKey: placeKey) }
        }
    }

    static func remember(_ place: String) {
        if !place.isEmpty && place != "Dein Standort" { self.place = place }
    }

    /// Grobe Vorprüfung, damit der Standort nur bei möglichen Wetterfragen abgefragt wird.
    static func mightBeWeather(_ text: String) -> Bool {
        text.range(of: "wetter|regen|schnee|gewitter|sonnig|temperatur|grad|wind|sturm|regenschirm|jacke|kalt|warm|hitze|frost|weather|forecast",
                   options: [.regularExpression, .caseInsensitive]) != nil
    }

    static func hint(for text: String) async -> [String: Any]? {
        guard mightBeWeather(text) else { return nil }
        var hint: [String: Any] = [:]
        if !place.isEmpty { hint["place"] = place }
        if UserDefaults.standard.bool(forKey: locationKey), let loc = await LocationOnce.shared.fetch(timeout: 4) {
            // ~1 km genau, mehr braucht das Wetter nicht.
            hint["lat"] = (loc.coordinate.latitude * 100).rounded() / 100
            hint["lon"] = (loc.coordinate.longitude * 100).rounded() / 100
        }
        return hint.isEmpty ? nil : hint
    }
}

/// Einmalige, ungenaue Standortabfrage mit Zeitlimit.
final class LocationOnce: NSObject, CLLocationManagerDelegate {
    static let shared = LocationOnce()

    private let manager = CLLocationManager()
    private var waiting: [CheckedContinuation<CLLocation?, Never>] = []
    private var authWaiting: [CheckedContinuation<Bool, Never>] = []

    override init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyKilometer
    }

    var authorized: Bool {
        let s = manager.authorizationStatus
        return s == .authorizedWhenInUse || s == .authorizedAlways
    }

    /// Fragt einmal nach der Erlaubnis. true = Standort darf genutzt werden.
    @MainActor
    func requestPermission() async -> Bool {
        switch manager.authorizationStatus {
        case .authorizedAlways, .authorizedWhenInUse: return true
        case .denied, .restricted: return false
        default:
            return await withCheckedContinuation { cont in
                authWaiting.append(cont)
                manager.requestWhenInUseAuthorization()
            }
        }
    }

    @MainActor
    func fetch(timeout: Double) async -> CLLocation? {
        guard authorized else { return nil }
        if let last = manager.location, last.timestamp.timeIntervalSinceNow > -1800 { return last }
        return await withCheckedContinuation { cont in
            waiting.append(cont)
            manager.requestLocation()
            DispatchQueue.main.asyncAfter(deadline: .now() + timeout) { [weak self] in self?.finish(nil) }
        }
    }

    private func finish(_ location: CLLocation?) {
        let all = waiting
        waiting = []
        all.forEach { $0.resume(returning: location) }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        DispatchQueue.main.async { self.finish(locations.last) }
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        DispatchQueue.main.async { self.finish(nil) }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard manager.authorizationStatus != .notDetermined else { return }
        let ok = authorized
        DispatchQueue.main.async {
            let all = self.authWaiting
            self.authWaiting = []
            all.forEach { $0.resume(returning: ok) }
        }
    }
}
