// Eigene Widget-Programme: Mythos schreibt start/press/draw in JavaScript, widgetkit.js rechnet daraus Zeichenbefehle
// und Tippflächen, hier werden sie gezeichnet. App-Vorschau und Home-Bildschirm benutzen genau denselben Weg.
import Foundation
import JavaScriptCore
import SwiftUI

enum WidgetProgram {
    struct Tap: Hashable {
        let id: String
        let rect: CGRect
    }

    struct Frame {
        var commands: [[Any]] = []
        var taps: [Tap] = []
        var state: String?
        var error: String?
    }

    private static let kit: JSValue? = {
        guard let url = Bundle.main.url(forResource: "widgetkit", withExtension: "js"),
              let source = try? String(contentsOf: url, encoding: .utf8), let context = JSContext() else { return nil }
        context.evaluateScript(source)
        return context.objectForKeyedSubscript("MythosWidgets")
    }()

    /// Anleitung für das Modell (dieselbe Datei wie der Test auf dem Rechner).
    static var guide: String { kit?.objectForKeyedSubscript("GUIDE")?.toString() ?? "" }

    /// Beispiel aus der Anleitung (Snake), auch für die Testbilder.
    static var sample: String { kit?.objectForKeyedSubscript("SNAKE")?.toString() ?? "" }

    static func frame(_ code: String, state: String?, size: WidgetSize, area: CGSize, now: Date, theme: WidgetTheme?) -> Frame {
        let name = size == .small ? "small" : size == .medium ? "medium" : "large"
        let colors = ["accent": theme?.accent ?? "", "text": theme?.text ?? ""]
        guard let json = call("frame", [code, state ?? NSNull(), name, Double(area.width), Double(area.height), now.timeIntervalSince1970 * 1000, colors]) else {
            return Frame(error: "Das Widget-Programm konnte nicht starten.")
        }
        let taps = (json["taps"] as? [[Any]] ?? []).compactMap { t -> Tap? in
            guard t.count == 5, let id = t[0] as? String else { return nil }
            return Tap(id: id, rect: CGRect(x: number(t[1]), y: number(t[2]), width: number(t[3]), height: number(t[4])))
        }
        return Frame(commands: json["cmds"] as? [[Any]] ?? [], taps: taps, state: json["state"] as? String, error: json["error"] as? String)
    }

    /// Tippen: neuer Zustand, oder nil, wenn das Programm daran gescheitert ist (dann bleibt alles, wie es war).
    static func press(_ code: String, state: String?, id: String, now: Date) -> String? {
        guard let json = call("press", [code, state ?? NSNull(), id, now.timeIntervalSince1970 * 1000]), json["error"] == nil else { return nil }
        return json["state"] as? String
    }

    /// Probe in allen Größen mit vielen zufälligen Tippern. Leere Liste = in Ordnung.
    static func check(_ code: String) -> [String] {
        (kit?.invokeMethod("check", withArguments: [code])?.toArray() as? [String]) ?? []
    }

    private static func call(_ name: String, _ arguments: [Any]) -> [String: Any]? {
        guard let text = kit?.invokeMethod(name, withArguments: arguments)?.toString(), let data = text.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    static func number(_ value: Any?) -> CGFloat { CGFloat((value as? NSNumber)?.doubleValue ?? 0) }
}

/// Zeichnet ein Programm und legt die Tippflächen als Knöpfe darüber.
struct WidgetProgramView<Control: View>: View {
    let spec: WidgetSpec
    let code: String
    let size: WidgetSize
    let now: Date
    var control: (String, AnyView) -> Control

