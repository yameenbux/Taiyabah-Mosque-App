/**
 * Taiyabah Masjid — handing the live timetable to the Android widget.
 * Copyright (c) 2026 Yameen Bux. All rights reserved. See LICENSE.md.
 *
 * The counterpart of the iOS module. The app serialises the effective
 * timetable — floor plus every downloaded correction, already in the widget's
 * own shape — and this writes it to a file in the app's files dir that the
 * provider's timetable() reads before it falls back to res/raw, then broadcasts
 * APPWIDGET_UPDATE so the widget redraws from it.
 *
 * WHY A STRING CLASS NAME FOR THE PROVIDER. This is a separate Gradle library
 * module; the widget provider (NextJamaahWidget) is copied into the APP module
 * at prebuild by plugins/with-android-widget.js, so it is not on this module's
 * compile classpath. Referencing it as NextJamaahWidget::class.java would not
 * compile. The class name is fixed in its source
 * (com.taiyabahmasjid.app.widget.NextJamaahWidget) regardless of the build
 * variant's applicationId, so ComponentName(packageName, PROVIDER) addresses it
 * for the release build and the .dev build alike.
 */
package com.taiyabahmasjid.app.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class WidgetTimetableModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("TaiyabahWidgetTimetable")

    AsyncFunction("write") { json: String ->
      try {
        /* Written through a temp file and renamed so the widget never reads a
           half-written timetable — it sees the previous one or the new one. */
        val dir = context.filesDir
        val target = File(dir, FILE_NAME)
        val tmp = File(dir, "$FILE_NAME.tmp")
        tmp.writeText(json, Charsets.UTF_8)
        if (!tmp.renameTo(target)) {
          target.writeText(json, Charsets.UTF_8)
          tmp.delete()
        }

        val component = ComponentName(context.packageName, PROVIDER)
        val manager = AppWidgetManager.getInstance(context)
        val ids = manager.getAppWidgetIds(component)
        /* Explicit broadcast to the provider with the live ids: the standard
           way to force a redraw. If no widget is placed, ids is empty and this
           is a harmless no-op. */
        val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
          setClassName(context.packageName, PROVIDER)
          putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        }
        context.sendBroadcast(intent)
        true
      } catch (e: Exception) {
        false
      }
    }
  }

  companion object {
    private const val FILE_NAME = "taiyabah_widget_timetable.json"
    private const val PROVIDER = "com.taiyabahmasjid.app.widget.NextJamaahWidget"
  }
}
