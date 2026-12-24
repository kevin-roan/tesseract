Pod::Spec.new do |s|
  s.name           = 'TesseractIsland'
  s.version        = '1.0.0'
  s.summary        = 'Live Activity, screen capture, OCR and share inbox bridge for Tesseract'
  s.description    = 'Expo module that drives the Tesseract Live Activity and reads the app-group inbox written by the extensions.'
  s.author         = 'Tesseract'
  s.homepage       = 'https://github.com/kevin-roan/tesseract'
  s.license        = 'MIT'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.weak_frameworks = 'ActivityKit', 'Vision', 'WidgetKit'

  s.source_files = "**/*.swift"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
