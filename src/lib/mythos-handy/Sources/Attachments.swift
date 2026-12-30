// Anhänge: Fotos, Videos, Kamera und Dateien. Werden wie auf der Website in den Speicher „chat-uploads“
// hochgeladen (Ordner = eigene Nutzer-ID) und als Bild/Video/Datei an die KI geschickt.
import AVFoundation
import ImageIO
import PhotosUI
import SwiftUI
import UIKit
import UniformTypeIdentifiers

/// Ein Anhang im Eingabefeld, solange er hochgeladen wird.
struct PendingAttachment: Identifiable, Equatable {
    let id = UUID()
    var name: String
    var mime: String
    var preview: UIImage?
    var uploaded: ChatAttachment?
    var failed: String?
    /// 0…1, sobald wirklich hochgeladen wird (vorher wird die Datei verkleinert).
    var progress: Double?
    /// Eingefügter Text: bleibt auf dem Gerät und geht mit der Nachricht raus, ohne Upload.
    var pasted: String?

    var uploading: Bool { uploaded == nil && failed == nil && pasted == nil }
    var ready: Bool { uploaded != nil || pasted != nil }
    var isImage: Bool { mime.hasPrefix("image/") }
    var isVideo: Bool { mime.hasPrefix("video/") }
}

/// Meldet, wie viel eines Uploads schon draußen ist (höchstens in Prozent-Schritten).
private final class UploadProgress: NSObject, URLSessionTaskDelegate {
    private let report: (Double) -> Void
    private var last = -1

    init(_ report: @escaping (Double) -> Void) { self.report = report }

    func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64, totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
        guard totalBytesExpectedToSend > 0 else { return }
        let percent = Int(Double(totalBytesSent) / Double(totalBytesExpectedToSend) * 100)
        guard percent != last else { return }
        last = percent
        report(Double(percent) / 100)
    }
}

enum Uploader {
    static let maxBytes = 50 * 1024 * 1024

