/**
 * Taiyabah Masjid — mounting the widget timetable sync.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * A courtesy component with no UI: it starts widget-sync.js when the app
 * mounts and stops it on unmount. All of the behaviour — writing the effective
 * timetable to the widgets' shared store and asking them to redraw — lives in
 * widget-sync.js so it can be tested under Node; this is only where it hangs
 * off the app's lifecycle, the same way KeepReminders and KeepActivity do.
 *
 * It needs no platform guard and no switch: the native write is a no-op off a
 * real device and returns false rather than throwing, and keeping the widgets
 * correct is not something a person opts out of the way they do reminders.
 */
import { useEffect } from "react";
import { startWidgetSync } from "./widget-sync";

export default function KeepWidget() {
  useEffect(() => startWidgetSync(), []);
  return null;
}
