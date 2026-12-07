package online.krishansir.shared

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

private enum class Module(val title: String) {
    STUDENT("Student portal"), TEACHER("Teacher portal"), TESTS("Online tests"),
    MATERIAL("Study material"), CURRENT("Current affairs & GK"), RESULTS("Results")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KsolApp() {
    var selected by rememberSaveable { mutableStateOf("") }
    val scheme = if (isSystemInDarkTheme()) darkColorScheme(primary = Color(0xFFA8C7FF))
        else lightColorScheme(primary = Color(0xFF153D77), secondary = Color(0xFFB32632))
    MaterialTheme(colorScheme = scheme) {
        Scaffold(topBar = {
            TopAppBar(title = { Text("KSOL") }, navigationIcon = {
                if (selected.isNotEmpty()) TextButton(onClick = { selected = "" }) { Text("Back") }
            })
        }) { insets ->
            Column(
                Modifier.fillMaxSize().padding(insets).verticalScroll(rememberScrollState()).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (selected.isEmpty()) {
                    Text("Krishan Sir Online Learning", style = MaterialTheme.typography.headlineMedium)
                    Text("Welcome free online education")
                    Text("Development build • Live services not connected", style = MaterialTheme.typography.bodySmall)
                    Module.entries.forEach { module ->
                        ElevatedCard(onClick = { selected = module.name }, modifier = Modifier.fillMaxWidth()) {
                            Text(module.title, modifier = Modifier.padding(20.dp), style = MaterialTheme.typography.titleMedium)
                        }
                    }
                } else {
                    Text(Module.entries.firstOrNull { it.name == selected }?.title ?: "KSOL", style = MaterialTheme.typography.headlineMedium)
                    Text("This module is under development. No live account or data is connected.")
                    Button(onClick = { selected = "" }) { Text("Return home") }
                }
            }
        }
    }
}
