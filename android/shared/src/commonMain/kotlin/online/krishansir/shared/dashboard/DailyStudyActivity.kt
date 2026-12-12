package online.krishansir.shared.dashboard

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import online.krishansir.shared.ksolText
import online.krishansir.shared.catalog.*
import online.krishansir.shared.study.*

@Composable
internal fun DailyStudyActivity(service:StudyActivityService?,catalog:PublicCatalogClient?,pages:StudyPageClient?,
    openStudy:()->Unit,openTests:()->Unit) {
    if(service==null)return
    var owner by remember(service){mutableStateOf<String?>(null)}
    LaunchedEffect(service){while(true){owner=service.owner();delay(1000L)}}
    val current=owner?:return
    key(current){ActivityForOwner(service,current,catalog,pages,openStudy,openTests)}
}
@Composable
private fun ActivityForOwner(service:StudyActivityService,owner:String,catalog:PublicCatalogClient?,pages:StudyPageClient?,
    openStudy:()->Unit,openTests:()->Unit){
    val reading=LocalReadingProgress.current
    var snapshot by remember{mutableStateOf<StudyActivitySnapshot?>(null)}
    var resume by remember{mutableStateOf<StudyItem?>(null)}
    var loaded by remember{mutableStateOf(false)}
    var refresh by remember{mutableStateOf(0)}
    var expanded by remember{mutableStateOf(false)}
    var active by remember{mutableStateOf<StudyItem?>(null)}
    LaunchedEffect(refresh,active?.id){
        if(active!=null)return@LaunchedEffect
        loaded=false;snapshot=null;resume=null
        val result=service.load(owner)
        if(reading!=null&&catalog!=null){
            val history=reading.recent(owner)
            if(history!=null){
                val candidates=history.filter{it.percent<100&&it.version!=null}
                val items=catalog.publishedStudyItems(candidates.map{it.id})
                if(items is CatalogResult.Loaded){
                    val indexed=items.items.associateBy{it.id}
                    resume=candidates.firstNotNullOfOrNull{row->indexed[row.id]?.takeIf{it.updatedAt==row.version&&row.page!=null&&row.page in 1..it.slideCount}}
                }
            }
        }
        if(service.owner()==owner){snapshot=result;loaded=true}
    }
    OutlinedCard(Modifier.fillMaxWidth()){
        Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
            Text(ksolText("Daily study activity","दैनिक अध्ययन गतिविधि"),style=MaterialTheme.typography.titleMedium)
            if(!loaded)LinearProgressIndicator(Modifier.fillMaxWidth())
            else{
                val data=snapshot
                if(data==null)Text(ksolText("Activity unavailable. Refresh to retry.","गतिविधि उपलब्ध नहीं है। रिफ्रेश करें।"))
                else{
                    val rows=data.days
                    Text(ksolText("Latest 90 recorded dates (not necessarily consecutive)","नवीनतम 90 दर्ज तिथियाँ (लगातार होना आवश्यक नहीं)"),style=MaterialTheme.typography.labelSmall)
                    if(rows.isEmpty())Text(ksolText("No daily activity recorded yet.","अभी दैनिक गतिविधि दर्ज नहीं है।"))
                    else{
                        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                            ActivityMetric(rows.sumOf{it.tests.toLong()}.toString(),ksolText("Recorded tests","दर्ज टेस्ट"),Modifier.weight(1f))
                            ActivityMetric(rows.count{it.tests>0||it.minutes>0||it.opened>0||it.completed>0||it.reviewed>0}.toString(),ksolText("Active dates","सक्रिय तिथियाँ"),Modifier.weight(1f))
                        }
                        val latest=rows.first()
                        Text(latest.date+" · "+latest.tests+ksolText(" tests recorded"," टेस्ट दर्ज"),style=MaterialTheme.typography.bodySmall)
                        TextButton(onClick={expanded=!expanded}){Text(if(expanded)ksolText("Hide activity","गतिविधि छिपाएँ")else ksolText("View recorded activity","दर्ज गतिविधि देखें"))}
                        if(expanded){
                            rows.forEach{day->
                                HorizontalDivider()
                                Text(day.date,style=MaterialTheme.typography.labelMedium)
                                Text(ksolText("Tests: ","टेस्ट: ")+day.tests+" · "+ksolText("Lessons opened: ","खोले गए पाठ: ")+day.opened,style=MaterialTheme.typography.bodySmall)
                                Text(ksolText("Lessons completed: ","पूर्ण पाठ: ")+day.completed+" · "+ksolText("Reviewed questions: ","दोहराए प्रश्न: ")+day.reviewed,style=MaterialTheme.typography.bodySmall)
                                if(day.minutes>0)Text(ksolText("Recorded study minutes: ","दर्ज अध्ययन मिनट: ")+day.minutes,style=MaterialTheme.typography.bodySmall)
                            }
                        }
                        Text(ksolText("Recorded server counters only; missing activity does not mean no study took place.","केवल सर्वर पर दर्ज आँकड़े; रिकॉर्ड न होना अध्ययन न करने का प्रमाण नहीं है।"),style=MaterialTheme.typography.labelSmall)
                    }
                }
                HorizontalDivider()
                Text(ksolText("Suggested next step","अगला अध्ययन सुझाव"),style=MaterialTheme.typography.titleMedium)
                if(data?.revisionPending==true)Text(ksolText("Some mistakes remain unmastered. Review them in Mistake Notebook below.","कुछ गलत प्रश्नों का रिवीजन शेष है। नीचे अभ्यास पुस्तिका में दोहराएँ।"))
                val next=resume
                if(next!=null&&pages!=null){
                    Text(next.title,style=MaterialTheme.typography.bodyMedium)
                    OutlinedButton(onClick={active=next},modifier=Modifier.fillMaxWidth()){Text(ksolText("Continue saved lesson","सुरक्षित पाठ जारी रखें"))}
                }else{
                    Text(ksolText("Choose a published lesson or practise an available test.","प्रकाशित पाठ चुनें या उपलब्ध टेस्ट का अभ्यास करें।"),style=MaterialTheme.typography.bodySmall)
                    OutlinedButton(onClick=openStudy,modifier=Modifier.fillMaxWidth()){Text(ksolText("Study material","अध्ययन सामग्री"))}
                }
                TextButton(onClick=openTests){Text(ksolText("Browse online tests","ऑनलाइन टेस्ट देखें"))}
                TextButton(onClick={refresh++}){Text(ksolText("Refresh","रिफ्रेश"))}
            }
        }
    }
    active?.let{item->if(pages!=null)StudyReader(item,pages){active=null}}
}
@Composable
private fun ActivityMetric(value:String,label:String,modifier:Modifier){
    Column(modifier){Text(value,style=MaterialTheme.typography.headlineSmall,color=MaterialTheme.colorScheme.primary);Text(label,style=MaterialTheme.typography.labelSmall)}
}
