package online.krishansir.shared.auth

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import online.krishansir.shared.ksolText

/** Recovery guidance only: no identity lookup, unauthenticated ticket or password reset. */
@Composable
internal fun AccountRecoveryEntry(openSupport:(()->Unit)?,enabled:Boolean=true,onOpen:()->Unit={}){
    var open by remember{mutableStateOf(false)}
    TextButton(enabled=enabled,onClick={onOpen();open=true}){
        Text(ksolText("Trouble signing in?","लॉगिन में समस्या?"))
    }
    if(open) AccountRecoveryDialog(close={open=false},openSupport=openSupport?.let{action->{open=false;action()}})
}
@Composable
private fun AccountRecoveryDialog(close:()->Unit,openSupport:(()->Unit)?){
    var issue by remember{mutableStateOf("password")}
    var error by remember{mutableStateOf(false)}
    val uri=LocalUriHandler.current
    val issues=listOf(
        "password" to ksolText("Forgot password","पासवर्ड भूल गए"),
        "google" to ksolText("Google login issue","Google लॉगिन में समस्या"),
        "mobile" to ksolText("Mobile number or email changed","मोबाइल नंबर या ईमेल बदल गया"),
        "approval" to ksolText("Account access or approval","खाता पहुँच या अनुमोदन")
    )
    val advice=when(issue){
        "google"->ksolText("Recover your Google account using Google's official recovery process. KSOL cannot reset a Google password. Native Google handoff may not be enabled in this build.","Google के आधिकारिक रिकवरी माध्यम से Google खाता पुनर्प्राप्त करें। KSOL Google पासवर्ड नहीं बदल सकता। इस बिल्ड में Native Google लॉगिन सक्रिय न हो सकता है।")
        "mobile"->ksolText("Use your original registered sign-in identifier if available. An unverified contact number or WhatsApp consent does not prove account ownership. Contact support for verified correction.","उपलब्ध होने पर मूल पंजीकृत लॉगिन पहचान का प्रयोग करें। असत्यापित नंबर या WhatsApp सहमति खाता स्वामित्व का प्रमाण नहीं है। सत्यापित सुधार के लिए सहायता से संपर्क करें।")
        "approval"->ksolText("Support can review account access or approval after appropriate identity verification. This screen does not reveal whether a particular account exists.","उचित पहचान सत्यापन के बाद सहायता केंद्र खाता पहुँच या अनुमोदन की समीक्षा कर सकता है। यह स्क्रीन किसी खाते के अस्तित्व की जानकारी नहीं बताती।")
        else->ksolText("Password recovery is not yet available inside the app. Contact support from your registered contact method where possible. Do not create a duplicate account to recover old results.","पासवर्ड रिकवरी अभी ऐप में उपलब्ध नहीं है। संभव हो तो पंजीकृत संपर्क माध्यम से सहायता लें। पुराने परिणाम प्राप्त करने के लिए डुप्लीकेट खाता न बनाएँ।")
    }
    AlertDialog(onDismissRequest=close,title={Text(ksolText("Account recovery help","खाता पुनर्प्राप्ति सहायता"))},
        text={
            Column(Modifier.heightIn(max=440.dp).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
                issues.forEach{(id,label)->
                    Row{
                        RadioButton(selected=issue==id,onClick={issue=id;error=false})
                        Text(label,Modifier.padding(top=12.dp).weight(1f))
                    }
                }
                HorizontalDivider()
                Text(advice)
                Text(ksolText("Never send passwords, OTPs, identity documents or children's private information. A parent or guardian should assist a child.","पासवर्ड, OTP, पहचान दस्तावेज या बच्चों की निजी जानकारी न भेजें। बच्चे अभिभावक की सहायता लें।"),style=MaterialTheme.typography.bodySmall)
                SelectionContainer{Text("krishansir.online@gmail.com",style=MaterialTheme.typography.bodyMedium)}
                TextButton(onClick={
                    val subject=when(issue){"google"->"Google%20login%20help";"mobile"->"Account%20contact%20correction";"approval"->"Account%20access%20help";else->"Password%20recovery%20help"}
                    error=runCatching{uri.openUri("mailto:krishansir.online@gmail.com?subject="+subject)}.isFailure
                }){Text(ksolText("Compose support email","सहायता ईमेल लिखें"))}
                Text(ksolText("Opens your email app. No request is sent automatically.","ईमेल ऐप खुलेगा। अनुरोध स्वतः नहीं भेजा जाएगा।"),style=MaterialTheme.typography.labelSmall)
                if(error)Text(ksolText("Email app unavailable. Copy the address above.","ईमेल ऐप उपलब्ध नहीं है। ऊपर दिया पता कॉपी करें।"),color=MaterialTheme.colorScheme.error)
                if(openSupport!=null)TextButton(onClick=openSupport){Text(ksolText("Open help centre","सहायता केंद्र खोलें"))}
            }
        },confirmButton={TextButton(onClick=close){Text(ksolText("Close","बंद करें"))}})
}
