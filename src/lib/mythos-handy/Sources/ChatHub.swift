// Mehrere Chats gleichzeitig: Antwortet Mythos gerade, wird diese Unterhaltung beim Wechseln beiseitegelegt und
// arbeitet unsichtbar weiter. Sichtbar ist immer genau ein ChatStore.
import Foundation

@MainActor
final class ChatHub: ObservableObject {
    /// Die Unterhaltung, die gerade auf dem Bildschirm steht.
    @Published private(set) var chat = ChatStore()
    /// Unterhaltungen, in denen Mythos im Hintergrund weiterarbeitet.
    @Published private(set) var parked: [ChatStore] = []

    init() { chat.hub = self }

    func holds(_ id: String) -> Bool { parked.contains { $0.currentId == id } }
    func isWorking(_ id: String) -> Bool { (chat.busy && chat.currentId == id) || holds(id) }

    /// Anderen Chat zeigen; die laufende Antwort geht dabei nicht verloren.
    func show(_ id: String) async {
        if let store = parked.first(where: { $0.currentId == id }) { swap(to: store); return }
        let store = ChatStore()
        swap(to: store)
        await store.open(id)
    }

    /// Leerer neuer Chat, während im alten noch gearbeitet wird.
    func fresh() -> ChatStore {
        let store = ChatStore()
        swap(to: store)
        return store.newChat()
    }

    func stop(_ id: String) { parked.first { $0.currentId == id }?.stop() }

    private func swap(to store: ChatStore) {
        guard store !== chat else { return }
        let old = chat
        store.adopt(from: old)
        store.hub = self
        parked.removeAll { $0 === store }
        old.leave(parked: old.busy)
        if old.busy {
            parked.append(old)
            Task { [weak self] in
                while old.busy { try? await Task.sleep(nanoseconds: 300_000_000) }
                guard let self, self.parked.contains(where: { $0 === old }) else { return }
                self.parked.removeAll { $0 === old }
                // Titel und Reihenfolge haben sich geändert.
                await self.chat.loadConversations()
            }
        }
        chat = store
    }
}
