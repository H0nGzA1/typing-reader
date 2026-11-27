// Draws the 1024px app icon: paper-colored tile, a serif "Aa" and a typing caret.
// Usage: swift tools/icon.swift icon.png && npx tauri icon icon.png -o src-tauri/icons
import AppKit

let size: CGFloat = 1024
let image = NSImage(size: NSSize(width: size, height: size))
image.lockFocus()

let tile = NSRect(x: 100, y: 100, width: 824, height: 824)
NSColor(red: 0.957, green: 0.925, blue: 0.847, alpha: 1).setFill() // #f4ecd8
NSBezierPath(roundedRect: tile, xRadius: 185, yRadius: 185).fill()

let font = NSFont(name: "Georgia-Bold", size: 420) ?? .boldSystemFont(ofSize: 420)
let text = NSAttributedString(string: "Aa", attributes: [
    .font: font,
    .foregroundColor: NSColor(red: 0.231, green: 0.196, blue: 0.149, alpha: 1), // #3b3226
])
let t = text.size()
text.draw(at: NSPoint(x: (size - t.width) / 2 - 40, y: (size - t.height) / 2 + 10))

NSColor(red: 0.851, green: 0.510, blue: 0.169, alpha: 1).setFill() // caret #d9822b
NSBezierPath(roundedRect: NSRect(x: (size + t.width) / 2 - 10, y: 330, width: 34, height: 380), xRadius: 12, yRadius: 12).fill()

image.unlockFocus()
let rep = NSBitmapImageRep(data: image.tiffRepresentation!)!
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