    /// Lädt Daten in den eigenen Upload-Ordner und gibt die öffentliche Adresse zurück.
    static func upload(_ data: Data, name: String, mime: String, progress: ((Double) -> Void)? = nil) async throws -> ChatAttachment {
        guard data.count <= maxBytes else { throw APIError(message: "Die Datei ist zu groß (höchstens 50 MB).") }
        guard let uid = await Backend.shared.session?.userId else { throw APIError(message: "Bitte melde dich an.", status: 401) }
        let safe = name.replacingOccurrences(of: "[^A-Za-z0-9._-]", with: "_", options: .regularExpression).suffix(80)
        let path = "\(uid)/\(Int(Date().timeIntervalSince1970 * 1000))-\(safe.isEmpty ? "datei" : String(safe))"
        var req = URLRequest(url: Config.api("/storage/v1/object/chat-uploads/" + path))
        req.httpMethod = "POST"
        req.timeoutInterval = 120
        req.setValue(Config.supabaseKey, forHTTPHeaderField: "apikey")
        req.setValue("Bearer \(try await Backend.shared.accessToken())", forHTTPHeaderField: "Authorization")
        req.setValue(mime, forHTTPHeaderField: "Content-Type")
        req.setValue("max-age=31536000", forHTTPHeaderField: "Cache-Control")
        let (body, response) = try await URLSession.shared.upload(for: req, from: data, delegate: progress.map { UploadProgress($0) })
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let text = String(data: body, encoding: .utf8) ?? ""
            throw APIError(message: status == 413 || text.contains("size") ? "Die Datei ist zu groß." : "Hochladen fehlgeschlagen (\(status)).", status: status)
        }
        return ChatAttachment(url: Config.supabaseURL + "/storage/v1/object/public/chat-uploads/" + path, name: name, mime: mime)
    }

    /// Foto direkt aus den Dateidaten verkleinern – im Hintergrund, ohne das volle Bild in den Speicher zu laden.
    static func shrink(_ data: Data) async -> (image: UIImage, jpeg: Data)? {
        await Task.detached(priority: .userInitiated) {
            guard let source = CGImageSourceCreateWithData(data as CFData, [kCGImageSourceShouldCache: false] as CFDictionary),
                  let small = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                      kCGImageSourceCreateThumbnailFromImageAlways: true,
                      kCGImageSourceCreateThumbnailWithTransform: true,
                      kCGImageSourceShouldCacheImmediately: true,
                      kCGImageSourceThumbnailMaxPixelSize: 1600,
                  ] as CFDictionary) else { return nil }
            let image = UIImage(cgImage: small)
            guard let jpeg = image.jpegData(compressionQuality: 0.76) else { return nil }
            return (image, jpeg)
        }.value
    }

    /// Video vor dem Hochladen auf 720p bringen: aus 100 MB werden meist unter 15. Klappt das nicht, geht das Original raus.
    static func shrinkVideo(_ url: URL) async -> URL {
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard size > 6 * 1024 * 1024,
              let export = AVAssetExportSession(asset: AVURLAsset(url: url), presetName: AVAssetExportPreset1280x720) else { return url }
        let target = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".mp4")
        export.outputURL = target
        export.outputFileType = .mp4
        export.shouldOptimizeForNetworkUse = true
        await export.export()
        let small = (try? target.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        guard export.status == .completed, small > 0, small < size else {
            try? FileManager.default.removeItem(at: target)
            return url
        }
        return target
    }

    /// Zwölf Momente aus einem Video als ein Bild mit Zeitangaben, dazu das erste Bild für die Vorschau.
    static func stills(_ url: URL) async -> (sheet: Data, first: UIImage)? {
        await Task.detached(priority: .userInitiated) {
            let asset = AVURLAsset(url: url)
            guard let length = try? await asset.load(.duration).seconds, length.isFinite, length > 0 else { return nil }
            let maker = AVAssetImageGenerator(asset: asset)
            maker.appliesPreferredTrackTransform = true
            maker.maximumSize = CGSize(width: 400, height: 400)
            var shots: [(time: Double, image: UIImage)] = []
            for i in 0..<12 {
                let t = length * (Double(i) + 0.5) / 12
                if let shot = try? await maker.image(at: CMTime(seconds: t, preferredTimescale: 600)) { shots.append((t, UIImage(cgImage: shot.image))) }
            }
            guard let first = shots.first?.image else { return nil }
            let cell = first.size
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1
            let sheet = UIGraphicsImageRenderer(size: CGSize(width: cell.width * 4, height: cell.height * 3), format: format).image { ctx in
                for (i, shot) in shots.enumerated() {
                    let origin = CGPoint(x: CGFloat(i % 4) * cell.width, y: CGFloat(i / 4) * cell.height)
                    shot.image.draw(in: CGRect(origin: origin, size: cell))
                    UIColor.black.withAlphaComponent(0.65).setFill()
                    ctx.fill(CGRect(x: origin.x, y: origin.y, width: 64, height: 22))
                    let label = String(format: "%.1f s", shot.time) as NSString
                    label.draw(at: CGPoint(x: origin.x + 6, y: origin.y + 2), withAttributes: [.font: UIFont.boldSystemFont(ofSize: 15), .foregroundColor: UIColor.white])
                }
            }
            guard let jpeg = sheet.jpegData(compressionQuality: 0.8) else { return nil }
            return (jpeg, first)
        }.value
    }

    /// Fotos auf höchstens 1600 px verkleinern: lädt viel schneller hoch, die KI sieht trotzdem alles.
    static func jpeg(_ image: UIImage) -> Data? {
        let maxSide: CGFloat = 1600
        let size = image.size
        let scale = min(1, maxSide / max(size.width, size.height))
        let target = CGSize(width: (size.width * scale).rounded(), height: (size.height * scale).rounded())
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let resized = UIGraphicsImageRenderer(size: target, format: format).image { _ in
            image.draw(in: CGRect(origin: .zero, size: target))
        }
        return resized.jpegData(compressionQuality: 0.76)
    }

    static func mime(for url: URL) -> String {
        UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
    }

    static func thumbnail(_ image: UIImage) -> UIImage {
        let side: CGFloat = 160
        let scale = side / max(1, min(image.size.width, image.size.height))
        let target = CGSize(width: image.size.width * scale, height: image.size.height * scale)
        return UIGraphicsImageRenderer(size: target).image { _ in image.draw(in: CGRect(origin: .zero, size: target)) }
    }
}

