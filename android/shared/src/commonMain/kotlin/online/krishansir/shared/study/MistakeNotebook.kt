package online.krishansir.shared.study

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.LocalKsolLanguage
import online.krishansir.shared.ksolText

@Composable
internal fun MistakeNotebook(service:MistakeNotebookService?) {
    if(service==null)return
    var owner by remember(service){mutableStateOf<String?>(null)}
    LaunchedEffect(service){while(true){owner=service.owner();delay(1000L)}}
    val current=owner?:return
    key(current){NotebookForOwner(service,current)}
}
@Composable
private fun NotebookForOwner(service:MistakeNotebookService,owner:String) {
    var expanded by remember{mutableStateOf(false)}
    var page by remember{mutableStateOf<MistakePage?>(null)}
    var offset by remember{mutableStateOf(0)}
    var refresh by remember{mutableStateOf(0)}
    var busy by remember{mutableStateOf(false)}
    var failure by remember{mutableStateOf(false)}
    var filter by remember{mutableStateOf("all")}
    val scope=rememberCoroutineScope()
    LaunchedEffect(expanded,offset,refresh){
        if(!expanded){page=null;return@LaunchedEffect}
        page=null
        page=service.load(owner,offset)
    }
    // Clear previously loaded answers as soon as the session or exam status is no longer verified.
    LaunchedEffect(expanded,owner){
        if(!expanded)return@LaunchedEffect
        while(true){
            delay(10000L)
            when(service.examState(owner)){
                true -> page=MistakePage.ActiveExam
                null -> page=MistakePage.Unavailable
                false -> Unit
            }
        }
    }
    OutlinedCard(Modifier.fillMaxWidth()){
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
            Text(ksolText("Mistake notebook","गलत प्रश्नों की अभ्यास पुस्तिका"),style=MaterialTheme.typography.titleMedium)
            Text(ksolText("Review mistakes recorded after official submission.","आधिकारिक परीक्षा जमा होने के बाद दर्ज गलत प्रश्नों का अभ्यास करें।"),style=MaterialTheme.typography.bodySmall)
            TextButton(onClick={expanded=!expanded},enabled=!busy){Text(if(expanded)ksolText("Hide","छिपाएँ")else ksolText("Open notebook","अभ्यास पुस्तिका खोलें"))}
            if(expanded){
                TextButton(onClick={failure=false;refresh++},enabled=!busy){Text(ksolText("Refresh","रिफ्रेश"))}
                when(val result=page){
                    null -> LinearProgressIndicator(Modifier.fillMaxWidth())
                    MistakePage.ActiveExam -> Text(ksolText("Finish the active examination before reviewing answers.","उत्तर देखने से पहले जारी परीक्षा पूरी करें।"))
                    MistakePage.Unavailable -> Text(ksolText("Notebook unavailable. Refresh to retry.","अभ्यास पुस्तिका उपलब्ध नहीं है। रिफ्रेश करें।"))
                    is MistakePage.Loaded -> {
                        Row(horizontalArrangement=Arrangement.spacedBy(6.dp)){
                            FilterChip(filter=="all",{filter="all"},label={Text(ksolText("All","सभी"))})
                            FilterChip(filter=="pending",{filter="pending"},label={Text(ksolText("Revise","दोहराएँ"))})
                            FilterChip(filter=="mastered",{filter="mastered"},label={Text(ksolText("Mastered","सीख लिया"))})
                        }
                        val visible=result.items.filter{filter=="all" || (filter=="mastered")==it.mastered}
                        Text(ksolText("On this page: ","इस पृष्ठ पर: ")+result.items.count{!it.mastered}+ksolText(" to revise"," दोहराने के लिए"))
                        if(visible.isEmpty())Text(ksolText("No matching mistakes on this page.","इस पृष्ठ पर संबंधित गलत प्रश्न नहीं हैं।"))
                        visible.forEach { item ->
                            key(item.id){
                                MistakePractice(item,busy){mastered ->
                                    busy=true;failure=false
                                    scope.launch{
                                        try{
                                            if(service.setMastered(owner,item.id,mastered))refresh++
                                            else {failure=true;refresh++}
                                        }finally{busy=false}
                                    }
                                }
                            }
                        }
                        Row{
                            TextButton(enabled=!busy&&offset>0,onClick={offset-=20}){Text(ksolText("Previous","पिछला"))}
                            TextButton(enabled=!busy&&result.items.size==20&&offset<100000,onClick={offset+=20}){Text(ksolText("Next","अगला"))}
                        }
                    }
                }
                if(failure)Text(ksolText("Change not confirmed. Check the refreshed record.","बदलाव की पुष्टि नहीं हुई। अपडेट रिकॉर्ड देखें।"))
            }
        }
    }
}
@Composable
private fun MistakePractice(item:MistakeEntry,busy:Boolean,mark:(Boolean)->Unit){
    val lang=LocalKsolLanguage.current.value
    val question=item.text(item.question,lang)
    val options=item.optionsFor(lang)
    var selected by remember(item.id,lang){mutableStateOf<Int?>(null)}
    var reveal by remember(item.id,lang){mutableStateOf(false)}
    HorizontalDivider()
    Text(ksolText("Question ","प्रश्न ")+(item.index+1),style=MaterialTheme.typography.labelMedium)
    if(question==null||options==null){
        Text(ksolText("Question format unavailable for native practice.","इस प्रश्न का प्रारूप ऐप में उपलब्ध नहीं है।"))
        return
    }
    Text(question,style=MaterialTheme.typography.titleSmall)
    options.forEachIndexed{index,option ->
        Row{
            RadioButton(selected==index,{selected=index},enabled=!reveal&&!busy)
            Text(option,Modifier.padding(top=12.dp).weight(1f))
        }
    }
    if(!reveal)Button(enabled=selected!=null&&!busy,onClick={reveal=true}){Text(ksolText("Check answer","उत्तर जाँचें"))}
    else{
        Text(if(selected==item.correct)ksolText("Correct","सही")else ksolText("Try again","पुनः प्रयास करें"),color=MaterialTheme.colorScheme.primary)
        Text(ksolText("Previous exam answer: ","परीक्षा में दिया उत्तर: ")+options[item.previous])
        Text(ksolText("Correct answer: ","सही उत्तर: ")+options[item.correct])
        item.text(item.explanation,lang)?.let{Text(it,style=MaterialTheme.typography.bodyMedium)}
        Row{
            TextButton(onClick={selected=null;reveal=false}){Text(ksolText("Practise again","फिर अभ्यास करें"))}
            if(!item.mastered && selected==item.correct)TextButton(enabled=!busy,onClick={mark(true)}){Text(ksolText("Mark mastered","सीख लिया"))}
        }
    }
    if(item.mastered)TextButton(enabled=!busy,onClick={mark(false)}){Text(ksolText("Return to revision","दोहराने के लिए रखें"))}
}
