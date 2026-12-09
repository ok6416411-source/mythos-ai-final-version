import SwiftUI
import WebKit

struct WebTab: UIViewControllerRepresentable {
    let url: URL
    /// Normale Webseiten (z. B. Datenschutz) scrollen; die Web-App scrollt selbst.
    var scrollable = false

    func makeUIViewController(context: Context) -> MythosWebController {
        MythosWebController(url: url, scrollable: scrollable)
    }

    func updateUIViewController(_ controller: MythosWebController, context: Context) {}
}

final class MythosWebController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private let url: URL
    private let scrollable: Bool
    private var webView: WKWebView?
    private let status = UIStackView()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let message = UILabel()
    private let retry = UIButton(type: .system)

    init(url: URL, scrollable: Bool = false) {
        self.url = url
        self.scrollable = scrollable
        super.init(nibName: nil, bundle: nil)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not supported") }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.websiteDataStore = .default()
        config.userContentController.addUserScript(WKUserScript(source: """
            document.documentElement.dataset.nativeApp = 'ios';
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let webView = WKWebView(frame: .zero, configuration: config)
        self.webView = webView
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = scrollable
        webView.scrollView.isScrollEnabled = scrollable
        webView.isOpaque = false
        webView.backgroundColor = .systemBackground
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        // One resize owner: pins the web content above the keyboard, without moving its header.
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            webView.bottomAnchor.constraint(equalTo: view.keyboardLayoutGuide.topAnchor)
        ])
        status.axis = .vertical
        status.alignment = .center
        status.spacing = 12
        status.translatesAutoresizingMaskIntoConstraints = false
        message.text = "Mythos AI wird geladen …"
        message.textColor = .secondaryLabel
        message.numberOfLines = 0
        message.textAlignment = .center
        retry.setTitle("Erneut versuchen", for: .normal)
        retry.addTarget(self, action: #selector(reload), for: .touchUpInside)
        retry.isHidden = true
        [spinner, message, retry].forEach { status.addArrangedSubview($0) }
        view.addSubview(status)
        NSLayoutConstraint.activate([
            status.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            status.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            status.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, multiplier: 0.85)
        ])
        spinner.startAnimating()
        webView.load(URLRequest(url: url))
    }

    @objc private func reload() {
        retry.isHidden = true
        message.text = "Mythos AI wird geladen …"
        spinner.startAnimating()
        webView?.load(URLRequest(url: url))
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        status.isHidden = true
        spinner.stopAnimating()
    }

    private func showError(_ error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else { return }
        spinner.stopAnimating()
        message.text = "Mythos AI konnte nicht geladen werden. Prüfe deine Internetverbindung."
        retry.isHidden = false
        status.isHidden = false
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        showError(error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        showError(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        guard let target = navigationAction.request.url else { return nil }
        if target.host == url.host {
            webView.load(navigationAction.request)
        } else if ["https", "http", "mailto"].contains(target.scheme ?? "") {
            UIApplication.shared.open(target)
        }
        return nil
    }
}
