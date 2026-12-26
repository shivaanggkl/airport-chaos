import Capacitor
import DeclaredAgeRange
import PermissionKit
import StoreKit
import UIKit

// Only the commercial projects include this plugin. Return capabilities, never
// Apple age bounds, family details, the declaration method or region.
@objc(AirportChaosAgePlugin)
public final class AirportChaosAgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AirportChaosAgePlugin"
    public let jsName = "AirportChaosAge"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "check", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAccess", returnType: CAPPluginReturnPromise)
    ]
    @MainActor public private(set) static var purchaseAccess = false
    @MainActor public private(set) static var rewardedAdsAllowed = false
    @MainActor public private(set) static var accessGeneration: UInt = 0
    private var eligible = false
    private var communicationLimits = false
    private var stopped = false
    private var responses: Task<Void, Never>?
    private var pending: UUID?
    private var parentApproved = false
    private var acknowledged = false
    private var denied = false

    public override func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(suspendAccess),
            name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        responses?.cancel()
    }

    @MainActor @objc private func suspendAccess() {
        Self.accessGeneration &+= 1
        Self.purchaseAccess = false
        Self.rewardedAdsAllowed = false
    }

    @objc public func setAccess(_ call: CAPPluginCall) {
        Task { @MainActor in
            self.suspendAccess()
            let supported: Bool
            if #available(iOS 16.0, *) { supported = true } else { supported = false }
            let features = AirportChaosAgePolicy.activation(
                eligible: self.eligible && !self.stopped, foreground: UIApplication.shared.applicationState != .background,
                supportsAppTransaction: supported, consent: call.getString("consent"),
                canPay: AppStore.canMakePayments, communicationLimits: self.communicationLimits)
            Self.purchaseAccess = features["purchases"] == true
            Self.rewardedAdsAllowed = features["ads"] == true
            call.resolve(["features": features])
        }
    }

    @MainActor private func resolve(_ result: AirportChaosAgePolicy.Decision, _ call: CAPPluginCall) {
        switch result {
        case .eligible:
            eligible = true
            call.resolve(["access": "eligible"])
        case .child:
            stopped = true
            call.resolve(["access": "child"])
        case .required: call.resolve(["access": "required"])
        case .unavailable, .localChoice: call.resolve(["access": "unavailable"])
        }
    }

    // A neutral local choice is only for legacy OSes or a known optional
    // refusal. No default answer, birth date, saved age or underage retry.
    @MainActor private func localChoice(_ call: CAPPluginCall, in controller: UIViewController) {
        guard controller.viewIfLoaded?.window != nil, controller.presentedViewController == nil else {
            resolve(.unavailable, call)
            return
        }
        let sheet = UIAlertController(title: "Which age range are you in?",
            message: "Your choice stays on this device for this session.", preferredStyle: .alert)
        for (title, decision) in [("Under 13", AirportChaosAgePolicy.Decision.child),
                                  ("13–15", .eligible), ("16–17", .eligible), ("18 or older", .eligible)] {
            sheet.addAction(UIAlertAction(title: title, style: .default) { [weak self] _ in
                self?.resolve(decision, call)
            })
        }
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in
            call.resolve(["access": "declined"])
        })
        controller.present(sheet, animated: true)
    }

    @objc public func check(_ call: CAPPluginCall) {
        Task { @MainActor in
            self.suspendAccess()
            if self.stopped { self.resolve(.child, call); return }
            self.eligible = false
            guard let controller = self.bridge?.viewController else {
                self.resolve(.unavailable, call)
                return
            }
            let change = (Bundle.main.object(forInfoDictionaryKey: "AirportChaosSignificantChange") as? String) ?? ""
            guard #available(iOS 26.0, *) else {
                guard change.isEmpty else { self.resolve(.unavailable, call); return }
                self.localChoice(call, in: controller)
                return
            }
            do {
                let service = AgeRangeService.shared
                var sharing = AirportChaosAgePolicy.Sharing.undetermined
                var needsParent = false, needsAcknowledgment = false
                if #available(iOS 26.4, *) {
                    let required = try await service.requiredRegulatoryFeatures
                    sharing = required.contains(.declaredAgeRangeRequired) ? .required : .optional
                    needsParent = required.contains(.significantAppChangeRequiresParentalConsent)
                    needsAcknowledgment = required.contains(.significantAppChangeRequiresAdultNotification)
                } else if #available(iOS 26.2, *) {
                    if try await !service.isEligibleForAgeFeatures { sharing = .optional }
                }
                let response = try await service.requestAgeRange(ageGates: 13, 16, 18, in: controller)
                guard case .sharing(let range) = response else {
                    guard case .declinedSharing = response else { self.resolve(.unavailable, call); return }
                    let decision = AirportChaosAgePolicy.declined(sharing, significantChange: !change.isEmpty)
                    if decision == .localChoice { self.localChoice(call, in: controller) }
                    else { self.resolve(decision, call) }
                    return
                }
                let decision = AirportChaosAgePolicy.shared(lower: range.lowerBound, upper: range.upperBound)
                guard decision == .eligible, let minimum = range.lowerBound else {
                    self.resolve(decision, call)
                    return
                }
                self.communicationLimits = range.activeParentalControls.contains(.communicationLimits)
                if !change.isEmpty && (sharing != .optional || needsParent || needsAcknowledgment) {
                    guard #available(iOS 26.2, *) else { self.resolve(.unavailable, call); return }
                    if #unavailable(iOS 26.4) {
                        needsParent = range.activeParentalControls.contains(.significantAppChangeApprovalRequired)
                        if minimum >= 18 { self.resolve(.unavailable, call); return }
                    }
                    if minimum < 18 && needsParent && !self.parentApproved {
                        if self.denied { call.resolve(["access": "denied"]); return }
                        if self.pending == nil {
                            let topic = SignificantAppUpdateTopic(description: change)
                            let question = PermissionQuestion(significantAppUpdateTopic: topic)
                            self.pending = question.id
                            let stream = AskCenter.shared.responses(for: SignificantAppUpdateTopic.self)
                            self.responses = Task { @MainActor [weak self] in
                                for await response in stream where response.question.id == question.id {
                                    self?.parentApproved = response.choice == .approve
                                    self?.denied = response.choice != .approve
                                    break
                                }
                            }
                            do { try await AskCenter.shared.ask(question, in: controller) }
                            catch { self.responses?.cancel(); self.pending = nil; throw error }
                        }
                        call.resolve(["access": "pending"])
                        return
                    }
                    if minimum >= 18 && needsAcknowledgment && !self.acknowledged {
                        guard #available(iOS 26.4, *), let scene = controller.view.window?.windowScene else {
                            self.resolve(.unavailable, call)
                            return
                        }
                        try await service.showSignificantUpdateAcknowledgment(in: scene, updateDescription: change)
                        self.acknowledged = true
                    }
                }
                self.resolve(.eligible, call)
            } catch {
                self.resolve(.unavailable, call)
            }
        }
    }
}
