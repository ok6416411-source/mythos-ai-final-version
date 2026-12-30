// Freunde einladen wie auf der Website: eigener Link (nur mit Pro), Freunde bekommen 7 Tage Light,
// man selbst 7 Tage Pro je Freund. Code und Zähler kommen direkt aus Supabase.
import SwiftUI

struct InviteView: View {
    @State private var code: String?
    @State private var count = 0
    @State private var bonusDays = 0
    @State private var problem: String?
    @State private var loading = true
    @State private var copied = false

    private var link: URL? {
        guard let code else { return nil }
        var c = URLComponents(url: Config.site.appendingPathComponent("auth"), resolvingAgainstBaseURL: false)
        c?.queryItems = [URLQueryItem(name: "ref", value: code)]
        return c?.url
    }

    var body: some View {
        MatteList {
            Section {
                VStack(alignment: .leading, spacing: 10) {
                    Image(systemName: "gift.fill").font(.system(size: 34)).foregroundStyle(Theme.accent)
                    Text("Freunde einladen").font(.title2.weight(.semibold))
                    Text("Teile deinen Link. Deine Freunde bekommen 7 Tage Light, du bekommst für jeden 7 Tage Pro gratis.")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                .padding(.vertical, 6)
            }
            if loading {
                Section { HStack { Spacer(); ProgressView(); Spacer() } }
            } else if let link {
                Section("Dein Link") {
                    Text(link.absoluteString).font(.callout.monospaced()).textSelection(.enabled).lineLimit(2)
                    ShareLink(item: link, message: Text("Probier Mythos AI aus – mit meinem Link bekommst du 7 Tage Light gratis:")) {
                        SettingLabel("Link teilen", "square.and.arrow.up")
                    }
                    Button {
                        UIPasteboard.general.string = link.absoluteString
                        Haptics.success()
                        withAnimation(.snappy) { copied = true }
                        Task { try? await Task.sleep(for: .seconds(2)); withAnimation { copied = false } }
                    } label: {
                        HStack {
                            SettingLabel(copied ? "Kopiert" : "Link kopieren", copied ? "checkmark" : "doc.on.doc")
                            Spacer()
                        }
                        .contentTransition(.symbolEffect(.replace))
                    }
                }
                Section("Bisher") {
                    LabeledContent { Text("\(count)").monospacedDigit() } label: { SettingLabel("Eingeladene Freunde", "person.2") }
                    LabeledContent { Text("\(bonusDays) Tage").monospacedDigit() } label: { SettingLabel("Pro gratis verdient", "star") }
                }
            } else {
                Section {
                    Text(problem ?? "Einladungen sind gerade nicht verfügbar.").foregroundStyle(.secondary)
                }
            }
        }
        .matteList()
        .navigationTitle("Einladen")
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .refreshable { await load() }
    }

    private func load() async {
        defer { loading = false }
        if Demo.on { code = "MYTHOS42"; count = 3; bonusDays = 21; return }
        do {
            let data = try await Backend.shared.rest("rpc/get_invite_code", method: "POST", json: [String: Any]())
            let value = (try? JSONSerialization.jsonObject(with: data, options: .fragmentsAllowed)) as? String
            guard let value, !value.isEmpty else { problem = "Einladungslink konnte nicht geladen werden."; return }
            code = value
            if let uid = Backend.shared.session?.userId,
               let rows = try? await Backend.shared.rest("referrals?select=bonus_days&inviter_id=eq.\(uid)"),
               let list = try? JSONSerialization.jsonObject(with: rows) as? [[String: Any]] {
                count = list.count
                bonusDays = list.reduce(0) { $0 + (($1["bonus_days"] as? Int) ?? 0) }
            }
        } catch {
            // 404: Datenbank-Funktion fehlt noch · sonst lehnt sie ab, weil das Konto kein Pro hat.
            let status = (error as? APIError)?.status ?? 0
            problem = status == 404
                ? "Einladungen sind gleich da – der Server wird noch dafür eingerichtet."
                : status >= 400 && status < 500
                    ? "Einladen geht mit Pro. Hol dir Pro auf der Website, dann bekommst du hier deinen Link."
                    : "Einladungslink konnte nicht geladen werden. Bitte später nochmal versuchen."
        }
    }
}
