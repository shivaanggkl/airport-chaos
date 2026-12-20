// swift-tools-version: 5.9
import PackageDescription

// Only staged in a generated internal project. Capacitor expects the original
// product name. The separate module makes the wrong graph a compiler error.
let package = Package(
    name: "AirportChaosNativeAuth",
    platforms: [.iOS(.v15)],
    products: [
        .library(name: "AirportChaosNativeAuth", targets: ["AirportChaosInternalAuth"])
    ],
    dependencies: [
        .package(url: "https://github.com/ionic-team/capacitor-swift-pm.git", exact: "8.5.2"),
        .package(url: "https://github.com/google/GoogleSignIn-iOS.git", exact: "9.2.0")
    ],
    targets: [
        .target(
            name: "AirportChaosInternalAuth",
            dependencies: [
                .product(name: "Capacitor", package: "capacitor-swift-pm"),
                .product(name: "GoogleSignIn", package: "GoogleSignIn-iOS")
            ],
            path: "Sources", sources: ["NativeAuthPlugin.swift"])
    ]
)
