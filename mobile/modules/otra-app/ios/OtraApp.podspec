Pod::Spec.new do |s|
  s.name           = 'OtraApp'
  s.version        = '1.0.0'
  s.summary        = 'Abre un enlace solo en la app que es su dueña.'
  s.author         = 'Linware'
  s.homepage       = 'https://nexotienda.app'
  s.platforms      = { :ios => '15.1' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
