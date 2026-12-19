package online.krishansir.shared.study

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import online.krishansir.shared.ksolText
import online.krishansir.shared.LocalKsolLanguage

@Composable
internal fun NativeFlashcards(service:FlashcardService?){
    if(service==null)return
    var owner by remember(service){mutableStateOf<String?>(null)}
    LaunchedEffect(service){while(true){owner=service.owner();delay(1000L)}}
    val current=owner?:return
    key(current){FlashcardWorkspace(service,current)}
}
@Composable
private fun FlashcardWorkspace(service:FlashcardService,owner:String){
    val lang=LocalKsolLanguage.current.value
    var expanded by remember{mutableStateOf(false)}
    var decks by remember{mutableStateOf<List<RevisionDeck>?>(null)}
    var offset by remember{mutableStateOf(0)}
    var refresh by remember{mutableStateOf(0)}
    var selected by remember{mutableStateOf<String?>(null)}
    var revision by remember{mutableStateOf<RevisionSet?>(null)}
    var failed by remember{mutableStateOf(false)}
    var busy by remember{mutableStateOf(false)}
    var status by remember{mutableStateOf("")}
    var filter by remember{mutableStateOf("all")}
    var cardIndex by remember{mutableStateOf(0)}
    var flipped by remember{mutableStateOf(false)}
    val scope=rememberCoroutineScope()
    LaunchedEffect(expanded,selected,offset,refresh){
        if(!expanded){decks=null;revision=null;return@LaunchedEffect}
        failed=false;status="";flipped=false;cardIndex=0
        val id=selected
        if(id==null){
            decks=null;revision=null;decks=service.catalogue(owner,offset);failed=decks==null
        }else{
            revision=null;revision=service.load(owner,id);failed=revision==null
        }
    }
    OutlinedCard(Modifier.fillMaxWidth()){
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
            Text(ksolText("Flashcards & revision","फ्लैशकार्ड एवं रिवीजन"),style=MaterialTheme.typography.titleMedium)
            TextButton(onClick={expanded=!expanded},enabled=!busy){Text(if(expanded)ksolText("Hide","छिपाएँ") else ksolText("Open revision","रिवीजन खोलें"))}
            if(expanded){
                if(selected!=null)TextButton(onClick={selected=null;filter="all"},enabled=!busy){Text(ksolText("Back to decks","संग्रह पर वापस"))}
                TextButton(onClick={refresh++},enabled=!busy){Text(ksolText("Refresh","रिफ्रेश"))}
                if(failed)Text(ksolText("Revision data unavailable. Refresh before retrying.","रिवीजन डेटा उपलब्ध नहीं है। पुनः प्रयास से पहले रिफ्रेश करें।"))
                else if(selected==null){
                    val loaded=decks
                    if(loaded==null)LinearProgressIndicator(Modifier.fillMaxWidth())
                    else{
                        if(loaded.isEmpty())Text(ksolText("No published flashcard decks on this page.","इस पृष्ठ पर कोई प्रकाशित फ्लैशकार्ड संग्रह नहीं है।"))
                        loaded.forEach{deck->
                            OutlinedCard(onClick={selected=deck.id},modifier=Modifier.fillMaxWidth()){
                                Column(Modifier.padding(10.dp)){
                                    Text(revisionText(deck.title,lang).orEmpty(),style=MaterialTheme.typography.titleSmall)
                                    Text(listOfNotNull(deck.level?.let{ksolText("Class ","कक्षा ")+it},deck.subject).joinToString(" · "),style=MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                        Row{
                            TextButton(enabled=offset>0,onClick={offset-=30}){Text(ksolText("Previous","पिछला"))}
                            TextButton(enabled=loaded.size==30&&offset<100000,onClick={offset+=30}){Text(ksolText("Next","अगला"))}
                        }
                    }
                }else{
                    val set=revision
                    if(set==null)LinearProgressIndicator(Modifier.fillMaxWidth())
                    else{
                        Text(revisionText(set.deck.title,lang).orEmpty(),style=MaterialTheme.typography.titleSmall)
                        val known=set.cards.count{set.progress[it.id]?.state=="known"}
                        Text(known.toString()+" / "+set.cards.size+ksolText(" known"," याद किए"))
                        LinearProgressIndicator(progress={known.toFloat()/set.cards.size},modifier=Modifier.fillMaxWidth())
                        Row(horizontalArrangement=Arrangement.spacedBy(6.dp)){
                            FilterChip(filter=="all",{filter="all";cardIndex=0;flipped=false},enabled=!busy,label={Text(ksolText("All","सभी"))})
                            FilterChip(filter=="pending",{filter="pending";cardIndex=0;flipped=false},enabled=!busy,label={Text(ksolText("To revise","दोहराएँ"))})
                        }
                        val cards=set.cards.filter{filter=="all"||set.progress[it.id]?.state!="known"}
                        val index=cardIndex.coerceIn(0,maxOf(0,cards.lastIndex))
                        val card=cards.getOrNull(index)
                        if(card==null)Text(ksolText("All cards in this deck are marked known.","इस संग्रह के सभी कार्ड याद किए गए हैं।"))
                        else{
                            key(card.id){
                                Text((index+1).toString()+" / "+cards.size,style=MaterialTheme.typography.labelMedium)
                                Surface(color=MaterialTheme.colorScheme.primaryContainer,shape=MaterialTheme.shapes.medium,modifier=Modifier.fillMaxWidth()){
                                    Column(Modifier.padding(18.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
                                        Text(ksolText("Question","प्रश्न"),style=MaterialTheme.typography.labelMedium)
                                        Text(revisionText(card.front,lang).orEmpty(),style=MaterialTheme.typography.titleMedium)
                                        if(flipped){
                                            HorizontalDivider()
                                            Text(ksolText("Answer","उत्तर"),style=MaterialTheme.typography.labelMedium)
                                            Text(revisionText(card.back,lang).orEmpty())
                                        }
                                    }
                                }
                                TextButton(onClick={flipped=!flipped},enabled=!busy){Text(if(flipped)ksolText("Hide answer","उत्तर छिपाएँ")else ksolText("Reveal answer","उत्तर देखें"))}
                                if(flipped){
                                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                                        listOf("learning","known").forEach{state->
                                            OutlinedButton(enabled=!busy&&status!="unknown",onClick={
                                                busy=true;status=""
                                                scope.launch{
                                                    try{
                                                        val saved=service.review(owner,set.deck,card.id,state)
                                                        if(saved==null)status="unknown"
                                                        else{
                                                            revision=set.copy(progress=set.progress+(card.id to saved))
                                                            status="saved";flipped=false
                                                            cardIndex=if(filter=="pending"&&state=="known")index else (index+1).coerceAtMost(cards.lastIndex)
                                                        }
                                                    }finally{busy=false}
                                                }
                                            }){Text(if(state=="known")ksolText("I know it","याद है")else ksolText("Revise again","फिर दोहराएँ"))}
                                        }
                                    }
                                }
                                Row{
                                    TextButton(enabled=!busy&&index>0,onClick={cardIndex=index-1;flipped=false}){Text(ksolText("Previous","पिछला"))}
                                    TextButton(enabled=!busy&&index<cards.lastIndex,onClick={cardIndex=index+1;flipped=false}){Text(ksolText("Next","अगला"))}
                                }
                            }
                        }
                        if(status=="unknown")Text(ksolText("Review not confirmed. Refresh before retrying.","रिवीजन की पुष्टि नहीं हुई। दोबारा प्रयास से पहले रिफ्रेश करें।"))
                        else if(status=="saved")Text(ksolText("Review synced.","रिवीजन सिंक हुआ।"))
                    }
                }
            }
        }
    }
}
