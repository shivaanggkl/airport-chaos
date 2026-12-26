import Capacitor
import GoogleMobileAds
import UserMessagingPlatform
import UIKit

@objc(AirportChaosNativeRewardedAdPlugin)
public final class NativeRewardedAdPlugin: CAPPlugin, CAPBridgedPlugin, FullScreenContentDelegate {
    public let identifier = "AirportChaosNativeRewardedAdPlugin"
    public let jsName = "NativeRewardedAd"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "loadAd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showAd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discardAd", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getPrivacyStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "preparePrivacy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showPrivacyOptions", returnType: CAPPluginReturnPromise)
    ]

    private var presentingAd: RewardedAd?
    private var preparedFor: UInt?
    private var privacyBusy = false
    private var rewardedAd: RewardedAd?
    private var showCall: CAPPluginCall?
    private var qualified = false
    private var sdkStarted = false
    private var loading = false
    private var loadGeneration = 0
    private var loadCall: CAPPluginCall?

    @MainActor private var accessGeneration: UInt {
#if AIRPORT_CHAOS_COMMERCIAL
        return AirportChaosAgePlugin.accessGeneration
#else
        return 0
#endif
    }

    @MainActor private var mayRequest: Bool {
        preparedFor == accessGeneration && !privacyBusy && !allowedUnits.isEmpty &&
            UIApplication.shared.applicationState == .active && ConsentInformation.shared.canRequestAds
    }

    @objc public func loadAd(_ call: CAPPluginCall) {
        Task { @MainActor in
            if preparedFor != accessGeneration { rewardedAd = nil }
            guard mayRequest, !loading, rewardedAd == nil, showCall == nil,
                  let adUnitID = call.getString("adUnitId"), allowedUnits.contains(adUnitID),
                  let customData = call.getString("customData"), validReference(customData) else {
                call.reject("Unable to start video.")
                return
            }
            loading = true
            loadCall = call
            let generation = loadGeneration
            let access = accessGeneration
            do {
                if !sdkStarted {
                    MobileAds.shared.disableSDKCrashReporting()
                    await MobileAds.shared.start()
                    sdkStarted = true
                }
                guard generation == loadGeneration else { return }
                guard access == accessGeneration, mayRequest, allowedUnits.contains(adUnitID) else {
                    throw NSError(domain: "VideoPrivacy", code: 2)
                }
                let request = Request()
                let extras = Extras()
                extras.additionalParameters = ["npa": "1"]
                request.register(extras)
                let ad = try await RewardedAd.load(with: adUnitID, request: request)
                guard generation == loadGeneration else { return }
                guard access == accessGeneration, mayRequest, allowedUnits.contains(adUnitID) else {
                    throw NSError(domain: "VideoPrivacy", code: 2)
                }
                let verification = ServerSideVerificationOptions()
                verification.customRewardText = customData
                ad.serverSideVerificationOptions = verification
                rewardedAd = ad
                loading = false
                loadCall = nil
                call.resolve()
            } catch {
                guard generation == loadGeneration else { return }
                loadCall = nil
                rewardedAd = nil
                loading = false
                let providerError = error as NSError
                call.reject("No video available right now. Try again later.", "\(providerError.domain):\(providerError.code)")
            }
        }
    }

    @objc public func showAd(_ call: CAPPluginCall) {
        Task { @MainActor [self] in
            guard mayRequest, showCall == nil, let ad = rewardedAd,
                  let reference = ad.serverSideVerificationOptions?.customRewardText,
                  reference == call.getString("customData"), let presenter = bridge?.viewController else {
                rewardedAd = nil
                call.reject("Unable to start video.")
                return
            }
            rewardedAd = nil
            presentingAd = ad
            showCall = call
            qualified = false
            ad.fullScreenContentDelegate = self
            ad.present(from: presenter) { [weak self, weak ad] in
                guard let ad, self?.presentingAd === ad else { return }
                self?.qualified = true
            }
            // Recover a missing presentation callback after an interruption. Never
            // time out a visible ad or dismiss another controller on the user's behalf.
            Task { @MainActor [weak self, weak ad] in
                while true {
                    try? await Task.sleep(nanoseconds: 5_000_000_000)
                    guard let self, let ad, self.presentingAd === ad else { return }
                    if UIApplication.shared.applicationState == .active && presenter.viewIfLoaded?.window?.isKeyWindow == true &&
                        presenter.presentedViewController == nil {
                        self.finishShow(state: self.qualified ? "qualified" : "failed")
                        return
                    }
                }
            }
        }
    }

    public func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        guard presentingAd === (ad as AnyObject) else { return }
        finishShow(state: qualified ? "qualified" : "closed")
    }

    public func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        guard presentingAd === (ad as AnyObject) else { return }
        finishShow(state: "failed")
    }

    private func finishShow(state: String) {
        guard let call = showCall else { return }
        showCall = nil
        presentingAd = nil
        qualified = false
        call.resolve(["state": state])
    }

    @objc public func discardAd(_ call: CAPPluginCall) {
        Task { @MainActor in
            preparedFor = nil
            loadGeneration += 1
            if showCall == nil {
                loadCall?.reject("Video request cancelled.")
                loadCall = nil
                loading = false
                rewardedAd = nil
            }
            call.resolve()
        }
    }

    @MainActor private var allowedUnits: Set<String> {
#if AIRPORT_CHAOS_COMMERCIAL
        guard AirportChaosAgePlugin.rewardedAdsAllowed,
              let info = Bundle.main.infoDictionary,
              info["GADDelayAppMeasurementInit"] as? Bool == true,
              let appID = info["GADApplicationIdentifier"] as? String else { return [] }
#if AIRPORT_CHAOS_AD_TEST
        guard info["AirportChaosBackendHost"] as? String == "airport-chaos-staging.onrender.com",
              appID == "ca-app-pub-3940256099942544~1458002511" else { return [] }
        return ["ca-app-pub-3940256099942544/1712485313"]
#else
        guard NativePurchasePlugin.isProductionStore,
              info["AirportChaosBackendHost"] as? String == "fly.vadensoftware.com",
              appID.range(of: #"^ca-app-pub-[0-9]{16}~[0-9]{10}$"#, options: .regularExpression) != nil,
              !appID.hasPrefix("ca-app-pub-3940256099942544"),
              let unit = info["AirportChaosAdMobContinuationUnit"] as? String,
              unit.range(of: #"^ca-app-pub-[0-9]{16}/[0-9]{10}$"#, options: .regularExpression) != nil,
              unit.hasPrefix(String(appID.prefix { $0 != "~" }) + "/"),
              unit != (info["AirportChaosAdMobCreditUnit"] as? String) else { return [] }
        return [unit]
#endif
#else
#if DEBUG
        return ["ca-app-pub-3940256099942544/1712485313"]
#else
        return []
#endif
#endif
    }

    // Uniform request treatment for every eligible pilot. No Apple age band,
    // parental signal, pilot identifier or region is supplied to Google.
    @MainActor private func configurePrivacy() {
#if AIRPORT_CHAOS_COMMERCIAL
        UserDefaults.standard.set(true, forKey: "gad_rdp")
#endif
        let config = MobileAds.shared.requestConfiguration
        config.ageRestrictedTreatment = .teen
#if AIRPORT_CHAOS_COMMERCIAL
        // The 13+ game can request G, PG and T creatives. This is a fixed
        // app-wide ceiling, independent of the player's age or Apple signals.
        config.maxAdContentRating = .teen
#else
        config.maxAdContentRating = .general
#endif
        config.publisherPrivacyPersonalizationState = .disabled
        config.setPublisherFirstPartyIDEnabled(false)
    }

    @MainActor private func prepareConsent() async throws {
        guard !allowedUnits.isEmpty, UIApplication.shared.applicationState == .active else {
            throw NSError(domain: "VideoPrivacy", code: 2)
        }
        guard !privacyBusy else { throw NSError(domain: "VideoPrivacy", code: 1) }
        if mayRequest { return }
        preparedFor = nil
        rewardedAd = nil
        let access = accessGeneration
        let generation = loadGeneration
        privacyBusy = true
        defer { privacyBusy = false }
        configurePrivacy()
        try await ConsentInformation.shared.requestConsentInfoUpdate(with: RequestParameters())
        guard generation == loadGeneration, access == accessGeneration, !allowedUnits.isEmpty,
              UIApplication.shared.applicationState == .active else {
            throw NSError(domain: "VideoPrivacy", code: 2)
        }
        try await ConsentForm.loadAndPresentIfRequired(from: bridge?.viewController)
        guard generation == loadGeneration, access == accessGeneration, !allowedUnits.isEmpty,
              ConsentInformation.shared.canRequestAds else {
            throw NSError(domain: "VideoPrivacy", code: 2)
        }
        preparedFor = access
    }

    @objc public func getPrivacyStatus(_ call: CAPPluginCall) {
        Task { @MainActor in
            call.resolve(["required": ConsentInformation.shared.privacyOptionsRequirementStatus == .required,
                          "canRequestAds": mayRequest])
        }
    }

    @objc public func preparePrivacy(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard !loading, showCall == nil, !allowedUnits.isEmpty else {
                call.resolve(["required": ConsentInformation.shared.privacyOptionsRequirementStatus == .required,
                              "canRequestAds": false])
                return
            }
            do {
                try await prepareConsent()
                call.resolve(["required": ConsentInformation.shared.privacyOptionsRequirementStatus == .required,
                              "canRequestAds": mayRequest])
            } catch {
                // Preserve an SDK-required options entry even when the refresh is unavailable.
                call.resolve(["required": ConsentInformation.shared.privacyOptionsRequirementStatus == .required,
                              "canRequestAds": false])
            }
        }
    }

    @objc public func showPrivacyOptions(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard !loading, showCall == nil, !privacyBusy,
                  ConsentInformation.shared.privacyOptionsRequirementStatus == .required else {
                call.reject("Video privacy options are unavailable."); return
            }
            privacyBusy = true
            preparedFor = nil
            rewardedAd = nil
            defer { privacyBusy = false }
            do {
                try await ConsentForm.presentPrivacyOptionsForm(from: bridge?.viewController)
                call.resolve(["required": ConsentInformation.shared.privacyOptionsRequirementStatus == .required,
                              "canRequestAds": false])
            } catch { call.reject("Unable to open video privacy options.") }
        }
    }

    private func validReference(_ value: String) -> Bool {
        value.count <= 160 && value.range(of: #"^[A-Za-z0-9][A-Za-z0-9:_.-]+$"#, options: .regularExpression) != nil
    }
}