/// Video aus der Mediathek als Datei (große Videos nicht in den Speicher laden).
struct PickedMovie: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(contentType: .movie) { movie in
            SentTransferredFile(movie.url)
        } importing: { received in
            let target = FileManager.default.temporaryDirectory
                .appendingPathComponent(UUID().uuidString + "." + (received.file.pathExtension.isEmpty ? "mov" : received.file.pathExtension))
            try FileManager.default.copyItem(at: received.file, to: target)
            return PickedMovie(url: target)
        }
    }
}

/// Kamera (UIKit), weil SwiftUI keine eigene Kamera-Ansicht hat.
struct CameraPicker: UIViewControllerRepresentable {
    let onImage: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let picker = UIImagePickerController()
        picker.sourceType = UIImagePickerController.isSourceTypeAvailable(.camera) ? .camera : .photoLibrary
        picker.delegate = context.coordinator
        return picker
    }

    func updateUIViewController(_ controller: UIImagePickerController, context: Context) {}

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        let parent: CameraPicker
        init(_ parent: CameraPicker) { self.parent = parent }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { parent.onImage(image) }
            parent.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { parent.dismiss() }
    }
}

/// Anhänge im Eingabefeld: Vorschau, Fortschritt, Entfernen.
struct AttachmentStrip: View {
    @Binding var items: [PendingAttachment]

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(items) { item in
                    ZStack(alignment: .topTrailing) {
                        Group {
                            if let preview = item.preview {
                                Image(uiImage: preview).resizable().scaledToFill()
                            } else {
                                VStack(spacing: 4) {
                                    Image(systemName: item.isVideo ? "film" : item.pasted != nil ? "doc.plaintext" : "doc.text").font(.title3)
                                    Text(item.name).font(.caption2).lineLimit(2).multilineTextAlignment(.center)
                                }
                                .padding(6)
                                .foregroundStyle(.secondary)
                            }
                        }
                        .frame(width: 64, height: 64)
                        .background(Theme.bubble)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay {
                            if item.failed != nil {
                                RoundedRectangle(cornerRadius: 18, style: .continuous).fill(.black.opacity(0.5))
                                Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.yellow)
                            } else if !item.ready {
                                RoundedRectangle(cornerRadius: 18, style: .continuous).fill(.black.opacity(0.45))
                                if let p = item.progress {
                                    Circle().stroke(.white.opacity(0.25), lineWidth: 3).frame(width: 40, height: 40)
                                    Circle().trim(from: 0, to: max(0.02, p))
                                        .stroke(.white, style: StrokeStyle(lineWidth: 3, lineCap: .round))
                                        .rotationEffect(.degrees(-90))
                                        .frame(width: 40, height: 40)
                                        .animation(.linear(duration: 0.2), value: p)
                                    Text("\(Int(p * 100)) %").font(.system(size: 11, weight: .semibold)).monospacedDigit().foregroundStyle(.white)
                                } else {
                                    ProgressView().tint(.white)
                                }
                            }
                        }
                        Button {
                            withAnimation(.snappy) { items.removeAll { $0.id == item.id } }
                        } label: {
                            Image(systemName: "xmark")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundStyle(.white)
                                .frame(width: 20, height: 20)
                                .background(Circle().fill(.black.opacity(0.7)))
                        }
                        .offset(x: 5, y: -5)
                        .accessibilityLabel("Anhang entfernen")
                    }
                    .padding(.top, 5)
                }
            }
            .padding(.horizontal, 4)
        }
    }
}
