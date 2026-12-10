// Liberty Soldier for macOS: a native window around the browser game.
// It serves the bundled game from Contents/Resources/game over a private
// app:// scheme, so fetch() for the sound files and localStorage saves work
// with no network and no local server.
//
// Game updates: every push that changes the game makes GitHub build a fresh
// game.zip (see .github/workflows/mac-app.yml). On launch the app checks that
// release, downloads a newer game into Application Support and plays it from
// there; the copy inside the app is the offline fallback.

import Cocoa
import WebKit
import UniformTypeIdentifiers

let scheme = "app"
let startURL = URL(string: "\(scheme)://game/index.html")!
let releaseBase = ProcessInfo.processInfo.environment["LS_RELEASE_BASE"]   // for testing the updater
    ?? "https://github.com/YairK3/liberty-soldier/releases/download/mac-latest/"

/// Keeps the newest game files: bundled in the app, or downloaded later.
enum GameStore {
    static let bundled = Bundle.main.resourceURL!.appendingPathComponent("game")
    static let support: URL = {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        return base.appendingPathComponent("Liberty Soldier", isDirectory: true)
    }()
    static let downloaded = support.appendingPathComponent("game")

    static func version(of dir: URL) -> Int {
        let s = (try? String(contentsOf: dir.appendingPathComponent("version.txt"), encoding: .utf8)) ?? "0"
        return Int(s.trimmingCharacters(in: .whitespacesAndNewlines)) ?? 0
    }

    /// The folder to play from: the downloaded game if it is newer than the bundled one.
    static func current() -> URL {
        let fm = FileManager.default
        if fm.fileExists(atPath: downloaded.appendingPathComponent("index.html").path),
           version(of: downloaded) > version(of: bundled) { return downloaded }
        return bundled
    }

    /// Looks for a newer game on GitHub; calls done(true) on the main thread once it is installed.
    static func checkForUpdate(done: @escaping (Bool) -> Void) {
        let have = version(of: current())
        let session = URLSession(configuration: .ephemeral)
        var req = URLRequest(url: URL(string: releaseBase + "game-version.txt")!)
        req.cachePolicy = .reloadIgnoringLocalCacheData
        req.timeoutInterval = 15
        session.dataTask(with: req) { data, resp, _ in
            guard (resp as? HTTPURLResponse)?.statusCode == 200, let data = data,
                  let latest = Int(String(decoding: data, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)),
                  latest > have else { return }
            var zreq = URLRequest(url: URL(string: releaseBase + "game.zip")!)
            zreq.cachePolicy = .reloadIgnoringLocalCacheData
            zreq.timeoutInterval = 120
            session.downloadTask(with: zreq) { file, resp, _ in
                guard (resp as? HTTPURLResponse)?.statusCode == 200, let file = file else { return }
                let ok = install(zip: file, expect: latest)
                if ok { DispatchQueue.main.async { done(true) } }
            }.resume()
        }.resume()
    }

    /// Unzips into a temporary folder, checks it, then swaps it in.
    static func install(zip: URL, expect: Int) -> Bool {
        let fm = FileManager.default
        let tmp = support.appendingPathComponent("incoming-\(UUID().uuidString)")
        defer { try? fm.removeItem(at: tmp) }
        do {
            try fm.createDirectory(at: tmp, withIntermediateDirectories: true)
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
            p.arguments = ["-x", "-k", zip.path, tmp.path]
            try p.run(); p.waitUntilExit()
            guard p.terminationStatus == 0,
                  fm.fileExists(atPath: tmp.appendingPathComponent("index.html").path),
                  version(of: tmp) == expect else { return false }
            let old = support.appendingPathComponent("old-game")
            try? fm.removeItem(at: old)
            if fm.fileExists(atPath: downloaded.path) { try fm.moveItem(at: downloaded, to: old) }
            try fm.moveItem(at: tmp, to: downloaded)
            try? fm.removeItem(at: old)
            return true
        } catch { return false }
    }
}

/// Serves files from the current game folder.
final class GameFiles: NSObject, WKURLSchemeHandler {
    var root: URL
    init(root: URL) { self.root = root.standardizedFileURL }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/"), let data = try? Data(contentsOf: file) else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!
            task.didReceive(r)
            task.didReceive(Data())
            task.didFinish()
            return
        }
        let mime = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        let headers = ["Content-Type": mime, "Content-Length": String(data.count), "Cache-Control": "no-cache"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: headers)!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Swallows keys the game does not use, so macOS does not beep on every arrow press.
