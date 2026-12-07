package online.krishansir.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { KsolApp() }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun KsolApp() {
    val modules = listOf("Student portal", "Teacher portal", "Online tests", "Study material", "Current affairs & GK", "Results")
    var selected by rememberSaveable { mutableStateOf("") }
    MaterialTheme(colorScheme = lightColorScheme(primary = Color(0xFF153D77), secondary = Color(0xFFB32632))) {
        Scaffold(topBar = {
            TopAppBar(title = { Text("KSOL") }, navigationIcon = {
                if (selected.isNotEmpty()) TextButton(onClick = { selected = "" }) { Text("Back") }
            })
        }) { insets ->
            Column(Modifier.fillMaxSize().padding(insets).verticalScroll(rememberScrollState()).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (selected.isEmpty()) {
                    Text("Krishan Sir Online Learning", style = MaterialTheme.typography.headlineMedium)
                    Text("Welcome free online education")
                    Text("Development build • Live services not connected", style = MaterialTheme.typography.bodySmall)
                    modules.forEach { module ->
                        ElevatedCard(onClick = { selected = module }, modifier = Modifier.fillMaxWidth()) {
                            Text(module, modifier = Modifier.padding(20.dp), style = MaterialTheme.typography.titleMedium)
                        }
                    }
                } else {
                    Text(selected, style = MaterialTheme.typography.headlineMedium)
                    Text("This module is under development. No live account or data is connected.")
                    Button(onClick = { selected = "" }) { Text("Return home") }
                }
            }
        }
    }
}
