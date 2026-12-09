// Einstellungen: Konto, Modell, Wetter, Darstellung und Links zur Website für Konto und Recht.
import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var backend: Backend
    @EnvironmentObject private var chat: ChatStore
    @EnvironmentObject private var remote: RemoteStore
    @AppStorage("mythos.appearance") private var appearance = "system"
    @AppStorage(WeatherPrefs.locationKey) private var useLocation = false
    @State private var place = WeatherPrefs.place
    @State private var web: WebPage?
    @State private var confirmLogout = false

    private var version: String {
        (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String) ?? "–"
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Konto") {
                    LabeledContent("Angemeldet als", value: backend.session?.email ?? "–")
                    Button { web = WebPage(title: "Konto & Tarif", path: "/settings/tarif") } label: {
                        Label("Konto & Tarif", systemImage: "person.crop.circle")
                    }
                }

                Section {
                    Picker("Modell", selection: $chat.model) {
                        ForEach(modelOptions) { option in
                            VStack(alignment: .leading) {
                                Text(option.name)
                                Text(option.note).font(.caption).foregroundStyle(.secondary)
                            }
                            .tag(option.id)
                        }
                    }
                    .pickerStyle(.navigationLink)
                } header: {
                    Text("KI")
                } footer: {
                    Text("Pro-Modelle brauchen den Pro-Tarif.")
                }

                Section {
                    TextField("Ort, z. B. Berlin", text: $place)
                        .textContentType(.addressCity)
                        .submitLabel(.done)
                        .onSubmit { WeatherPrefs.place = place }
                    Toggle("Standort für Wetter nutzen", isOn: Binding(get: { useLocation }, set: { on in
                        if on {
                            Task {
                                let ok = await LocationOnce.shared.requestPermission()
                                useLocation = ok
                            }
                        } else {
                            useLocation = false
                        }
                    }))
                } header: {
                    Text("Wetter")
                } footer: {
                    Text("Frag einfach „Wie wird das Wetter morgen?“. Ohne Ort in der Frage nimmt Mythos diesen Ort oder, wenn erlaubt, deinen ungefähren Standort (auf ~1 km gerundet).")
                }
                .onChange(of: place) { value in WeatherPrefs.place = value }

                Section("Darstellung") {
                    Picker("Design", selection: $appearance) {
                        Text("System").tag("system")
                        Text("Hell").tag("light")
                        Text("Dunkel").tag("dark")
                    }
                    .pickerStyle(.segmented)
                }

                Section("Mythos Code") {
                    LabeledContent("PC", value: remote.paired ? (remote.online ? "Online" : "Gekoppelt") : "Nicht gekoppelt")
                }

                Section("Mehr") {
                    Link(destination: Config.page("/")) { Label("Website öffnen", systemImage: "safari") }
                    Button { web = WebPage(title: "Datenschutz", path: "/datenschutz") } label: { Label("Datenschutz", systemImage: "hand.raised") }
                    Button { web = WebPage(title: "Impressum", path: "/impressum") } label: { Label("Impressum", systemImage: "doc.text") }
                }

                Section {
                    Button("Abmelden", role: .destructive) { confirmLogout = true }
                } footer: {
                    Text("Mythos AI \(version) · Konto löschen geht unter Konto & Tarif.")
                        .frame(maxWidth: .infinity)
                        .padding(.top, 8)
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("Einstellungen")
            .sheet(item: $web) { page in WebSheet(page: page) }
            .confirmationDialog("Abmelden?", isPresented: $confirmLogout, titleVisibility: .visible) {
                Button("Abmelden", role: .destructive) {
                    Task {
                        chat.newChat()
                        await backend.signOut()
                    }
                }
            }
        }
        .onAppear { place = WeatherPrefs.place }
    }
}