final class GameWindow: NSWindow {
    override func noResponder(for eventSelector: Selector) {}
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate {
    var window: GameWindow!
    var web: WKWebView!
    var files: GameFiles!
    var selftestStarted = false

    func applicationDidFinishLaunching(_ note: Notification) {
        buildMenu()

        files = GameFiles(root: GameStore.current())
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(files, forURLScheme: scheme)
        config.websiteDataStore = .default()            // keeps saves between launches
        config.mediaTypesRequiringUserActionForPlayback = []
        if #available(macOS 12.3, *) { config.preferences.isElementFullscreenEnabled = true }

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsMagnification = false
        web.allowsBackForwardNavigationGestures = false
        web.setValue(false, forKey: "drawsBackground")  // no white flash before the game paints

        window = GameWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1280, height: 800),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered, defer: false)
        window.title = "Liberty Soldier"
        window.backgroundColor = NSColor(red: 0.078, green: 0.09, blue: 0.11, alpha: 1)
        window.minSize = NSSize(width: 960, height: 600)
        window.collectionBehavior = [.fullScreenPrimary]
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("LibertySoldierMain")
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)

        web.load(URLRequest(url: startURL))
        NSApp.activate(ignoringOtherApps: true)

        let env = ProcessInfo.processInfo.environment
        if env["LS_SELFTEST"] == nil || env["LS_RELEASE_BASE"] != nil {
            GameStore.checkForUpdate { [weak self] _ in self?.useNewGame() }
        }
    }

    /// Switches to a freshly downloaded game: right away on the briefing screen,
    /// or once the current mission is over (never mid-mission).
    func useNewGame() {
        files.root = GameStore.current().standardizedFileURL
        let inMission = "(() => { const h = document.getElementById('hud'); return !!h && !h.classList.contains('hidden'); })()"
        web.evaluateJavaScript(inMission) { [weak self] r, _ in
            guard let self = self else { return }
            if (r as? Bool) == true {
                DispatchQueue.main.asyncAfter(deadline: .now() + 20) { self.useNewGame() }
            } else {
                self.web.load(URLRequest(url: startURL))
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }

    // Links that leave the game (e.g. "Back to projects") open in the browser.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if url.scheme == scheme { return decisionHandler(.allow) }
        if action.targetFrame?.isMainFrame ?? true, ["http", "https", "mailto"].contains(url.scheme ?? "") {
            if url.host != nil { NSWorkspace.shared.open(url) }
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)   // subresources such as the web font
    }

    // Self-test for the build: LS_SELFTEST=/path/out.png checks the game booted,
    // that sounds and saves work, writes a snapshot of the window and quits.
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard let out = ProcessInfo.processInfo.environment["LS_SELFTEST"], !selftestStarted else { return }
        selftestStarted = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
            let js = """
            const r = await fetch('sounds/impactMetal_001.ogg'); const buf = await r.clone().arrayBuffer();
            let decoded = 'no'; try { const a = await new AudioContext().decodeAudioData(buf); decoded = a.duration.toFixed(2) + 's'; } catch (e) { decoded = 'fail ' + e; }
            localStorage.setItem('ls_selftest', '1');
            return JSON.stringify({ title: document.title, version: (await (await fetch('version.txt')).text()).trim(), game: typeof window.__g,
              loading: !!document.getElementById('loading') && getComputedStyle(document.getElementById('loading')).display,
              screen: document.getElementById('screen').className, sound: r.status,
              soundBytes: buf.byteLength, decoded, saveKey: localStorage.getItem('hive_drop_v1') !== null,
              storage: localStorage.getItem('ls_selftest'), font: document.fonts.check('600 16px "Barlow Condensed"') });
            """
            webView.callAsyncJavaScript(js, arguments: [:], in: nil, in: .page) { result in
                switch result {
                case .success(let v): print("SELFTEST", v)
                case .failure(let e): print("SELFTEST ERROR", e)
                }
                webView.takeSnapshot(with: nil) { img, _ in
                    if let img = img, let tiff = img.tiffRepresentation,
                       let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) {
                        try? png.write(to: URL(fileURLWithPath: out))
                    }
                    NSApp.terminate(nil)
                }
            }
        }
    }

    // A crashed web process would leave a blank window: reload instead.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: startURL))
    }

    @objc func reloadGame(_ sender: Any?) { web.load(URLRequest(url: startURL)) }

    func buildMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About Liberty Soldier",
                        action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide Liberty Soldier", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit Liberty Soldier", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        main.addItem(appItem)

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        let fs = viewMenu.addItem(withTitle: "Toggle Full Screen",
                                  action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fs.keyEquivalentModifierMask = [.command, .control]
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "Restart Game", action: #selector(reloadGame(_:)), keyEquivalent: "r")
        viewItem.submenu = viewMenu
        main.addItem(viewItem)

        let winItem = NSMenuItem()
        let winMenu = NSMenu(title: "Window")
        winMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winItem.submenu = winMenu
        main.addItem(winItem)
        NSApp.windowsMenu = winMenu

        NSApp.mainMenu = main
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
