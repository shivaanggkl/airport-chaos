import Capacitor
import Foundation
import WebKit
import UIKit
#if AIRPORT_CHAOS_APP_STORE
import AirportChaosInternalAuth
#endif

private final class BackendSessionDelegate: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

@objc(SecureSessionHttpPlugin)
final class SecureSessionHttpPlugin: CAPInstancePlugin, CAPBridgedPlugin {
    let identifier = "SecureSessionHttpPlugin"
    let jsName = "SecureSessionHttp"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "request", returnType: CAPPluginReturnPromise)
    ]

#if AIRPORT_CHAOS_APP_STORE || AIRPORT_CHAOS_SANDBOX
    // Only local, top-level Capacitor documents may reach the native bridge.
    // The Google SDK uses its own WebView, without this bridge.
    override func shouldOverrideLoad(_ action: WKNavigationAction) -> NSNumber? {
        guard let url = action.request.url else { return true }
        if action.targetFrame?.isMainFrame == true && url.scheme == "capacitor" &&
            url.host == "localhost" && url.port == nil && url.user == nil && url.password == nil {
            return nil
        }
        if action.sourceFrame.isMainFrame && action.navigationType == .linkActivated &&
            (url.scheme == "https" || url.scheme == "mailto") {
            DispatchQueue.main.async { UIApplication.shared.open(url) }
        }
        return true
    }
#endif

#if AIRPORT_CHAOS_APP_STORE
    // Review sessions never read or update the device's normal staging or
    // production cookies. Only a fresh login through this jar can authenticate.
    private let reviewCookies = URLSessionConfiguration.ephemeral.httpCookieStorage
#endif

    @MainActor private var backendOrigin: URL? {
        guard let host = Bundle.main.object(forInfoDictionaryKey: "AirportChaosBackendHost") as? String,
              let url = URL(string: "https://\(host)"), url.host == host,
              url.port == nil, url.path.isEmpty || url.path == "/" else { return nil }
#if AIRPORT_CHAOS_APP_STORE
        guard host == "fly.vadensoftware.com", let review = NativePurchasePlugin.reviewSandbox else { return nil }
        if review { return URL(string: "https://airport-chaos-staging.onrender.com") }
#elseif AIRPORT_CHAOS_INTERNAL || AIRPORT_CHAOS_SANDBOX
        guard host == "airport-chaos-staging.onrender.com" else { return nil }
#endif
        return url
    }
    private let nativeOrigin = "capacitor://localhost"
    private let allowedMethods = Set(["GET", "POST"])

    @objc func request(_ call: CAPPluginCall) {
        Task { @MainActor in await self.send(call) }
    }

    @MainActor private func send(_ call: CAPPluginCall) async {
        guard let backendOrigin, let value = call.getString("url"), let url = URL(string: value),
              url.scheme == backendOrigin.scheme, url.host == backendOrigin.host,
              url.port == backendOrigin.port, url.user == nil, url.password == nil else {
            call.reject("Backend request origin rejected.")
            return
        }

        let method = call.getString("method", "GET").uppercased()
        guard allowedMethods.contains(method) else {
            call.reject("Backend request method rejected.")
            return
        }

        var request = URLRequest(url: url)
        request.httpMethod = method
        request.httpShouldHandleCookies = true
        request.setValue(nativeOrigin, forHTTPHeaderField: "Origin")
        if let headers = call.getObject("headers") {
            for name in ["Accept", "Content-Type", "X-Expected-Pilot"] {
                if let value = headers[name] as? String {
                    request.setValue(value, forHTTPHeaderField: name)
                } else if let value = headers[name.lowercased()] as? String {
                    request.setValue(value, forHTTPHeaderField: name)
                }
            }
        }
        if let body = call.getString("body") {
            request.httpBody = Data(body.utf8)
        }
        let timeoutMs = max(1_000, min(30_000, call.getInt("timeoutMs", 12_000)))
        request.timeoutInterval = TimeInterval(timeoutMs) / 1_000

#if AIRPORT_CHAOS_APP_STORE
        let generation = NativePurchasePlugin.storeGeneration
        let review = NativePurchasePlugin.reviewSandbox == true
        guard let jar = review ? reviewCookies : HTTPCookieStorage.shared,
              !review || jar !== HTTPCookieStorage.shared,
              url.path != "/api/store/apple/review" else {
            call.reject("Backend session unavailable.")
            return
        }
        // Never let a delayed response write to the next session. Apply
        // cookies ourselves only after checking the foreground generation.
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.urlCache = nil
        configuration.urlCredentialStorage = nil
        request.httpShouldHandleCookies = false
        for (name, value) in HTTPCookie.requestHeaderFields(with: jar.cookies(for: url) ?? []) {
            request.setValue(value, forHTTPHeaderField: name)
        }
#else
        let configuration = URLSessionConfiguration.default
        configuration.httpCookieStorage = .shared
        configuration.httpShouldSetCookies = true
#endif
        let session = URLSession(configuration: configuration, delegate: BackendSessionDelegate(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        do {
            let (data, response) = try await session.data(for: request)
            guard let response = response as? HTTPURLResponse else {
                call.reject("Invalid backend response.")
                return
            }

            let complete = {
#if AIRPORT_CHAOS_APP_STORE
                guard generation == NativePurchasePlugin.storeGeneration else {
                    call.reject("Backend session changed.")
                    return
                }
#endif
                var headers: [String: String] = [:]
                for (rawName, rawValue) in response.allHeaderFields {
                    let name = String(describing: rawName)
                    let lowerName = name.lowercased()
                    guard lowerName != "set-cookie" && lowerName != "set-cookie2" else { continue }
                    headers[name] = String(describing: rawValue)
                }
                call.resolve([
                    "status": response.statusCode,
                    "url": response.url?.absoluteString ?? url.absoluteString,
                    "headers": headers,
                    "body": String(data: data, encoding: .utf8) ?? ""
                ])
            }
#if AIRPORT_CHAOS_APP_STORE
            guard generation == NativePurchasePlugin.storeGeneration, response.url == url,
                  !(300...399).contains(response.statusCode) else {
                call.reject("Backend session changed.")
                return
            }
            self.persistResponseCookies(response, in: jar)
            if review { complete(); return }
#else
            self.persistResponseCookies(response, in: .shared)
#endif
            self.syncBackendCookiesToWebView(backendOrigin: backendOrigin, completion: complete)
        } catch {
            call.reject(error.localizedDescription)
        }
    }

    private func persistResponseCookies(_ response: HTTPURLResponse, in storage: HTTPCookieStorage) {
        guard let url = response.url else { return }
        var fields: [String: String] = [:]
        for (key, value) in response.allHeaderFields {
            fields[String(describing: key)] = String(describing: value)
        }
        let cookies = HTTPCookie.cookies(withResponseHeaderFields: fields, for: url)
        storage.setCookies(cookies, for: url, mainDocumentURL: nil)
    }

    private func syncBackendCookiesToWebView(backendOrigin: URL, completion: @escaping () -> Void) {
        let cookies = HTTPCookieStorage.shared.cookies(for: backendOrigin) ?? []
        guard !cookies.isEmpty else {
            DispatchQueue.main.async(execute: completion)
            return
        }
        let group = DispatchGroup()
        for cookie in cookies {
            group.enter()
            WKWebsiteDataStore.default().httpCookieStore.setCookie(cookie) {
                group.leave()
            }
        }
        group.notify(queue: .main, execute: completion)
    }
}

final class AirportChaosBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(SecureSessionHttpPlugin())
    }
}
