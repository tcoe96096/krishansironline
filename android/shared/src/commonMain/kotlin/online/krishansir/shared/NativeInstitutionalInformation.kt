package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import org.jetbrains.compose.resources.ExperimentalResourceApi
import online.krishansir.shared.resources.Res
import kotlinx.serialization.json.*
import kotlinx.coroutines.CancellationException

@OptIn(ExperimentalResourceApi::class)
@Composable
internal fun NativeInstitutionalInformation(openSupport:()->Unit,initialPolicy:Boolean=false){
    val lang=LocalKsolLanguage.current.value
    var data by remember{mutableStateOf<JsonObject?>(null)}
    var failed by remember{mutableStateOf(false)}
    var policyMode by remember(initialPolicy){mutableStateOf(initialPolicy)}
    var selected by remember{mutableStateOf("about")}
    var policy by remember{mutableStateOf("privacy")}
    LaunchedEffect(Unit){
        try{
            val bytes=Res.readBytes("files/institutional-information.json")
            check(bytes.size<=1000000)
            data=Json.parseToJsonElement(bytes.decodeToString()).jsonObject
        }catch(e:CancellationException){throw e}catch(_:Exception){failed=true}
    }
    Text("Krishan Sir Online Learning",style=MaterialTheme.typography.titleLarge,color=MaterialTheme.colorScheme.primary)
    Text(ksolText("Learn · Practice · Improve · Succeed","सीखें · अभ्यास करें · सुधारें · सफल हों"),style=MaterialTheme.typography.bodyMedium)
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
        FilterChip(!policyMode,{policyMode=false},label={Text(ksolText("About KSOL","KSOL परिचय"))})
        FilterChip(policyMode,{policyMode=true},label={Text(ksolText("Policies & help","नीतियाँ एवं सहायता"))})
    }
    if(failed){Text(ksolText("Information could not be loaded.","जानकारी उपलब्ध नहीं हो सकी।"));return}
    val loaded=data
    if(loaded==null){LinearProgressIndicator(Modifier.fillMaxWidth());return}
    fun localized(value:JsonElement?):String{
        val obj=value as? JsonObject?:return ""
        return (obj[lang] as? JsonPrimitive)?.contentOrNull?: (obj[if(lang=="hi")"en" else "hi"] as? JsonPrimitive)?.contentOrNull.orEmpty()
    }
    if(!policyMode){
        val sections=listOf("about" to ksolText("About","परिचय"),"vision" to ksolText("Vision","दृष्टि"),"mission" to ksolText("Mission","मिशन"),"values" to ksolText("Values","मूल्य"))
        Row(horizontalArrangement=Arrangement.spacedBy(4.dp)){
            sections.forEach{(id,label)->FilterChip(selected==id,{selected=id},label={Text(label)})}
        }
        val about=loaded["about"]?.jsonObject?:return
        val keys=when(selected){"vision"->listOf("vision","dimensions");"mission"->listOf("missionIntro","missions");"values"->listOf("values","philosophy","commitment");else->listOf("about")}
        keys.forEach{key->
            about[key]?.jsonArray?.forEach{item->
                val row=item.jsonObject
                if(row["title"]!=null){
                    Text(localized(row["title"]),style=MaterialTheme.typography.titleMedium)
                    Text(localized(row["body"]))
                    (row["extra"] as? JsonArray)?.forEach{Text("• "+localized(it))}
                }else Text(localized(row))
            }
        }
    }else{
        val pages=loaded["pages"]?.jsonArray.orEmpty().map{it.jsonObject}
        val current=pages.firstOrNull{it["id"]?.jsonPrimitive?.contentOrNull==policy}
        var menu by remember{mutableStateOf(false)}
        Box{
            OutlinedButton(onClick={menu=true},modifier=Modifier.fillMaxWidth()){Text(localized(current?.get("title"))+" ▾")}
            DropdownMenu(expanded=menu,onDismissRequest={menu=false}){
                pages.forEach{page->
                    DropdownMenuItem(text={Text(localized(page["title"]))},onClick={policy=page["id"]!!.jsonPrimitive.content;menu=false})
                }
            }
        }
        Text(ksolText("Website policy snapshot · published date: ","वेबसाइट नीति की प्रति · प्रकाशित तिथि: ")+loaded["policyUpdated"]?.jsonPrimitive?.contentOrNull.orEmpty(),style=MaterialTheme.typography.labelSmall)
        Text(ksolText("These are website policies bundled with this build, not a new mobile privacy certification. Updates may be newer on the official website.","ये इस बिल्ड में शामिल वेबसाइट नीतियाँ हैं, नया मोबाइल गोपनीयता प्रमाणन नहीं। आधिकारिक वेबसाइट पर नया संस्करण हो सकता है।"),style=MaterialTheme.typography.bodySmall)
        current?.get("sections")?.jsonArray?.forEach{item->
            val row=item.jsonObject
            Text(localized(row["title"]),style=MaterialTheme.typography.titleMedium)
            Text(localized(row["body"]))
        }
        Text("krishansir.online@gmail.com",style=MaterialTheme.typography.bodyMedium)
        Text(ksolText("For corrections, deletion requests and other concerns, contact support. No automatic account deletion is triggered here.","सुधार, डेटा हटाने के अनुरोध और अन्य समस्याओं के लिए सहायता से संपर्क करें। यहाँ से खाता स्वतः नहीं हटता।"),style=MaterialTheme.typography.bodySmall)
    }
    OutlinedButton(onClick=openSupport,modifier=Modifier.fillMaxWidth()){Text(ksolText("Open native support centre","ऐप में सहायता केंद्र खोलें"))}
}
