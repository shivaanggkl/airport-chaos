import Capacitor
import CryptoKit
import Foundation
import StoreKit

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

    public override func load() {
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self else { return }
                guard case .verified(let transaction) = result, transaction.productType == .consumable else { continue }
                await MainActor.run { self.notifyListeners("unfinishedPurchase", data: [:]) }
            }
        }
    }

    deinit { updates?.cancel() }

    // Disclose only a domain-separated withdrawal lookup key. No receipt,
    // raw app transaction, age, family details or device verification data.
    @objc public func consentStatusKey(_ call: CAPPluginCall) {
        Task {
            guard #available(iOS 16.0, *) else {
                call.resolve(["unsupported": true])
                return
            }
            guard let result = try? await AppTransaction.shared,
                  case .verified(let app) = result, app.bundleID == Bundle.main.bundleIdentifier,
                  !app.appTransactionID.isEmpty else {
                call.reject("Unable to verify app access.")
                return
            }
            let data = Data(("airport-chaos:consent:" + app.appTransactionID).utf8)
            let digest = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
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
    private func matchesOffer(_ product: Product, call: CAPPluginCall) async throws -> Bool {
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
        if call.getBool("sandboxOnly") == true {
            guard #available(iOS 16.0, *), case .verified(let app) = try await AppTransaction.shared,
                  app.bundleID == Bundle.main.bundleIdentifier, app.environment == .sandbox else { return false }
        }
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
                    guard case .verified(let transaction) = verification,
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
        Task {
            if productID == "com.vadensoftware.airportchaos.firehawk" {
                do { try await AppStore.sync() } catch { call.reject("Unable to restore purchases."); return }
            }
            let transactions = productID == "com.vadensoftware.airportchaos.firehawk" ? Transaction.currentEntitlements : Transaction.unfinished
            let excluding = Set(call.getArray("excluding", String.self) ?? [])
            for await verification in transactions {
                    guard case .verified(let transaction) = verification,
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
        Task {
            for await verification in Transaction.unfinished {
                guard case .verified(let transaction) = verification,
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
