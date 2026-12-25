Pod::Spec.new do |s|
  s.name           = 'TaiyabahWidgetTimetable'
  s.version        = '1.0.0'
  s.summary        = 'Writes the live timetable to the App Group and reloads the widget.'
  s.description    = 'A thin wrapper: write the effective timetable JSON into the shared App Group container the widget reads, then WidgetCenter.reloadAllTimelines().'
  s.author         = 'Taiyabah Masjid'
  s.homepage       = 'https://www.taiyabahmasjid.com'
  s.license        = { :type => 'Proprietary' }
  # Must not exceed the app's own deployment target. Expo SDK 52 defaults to
  # iOS 15.1 and nothing in app.json raises it; WidgetKit's reloadAllTimelines
  # is guarded for 14.0 in the Swift, so nothing here needs more than 15.1.
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }

  s.source_files = "**/*.{h,m,mm,swift,hpp,cpp}"
end
