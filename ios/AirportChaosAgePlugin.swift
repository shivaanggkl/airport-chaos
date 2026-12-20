import Capacitor
import DeclaredAgeRange
import PermissionKit
import StoreKit
import UIKit
import WebKit

// Generated commercial projects only. Never return the source of the signal,
// declared bounds, parental controls or region to the web view.
@objc(AirportChaosAgePlugin)
public final class AirportChaosAgePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AirportChaosAgePlugin"
    public let jsName = "AirportChaosAge"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "check", returnType: CAPPluginReturnPromise)]
    @MainActor public private(set) static var commercialAccess = false
    private var responses: Task<Void, Never>?
    private var pending: UUID?
    private var approved = false
    private var denied = false

    deinit { responses?.cancel() }

    @objc public func check(_ call: CAPPluginCall) {
        Task { @MainActor in
            Self.commercialAccess = false
            guard #available(iOS 26.0, *), let controller = self.bridge?.viewController else {
                call.resolve(["access": "unavailable"])
                return
            }
            do {
                let service = AgeRangeService.shared
                guard case .sharing(let range) = try await service.requestAgeRange(ageGates: 13, 16, 18, in: controller) else {
                    call.resolve(["access": "unavailable"])
                    return
                }
                guard let minimum = range.lowerBound, minimum >= 13 else {
                    call.resolve(["access": range.upperBound != nil ? "child" : "unavailable"])
                    return
                }
                if minimum < 18 && range.activeParentalControls.contains(.communicationLimits) {
                    call.resolve(["access": "restricted"])
                    return
                }
                // A first release has no prior public version. Only enable the
                // update flow for a specifically declared, reviewed change.
                if let change = Bundle.main.object(forInfoDictionaryKey: "AirportChaosSignificantChange") as? String,
                   !change.isEmpty, !self.approved {
                    guard #available(iOS 26.4, *) else {
                        call.resolve(["access": "unavailable"])
                        return
                    }
                    let required = try await service.requiredRegulatoryFeatures
                    if minimum < 18 && required.contains(.significantAppChangeRequiresParentalConsent) {
                        if self.denied { call.resolve(["access": "denied"]); return }
                        if self.pending == nil {
                            let topic = SignificantAppUpdateTopic(description: change)
                            let question = PermissionQuestion(significantAppUpdateTopic: topic)
                            self.pending = question.id
                            let stream = AskCenter.shared.responses(for: SignificantAppUpdateTopic.self)
                            self.responses = Task { @MainActor [weak self] in
                                for await response in stream where response.question.id == question.id {
                                    self?.approved = response.choice == .approve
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
                    if minimum >= 18 && required.contains(.significantAppChangeRequiresAdultNotification) {
                        guard let scene = controller.view.window?.windowScene else {
                            call.resolve(["access": "unavailable"])
                            return
                        }
                        try await service.showSignificantUpdateAcknowledgment(in: scene, updateDescription: change)
                        self.approved = true
                    }
                }
                Self.commercialAccess = minimum >= 18
                call.resolve(["access": minimum >= 18 ? "adult" : "teen"])
            } catch {
                call.resolve(["access": "unavailable"])
            }
        }
    }
}
