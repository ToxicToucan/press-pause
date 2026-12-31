import SwiftUI
import UIKit

@main
struct VoiceTestApp: App {
  var body: some Scene { WindowGroup { MainPage() } }
}

struct MainPage: View {
  @StateObject private var tester = Tester()
  @State private var voice = Voice.pokkaBritishMan
  @State private var minutes = 10.0
  @State private var battery = ""
  @State private var isCopied = false
  @State private var asksToClear = false
  @FocusState private var isTyping: Bool

  var body: some View {
    NavigationStack {
      List {
        Section {
          Text("Pick a voice, unplug the phone, tap Start, then lock the phone. It reads a made-up story and measures itself.")
        }
        Section("Voice") {
          ForEach(Voice.allCases) { each in
            HStack {
              Button {
                voice = each
              } label: {
                HStack {
                  Image(systemName: voice == each ? "largecircle.fill.circle" : "circle")
                  VStack(alignment: .leading) {
                    Text(each.name)
                    Text(each.size).font(.caption).foregroundStyle(.secondary)
                  }
                }
              }
              .accessibilityAddTraits(voice == each ? .isSelected : [])
              Spacer()
              if tester.downloaded.contains(each) {
                Image(systemName: "checkmark").accessibilityLabel("Downloaded")
              } else {
                Button("Download") { tester.download(each) }.buttonStyle(.bordered)
              }
            }
            .buttonStyle(.plain)
          }
          .disabled(tester.isBusy)
        }
        Section {
          Picker("Reads for", selection: $minutes) {
            Text("1 minute").tag(1.0)
            Text("10 minutes").tag(10.0)
          }
          .disabled(tester.isBusy)
          HStack {
            Text("Battery now")
            TextField("Percent", text: $battery).keyboardType(.numberPad).multilineTextAlignment(.trailing).focused($isTyping)
          }
          if tester.isBusy {
            Button("Stop", role: .destructive) { tester.stop() }
          } else {
            Button("Start") {
              isTyping = false
              tester.test(voice, minutes: minutes, battery: battery)
              battery = ""
            }
            .disabled(!tester.downloaded.contains(voice))
            if !battery.isEmpty && !tester.results.isEmpty {
              Button("Add battery to the results") {
                isTyping = false
                tester.addBattery(battery)
                battery = ""
              }
            }
          }
          if !tester.status.isEmpty { Text(tester.status).monospacedDigit() }
        } footer: {
          Text("Type the battery percent before Start, and again when it is done. An app can only see it in steps of 5.")
        }
        if !tester.results.isEmpty {
          Section("Results") {
            Button(isCopied ? "Copied" : "Copy results") {
              UIPasteboard.general.string = tester.results
              isCopied = true
            }
            if !tester.sounds.isEmpty { ShareLink("Share the recordings", items: tester.sounds) }
            Text(tester.results).font(.footnote.monospaced()).textSelection(.enabled)
            Button("Clear results", role: .destructive) { asksToClear = true }.disabled(tester.isBusy)
          }
        }
      }
      .navigationTitle("Voice Test")
      .onChange(of: tester.results) { isCopied = false }
      .confirmationDialog("Clear the results and recordings?", isPresented: $asksToClear, titleVisibility: .visible) {
        Button("Clear", role: .destructive) { tester.clear() }
      }
    }
    .onAppear {
      let defaults = UserDefaults.standard
      if let names = defaults.string(forKey: "voices") {
        tester.testByItself(names.split(separator: ",").map(String.init), minutes: max(0.1, defaults.double(forKey: "minutes")))
      }
    }
  }
}
