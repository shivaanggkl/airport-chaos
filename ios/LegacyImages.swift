// macOS build tool only. ImageIO handles the AVIF alpha plane. Preserve the
// decoded appearance in sRGB and check the PNG before changing any references.
import Foundation
import ImageIO

func decode(_ url: URL) -> CGImage? {
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
          CGImageSourceGetCount(source) == 1 else { return nil }
    return CGImageSourceCreateImageAtIndex(source, 0, nil)
}

func rgba(_ image: CGImage) -> Data {
    let width = image.width, height = image.height
    var data = Data(count: width * height * 4)
    data.withUnsafeMutableBytes { bytes in
        let context = CGContext(data: bytes.baseAddress, width: width, height: height,
            bitsPerComponent: 8, bytesPerRow: width * 4,
            space: CGColorSpace(name: CGColorSpace.sRGB)!,
            bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    }
    return data
}

for path in CommandLine.arguments.dropFirst() {
    autoreleasepool {
        let file = URL(fileURLWithPath: path)
        let target = file.deletingPathExtension().appendingPathExtension("ios15.png")
        guard let source = decode(file),
              let output = CGImageDestinationCreateWithURL(target as CFURL, "public.png" as CFString, 1, nil) else {
            print("Cannot read or convert \(file.lastPathComponent)")
            exit(1)
        }
        CGImageDestinationAddImage(output, source, nil)
        guard CGImageDestinationFinalize(output), let result = decode(target),
              result.width == source.width, result.height == source.height, rgba(result) == rgba(source) else {
            print("Image verification failed for \(file.lastPathComponent)")
            exit(1)
        }
    }
}
