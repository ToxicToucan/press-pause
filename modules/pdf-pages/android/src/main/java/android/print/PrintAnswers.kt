package android.print

/**
 * Android lets only its own package make these two, although any app may print into a file with them. So this file
 * says it is in that package, as expo-print does too.
 */
abstract class LayoutAnswer : PrintDocumentAdapter.LayoutResultCallback()

abstract class WriteAnswer : PrintDocumentAdapter.WriteResultCallback()
