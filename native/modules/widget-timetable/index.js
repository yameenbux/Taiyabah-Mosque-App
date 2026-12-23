/**
 * Taiyabah Masjid — handing the live timetable to the home-screen widgets.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * WHY THIS EXISTS. The widgets (iOS WidgetKit, Android AppWidget) ship a
 * timetable baked in at build time. That is the right floor — a widget must
 * work on a phone that has never opened the app — but it is only a floor: when
 * the committee corrects a time in the database, src/timetable.js downloads it
 * and lays it over the floor, and nothing carried that correction across to the
 * widgets. They stayed on the build-time copy until the next app release.
 *
 * This is the one native surface that fixes that. The app writes the effective
 * timetable — floor plus every correction, already in the widget's own shape —
 * into the place each platform's widget reads, and asks it to redraw:
 *   · iOS: the App Group container the widget's Source.load() prefers, then
 *     WidgetCenter.reloadAllTimelines().
 *   · Android: a file in the app's files dir that the provider's timetable()
 *     prefers over res/raw, then an APPWIDGET_UPDATE broadcast.
 *
 * Everything here is a no-op anywhere but a real device, and says so by
 * returning false rather than throwing — so a caller never has to ask which
 * platform it is on before calling. The module is optional on purpose: it is
 * not in an Expo Go build, and requiring it outright would take the app down on
 * a platform that was never going to use it.
 */
import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";

const native =
  Platform.OS === "web" ? null : requireOptionalNativeModule("TaiyabahWidgetTimetable");

/**
 * Persist the widget-shaped timetable and trigger a widget reload.
 * @param {{days: Record<string, object>}} obj the effective timetable, exactly
 *   the shape the widget decodes: days keyed by yyyy-MM-dd, each with jamaat,
 *   begins and (on Fridays) jummah.
 * @returns {Promise<boolean>} whether the native side wrote and reloaded.
 */
export async function writeWidgetTimetable(obj) {
  if (!native) return false;
  try {
    return !!(await native.write(JSON.stringify(obj)));
  } catch {
    return false;
  }
}
