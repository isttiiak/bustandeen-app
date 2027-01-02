package com.bustandeen.share

import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.view.View
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import kotlinx.coroutines.launch

private const val PNG = "image/png"
private const val KEEP_MS = 60 * 60 * 1000L

/** A view of the app as a picture: to the share sheet, or into the phone's pictures. */
class BustanShareModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val folder: File
    get() = File(context.cacheDir, "share")

  override fun definition() = ModuleDefinition {
    Name("BustanShare")

    Constant("canSave") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q }

    // Drawn on the main thread, where views live; written on another, since a large PNG takes a while.
    AsyncFunction("capture") { view: View, name: String, promise: Promise ->
      if (view.width == 0 || view.height == 0) {
        promise.reject(ShareException("The view has no size"))
        return@AsyncFunction
      }
      val picture =
        try {
          Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        } catch (e: OutOfMemoryError) {
          promise.reject(ShareException("Not enough memory"))
          return@AsyncFunction
        }
      view.draw(Canvas(picture))
      appContext.backgroundCoroutineScope.launch {
        try {
          promise.resolve(write(picture, name))
        } catch (e: IOException) {
          promise.reject(ShareException("The picture could not be written"))
        } finally {
          picture.recycle()
        }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("share") { file: String, title: String ->
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.bustanshare", made(file))
      val send =
        Intent(Intent.ACTION_SEND)
          .setType(PNG)
          .putExtra(Intent.EXTRA_STREAM, uri)
          .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      // The sheet shows its small picture from here.
      send.clipData = ClipData.newUri(context.contentResolver, title, uri)
      activity.startActivity(Intent.createChooser(send, title))
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("save") { file: String ->
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) throw ShareException("Not on this Android")
      val from = made(file)
      val about =
        ContentValues().apply {
          put(MediaStore.Images.Media.DISPLAY_NAME, file)
          put(MediaStore.Images.Media.MIME_TYPE, PNG)
          put(MediaStore.Images.Media.RELATIVE_PATH, "${Environment.DIRECTORY_PICTURES}/Bustandeen")
          put(MediaStore.Images.Media.IS_PENDING, 1)
        }
      val store = context.contentResolver
      val uri =
        store.insert(MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), about)
          ?: throw ShareException("The picture could not be saved")
      try {
        val out = store.openOutputStream(uri) ?: throw IOException()
        out.use { to -> from.inputStream().use { it.copyTo(to) } }
        store.update(uri, ContentValues().apply { put(MediaStore.Images.Media.IS_PENDING, 0) }, null, null)
      } catch (e: IOException) {
        store.delete(uri, null, null)
        throw ShareException("The picture could not be saved")
      }
    }
  }

  /** Older pictures go first: an app that was given one has long read it. */
  private fun write(picture: Bitmap, name: String): String {
    folder.mkdirs()
    val now = System.currentTimeMillis()
    folder.listFiles()?.filter { now - it.lastModified() > KEEP_MS }?.forEach { it.delete() }
    val file = File(folder, "${name.replace(Regex("[^A-Za-z0-9-]"), "-")}-$now.png")
    file.outputStream().use {
      if (!picture.compress(Bitmap.CompressFormat.PNG, 100, it)) throw IOException()
    }
    return file.name
  }

  /** Only a picture made here: a name with a path in it finds nothing. */
  private fun made(name: String): File {
    val file = File(folder, File(name).name)
    if (!file.isFile) throw ShareException("The picture is gone")
    return file
  }
}

private class ShareException(message: String) : CodedException(message)
