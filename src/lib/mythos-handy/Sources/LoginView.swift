// Anmeldung mit dem Mythos-Konto. Registrieren und Passwort vergessen laufen über die Website.
import SwiftUI

struct LoginView: View {
    @EnvironmentObject private var backend: Backend
    @State private var email = ""
    @State private var password = ""
    @State private var working = false
    @State private var error: String?
    @State private var web: WebPage?
    @FocusState private var field: Field?

    private enum Field { case email, password }

    var body: some View {
        ScrollView {
            VStack(spacing: 28) {
                VStack(spacing: 12) {
                    Image("Logo")
                        .resizable()
                        .scaledToFit()
                        .frame(width: 78, height: 78)
                        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                    Text("Mythos AI").font(.system(size: 38, weight: .semibold, design: .serif))
                    Text("Melde dich mit deinem Mythos-Konto an.").foregroundStyle(.secondary)
                }
                .padding(.top, 72)

                if backend.firebaseKey != nil {
                    VStack(spacing: 18) {
                        Button { google() } label: {
                            HStack(spacing: 10) {
                                Image(systemName: "globe").font(.system(size: 17, weight: .medium))
                                Text("Weiter mit Google").bold()
                            }
                            .frame(maxWidth: .infinity, minHeight: 54)
                            .contentShape(Capsule())
                        }
                        .buttonStyle(PressStyle())
                        .glass(Capsule(), interactive: true)
                        .disabled(working)
                        Text("oder mit E-Mail").font(.footnote).foregroundStyle(.secondary)
                    }
                }

                VStack(spacing: 12) {
                    TextField("E-Mail", text: $email)
                        .textContentType(.username)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                        .focused($field, equals: .email)
                        .submitLabel(.next)
                        .onSubmit { field = .password }
                        .loginField()
                    SecureField("Passwort", text: $password)
                        .textContentType(.password)
                        .focused($field, equals: .password)
                        .submitLabel(.go)
                        .onSubmit(signIn)
                        .loginField()

                    if let error {
                        Label(error, systemImage: "exclamationmark.circle")
                            .font(.footnote)
                            .foregroundStyle(.red)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    Button(action: signIn) {
                        HStack {
                            if working { ProgressView().tint(Theme.onAccent) }
                            Text(working ? "Anmelden …" : "Anmelden").bold()
                        }
                        .frame(maxWidth: .infinity, minHeight: 54)
                        .contentShape(Capsule())
                    }
                    .buttonStyle(PressStyle())
                    .foregroundStyle(Theme.onAccent)
                    .glass(Capsule(), tint: Theme.accent, interactive: true)
                    .padding(.top, 6)
                    .disabled(working || email.isEmpty || password.isEmpty)
                    .opacity(email.isEmpty || password.isEmpty ? 0.6 : 1)
                }

                HStack(spacing: 20) {
                    Button("Konto erstellen") { if backend.firebaseKey != nil { onWeb(signup: true) } else { web = WebPage(title: "Konto erstellen", path: "/auth?mode=signup") } }
                    Button("Passwort vergessen?") { web = WebPage(title: "Passwort", path: "/reset-password") }
                }
                .font(.subheadline)
            }
            .padding(.horizontal, 24)
            .frame(maxWidth: 460)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.background.ignoresSafeArea())
        .task { await backend.loadLoginConfig() }
        .sheet(item: $web) { page in
            WebSheet(page: page)
        }
        .onChange(of: web) { _, page in
            // Nach Registrierung auf der Website: zurück und hier anmelden.
            if page == nil, email.isEmpty { field = .email }
        }
    }

    private func google() {
        guard !working else { return }
        working = true
        error = nil
        field = nil
        Task {
            do { try await backend.signInWithGoogle() } catch { self.error = error.localizedDescription }
            working = false
        }
    }

    private func onWeb(signup: Bool) {
        guard !working else { return }
        working = true
        error = nil
        field = nil
        Task {
            do { try await backend.signInOnWeb(signup: signup) } catch { self.error = error.localizedDescription }
            working = false
        }
    }

    private func signIn() {
        guard !working, !email.isEmpty, !password.isEmpty else { return }
        working = true
        error = nil
        field = nil
        Task {
            do { try await backend.signIn(email: email.trimmingCharacters(in: .whitespaces), password: password) }
            catch { self.error = error.localizedDescription }
            working = false
        }
    }
}

private extension View {
    func loginField() -> some View {
        padding(.horizontal, 20)
            .frame(minHeight: 54)
            .glass(Capsule())
    }
}

/// Seite der Website in einem Blatt (nutzt die bestehende WebTab-Hülle).
struct WebPage: Identifiable, Equatable {
    let title: String
    let path: String
    var id: String { path }
}

struct WebSheet: View {
    let page: WebPage
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            // UIKit (keyboardLayoutGuide) allein schiebt den Inhalt über die Tastatur.
            WebTab(url: Config.page(page.path), scrollable: true)
                .ignoresSafeArea(.keyboard, edges: .bottom)
                .navigationTitle(page.title)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) { Button("Fertig") { dismiss() } }
                }
        }
    }
}