    var body: some View {
        GeometryReader { geo in
            let frame = WidgetProgram.frame(code, state: SharedStore.programState(spec, now: now), size: size, area: geo.size, now: now, theme: spec.theme)
            ZStack(alignment: .topLeading) {
                if frame.error == nil {
                    Canvas { context, _ in
                        for command in frame.commands { Self.draw(command, in: &context) }
                    }
                    .accessibilityLabel(spec.name)
                    ForEach(Array(frame.taps.enumerated()), id: \.offset) { _, tap in
                        control("prog:" + tap.id, AnyView(Color.white.opacity(0.001)
                            .frame(width: tap.rect.width, height: tap.rect.height)
                            .contentShape(Rectangle())
                            .accessibilityLabel(tap.id)))
                            .offset(x: tap.rect.minX, y: tap.rect.minY)
                    }
                } else {
                    Text("Dieses Widget hat noch einen Fehler. Schreib Mythos im Chat, dass er es reparieren soll.")
                        .font(.caption)
                        .foregroundStyle(spec.textColor)
                }
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .topLeading)
        }
    }

    private static func draw(_ c: [Any], in context: inout GraphicsContext) {
        func n(_ i: Int) -> CGFloat { c.indices.contains(i) ? WidgetProgram.number(c[i]) : 0 }
        func color(_ i: Int) -> Color { (Color(hex: c.indices.contains(i) ? c[i] as? String : nil) ?? .white).opacity(Double(n(i + 1))) }
        func points(_ i: Int) -> Path {
            let p = (c.indices.contains(i) ? c[i] as? [Any] : nil)?.map { WidgetProgram.number($0) } ?? []
            var path = Path()
            for k in stride(from: 0, to: p.count - 1, by: 2) {
                let at = CGPoint(x: p[k], y: p[k + 1])
                if k == 0 { path.move(to: at) } else { path.addLine(to: at) }
            }
            return path
        }
        func box() -> Path {
            let rect = CGRect(x: n(1), y: n(2), width: n(3), height: n(4))
            return Path(roundedRect: rect, cornerRadius: min(n(5), rect.width / 2, rect.height / 2), style: .continuous)
        }
        switch c.first as? String {
        case "r":
            context.fill(box(), with: .color(color(6)))
        case "g":
            context.fill(box(), with: .linearGradient(Gradient(colors: [color(6), color(8)]), startPoint: CGPoint(x: n(1), y: n(2)), endPoint: CGPoint(x: n(1), y: n(2) + n(4))))
        case "c":
            context.fill(Path(ellipseIn: CGRect(x: n(1) - n(3), y: n(2) - n(3), width: n(3) * 2, height: n(3) * 2)), with: .color(color(4)))
        case "l":
            context.stroke(points(1), with: .color(color(3)), style: StrokeStyle(lineWidth: n(2), lineCap: .round, lineJoin: .round))
        case "p":
            context.fill(points(1), with: .color(color(2)))
        case "a":
            var path = Path()
            path.addArc(center: CGPoint(x: n(1), y: n(2)), radius: n(3), startAngle: .degrees(Double(n(4)) - 90), endAngle: .degrees(Double(n(5)) - 90), clockwise: false)
            context.stroke(path, with: .color(color(7)), style: StrokeStyle(lineWidth: n(6), lineCap: .round))
        case "t":
            let text = Text(c[1] as? String ?? "").font(.system(size: n(4), weight: n(8) == 1 ? .bold : .medium, design: .rounded)).foregroundColor(color(5))
            var layer = context
            let resolved = layer.resolve(text)
            let wide = resolved.measure(in: CGSize(width: 2000, height: 200)).width
            // Zu langer Text wird schmaler gesetzt, statt über den Rand zu laufen.
            let squeeze = n(9) > 0 && wide > n(9) ? n(9) / wide : 1
            layer.translateBy(x: n(2), y: n(3))
            layer.scaleBy(x: squeeze, y: squeeze)
            let side = c[7] as? String
            layer.draw(resolved, at: .zero, anchor: side == "center" ? .center : side == "right" ? .trailing : .leading)
        case "i":
            guard let name = c[1] as? String, UIImage(systemName: name) != nil else { return }
            let icon = Text(Image(systemName: name)).font(.system(size: n(4), weight: .semibold)).foregroundColor(color(5))
            context.draw(icon, at: CGPoint(x: n(2), y: n(3)), anchor: .center)
        default:
            break
        }
    }
}
