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
import online.krishansir.shared.createStudentPilotConfig
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsText
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.serialization.json.*

/** Email OTP recovery uses the existing server-controlled flow; other issues use support. */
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
    val config = remember { createStudentPilotConfig() }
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
        else->ksolText("Use your verified registered email to reset your KSOL password. If you do not have a verified email, contact support. Do not create a duplicate account.","KSOL पासवर्ड बदलने के लिए सत्यापित पंजीकृत ईमेल का प्रयोग करें। सत्यापित ईमेल नहीं है तो सहायता लें। डुप्लीकेट खाता न बनाएँ।")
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
                if(issue=="password" && config != null) NativeEmailRecovery(config, close)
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


/** Public publishable key only. Server owns OTP expiry, limits and account eligibility. */
internal class NativeEmailRecoveryClient(private val config: MobileAuthConfig) {
    private val http = HttpClient {
        expectSuccess = false
        followRedirects = false
        install(HttpTimeout) { requestTimeoutMillis = 15000; connectTimeoutMillis = 10000 }
    }
    suspend fun request(email: String, code: String? = null, password: String? = null): Boolean {
        return try {
            val response = http.post(config.projectUrl + "/functions/v1/ksol-student-email") {
                header("apikey", config.publishableKey)
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("kind", "recovery")
                    put("email", email)
                    put("op", if (code == null) "send" else "check")
                    if (code != null && password != null) { put("code", code); put("password", password) }
                }.toString())
            }
            response.status.isSuccess() && Json.parseToJsonElement(response.bodyAsText()).jsonObject["ok"] == JsonPrimitive(true)
        } catch(e: CancellationException) { throw e }
        catch(_: Exception) { false }
    }
    fun close() = http.close()
}

private enum class RecoveryNotice { Sent, Unavailable, Unconfirmed }

@Composable
private fun NativeEmailRecovery(config: MobileAuthConfig, close: () -> Unit) {
    val client = remember(config) { NativeEmailRecoveryClient(config) }
    DisposableEffect(client) { onDispose { client.close() } }
    val scope = rememberCoroutineScope()
    var email by remember { mutableStateOf("") }
    var requested by remember { mutableStateOf(false) }
    var code by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmation by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var complete by remember { mutableStateOf(false) }
    var notice by remember { mutableStateOf<RecoveryNotice?>(null) }
    val address = email.trim().lowercase()
    val emailValid = address.length <= 254 &&
        Regex("^[a-z0-9._%+-]+@[a-z0-9.-]+[.][a-z]{2,}$").matches(address) &&
        !address.endsWith("@login.krishansir.online")
    val passwordValid = password.length >= 8 && password.encodeToByteArray().size <= 72 &&
        password.any { it in 'a'..'z' || it in 'A'..'Z' } && password.any { it in '0'..'9' } &&
        password == confirmation
    if (complete) {
        Text(ksolText("Password reset confirmed. Sign in using your new password.","पासवर्ड बदल गया है। नए पासवर्ड से लॉगिन करें।"))
        Button(onClick=close,modifier=Modifier.fillMaxWidth()) { Text(ksolText("Back to login","लॉगिन पर लौटें")) }
        return
    }
    OutlinedTextField(email, { email=it.take(254) }, enabled=!busy && !requested, singleLine=true,
        label={Text(ksolText("Registered email","पंजीकृत ईमेल"))},
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Email), modifier=Modifier.fillMaxWidth())
    OutlinedButton(enabled=!busy && emailValid,onClick={
        busy=true; notice=null
        scope.launch {
            try {
                if (client.request(address)) {
                    requested=true; code=""
                    notice = RecoveryNotice.Sent
                } else notice = RecoveryNotice.Unavailable
            } finally { busy=false }
        }
    }, modifier=Modifier.fillMaxWidth()) { Text(if(requested) ksolText("Resend code","कोड दोबारा भेजें") else ksolText("Send email OTP","ईमेल OTP भेजें")) }
    if(requested) {
        TextButton(enabled=!busy,onClick={requested=false;code="";password="";confirmation="";notice=null}) { Text(ksolText("Change email","ईमेल बदलें")) }
        OutlinedTextField(code,{code=it.filter { ch -> ch in '0'..'9' }.take(6)},enabled=!busy,singleLine=true,
            label={Text(ksolText("6-digit email OTP","6 अंकों का ईमेल OTP"))},keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.NumberPassword),modifier=Modifier.fillMaxWidth())
        OutlinedTextField(password,{password=it.take(72)},enabled=!busy,singleLine=true,
            label={Text(ksolText("New password","नया पासवर्ड"))},visualTransformation=PasswordVisualTransformation(),
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),modifier=Modifier.fillMaxWidth())
        OutlinedTextField(confirmation,{confirmation=it.take(72)},enabled=!busy,singleLine=true,
            label={Text(ksolText("Confirm password","पासवर्ड दोबारा लिखें"))},visualTransformation=PasswordVisualTransformation(),
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),modifier=Modifier.fillMaxWidth())
        Text(ksolText("At least 8 characters, including a letter and a digit.","कम से कम 8 अक्षर, एक अंग्रेजी अक्षर और एक अंक आवश्यक।"),style=MaterialTheme.typography.bodySmall)
        Button(enabled=!busy && code.length==6 && passwordValid,onClick={
            busy=true;notice=null
            val enteredCode=code
            val enteredPassword=password
            code="";password="";confirmation=""
            scope.launch {
                try {
                    if(client.request(address,enteredCode,enteredPassword)) { complete=true }
                    else notice = RecoveryNotice.Unconfirmed
                } finally { busy=false }
            }
        },modifier=Modifier.fillMaxWidth()) { Text(ksolText("Verify and reset password","OTP सत्यापित कर पासवर्ड बदलें")) }
    }
    if(busy) LinearProgressIndicator(Modifier.fillMaxWidth())
    val message = when (notice) {
        RecoveryNotice.Sent -> ksolText("If eligible, a code will be sent. Check your inbox and spam folder. Delivery is not guaranteed.","पात्र खाते पर कोड भेजा जाएगा। इनबॉक्स और स्पैम देखें। डिलीवरी की पुष्टि नहीं हुई है।")
        RecoveryNotice.Unavailable -> ksolText("Request unavailable. Try again later.","अनुरोध उपलब्ध नहीं है। बाद में प्रयास करें।")
        RecoveryNotice.Unconfirmed -> ksolText("Reset not confirmed. Check the code or request a new one.","पासवर्ड बदलने की पुष्टि नहीं हुई। कोड जाँचें या नया कोड लें।")
        null -> null
    }
    if (message != null) Text(message, style = MaterialTheme.typography.bodySmall)
}
