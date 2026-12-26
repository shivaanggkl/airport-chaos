import Capacitor
import CryptoKit
import Foundation
import StoreKit
#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
import UIKit

private final class ReviewSessionDelegate: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
#endif

@objc(AirportChaosNativePurchasePlugin)
public final class NativePurchasePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AirportChaosNativePurchasePlugin"
    public let jsName = "NativePurchase"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "consentStatusKey", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getProduct", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise)
    ]

    private var updates: Task<Void, Never>?
    @MainActor private var mayRefreshAppTransaction = false

    public override func load() {
#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
        NotificationCenter.default.addObserver(self, selector: #selector(suspendStore),
            name: UIApplication.didEnterBackgroundNotification, object: nil)
#endif
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self else { return }
                guard case .verified(let transaction) = result, transaction.productType == .consumable else { continue }
                await MainActor.run {
                    if self.accepts(transaction) { self.notifyListeners("unfinishedPurchase", data: [:]) }
                }
            }
        }
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        updates?.cancel()
    }

#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
    // The bridge consumes this decision in-process. A web reload, account
    // switch or interrupted check cannot swap stores within the same process.
    @MainActor public private(set) static var reviewSandbox: Bool?
    @MainActor public private(set) static var storeGeneration: UInt = 0
    @MainActor public static var isProductionStore: Bool { reviewSandbox == false }
    @MainActor private static var installation: (digest: String, review: Bool)?

    @MainActor @objc private func suspendStore() {
        Self.storeGeneration &+= 1
        Self.reviewSandbox = nil
    }

    private static func permitsReview(_ signed: String, digest: String) async -> Bool {
        struct Decision: Decodable { let permitted: Bool }
        guard (100...32_000).contains(signed.utf8.count),
              let endpoint = URL(string: "https://airport-chaos-staging.onrender.com/api/store/apple/review") else { return false }
        var request = URLRequest(url: endpoint, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        request.httpMethod = "POST"
        request.httpShouldHandleCookies = false
        request.setValue("capacitor://localhost", forHTTPHeaderField: "Origin")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.urlCredentialStorage = nil
        configuration.urlCache = nil
        let session = URLSession(configuration: configuration, delegate: ReviewSessionDelegate(), delegateQueue: nil)
        defer { session.finishTasksAndInvalidate() }
        do {
            request.httpBody = try JSONEncoder().encode(["signedAppTransaction": signed, "transactionDigest": digest])
            let (data, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse, http.statusCode == 200, http.url == endpoint,
                  http.mimeType == "application/json", data.count <= 1024 else { return false }
            return try JSONDecoder().decode(Decision.self, from: data).permitted
        } catch { return false }
    }
#endif

    @available(iOS 16.0, *)
    private static func digest(_ app: AppTransaction) -> String {
        let data = Data(("airport-chaos:consent:" + app.appTransactionID).utf8)
        return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    @MainActor private func accepts(_ transaction: Transaction) -> Bool {
#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
        guard let review = Self.reviewSandbox, transaction.appBundleID == Bundle.main.bundleIdentifier else { return false }
        if #available(iOS 16.0, *) {
            return transaction.environment == (review ? .sandbox : .production)
        }
        return !review && transaction.environmentStringRepresentation == "Production"
#else
        return true
#endif
    }

    // Only the withdrawal key and a verified sandbox decision reach JS.
    // A signed installation proof can go only to the fixed staging endpoint.
    @objc public func consentStatusKey(_ call: CAPPluginCall) {
        Task { @MainActor in
#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
            suspendStore()
            let generation = Self.storeGeneration
            guard UIApplication.shared.applicationState != .background else {
                call.reject("App access is suspended.")
                return
            }
#endif
            guard #available(iOS 16.0, *) else {
#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
                Self.reviewSandbox = false
#endif
                call.resolve(["unsupported": true])
                return
            }
            // StoreKit refresh can display a system sign-in sheet. Only offer it
            // after a failed lookup, and only on an explicit verification tap.
            let refresh = call.getBool("refresh") == true && self.mayRefreshAppTransaction
            self.mayRefreshAppTransaction = false
            let result: VerificationResult<AppTransaction>?
            if refresh {
                result = try? await AppTransaction.refresh()
            } else {
                result = try? await AppTransaction.shared
            }
            guard let result, case .verified(let app) = result else {
                self.mayRefreshAppTransaction = true
                call.reject("App Store verification required.", "APP_TRANSACTION_UNAVAILABLE")
                return
            }
            guard app.bundleID == Bundle.main.bundleIdentifier, !app.appTransactionID.isEmpty else {
                call.reject("Unable to verify app access.")
                return
            }
            let digest = Self.digest(app)
#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
            let review = app.environment == .sandbox
            guard generation == Self.storeGeneration, UIApplication.shared.applicationState != .background,
                  review || app.environment == .production,
                  Self.installation.map({ $0.digest == digest && $0.review == review }) ?? true else {
                call.reject("Unable to verify app access.")
                return
            }
            Self.installation = (digest, review)
            if review {
                guard await Self.permitsReview(result.jwsRepresentation, digest: digest),
                      generation == Self.storeGeneration, UIApplication.shared.applicationState != .background else {
                    call.reject("Unable to verify app access.")
                    return
                }
                Self.reviewSandbox = true
                call.resolve(["transactionDigest": digest, "reviewSandbox": true])
                return
            }
            Self.reviewSandbox = false
#endif
            call.resolve(["transactionDigest": digest])
        }
    }

    // Screen Time or device management can change while StoreKit is loading.
    // Neither a new sale restriction nor Ask to Buy should prevent recovery.
    @MainActor private var canOfferPurchase: Bool {
#if AIRPORT_CHAOS_COMMERCIAL
        return AirportChaosAgePlugin.purchaseAccess && AppStore.canMakePayments
#else
        return AppStore.canMakePayments
#endif
    }

    @MainActor private var offerGeneration: UInt {
#if AIRPORT_CHAOS_COMMERCIAL
        return AirportChaosAgePlugin.accessGeneration
#else
        return 0
#endif
    }

    // Repeat the check just before presenting Apple's sheet. Never display a
    // cached price for a product that changed since the catalog opened.
    @MainActor private func matchesOffer(_ product: Product, call: CAPPluginCall) async throws -> Bool {
#if AIRPORT_CHAOS_COMMERCIAL
        guard product.type == .consumable, let cents = call.getInt("usdCents") else { return false }
#if AIRPORT_CHAOS_AD_TEST
        guard call.getBool("sandboxOnly") == true else { return false }
#endif
#else
        guard let cents = call.getInt("usdCents") else { return true }
#endif
        guard let storefront = await Storefront.current, storefront.countryCode == "USA",
              product.priceFormatStyle.currencyCode == "USD",
              product.price * 100 == Decimal(cents) else { return false }
#if AIRPORT_CHAOS_COMMERCIAL && !AIRPORT_CHAOS_AD_TEST
        guard let review = Self.reviewSandbox, call.getBool("sandboxOnly") == review else { return false }
        if #available(iOS 16.0, *) {
            let generation = Self.storeGeneration
            guard case .verified(let app) = try await AppTransaction.shared,
                  generation == Self.storeGeneration, app.bundleID == Bundle.main.bundleIdentifier,
                  app.environment == (review ? .sandbox : .production),
                  Self.digest(app) == Self.installation?.digest else { return false }
        }
#else
        if call.getBool("sandboxOnly") == true {
            guard #available(iOS 16.0, *), case .verified(let app) = try await AppTransaction.shared,
                  app.bundleID == Bundle.main.bundleIdentifier, app.environment == .sandbox else { return false }
        }
#endif
        return true
    }

    @objc public func getProduct(_ call: CAPPluginCall) {
        guard let productID = validProductID(call) else { return }
        Task { @MainActor in
            do {
                let generation = offerGeneration
                guard canOfferPurchase, let product = try await Product.products(for: [productID]).first,
                      product.id == productID, product.type == expectedType(for: productID),
                      try await matchesOffer(product, call: call), generation == offerGeneration, canOfferPurchase else {
                    call.reject("Product is unavailable from the App Store.")
                    return
                }
                call.resolve([
                    "productId": product.id,
                    "localizedPrice": product.displayPrice,
                    "displayName": product.displayName
                ])
            } catch {
                call.reject("The App Store is unavailable.")
            }
        }
    }

    @objc public func purchase(_ call: CAPPluginCall) {
        guard let productID = validProductID(call),
              expectedType(for: productID) == .consumable,
              let accountTokenValue = call.getString("accountToken"),
              let accountToken = UUID(uuidString: accountTokenValue) else {
            call.reject("Purchase configuration is invalid.")
            return
        }
        Task { @MainActor in
            do {
                let generation = offerGeneration
                guard canOfferPurchase, let product = try await Product.products(for: [productID]).first,
                      product.id == productID, product.type == .consumable,
                      try await matchesOffer(product, call: call), generation == offerGeneration, canOfferPurchase else {
                    call.reject("Product is unavailable from the App Store.")
                    return
                }
                switch try await product.purchase(options: [.appAccountToken(accountToken)]) {
                case .success(let verification):
                    guard case .verified(let transaction) = verification, accepts(transaction),
                          transaction.productID == productID, transaction.appAccountToken == accountToken,
                          transaction.productType == .consumable, transaction.purchasedQuantity == 1,
                          transaction.ownershipType == .purchased,
                          transaction.revocationDate == nil else {
                        call.reject("Unable to verify purchase.")
                        return
                    }
                    call.resolve([
                        "state": "purchased",
                        "productId": transaction.productID,
                        "transactionId": String(transaction.id),
                        "signedTransaction": verification.jwsRepresentation
                    ])
                case .pending:
                    call.resolve(["state": "pending", "productId": productID])
                case .userCancelled:
                    call.resolve(["state": "cancelled", "productId": productID])
                @unknown default:
                    call.reject("The App Store returned an unsupported purchase result.")
                }
            } catch {
                call.reject("Unable to complete purchase.")
            }
        }
    }

    @objc public func restore(_ call: CAPPluginCall) {
        guard let productID = validProductID(call) else { return }
        Task { @MainActor in
            if productID == "com.vadensoftware.airportchaos.firehawk" {
                do { try await AppStore.sync() } catch { call.reject("Unable to restore purchases."); return }
            }
            let transactions = productID == "com.vadensoftware.airportchaos.firehawk" ? Transaction.currentEntitlements : Transaction.unfinished
            let excluding = Set(call.getArray("excluding", String.self) ?? [])
            for await verification in transactions {
                    guard case .verified(let transaction) = verification, accepts(transaction),
                          transaction.productID == productID,
                          !excluding.contains(String(transaction.id)),
                          transaction.revocationDate == nil else { continue }
                    call.resolve([
                        "state": "purchased",
                        "productId": transaction.productID,
                        "transactionId": String(transaction.id),
                        "signedTransaction": verification.jwsRepresentation
                    ])
                    return
            }
            call.resolve(["state": "notFound", "productId": productID])
        }
    }

    @objc public func finish(_ call: CAPPluginCall) {
        guard let transactionID = call.getString("transactionId"),
              UInt64(transactionID) != nil else {
            call.reject("Transaction identifier is invalid.")
            return
        }
        Task { @MainActor in
            for await verification in Transaction.unfinished {
                guard case .verified(let transaction) = verification, accepts(transaction),
                      String(transaction.id) == transactionID else { continue }
                await transaction.finish()
                call.resolve()
                return
            }
            call.resolve()
        }
    }

    private func validProductID(_ call: CAPPluginCall) -> String? {
        guard let productID = call.getString("productId"),
              ["com.vadensoftware.airportchaos.firehawk", "com.vadensoftware.airportchaos.skytokens100",
               "com.vadensoftware.airportchaos.skytokens500", "com.vadensoftware.airportchaos.skytokens1200",
               "com.vadensoftware.airportchaos.skytokens2400"].contains(productID) else {
            call.reject("Unknown product.")
            return nil
        }
        return productID
    }

    private func expectedType(for productID: String) -> Product.ProductType {
        return productID == "com.vadensoftware.airportchaos.firehawk" ? .nonConsumable : .consumable
    }
}
