import SwiftUI

@main
struct ForgeApp: App {
    @State private var store = Store(demo: Demo.on)
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(store)
                .tint(Theme.ember)
                .onAppear { KeepAwake.apply() }
                .onChange(of: phase) { _, now in
                    if now == .active {
                        store.checkStreak()
                        KeepAwake.apply()
                        Haptics.enabled = store.s.profile.haptics
                    }
                }
        }
    }
}

struct RootView: View {
    @Environment(Store.self) private var store
    @State private var tab = Demo.startTab

    var body: some View {
        Group {
            if !store.s.onboarded {
                OnboardingView()
                    .transition(.opacity)
            } else {
                TabView(selection: $tab) {
                    PathView().tag(0).tabItem { Label("Pfad", systemImage: "map.fill") }
                    QuestsView().tag(1).tabItem { Label("Quests", systemImage: "target") }
                    ProgressScreen().tag(2).tabItem { Label("Fortschritt", systemImage: "chart.line.uptrend.xyaxis") }
                    NutritionView().tag(3).tabItem { Label("Ernährung", systemImage: "fork.knife") }
                    ProfileView().tag(4).tabItem { Label("Profil", systemImage: "person.crop.circle.fill") }
                }
                .transition(.opacity)
            }
        }
        .animation(.easeInOut(duration: 0.35), value: store.s.onboarded)
        .overlay { Demo.overlay() }
    }
}
