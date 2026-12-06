// Shared website experience; UIKit owns keyboard resizing, not SwiftUI and WebKit together.
import SwiftUI

@main
struct MythosHandyApp: App {
    var body: some Scene {
        WindowGroup {
            RootView()
        }
    }
}

private let siteBase = URL(string: "__SITE__")!

struct RootView: View {
    var body: some View {
        WebTab(url: siteBase.appendingPathComponent("app"))
            .ignoresSafeArea(.keyboard, edges: .bottom)
    }
}
