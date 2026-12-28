package online.krishansir.shared.catalog

import online.krishansir.shared.KsolEmptyState
import online.krishansir.shared.KsolSearchField
import online.krishansir.shared.KsolSpace
import online.krishansir.shared.KsolStatusBanner
import online.krishansir.shared.LocalKsolLanguage
import online.krishansir.shared.ksolText

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

private val newsPeriods = listOf(
    "daily" to ("Daily" to "दैनिक"),
    "weekly" to ("Weekly" to "साप्ताहिक"),
    "monthly" to ("Monthly" to "मासिक"),
    "quarterly" to ("Quarterly" to "त्रैमासिक"),
    "halfyearly" to ("Half-yearly" to "अर्धवार्षिक"),
    "yearly" to ("Yearly" to "वार्षिक")
)

// Calendar periods use the archive's verified date, not the device clock.
internal fun newsPeriodStart(asOf: String, retentionStart: String, period: String): String {
    if (period == "yearly") return retentionStart
    var year = asOf.substring(0, 4).toInt()
    var month = asOf.substring(5, 7).toInt()
    var day = asOf.substring(8, 10).toInt()
    fun previousMonth() { if (month == 1) { year--; month = 12 } else month-- }
    fun daysInMonth(): Int = when (month) {
        2 -> if (year % 4 == 0 && (year % 100 != 0 || year % 400 == 0)) 29 else 28
        4, 6, 9, 11 -> 30
        else -> 31
    }
    when (period) {
        "weekly" -> repeat(6) { if (day == 1) { previousMonth(); day = daysInMonth() } else day-- }
        "monthly", "quarterly", "halfyearly" -> {
            repeat(when (period) { "quarterly" -> 2; "halfyearly" -> 5; else -> 0 }) { previousMonth() }
            day = 1
        }
    }
    val start = year.toString().padStart(4, '0') + "-" + month.toString().padStart(2, '0') + "-" + day.toString().padStart(2, '0')
    return maxOf(start, retentionStart)
}

internal fun availableNewsMonths(archive: NewsIndex, period: String): List<NewsMonth> {
    if (period == "daily") return listOfNotNull(archive.months.maxByOrNull { it.month })
    val first = newsPeriodStart(archive.asOf, archive.retentionStart, period).take(7)
    return archive.months.filter { it.month >= first }
}

internal fun newsWindowStart(archive: NewsIndex, period: String, items: List<NewsArticle>): String {
    if (period == "daily") {
        return items.asSequence().map { it.date }.filter { it in archive.retentionStart..archive.asOf }
            .maxOrNull() ?: archive.asOf
    }
    return newsPeriodStart(archive.asOf, archive.retentionStart, period)
}

