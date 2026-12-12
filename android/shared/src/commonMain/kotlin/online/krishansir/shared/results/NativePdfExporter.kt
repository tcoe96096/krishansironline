package online.krishansir.shared.results

/** Called on the main thread after explicit user consent. Implementations must
 * copy input if retained, clear temporary copies and complete at most once. */
interface NativePdfExportCompletion {
    fun finished(saved: Boolean)
}
interface NativePdfExporter {
    fun export(pdf: ByteArray, completion: NativePdfExportCompletion)
    fun cancel()
}

/** Separate study export contract; scorecard export retains its existing filename and policy. */
interface NativeStudyExporter {
    fun exportStudy(bytes: ByteArray, format: String, completion: NativePdfExportCompletion)
    fun cancel()
}
