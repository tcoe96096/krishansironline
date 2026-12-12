package online.krishansir.shared

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.get
import io.ktor.client.statement.bodyAsChannel
import io.ktor.http.*
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import kotlinx.coroutines.CancellationException
import online.krishansir.shared.results.ResultPdfRenderer
import online.krishansir.shared.results.ResultPdfPage

internal data class PublicLearningPdf(val title: String, val url: String)
private data class PastPaper(val year: Int, val level: String, val en: String, val hi: String, val url: String)
private val papers = listOf(
    PastPaper(2024, "PRT", "PRT · Set A", "प्राथमिक शिक्षक · सेट A", "https://bseh.org.in/uploads/files/766eb2657ea5ffecb746f843b78cc425.pdf"),
    PastPaper(2024, "TGT", "English · Set A", "अंग्रेज़ी · सेट A", "https://bseh.org.in/uploads/files/0eace510154b6ddbab3db2e00506ccc8.pdf"),
    PastPaper(2024, "PGT", "Political Science · Set A", "राजनीति विज्ञान · सेट A", "https://bseh.org.in/uploads/files/9b6a650db4cc77f282b65843c546e71f.pdf"),
    PastPaper(2023, "PRT", "PRT · Set A", "प्राथमिक शिक्षक · सेट A", "https://bseh.org.in/uploads/files/bff4c201b0581a3fbb9455efaa95ac32.pdf"),
    PastPaper(2023, "TGT", "English · Set A", "अंग्रेज़ी · सेट A", "https://bseh.org.in/uploads/files/60b268c76ac3043a584adef9dc5784fb.pdf"),
    PastPaper(2023, "PGT", "Political Science · Set A", "राजनीति विज्ञान · सेट A", "https://bseh.org.in/uploads/files/addc827ef5e547040023cd68eddfc691.pdf")
)

internal fun isApprovedLearningPdf(value: String): Boolean = runCatching {
    val url = Url(value)
    url.protocol == URLProtocol.HTTPS && url.port == 443 && url.user == null && url.password == null &&
        url.host in setOf("bseh.org.in","www.bseh.org.in","ctet.nic.in","ugcnet.nta.nic.in","cdnbbsr.s3waas.gov.in",
            "ssc.gov.in","rrbcdg.gov.in","www.rrbcdg.gov.in","hssc.gov.in","www.hssc.gov.in","hpsc.gov.in","www.hpsc.gov.in",
            "upsc.gov.in","www.upsc.gov.in","ibps.in","www.ibps.in","ncert.nic.in","www.ncert.nic.in") &&
        url.encodedPath.endsWith(".pdf", ignoreCase = true)
}.getOrDefault(false)

private suspend fun fetchPublicPdf(address: String): ByteArray? {
    if (!isApprovedLearningPdf(address)) return null
    val client = HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 45000; connectTimeoutMillis = 10000 }
    }
    return try {
        val response = client.get(address)
        if (!response.status.isSuccess()) return null
        val bytes = response.bodyAsChannel().readRemaining(10485761L).readByteArray()
        bytes.takeIf { it.size in 8..10485760 && it.copyOfRange(0,5).contentEquals("%PDF-".encodeToByteArray()) }
    } catch(e: CancellationException) { throw e }
      catch(_: Exception) { null }
      finally { client.close() }
}

