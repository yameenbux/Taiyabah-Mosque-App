/**
 * Taiyabah Masjid — the next jamāʿah, without opening the app.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The highest-value thing on the whole iOS list: the app exists to answer one
 * question, and a widget answers it without the app being opened at all.
 *
 * WIRED INTO THE BUILD. app.json carries `ios.appleTeamId` (39N949HRK3),
 * registers `@bacons/apple-targets` and `./plugins/with-xcode-object-version`
 * (which raises objectVersion so the PBXFileSystemSynchronizedRootGroup this
 * plugin emits is valid), and declares the App Group on the app side. So the
 * widget ships, the Watch complications come with it, and — since the app now
 * writes the live timetable into the App Group (modules/widget-timetable) — the
 * widget's Source.load() reads a timetable that follows the committee's
 * corrections rather than only the copy baked in beside this file.
 *
 * This was blocked for a while: @bacons/apple-targets needs a Team ID from the
 * Apple Developer account, and the PBXFileSystemSynchronizedRootGroup it emits
 * is an Xcode 16 construct needing objectVersion >= 70 while Expo SDK 52
 * generates 46. Both are now handled — the account exists and
 * with-xcode-object-version bumps the version — which is why this is live.
 *
 * The same code serves the Apple Watch. A WidgetKit extension that offers the
 * accessory families — accessoryRectangular, accessoryCircular, accessoryInline
 * — provides the Watch's complications and the iPhone's Lock Screen widgets
 * from one target, so there is no second thing to keep in step.
 */
module.exports = config => ({
  type: "widget",
  /* NO SPACE IN THIS NAME. It becomes the Xcode target name verbatim, and
     EAS looks the target up by the name with whitespace stripped — it asked
     for 'NextJamaah', the project contained 'Next Jamaah', and the build died
     at "Could not find target 'NextJamaah' in project.pbxproj", after prebuild
     and pods had both passed. Nobody sees this string: the name in the widget
     gallery is configurationDisplayName in index.swift. check-targets.mjs
     fails on whitespace here so this cannot come back. */
  name: "NextJamaah",
  icon: "../../assets/icon.png",
  /* The same group the app declares, so the widget can read what the app
     writes once that path is wired on a device. */
  entitlements: {
    "com.apple.security.application-groups": ["group.com.taiyabahmasjid.app"],
  },
  /* The timetable travels INSIDE the widget. A widget that depends on the app
     having been opened recently shows a blank slot to somebody who installed
     it and then did not launch the app, which is precisely the person a widget
     is for. */
  resources: ["./timetable.json"],
  deploymentTarget: "17.0",
  colors: {
    WidgetBackground: { light: "#FCFAF3", dark: "#24091A" },
  },
});
