# 앱 안 쿠팡 웹뷰의 저장소 지우기 (F3-47 4번, docs/stack-v2.md E.15.4).
# 꼴은 같은 빌드에 든 expo-keep-awake 58.0.4 podspec을 그대로 따른다.
Pod::Spec.new do |s|
  s.name           = 'WebDataStore'
  s.version        = '1.0.0'
  s.summary        = 'Clears WKWebsiteDataStore.default() for the in-app Coupang web view'
  s.description    = 'Clears WKWebsiteDataStore.default() for the in-app Coupang web view'
  s.license        = 'UNLICENSED'
  s.author         = 'jipbap'
  s.homepage       = 'https://github.com/jhs851/jipbap'
  s.platforms      = {
    :ios => '16.4'
  }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,swift}"
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
