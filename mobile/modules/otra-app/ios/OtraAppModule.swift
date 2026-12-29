import ExpoModulesCore
import UIKit

public class OtraAppModule: Module {
  public func definition() -> ModuleDefinition {
    Name("OtraApp")

    // El paquete es cosa de Android. Acá `universalLinksOnly` no abre nunca el navegador.
    AsyncFunction("abrir") { (url: URL, _: String, promise: Promise) in
      UIApplication.shared.open(url, options: [.universalLinksOnly: true]) { abrio in
        promise.resolve(abrio)
      }
    }.runOnQueue(.main)
  }
}
