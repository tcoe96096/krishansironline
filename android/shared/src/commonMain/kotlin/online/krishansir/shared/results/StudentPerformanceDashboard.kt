package online.krishansir.shared.results

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import online.krishansir.shared.auth.*
import online.krishansir.shared.ksolText
import kotlin.math.round

internal data class AttemptStats(val count: Int,val average: Double,val best: Double)
internal fun verifiedStats(rows: List<ResultAttempt>): AttemptStats? {
    val values = rows.filter { it.status == "submitted" }.mapNotNull {
        val score = it.score ?: return@mapNotNull null
        val total = it.total ?: return@mapNotNull null
        if(!score.isFinite() || !total.isFinite() || total <= 0 || score !in 0.0..total) null else 100.0 * (score/total)
    }
    if(values.isEmpty()) return null
    return AttemptStats(values.size,values.average(),values.max())
}
internal fun ResultAttempt.categoryKey(): String =
    if(audience in setOf("school","competitive") && !category.isNullOrBlank())
        audience+":"+category.trim().lowercase() else "unknown:"+testId

@Composable
internal fun StudentPerformanceDashboard(controller: StudentSessionController?,
    factory: ((VerifiedStudentSession)->StudentResultClient)?, openResults: ()->Unit) {
    if(controller == null || factory == null) return
    val state by controller.state.collectAsState()
    var session by remember(controller) { mutableStateOf<VerifiedStudentSession?>(null) }
    LaunchedEffect(controller,state) {
        session = null
        while(state == StudentSessionState.SignedIn) {
            session = controller.verifiedSession()
            delay(1000L)
        }
    }
    val current = session ?: return
    if(state != StudentSessionState.SignedIn || current.isExpired()) return
    key(current.userId) {
        var response by remember { mutableStateOf<ResultResponse<List<ResultAttempt>>?>(null) }
        var refresh by remember { mutableStateOf(0) }
        LaunchedEffect(current.userId,refresh) {
            response = null
            val verified = controller.verifiedSession()?.takeIf { it.userId == current.userId && !it.isExpired() }
            if(verified != null) {
                val api = factory(verified)
                try {
                    val loaded = api.history()
                    if(controller.verifiedSession()?.userId == current.userId) response = loaded
                } finally { api.close() }
            }
        }
        Text(ksolText("My exam performance","मेरा परीक्षा प्रदर्शन"),style=MaterialTheme.typography.titleLarge)
        when(val result = response) {
            null -> LinearProgressIndicator(Modifier.fillMaxWidth())
            ResultResponse.Unavailable -> Text(ksolText("Performance unavailable. Refresh to retry.","प्रदर्शन उपलब्ध नहीं है। पुनः प्रयास करें।"))
            is ResultResponse.Ok -> PerformanceSummary(result.value,latest=true)
        }
        Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick=openResults) { Text(ksolText("Exam history","परीक्षा इतिहास")) }
            TextButton(onClick={refresh++}) { Text(ksolText("Refresh","रिफ्रेश")) }
        }
    }
}

@Composable
internal fun PerformanceSummary(attempts: List<ResultAttempt>, latest: Boolean) {
    val colors=MaterialTheme.colorScheme
    val categorized=attempts.filter { it.audience in setOf("school","competitive") && !it.category.isNullOrBlank() }
    val groups=categorized.groupBy { it.categoryKey() }
    val verified=groups.values.filter { verifiedStats(it) != null }
    Text(if(latest) ksolText("Latest 50 attempts • verified submitted scores only","नवीनतम 50 प्रयास • केवल सत्यापित जमा अंक")
        else ksolText("This result page • verified submitted scores only","इस परिणाम पृष्ठ पर • केवल सत्यापित जमा अंक"),style=MaterialTheme.typography.labelSmall)
    if(verified.isEmpty()) Text(ksolText("No categorized, verified scores yet.","अभी श्रेणीवार सत्यापित अंक उपलब्ध नहीं हैं।"))
    if(attempts.any { it.categoryKey().startsWith("unknown:") }) Text(ksolText("Attempts without confirmed category are excluded from averages.","अपुष्ट श्रेणी वाले प्रयास औसत में शामिल नहीं हैं।"),style=MaterialTheme.typography.labelSmall)
    for(audience in listOf("school","competitive")) {
        val sections=verified.filter { it.first().audience == audience }
        if(sections.isEmpty()) continue
        Text(if(audience=="school") ksolText("School examinations","स्कूली परीक्षाएँ") else ksolText("Competitive examinations","प्रतियोगी परीक्षाएँ"),
            style=MaterialTheme.typography.titleMedium,color=colors.primary)
        sections.forEach { rows ->
            val stats=verifiedStats(rows) ?: return@forEach
            OutlinedCard(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                    Text(rows.first().category.orEmpty(),style=MaterialTheme.typography.titleMedium)
                    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        Metric(stats.count.toString(),ksolText("Scored tests","अंकित टेस्ट"),Modifier.weight(1f))
                        Metric(percent(stats.average),ksolText("Average","औसत"),Modifier.weight(1f))
                        Metric(percent(stats.best),ksolText("Best","सर्वोच्च"),Modifier.weight(1f))
                    }
                    LinearProgressIndicator(progress={(stats.average/100.0).toFloat()},modifier=Modifier.fillMaxWidth())
                    val subjects=rows.filter { !it.subject.isNullOrBlank() }.groupBy { it.subject.orEmpty() }
                    if(subjects.isNotEmpty()) {
                        Text(ksolText("Subject averages","विषयवार औसत"),style=MaterialTheme.typography.labelLarge)
                        subjects.entries.sortedBy { it.key }.forEach { (subject,items) ->
                            val stat=verifiedStats(items)
                            if(stat != null) {
                                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                                    Text(subject,Modifier.weight(1f),style=MaterialTheme.typography.bodySmall)
                                    Text(percent(stat.average)+" · "+stat.count,style=MaterialTheme.typography.labelMedium)
                                }
                                LinearProgressIndicator(progress={(stat.average/100).toFloat()},modifier=Modifier.fillMaxWidth())
                            }
                        }
                    }
                }
            }
        }
    }
    Text(ksolText("Average = mean of individual test percentages, not rank or syllabus mastery.","औसत = अलग-अलग टेस्ट के प्रतिशत का औसत; यह रैंक या पाठ्यक्रम दक्षता नहीं है।"),style=MaterialTheme.typography.labelSmall)
}

private fun percent(value: Double)=(round(value*10)/10).toString()+"%"

@Composable
private fun Metric(value: String,label: String,modifier: Modifier) {
    Column(modifier,verticalArrangement=Arrangement.spacedBy(4.dp)) {
        Text(value,style=MaterialTheme.typography.titleLarge,color=MaterialTheme.colorScheme.primary)
        Text(label,style=MaterialTheme.typography.labelSmall)
    }
}
