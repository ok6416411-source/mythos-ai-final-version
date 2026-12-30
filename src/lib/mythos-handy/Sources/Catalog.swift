// Connector-Verzeichnis wie auf der Website (offizielle Connectoren). Die Liste kommt beim Bauen aus
// src/lib/connectorCatalog.ts (Resources/connectors.json), damit App und Website nie auseinanderlaufen.
import SwiftUI

struct CatalogEntry: Decodable, Identifiable, Hashable {
    let id: String
    let name: String
    let desc: String
    let url: String
    let category: String
    /// oauth = Anmeldung per Klick · open = ohne Konto · token = Zugangs-Token · manual = eigener OAuth-Zugang nötig
    let mode: String
    var featured: Bool?
    var tokenHint: String?
    var tokenUrl: String?
    /// Anbieter ohne Registrierung: Anmeldung über die Mythos-App, sobald ein Admin sie freigeschaltet hat.
    var app: String?

    var badge: String? {
        switch mode {
        case "open": return "ohne Konto"
        case "token": return "Token"
        case "manual": return "nur Website"
        default: return nil
        }
    }

    static let all: [CatalogEntry] = {
        guard let url = Bundle.main.url(forResource: "connectors", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let list = try? JSONDecoder().decode([CatalogEntry].self, from: data), !list.isEmpty else {
            return fallback
        }
        return list
    }()

    static let categories = ["Produktivität", "Entwicklung", "Design", "Wissen & Suche", "Daten & KI", "Zahlungen"]

    /// Falls die Resource fehlt (z. B. alter ZIP-Export): wenigstens die beliebtesten.
    private static let fallback: [CatalogEntry] = [
        CatalogEntry(id: "notion", name: "Notion", desc: "Seiten und Datenbanken durchsuchen und bearbeiten.", url: "https://mcp.notion.com/mcp", category: "Produktivität", mode: "oauth", featured: true),
        CatalogEntry(id: "linear", name: "Linear", desc: "Tickets und Projekte.", url: "https://mcp.linear.app/mcp", category: "Produktivität", mode: "oauth"),
        CatalogEntry(id: "canva", name: "Canva", desc: "Designs erstellen und bearbeiten.", url: "https://mcp.canva.com/mcp", category: "Design", mode: "oauth", featured: true),
        CatalogEntry(id: "context7", name: "Context7", desc: "Aktuelle Doku zu Bibliotheken.", url: "https://mcp.context7.com/mcp", category: "Wissen & Suche", mode: "open", featured: true),
        CatalogEntry(id: "deepwiki", name: "DeepWiki", desc: "Fragen zu GitHub-Projekten.", url: "https://mcp.deepwiki.com/mcp", category: "Wissen & Suche", mode: "open"),
    ]

    static func same(_ a: String, _ b: String) -> Bool {
        func norm(_ s: String) -> String { s.trimmingCharacters(in: .whitespaces).lowercased().replacingOccurrences(of: "/+$", with: "", options: .regularExpression) }
        return norm(a) == norm(b)
    }
}

/// Verzeichnis: Suche, Kategorien, ein Tipp zum Verbinden.
struct ConnectorDirectoryView: View {
    @EnvironmentObject private var connectors: ConnectorStore
    let query: String
    @Binding var tokenFor: CatalogEntry?
    @Binding var manualInfo: CatalogEntry?
    @State private var category = "Beliebt"
    @State private var busy: String?

    private var filters: [String] { ["Beliebt", "Alle"] + CatalogEntry.categories }

    private var list: [CatalogEntry] {
        let q = query.trimmingCharacters(in: .whitespaces).lowercased()
        var l = CatalogEntry.all
        if !q.isEmpty {
            l = l.filter { $0.name.lowercased().contains(q) || $0.desc.lowercased().contains(q) || $0.category.lowercased().contains(q) }
        } else if category == "Beliebt" {
            l = l.filter { $0.featured == true || $0.mode == "open" }
        } else if category != "Alle" {
            l = l.filter { $0.category == category }
        }
        return l
    }

