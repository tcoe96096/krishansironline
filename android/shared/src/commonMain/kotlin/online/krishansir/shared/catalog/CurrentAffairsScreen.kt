package online.krishansir.shared.catalog

import online.krishansir.shared.LocalKsolLanguage

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

private val newsPeriods = listOf("daily" to "Daily", "weekly" to "Weekly", "monthly" to "Monthly",
    "quarterly" to "Quarterly", "halfyearly" to "Half-yearly", "yearly" to "Yearly")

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

@Composable
internal fun CurrentAffairsScreen(api: CurrentAffairsClient?, initialPeriod: String = "daily") {
    if(api == null) {
        Text("Current affairs feed is not connected in this development build.")
        Text("Daily updates and a rolling one-year archive will appear here after publication.")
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
    LaunchedEffect(api,retry,period) {
        loadingIndex = true
        while (true) {
            val loaded = api.index()
            val selected = month
            val previousLatest = index?.months?.firstOrNull()?.month
            val eligible = loaded?.let { archive ->
                val first = newsPeriodStart(archive.asOf, archive.retentionStart, period).take(7)
                archive.months.filter { it.month >= first }
            }.orEmpty()
            val latest = eligible.firstOrNull()?.month.orEmpty()
            if (loaded == null) {
                index = null
                data = null
            } else {
                month = if (selected.isBlank() || selected == previousLatest ||
                    eligible.none { it.month == selected }) latest else selected
                index = loaded
            }
            loadingIndex = false
            delay(300000L)
        }
    }
    val archive = index
    if(archive == null) {
        if(loadingIndex) CircularProgressIndicator()
        else {
            Text("Current affairs archive unavailable. No cached articles are displayed.")
            OutlinedButton(onClick = { retry++ }) { Text("Retry") }
        }
        return
    }
    val start = newsPeriodStart(archive.asOf, archive.retentionStart, period)
    val eligibleMonths = archive.months.filter { it.month >= start.take(7) }
    LaunchedEffect(api,archive,month,retry,period) {
        val requestedMonth = month
        if (data?.first != requestedMonth) {
            data = null; category = ""; page = 0
        }
        if (requestedMonth.isNotEmpty() && archive.months.any { it.month == requestedMonth }) {
            while (true) {
                val loaded = api.month(archive, requestedMonth)
                data = requestedMonth to loaded
                if (loaded is CatalogResult.Loaded) {
                    if (category.isNotBlank() && loaded.items.none { it.category == category }) category = ""
                    val count = loaded.items.count {
                        it.date in start..archive.asOf &&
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
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            group.forEach { (key, title) ->
                FilterChip(selected = period == key, onClick = {
                    if (period != key) { period = key; category = ""; page = 0; data = null }
                }, label = { Text(title) })
            }
        }
    }
    Text("Published archive: $start to ${archive.asOf}", style = MaterialTheme.typography.bodySmall)
    if (eligibleMonths.isEmpty()) {
        Text("No published articles for this period.")
        return
    }
    Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        val position = eligibleMonths.indexOfFirst { it.month == month }
        OutlinedButton(onClick = { month = eligibleMonths[position+1].month },
            enabled = position >= 0 && position+1 < eligibleMonths.size) { Text("Older") }
        Text(month,Modifier.weight(1f).padding(top=12.dp))
        OutlinedButton(onClick = { month = eligibleMonths[position-1].month },enabled = position > 0) { Text("Newer") }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        FilterChip(selected=language=="en",onClick={language="en";page=0},label={Text("English")})
        FilterChip(selected=language=="hi",onClick={language="hi";page=0},label={Text("हिंदी")})
        TextButton(onClick={retry++}) { Text("Refresh") }
    }
    OutlinedTextField(value=search,onValueChange={search=it.take(150);page=0},label={Text("Search this month")},
        singleLine=true,modifier=Modifier.fillMaxWidth())
    fun localized(text: Map<String,String>): String = text[language] ?: text.values.firstOrNull().orEmpty()
    when(val result=data?.takeIf { it.first == month }?.second) {
        null -> CircularProgressIndicator()
        CatalogResult.Unavailable -> {
            Text("This month could not be verified.")
            OutlinedButton(onClick={retry++}) { Text("Retry") }
        }
        is CatalogResult.Loaded -> {
            val periodItems = result.items.filter { it.date in start..archive.asOf }
            val categories = periodItems.map { it.category }.distinct().sorted()
            var menu by remember { mutableStateOf(false) }
            Box {
                OutlinedButton(onClick={menu=true}) { Text(category.ifBlank { "All categories" }) }
                DropdownMenu(expanded=menu,onDismissRequest={menu=false}) {
                    (listOf("")+categories).forEach { option ->
                        DropdownMenuItem(text={Text(option.ifBlank { "All categories" })},onClick={
                            category=option;page=0;menu=false
                        })
                    }
                }
            }
            val items = periodItems.filter {
                (category.isBlank() || it.category==category) &&
                    (search.isBlank() || localized(it.titles).contains(search,true) || localized(it.summaries).contains(search,true))
            }
            Text(items.size.toString()+" articles",style=MaterialTheme.typography.labelMedium)
            items.drop(page*20).take(20).forEach { item ->
                key(item.id) {
                    var expanded by remember { mutableStateOf(false) }
                    OutlinedCard(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
                            Text(item.date+" · "+item.category,style=MaterialTheme.typography.labelSmall)
                            Text(localized(item.titles),style=MaterialTheme.typography.titleMedium)
                            if(language !in item.titles) Text("Selected language unavailable; original text shown.",style=MaterialTheme.typography.labelSmall)
                            Text(item.source+if(item.automatic) " · Automated digest" else " · Reviewed archive",
                                style=MaterialTheme.typography.bodySmall)
                            TextButton(onClick={expanded=!expanded}) { Text(if(expanded) "Read less" else "Read more") }
                            if(expanded) {
                                Text(localized(item.summaries))
                                val link = item.sourceLinks[language] ?: item.sourceLinks.values.firstOrNull()
                                if(link != null) TextButton(onClick={
                                    linkError = runCatching { uri.openUri(link) }.isFailure
                                }) { Text("Open original source") }
                            }
                        }
                    }
                }
            }
            if(items.isEmpty()) Text("No matching articles.")
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                TextButton(enabled=page>0,onClick={page--}) { Text("Previous page") }
                TextButton(enabled=(page+1)*20<items.size,onClick={page++}) { Text("Next page") }
            }
            if(linkError) Text("Source link could not be opened.",color=MaterialTheme.colorScheme.error)
        }
    }
}
