import Capacitor
import FirebaseCore
import FirebaseMessaging
import UIKit
import UserNotifications

// Installed before a cold-start tap, even when the web view is still loading.
public final class AirportPush: NSObject, UNUserNotificationCenterDelegate, MessagingDelegate {
    public static let shared = AirportPush()
    fileprivate weak var plugin: NativePushPlugin?
    fileprivate let configured = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist") != nil
    fileprivate var token: String?
    fileprivate let pendingKey = "airport.push.open"
    fileprivate let bindingKey = "airport.push.binding"

    public func install() {
        UNUserNotificationCenter.current().delegate = self
    }

    fileprivate func register() {
        guard configured else { return }
        if FirebaseApp.app() == nil {
            guard let path = Bundle.main.path(forResource: "GoogleService-Info", ofType: "plist"),
                  let options = FirebaseOptions(contentsOfFile: path),
                  options.bundleID == Bundle.main.bundleIdentifier else { return }
            FirebaseApp.configure(options: options)
        }
        Messaging.messaging().delegate = self
        UIApplication.shared.registerForRemoteNotifications()
    }

    public func registered(_ data: Data) {
        guard FirebaseApp.app() != nil else { return }
        Messaging.messaging().apnsToken = data
        Messaging.messaging().token { [weak self] value, _ in self?.update(value) }
    }

    public func messaging(_ messaging: Messaging, didReceiveRegistrationToken fcmToken: String?) {
        update(fcmToken)
    }

    private func update(_ value: String?) {
        DispatchQueue.main.async {
            guard let value, self.token != value else { return }
            self.token = value
            self.plugin?.notifyListeners("changed", data: [:])
        }
    }

    public func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                       withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([])
    }

    public func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                       withCompletionHandler completionHandler: @escaping () -> Void) {
        open(response)
        completionHandler()
    }

    public func open(_ response: UNNotificationResponse) {
        let info = response.notification.request.content.userInfo
        guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
              let id = info["event"] as? String, UUID(uuidString: id) != nil,
              let binding = info["binding"] as? String, binding == UserDefaults.standard.string(forKey: bindingKey) else { return }
        UserDefaults.standard.set(id, forKey: pendingKey)
        DispatchQueue.main.async { self.plugin?.notifyListeners("changed", data: [:]) }
    }
}

@objc(AirportChaosNativePushPlugin)
public final class NativePushPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AirportChaosNativePushPlugin"
    public let jsName = "AirportPush"
    public let pluginMethods: [CAPPluginMethod] = ["status", "authorize", "settings", "bind", "ack"].compactMap {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    private let push = AirportPush.shared

    public override func load() { push.plugin = self }

    @objc func status(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            DispatchQueue.main.async {
                let allowed = settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional
                var result: [String: Any] = [
                    "permission": settings.authorizationStatus == .notDetermined ? "prompt" : allowed ? "granted" : "denied",
                    "configured": self.push.configured,
                    "bound": !(UserDefaults.standard.string(forKey: self.push.bindingKey) ?? "").isEmpty
                ]
                result["event"] = UserDefaults.standard.string(forKey: self.push.pendingKey)
                if allowed && call.getBool("register") == true {
                    self.push.register()
                    result["token"] = self.push.token
                }
                call.resolve(result)
            }
        }
    }

    @objc func authorize(_ call: CAPPluginCall) {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in call.resolve() }
    }

    @objc func bind(_ call: CAPPluginCall) {
        let binding = call.getString("binding") ?? ""
        if UserDefaults.standard.string(forKey: push.bindingKey) != binding {
            UNUserNotificationCenter.current().removeAllDeliveredNotifications()
            UserDefaults.standard.set(binding, forKey: push.bindingKey)
        }
        call.resolve()
    }

    @objc func ack(_ call: CAPPluginCall) {
        if call.getString("event") == UserDefaults.standard.string(forKey: push.pendingKey) {
            UserDefaults.standard.removeObject(forKey: push.pendingKey)
        }
        call.resolve()
    }

    @objc func settings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            UIApplication.shared.open(URL(string: UIApplication.openSettingsURLString)!)
            call.resolve()
        }
    }
}
