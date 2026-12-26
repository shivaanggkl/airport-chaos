// No date, age band, jurisdiction or provider identifier leaves this decision.
enum AirportChaosAgePolicy {
    enum Sharing { case required, optional, undetermined }
    enum Decision: Equatable {
        case eligible, child, required, unavailable, localChoice
    }

    static func declined(_ sharing: Sharing, significantChange: Bool) -> Decision {
        switch sharing {
        case .required: return .required
        case .undetermined: return .unavailable
        case .optional: return significantChange ? .unavailable : .localChoice
        }
    }

    static func shared(lower: Int?, upper: Int?) -> Decision {
        if let lower, lower >= 13, upper.map({ $0 > lower }) ?? true { return .eligible }
        if let upper, upper <= 13, upper > 0, (lower ?? 0) < upper { return .child }
        return .unavailable
    }

    static func activation(eligible: Bool, foreground: Bool, supportsAppTransaction: Bool,
                           consent: String?, canPay: Bool, communicationLimits: Bool) -> [String: Bool] {
        let allowed = eligible && foreground && consent == (supportsAppTransaction ? "permitted" : "unsupported")
        // UMP, StoreKit, account ownership and server switches still apply.
        return ["gameplay": allowed, "accounts": allowed, "multiplayer": allowed,
                "directInvites": allowed && !communicationLimits,
                "ads": allowed, "purchases": allowed && canPay,
                "sponsorship": allowed, "enrollment": allowed, "optionalData": false]
    }
}
