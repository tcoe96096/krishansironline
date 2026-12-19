package online.krishansir.shared.study

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.ksolText
import online.krishansir.shared.catalog.*

@Composable
internal fun BookmarkAction(type:String,id:String,title:String) {
    val api=LocalBookmarks.current?:return
    var owner by remember(api) { mutableStateOf<String?>(null) }
    LaunchedEffect(api) {
        while(true) { owner=api.owner();delay(1500L) }
    }
    val current=owner?:return
    key(current,type,id) {
        var busy by remember { mutableStateOf(false) }
        var status by remember { mutableStateOf("") }
        val scope=rememberCoroutineScope()
        TextButton(enabled=!busy&&status!="saved",onClick={
            busy=true
            scope.launch {
                try { status=if(api.save(current,type,id,title)) "saved" else "unknown" }
                finally { busy=false }
            }
        }) { Text(if(status=="saved") ksolText("Saved to bookmarks","बुकमार्क में सुरक्षित") else ksolText("Save bookmark","बुकमार्क करें")) }
        if(status=="unknown") Text(ksolText("Save not confirmed. Check saved items before retrying.","सुरक्षित होने की पुष्टि नहीं हुई। पुनः प्रयास से पहले सूची देखें।"),style=MaterialTheme.typography.labelSmall)
    }
}

@Composable
internal fun StudentBookmarks(catalog:PublicCatalogClient?,pages:StudyPageClient?,openTest:(String)->Unit) {
    val api=LocalBookmarks.current?:return
    if(catalog==null||pages==null)return
    var owner by remember(api) { mutableStateOf<String?>(null) }
    LaunchedEffect(api) { while(true) { owner=api.owner();delay(1000L) } }
    val current=owner?:return
    key(current) {
        var expanded by remember { mutableStateOf(false) }
        var items by remember { mutableStateOf<List<SavedLearningItem>?>(null) }
        var offset by remember { mutableStateOf(0) }
        var refresh by remember { mutableStateOf(0) }
        var busy by remember { mutableStateOf(false) }
        var error by remember { mutableStateOf(false) }
        var message by remember { mutableStateOf(false) }
        var selected by remember { mutableStateOf<StudyItem?>(null) }
        var removing by remember { mutableStateOf<SavedLearningItem?>(null) }
        val scope=rememberCoroutineScope()
        LaunchedEffect(expanded,offset,refresh) {
            if(!expanded)return@LaunchedEffect
            items=null;error=false
            val loaded=api.list(current,offset)
            if(api.owner()==current){ items=loaded;error=loaded==null }
        }
        OutlinedCard(Modifier.fillMaxWidth()) {
            Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween) {
                    Text(ksolText("Saved learning","सुरक्षित अध्ययन"),style=MaterialTheme.typography.titleMedium)
                    TextButton(onClick={expanded=!expanded},enabled=!busy) { Text(if(expanded) ksolText("Hide","छिपाएँ") else ksolText("Bookmarks","बुकमार्क")) }
                }
                if(expanded) {
                    if(items==null && !error) LinearProgressIndicator(Modifier.fillMaxWidth())
                    if(error||message) Text(ksolText("Action not confirmed or resource unavailable. Refresh to retry.","कार्रवाई पुष्ट नहीं हुई या सामग्री अनुपलब्ध है। रिफ्रेश करें।"))
                    TextButton(onClick={message=false;refresh++},enabled=!busy){Text(ksolText("Refresh","रिफ्रेश"))}
                    val rows=items.orEmpty()
                    if(items!=null&&rows.isEmpty())Text(ksolText("No saved tests or study materials on this page.","इस पृष्ठ पर सुरक्षित टेस्ट या अध्ययन सामग्री नहीं है।"))
                    rows.forEach { row ->
                        HorizontalDivider()
                        Text(row.title,style=MaterialTheme.typography.titleSmall)
                        Row {
                            OutlinedButton(enabled=!busy,onClick={
                                busy=true;message=false
                                scope.launch {
                                    try {
                                        if(row.type=="test") {
                                            val result=catalog.publishedTest(row.itemId)
                                            if(result is CatalogResult.Loaded && result.items.singleOrNull()?.id==row.itemId && api.owner()==current) openTest(row.itemId)
                                            else message=true
                                        } else {
                                            val id=row.itemId.removePrefix("presentation:")
                                            val result=catalog.publishedStudyItems(listOf(id))
                                            selected=if(api.owner()==current) (result as? CatalogResult.Loaded)?.items?.singleOrNull() else null
                                            message=selected==null
                                        }
                                    }finally{busy=false}
                                }
                            }){Text(ksolText("Open","खोलें"))}
                            TextButton(enabled=!busy,onClick={removing=row}){Text(ksolText("Remove","हटाएँ"))}
                        }
                    }
                    Row {
                        TextButton(enabled=!busy&&offset>0,onClick={offset-=50}){Text(ksolText("Previous","पिछला"))}
                        TextButton(enabled=!busy&&rows.size==50&&offset<100000,onClick={offset+=50}){Text(ksolText("Next","अगला"))}
                    }
                }
            }
        }
        removing?.let { row ->
            AlertDialog(onDismissRequest={removing=null},title={Text(ksolText("Remove bookmark?","बुकमार्क हटाएँ?"))},
                text={Text(row.title)},
                confirmButton={TextButton(onClick={
                    removing=null;busy=true
                    scope.launch {
                        try { message=!api.remove(current,row.id);refresh++ }
                        finally{busy=false}
                    }
                }){Text(ksolText("Remove","हटाएँ"))}},
                dismissButton={TextButton(onClick={removing=null}){Text(ksolText("Cancel","रद्द करें"))}})
        }
        selected?.let { item -> StudyReader(item,pages){selected=null} }
    }
}