@Composable
internal fun NativePreviousPapers(examId: String, hindi: Boolean, renderer: ResultPdfRenderer?) {
    fun tr(en: String, hi: String) = if(hindi) hi else en
    var year by remember(examId) { mutableStateOf(2024) }
    var level by remember(examId) { mutableStateOf("All") }
    var selected by remember(examId) { mutableStateOf<PublicLearningPdf?>(null) }
    Text(tr("Previous year question papers","पिछले वर्षों के प्रश्नपत्र"),style = MaterialTheme.typography.titleLarge)
    if (examId != "htet") {
        Text(tr("No verified direct question paper PDFs are available in this section yet.","इस परीक्षा के सत्यापित PDF प्रश्नपत्र अभी उपलब्ध नहीं हैं।"))
        return
    }
    Text(tr("Selected original BSEH papers · Read in app · Not a scored test","BSEH के चुनिंदा मूल प्रश्नपत्र · ऐप में पढ़ें · अंकित टेस्ट नहीं"),style = MaterialTheme.typography.bodySmall)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf(2024,2023).forEach { value -> FilterChip(year == value,{ year = value },label = { Text(value.toString()) }) }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        listOf("All","PRT","TGT","PGT").forEach { value -> FilterChip(level == value,{ level = value },label = { Text(if(value == "All") tr("All","सभी") else value) }) }
    }
    if(renderer == null) Text(tr("PDF rendering is unavailable in this build.","इस बिल्ड में PDF रीडर उपलब्ध नहीं है।"))
    papers.filter { it.year == year && (level == "All" || it.level == level) }.forEach { paper ->
        OutlinedCard(onClick = { selected = PublicLearningPdf("HTET " + year + " · " + paper.level + " · " + if(hindi) paper.hi else paper.en, paper.url) },
            enabled = renderer != null, modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp),verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("HTET " + paper.year + " · " + paper.level,style = MaterialTheme.typography.labelMedium)
                Text(if(hindi) paper.hi else paper.en,style = MaterialTheme.typography.titleMedium)
                Text(tr("BSEH official PDF · Read ›","BSEH मूल PDF · पढ़ें ›"),color = MaterialTheme.colorScheme.primary)
            }
        }
    }
    val active = selected
    if(active != null && renderer != null) PublicLearningPdfReader(active,renderer,hindi) { selected = null }
}

@Composable
internal fun PublicLearningPdfReader(document: PublicLearningPdf, renderer: ResultPdfRenderer, hindi: Boolean, close: () -> Unit) {
    fun tr(en: String, hi: String) = if(hindi) hi else en
    var bytes by remember(document.url) { mutableStateOf<ByteArray?>(null) }
    var loading by remember(document.url) { mutableStateOf(true) }
    var retry by remember(document.url) { mutableStateOf(0) }
    var index by remember(document.url) { mutableStateOf(0) }
    var rendered by remember(document.url) { mutableStateOf<ResultPdfPage?>(null) }
    var rendering by remember(document.url) { mutableStateOf(false) }
    var renderError by remember(document.url) { mutableStateOf(false) }
    LaunchedEffect(document.url,retry) {
        loading = true; bytes = null; rendered = null; index = 0
        bytes = fetchPublicPdf(document.url)
        loading = false
    }
    LaunchedEffect(bytes,index) {
        val pdf = bytes ?: return@LaunchedEffect
        rendering = true; renderError = false; rendered = null
        try {
            rendered = renderer.render(pdf,index)
            renderError = rendered == null
        } finally { rendering = false }
    }
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().safeDrawingPadding().padding(12.dp),verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
                    Text(document.title,Modifier.weight(1f),style = MaterialTheme.typography.titleMedium)
                    TextButton(onClick = close) { Text(tr("Close","बंद करें")) }
                }
                if(loading || rendering) {
                    Box(Modifier.weight(1f).fillMaxWidth(),contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                } else if(bytes == null || renderError) {
                    Text(tr("PDF unavailable, unsupported or larger than 10 MiB. Retry later.","PDF अनुपलब्ध, असमर्थित या 10 MiB से बड़ी है। पुनः प्रयास करें।"))
                    OutlinedButton(onClick = { retry++ }) { Text(tr("Retry","पुनः प्रयास")) }
                } else {
                    val page = rendered
                    if(page != null) {
                        Image(page.bitmap,tr("PDF page ","PDF पृष्ठ ")+(index+1),Modifier.weight(1f).fillMaxWidth(),contentScale = ContentScale.Fit)
                        Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween,verticalAlignment = Alignment.CenterVertically) {
                            TextButton(enabled = index > 0,onClick = { index-- }) { Text(tr("Previous","पिछला")) }
                            Text("${index+1} / ${page.pageCount}")
                            TextButton(enabled = index+1 < page.pageCount,onClick = { index++ }) { Text(tr("Next","अगला")) }
                        }
                    }
                }
                Text(tr("Original public document · Not stored on KSOL servers","मूल सार्वजनिक दस्तावेज · KSOL सर्वर पर संग्रहीत नहीं"),style = MaterialTheme.typography.labelSmall)
            }
        }
    }
}
