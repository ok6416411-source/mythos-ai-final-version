import SwiftUI

/// „Funke“, der Fuchs mit der Flamme auf dem Kopf – das Maskottchen von Forge.
struct Mascot: View {
    enum Mood { case happy, cheer, sleepy, proud, worried }
    var mood: Mood = .happy
    var size: CGFloat = 120
    @State private var bounce = false

    var body: some View {
        let s = size
        ZStack {
            // Ohren
            Ear().fill(Theme.ember).frame(width: s * 0.3, height: s * 0.36).rotationEffect(.degrees(-18))
                .overlay(Ear().fill(Theme.emberDeep.opacity(0.8)).frame(width: s * 0.15, height: s * 0.2).rotationEffect(.degrees(-18)).offset(y: s * 0.05))
                .offset(x: -s * 0.27, y: -s * 0.3)
            Ear().fill(Theme.ember).frame(width: s * 0.3, height: s * 0.36).rotationEffect(.degrees(18))
                .overlay(Ear().fill(Theme.emberDeep.opacity(0.8)).frame(width: s * 0.15, height: s * 0.2).rotationEffect(.degrees(18)).offset(y: s * 0.05))
                .offset(x: s * 0.27, y: -s * 0.3)
            // Flamme
            Image(systemName: "flame.fill")
                .font(.system(size: s * 0.26, weight: .bold))
                .foregroundStyle(LinearGradient(colors: [Theme.gold, Theme.ember], startPoint: .top, endPoint: .bottom))
                .offset(y: -s * 0.46)
                .scaleEffect(mood == .sleepy ? 0.7 : (bounce ? 1.08 : 0.96), anchor: .bottom)
            // Kopf
            Ellipse().fill(Theme.ember).frame(width: s * 0.86, height: s * 0.72)
            // Schnauze & Wangen
            Ellipse().fill(.white).frame(width: s * 0.62, height: s * 0.36).offset(y: s * 0.15)
            Ellipse().fill(.white).frame(width: s * 0.28, height: s * 0.2).offset(x: -s * 0.24, y: s * 0.06)
            Ellipse().fill(.white).frame(width: s * 0.28, height: s * 0.2).offset(x: s * 0.24, y: s * 0.06)
            // Augen
            HStack(spacing: s * 0.2) { eye(s); eye(s) }.offset(y: -s * 0.04)
            // Nase & Mund
            Ellipse().fill(Color(white: 0.12)).frame(width: s * 0.12, height: s * 0.08).offset(y: s * 0.1)
            mouth(s).offset(y: s * 0.2)
            if mood == .cheer || mood == .proud {
                Circle().fill(Color.pink.opacity(0.45)).frame(width: s * 0.1).offset(x: -s * 0.3, y: s * 0.12)
                Circle().fill(Color.pink.opacity(0.45)).frame(width: s * 0.1).offset(x: s * 0.3, y: s * 0.12)
            }
        }
        .frame(width: s, height: s * 1.1)
        .offset(y: mood == .cheer && bounce ? -s * 0.06 : 0)
        .onAppear {
            withAnimation(.easeInOut(duration: mood == .cheer ? 0.45 : 1.2).repeatForever(autoreverses: true)) { bounce = true }
        }
        .accessibilityLabel("Funke, der Fuchs")
    }

    @ViewBuilder private func eye(_ s: CGFloat) -> some View {
        switch mood {
        case .sleepy:
            Capsule().fill(Color(white: 0.12)).frame(width: s * 0.12, height: s * 0.025)
        case .cheer, .proud:
            Arc().stroke(Color(white: 0.12), style: StrokeStyle(lineWidth: s * 0.035, lineCap: .round))
                .frame(width: s * 0.11, height: s * 0.06)
        default:
            Capsule().fill(Color(white: 0.12)).frame(width: s * 0.075, height: s * 0.12)
                .overlay(Circle().fill(.white).frame(width: s * 0.03).offset(x: s * 0.012, y: -s * 0.025))
        }
    }

    @ViewBuilder private func mouth(_ s: CGFloat) -> some View {
        switch mood {
        case .worried:
            Arc().stroke(Color(white: 0.12), style: StrokeStyle(lineWidth: s * 0.025, lineCap: .round))
                .frame(width: s * 0.12, height: s * 0.04).rotationEffect(.degrees(180))
        case .sleepy:
            Circle().fill(Color(white: 0.12)).frame(width: s * 0.05)
        default:
            Arc().stroke(Color(white: 0.12), style: StrokeStyle(lineWidth: s * 0.025, lineCap: .round))
                .frame(width: mood == .cheer ? s * 0.2 : s * 0.14, height: s * 0.05).rotationEffect(.degrees(180))
        }
    }
}

private struct Ear: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.midX, y: r.minY))
        p.addQuadCurve(to: CGPoint(x: r.maxX, y: r.maxY), control: CGPoint(x: r.maxX * 0.95, y: r.midY * 0.6))
        p.addLine(to: CGPoint(x: r.minX, y: r.maxY))
        p.addQuadCurve(to: CGPoint(x: r.midX, y: r.minY), control: CGPoint(x: r.maxX * 0.05, y: r.midY * 0.6))
        return p
    }
}

/// Bogen nach oben (∩) – umgedreht ein Lächeln.
private struct Arc: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.maxY))
        p.addQuadCurve(to: CGPoint(x: r.maxX, y: r.maxY), control: CGPoint(x: r.midX, y: r.minY - r.height))
        return p
    }
}

/// Sprechblase neben Funke.
struct SpeechBubble: View {
    let text: String
    var body: some View {
        Text(text)
            .font(.subheadline.weight(.semibold))
            .multilineTextAlignment(.leading)
            .padding(.horizontal, 14).padding(.vertical, 10)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Theme.card))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color.primary.opacity(0.1), lineWidth: 1.5))
    }
}

/// Konfetti zum Feiern.
struct Confetti: View {
    @State private var start = Date.now
    private let pieces: [(x: Double, speed: Double, spin: Double, color: Color, delay: Double)] = (0..<70).map { _ in
        (Double.random(in: 0...1), Double.random(in: 0.35...0.8), Double.random(in: -4...4),
         [Theme.ember, Theme.gold, Theme.good, Theme.ice, .pink, .purple].randomElement()!, Double.random(in: 0...0.6))
    }

    var body: some View {
        TimelineView(.animation) { ctx in
            Canvas { gc, size in
                let t = ctx.date.timeIntervalSince(start)
                for p in pieces {
                    let tt = max(0, t - p.delay)
                    let y = -20 + tt * p.speed * size.height
                    guard y < size.height + 20 else { continue }
                    let x = p.x * size.width + sin(tt * 3 + p.spin) * 18
                    var g = gc
                    g.translateBy(x: x, y: y)
                    g.rotate(by: .radians(tt * p.spin))
                    g.fill(Path(CGRect(x: -4, y: -6, width: 8, height: 12)), with: .color(p.color))
                }
            }
        }
        .allowsHitTesting(false)
        .ignoresSafeArea()
    }
}