@Composable
internal fun CurrentAffairsScreen(api: CurrentAffairsClient?, initialPeriod: String = "daily") {
    if (api == null) {
        KsolEmptyState(
            title = ksolText("Current affairs feed is not connected in this build.", "इस बिल्ड में समसामयिकी फ़ीड उपलब्ध नहीं है।"),
            message = ksolText("Daily updates and a rolling one-year archive will appear here after publication.", "प्रकाशन के बाद दैनिक अपडेट और वार्षिक संग्रह यहाँ दिखेंगे।")
        )
        return
    }
    var index by remember(api) { mutableStateOf<NewsIndex?>(null) }
    var loadingIndex by remember(api) { mutableStateOf(true) }
    var retry by remember(api) { mutableStateOf(0) }
    var period by remember(api, initialPeriod) { mutableStateOf(initialPeriod.takeIf { key -> newsPeriods.any { it.first == key } } ?: "daily") }
    var month by remember(api, period) { mutableStateOf("") }
    var data by remember(api) { mutableStateOf<Pair<String, CatalogResult<NewsArticle>>?>(null) }
    var language by LocalKsolLanguage.current
    var category by remember { mutableStateOf("") }
    var search by remember { mutableStateOf("") }
    var page by remember { mutableStateOf(0) }
    val uri = LocalUriHandler.current
    var linkError by remember { mutableStateOf(false) }
    LaunchedEffect(api, retry, period) {
        loadingIndex = true
        while (true) {
            val loaded = api.index()
            val selected = month
            val previousLatest = index?.months?.firstOrNull()?.month
            val eligible = loaded?.let { availableNewsMonths(it, period) }.orEmpty()
            val latest = eligible.firstOrNull()?.month.orEmpty()
            if (loaded == null) {
                index = null
                data = null
            } else {
                month = if (selected.isBlank() || selected == previousLatest ||
                    eligible.none { it.month == selected }) latest else selected
                if (index != loaded) data = null
                index = loaded
            }
            loadingIndex = false
            delay(300000L)
        }
    }
    val archive = index
    if (archive == null) {
        if (loadingIndex) CircularProgressIndicator()
        else {
            KsolStatusBanner(
                message = ksolText("Could not verify the current affairs archive.", "करेंट अफेयर्स की सूची सत्यापित नहीं हो सकी।"),
                isError = true,
                actionLabel = ksolText("Retry", "फिर प्रयास करें"),
                onAction = { api.invalidateCache(); retry++ }
            )
            if (period == "daily") HeadlineFallback(api, retry)
        }
        return
    }
    val start = newsPeriodStart(archive.asOf, archive.retentionStart, period)
    val eligibleMonths = remember(archive, period) { availableNewsMonths(archive, period) }
    LaunchedEffect(api, archive, month, retry, period) {
        val requestedMonth = month
        if (data?.first != requestedMonth) {
            data = null; category = ""; page = 0
        }
        if (requestedMonth.isNotEmpty() && archive.months.any { it.month == requestedMonth }) {
            while (true) {
                val loaded = api.month(archive, requestedMonth)
                data = requestedMonth to loaded
                if (loaded is CatalogResult.Loaded) {
                    val from = newsWindowStart(archive, period, loaded.items)
                    if (category.isNotBlank() && loaded.items.none { it.date in from..archive.asOf && it.category == category }) category = ""
                    val count = loaded.items.count {
                        it.date in from..archive.asOf &&
                            (category.isBlank() || it.category == category) &&
                            (search.isBlank() || (it.titles[language] ?: it.titles.values.firstOrNull().orEmpty()).contains(search, true) ||
                                (it.summaries[language] ?: it.summaries.values.firstOrNull().orEmpty()).contains(search, true))
                    }
                    page = page.coerceAtMost(((count - 1).coerceAtLeast(0)) / 20)
                }
                delay(300000L)
            }
        }
    }
    newsPeriods.chunked(3).forEach { group ->
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            group.forEach { (key, labels) ->
                FilterChip(
                    selected = period == key,
                    onClick = {
                        if (period != key) { period = key; category = ""; page = 0; data = null }
                    },
                    label = { Text(ksolText(labels.first, labels.second), maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
    if (period != "daily") {
        Text(
            ksolText("Published archive: $start to ${archive.asOf}", "प्रकाशित संग्रह: $start से ${archive.asOf}"),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
    if (eligibleMonths.isEmpty()) {
        KsolEmptyState(title = ksolText("No published articles for this period.", "इस अवधि के लिए कोई प्रकाशित समाचार नहीं है।"))
        return
    }
    if (period != "daily") {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            val position = eligibleMonths.indexOfFirst { it.month == month }
            OutlinedButton(
                onClick = { month = eligibleMonths[position + 1].month },
                enabled = position >= 0 && position + 1 < eligibleMonths.size
            ) { Text(ksolText("Older", "पुराने")) }
            Text(month, Modifier.weight(1f), style = MaterialTheme.typography.titleSmall)
            OutlinedButton(
                onClick = { month = eligibleMonths[position - 1].month },
                enabled = position > 0
            ) { Text(ksolText("Newer", "नए")) }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        FilterChip(selected = language == "en", onClick = { language = "en"; page = 0 }, label = { Text("English") })
        FilterChip(selected = language == "hi", onClick = { language = "hi"; page = 0 }, label = { Text("हिंदी") })
        TextButton(onClick = { api.invalidateCache(); retry++ }) { Text(ksolText("Refresh", "फिर जाँचें")) }
    }
    KsolSearchField(
        value = search,
        onValueChange = { search = it; page = 0 },
        placeholder = ksolText("Search articles", "खबरें खोजें")
    )
    fun localized(text: Map<String, String>): String = text[language] ?: text.values.firstOrNull().orEmpty()
    when (val result = data?.takeIf { it.first == month }?.second) {
        null -> CircularProgressIndicator()
        CatalogResult.Unavailable -> {
            KsolStatusBanner(
                message = ksolText("This month could not be verified.", "इस महीने की खबरें सत्यापित नहीं हो सकीं।"),
                isError = true,
                actionLabel = ksolText("Retry", "फिर प्रयास करें"),
                onAction = { api.invalidateCache(); retry++ }
            )
            if (period == "daily") HeadlineFallback(api, retry)
        }
        is CatalogResult.Loaded -> {
            val from = remember(archive, period, result.items) { newsWindowStart(archive, period, result.items) }
            if (period == "daily") {
                if (from < archive.asOf) {
                    KsolStatusBanner(
                        message = ksolText(
                            "No edition for ${archive.asOf}. Showing the latest available news from $from.",
                            "${archive.asOf} का अंक उपलब्ध नहीं है। पिछली प्रकाशित खबरें $from की हैं।"
                        )
                    )
                } else {
                    Text(ksolText("Daily edition · ", "दैनिक अंक · ") + from, style = MaterialTheme.typography.labelLarge)
                }
            }
            val periodItems = remember(result.items, from, archive.asOf) {
                result.items.filter { it.date in from..archive.asOf }
            }
            val categories = remember(periodItems) { periodItems.map { it.category }.distinct().sorted() }
            val items = remember(periodItems, category, search, language) {
                periodItems.filter {
                    (category.isBlank() || it.category == category) &&
                        (search.isBlank() || localized(it.titles).contains(search, true) || localized(it.summaries).contains(search, true))
                }
            }
            var menu by remember { mutableStateOf(false) }
            val allCategoriesLabel = ksolText("All categories", "सभी श्रेणियाँ")
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm)) {
                Box {
                    OutlinedButton(onClick = { menu = true }) { Text(category.ifBlank { allCategoriesLabel }) }
                    DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                        (listOf("") + categories).forEach { option ->
                            DropdownMenuItem(
                                text = { Text(option.ifBlank { allCategoriesLabel }) },
                                onClick = { category = option; page = 0; menu = false }
                            )
                        }
                    }
                }
                Text(
                    "${items.size} ${ksolText("articles", "समाचार")}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            val totalPages = ((items.size - 1).coerceAtLeast(0) / 20) + 1
            items.drop(page * 20).take(20).forEach { item ->
                key(item.id) {
                    var expanded by remember { mutableStateOf(false) }
                    val summary = localized(item.summaries)
                    OutlinedCard(Modifier.fillMaxWidth(), shape = MaterialTheme.shapes.medium) {
                        Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                "${item.date} · ${item.category}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(localized(item.titles), style = MaterialTheme.typography.titleMedium)
                            if (language !in item.titles) {
                                Text(
                                    ksolText("Selected language unavailable; original text shown.", "चयनित भाषा उपलब्ध नहीं है; मूल पाठ दिखाया गया है।"),
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (summary.isNotBlank()) {
                                Text(
                                    summary,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = if (expanded) Int.MAX_VALUE else 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Text(
                                item.source + if (item.automatic) ksolText(" · Automated digest", " · स्वचालित सारांश") else ksolText(" · Reviewed archive", " · समीक्षित संग्रह"),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Row(horizontalArrangement = Arrangement.spacedBy(KsolSpace.sm), verticalAlignment = Alignment.CenterVertically) {
                                TextButton(onClick = { expanded = !expanded }) {
                                    Text(if (expanded) ksolText("Read less", "कम पढ़ें") else ksolText("Read more", "पूरा पढ़ें"))
                                }
                                if (expanded) {
                                    val link = item.sourceLinks[language] ?: item.sourceLinks.values.firstOrNull()
                                    if (link != null) {
                                        TextButton(onClick = {
                                            linkError = runCatching { uri.openUri(link) }.isFailure
                                        }) { Text(ksolText("Open original source ↗", "मूल स्रोत खोलें ↗")) }
                                    }
                                }
                            }
                        }
                    }
                }
            }
            if (items.isEmpty()) {
                KsolEmptyState(title = ksolText("No matching articles.", "खोज से मेल खाती खबर नहीं मिली।"))
            }
            if (items.isNotEmpty()) {
                Row(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(enabled = page > 0, onClick = { page-- }) { Text(ksolText("Previous page", "पिछला पृष्ठ")) }
                    Text(
                        ksolText("Page ${page + 1} / $totalPages", "पृष्ठ ${page + 1} / $totalPages"),
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    TextButton(enabled = (page + 1) * 20 < items.size, onClick = { page++ }) { Text(ksolText("Next page", "अगला पृष्ठ")) }
                }
            }
            if (linkError) {
                KsolStatusBanner(
                    message = ksolText("Source link could not be opened.", "स्रोत लिंक नहीं खुल सका।"),
                    isError = true
                )
            }
        }
    }
}

@Composable
private fun HeadlineFallback(api: CurrentAffairsClient, retry: Int) {
    var language by LocalKsolLanguage.current
    var headlines by remember(api) { mutableStateOf<HeadlineSnapshot?>(api.savedHeadlineSnapshot().takeIf { it.rows.isNotEmpty() }) }
    LaunchedEffect(api, retry) {
        while (true) {
            val snapshot = api.headlineSnapshot()
            headlines = snapshot
            delay(if (snapshot.saved) 30000L else 300000L)
        }
    }
    val snapshot = headlines
    if (snapshot == null) {
        LinearProgressIndicator(Modifier.fillMaxWidth())
        return
    }
    val rows = snapshot.rows
    if (rows.isEmpty()) {
        KsolEmptyState(title = ksolText("Headlines are also unavailable.", "मुख्य खबरें भी उपलब्ध नहीं हैं।"))
        return
    }
    Text(
        if (snapshot.saved) ksolText("Saved headlines · Offline", "सुरक्षित सुर्खियाँ · ऑफलाइन")
        else ksolText("Home headlines", "होम की मुख्य खबरें"),
        style = MaterialTheme.typography.titleMedium
    )
    if (snapshot.saved) {
        KsolStatusBanner(
            message = ksolText(
                "Live update unavailable. These are previously saved headlines, not today's verified edition.",
                "लाइव अपडेट उपलब्ध नहीं है। ये पहले सुरक्षित की गई सुर्खियाँ हैं, आज का सत्यापित अंक नहीं।"
            ),
            isError = true
        )
    }
    Text(
        ksolText("Only headlines are available. Check the date on each item.", "अभी केवल सुर्खियाँ उपलब्ध हैं। हर खबर की तारीख साथ दी गई है।"),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(language == "hi", { language = "hi" }, label = { Text("हिंदी") })
        FilterChip(language == "en", { language = "en" }, label = { Text("English") })
    }
    rows.forEach { item ->
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(KsolSpace.md), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    listOf(item.date, item.source).filter { it.isNotBlank() }.joinToString(" · "),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary
                )
                Text(item.localizedTitle(language), style = MaterialTheme.typography.titleMedium)
            }
        }
    }
}
