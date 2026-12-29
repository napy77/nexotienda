package app.nexotienda.otraapp

import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OtraAppModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("OtraApp")

    AsyncFunction("abrir") { url: String, paquete: String ->
      val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
        .addCategory(Intent.CATEGORY_BROWSABLE)
        .setPackage(paquete)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        appContext.throwingActivity.startActivity(intent)
        true
      } catch (_: ActivityNotFoundException) {
        false
      }
    }
  }
}