    var body: some View {
        Section {
            if query.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(filters, id: \.self) { f in
                            Button { withAnimation(.snappy) { category = f } } label: {
                                Text(f).font(.subheadline.weight(.medium))
                                    .padding(.horizontal, 14).padding(.vertical, 7)
                                    .foregroundStyle(category == f ? Theme.onAccent : .primary)
                                    .background(category == f ? Theme.accent : Theme.selected, in: Capsule())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                    .padding(.vertical, 2)
                }
                .listRowInsets(EdgeInsets(top: 8, leading: 14, bottom: 8, trailing: 14))
            }
            ForEach(list) { entry in row(entry) }
            if list.isEmpty {
                Text("Nichts gefunden. Über „Eigenen Connector hinzufügen“ geht jede MCP-Adresse.")
                    .font(.footnote).foregroundStyle(.secondary)
            }
        } header: {
            Text("Verzeichnis · \(CatalogEntry.all.count) Connectoren")
        }
        .task { await connectors.loadApps() }
    }

    private func row(_ e: CatalogEntry) -> some View {
        let added = connectors.items.first { CatalogEntry.same($0.url, e.url) }
        let app = e.app != nil && connectors.viaApp(e.url)
        return Button {
            guard added == nil, busy == nil else { return }
            if app {
                busy = e.id
                Haptics.tap()
                Task {
                    _ = await connectors.add(url: e.url, name: e.name, apiKey: "", viaApp: true)
                    busy = nil
                }
                return
            }
            switch e.mode {
            case "token": tokenFor = e
            case "manual": manualInfo = e
            default:
                busy = e.id
                Haptics.tap()
                Task {
                    _ = await connectors.add(url: e.url, name: e.name, apiKey: "")
                    busy = nil
                }
            }
        } label: {
            HStack(spacing: 12) {
                ConnectorLogo(url: e.url, name: e.name, size: 38)
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 6) {
                        Text(e.name).foregroundStyle(.primary)
                        if let b = app ? nil : e.badge {
                            Text(b).font(.caption2.weight(.semibold))
                                .padding(.horizontal, 6).padding(.vertical, 2)
                                .foregroundStyle(e.mode == "manual" ? Color.secondary : Theme.accent)
                                .background((e.mode == "manual" ? Color.secondary : Theme.accent).opacity(0.14), in: Capsule())
                        }
                    }
                    Text(e.desc).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                }
                Spacer(minLength: 6)
                if busy == e.id {
                    ProgressView()
                } else if added != nil {
                    Image(systemName: "checkmark.circle.fill").font(.title3).foregroundStyle(.green)
                } else {
                    Image(systemName: e.mode == "manual" && !app ? "info.circle" : "plus.circle.fill")
                        .font(.title3)
                        .foregroundStyle(e.mode == "manual" && !app ? Color.secondary : Theme.accent)
                }
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// Connectoren mit Zugangs-Token (z. B. GitHub): Hinweis, Link zum Erstellen, Feld zum Einfügen.
struct TokenSheet: View {
    @EnvironmentObject private var connectors: ConnectorStore
    @Environment(\.dismiss) private var dismiss
    let entry: CatalogEntry
    @State private var token = ""
    @State private var saving = false

    var body: some View {
        NavigationStack {
            MatteForm {
                Section {
                    HStack(spacing: 12) {
                        ConnectorLogo(url: entry.url, name: entry.name, size: 42)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(entry.name).font(.headline)
                            Text(entry.desc).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
                Section {
                    SecureField("Token einfügen", text: $token)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    if let link = entry.tokenUrl.flatMap(URL.init(string:)) {
                        Link(destination: link) { Label("Token erstellen", systemImage: "arrow.up.right.square") }
                    }
                } footer: {
                    Text(entry.tokenHint ?? "Zugangs-Token des Anbieters.")
                }
            }
            .matteList()
            .navigationTitle("Verbinden")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Abbrechen") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if saving { ProgressView() } else {
                        Button("Verbinden") {
                            saving = true
                            Task {
                                let ok = await connectors.add(url: entry.url, name: entry.name, apiKey: token)
                                saving = false
                                if ok { dismiss() }
                            }
                        }
                        .disabled(token.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}
