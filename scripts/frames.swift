// Exports every frame of an alpha HEVC video (e.g. a macOS .mov with transparency) as RGBA PNGs,
// because ffmpeg cannot decode HEVC alpha. Encode the frames to a VP9-alpha WebM for Chrome afterwards.
//
// Usage: swift scripts/frames.swift <input.mov> <output-dir> <width>
// Then:  ffmpeg -framerate <fps> -i <output-dir>/%04d.png -i <input.mov> -map 0:v -map 1:a? \
//          -c:v libvpx-vp9 -pix_fmt yuva420p -b:v 0 -crf 30 -c:a libopus <output.webm>
import AVFoundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
let args = CommandLine.arguments
guard args.count == 4, let width = Int(args[3]) else {
  print("Usage: swift scripts/frames.swift <input.mov> <output-dir> <width>"); exit(2)
}
let asset = AVURLAsset(url: URL(fileURLWithPath: args[1]))
let outDir = args[2]
let track = try await asset.loadTracks(withMediaType: .video)[0]
let fps = Double(try await track.load(.nominalFrameRate)), dur = CMTimeGetSeconds(try await asset.load(.duration))
let gen = AVAssetImageGenerator(asset: asset)
gen.requestedTimeToleranceBefore = .zero; gen.requestedTimeToleranceAfter = .zero
let n = Int(dur * fps)
for i in 0..<n {
  let img = try await gen.image(at: CMTime(seconds: Double(i) / fps, preferredTimescale: 6000)).image
  let h = img.height * width / img.width
  let ctx = CGContext(data: nil, width: width, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  ctx.interpolationQuality = .high
  ctx.draw(img, in: CGRect(x: 0, y: 0, width: width, height: h))
  let url = URL(fileURLWithPath: String(format: "%@/%04d.png", outDir, i)) as CFURL
  let dest = CGImageDestinationCreateWithURL(url, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, ctx.makeImage()!, nil); CGImageDestinationFinalize(dest)
}
print("frames:", n, "fps:", fps)
