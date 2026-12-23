/**
 * Taiyabah Masjid — handing the live timetable to the iOS widget.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The whole native surface is write(json). The app serialises the effective
 * timetable — floor plus every downloaded correction, already in the widget's
 * own shape — and this drops it into the App Group container that the widget's
 * Source.load() reads before it falls back to its bundled copy, then asks
 * WidgetKit to rebuild every timeline so the home screen, the Lock Screen and
 * the Watch all redraw from it.
 *
 * WHY THE APP GROUP AND NOT A PUSH. The timetable is already on the device —
 * src/timetable.js downloaded it. Writing a file the extension can read is the
 * whole job; there is no server, no APNs and no background work. The group id
 * is the one both targets declare: group.com.taiyabahmasjid.app (app.json's
 * ios.entitlements and targets/widget/expo-target.config.js).
 */
import ExpoModulesCore
import Foundation
import WidgetKit

public class TaiyabahWidgetTimetableModule: Module {
  private static let appGroup = "group.com.taiyabahmasjid.app"
  private static let fileName = "timetable.json"

  public func definition() -> ModuleDefinition {
    Name("TaiyabahWidgetTimetable")

    /* The JSON is built in JS, so it crosses the bridge as one string. Writing
       it atomically means the widget never reads a half-written file — it sees
       either the previous timetable or the new one, never a truncated one. */
    AsyncFunction("write") { (json: String) -> Bool in
      guard let dir = FileManager.default
        .containerURL(forSecurityApplicationGroupIdentifier: Self.appGroup) else {
        /* No shared container means the entitlement is missing — nothing this
           code can do, and not worth throwing over: the widget keeps its
           bundled floor, which is correct, just not the latest correction. */
        return false
      }
      let url = dir.appendingPathComponent(Self.fileName)
      do {
        try json.data(using: .utf8)?.write(to: url, options: .atomic)
      } catch {
        return false
      }
      /* Rebuild every timeline so the next-jamāʿah entries are recomputed from
         the just-written times. Available since iOS 14; the widget itself
         deploys to 17, so this is always available where a widget exists. */
      if #available(iOS 14.0, *) {
        WidgetCenter.shared.reloadAllTimelines()
      }
      return true
    }
  }
}
