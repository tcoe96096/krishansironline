package online.krishansir.shared

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

// Public KSOL preparation material, derived from website main 04ef66caedac914f16e1beca91175a3df599b71e.
// Not an official examination bulletin or an independent verification of the board syllabus.
private data class PrepTopic(val title: String, val body: String)
private data class BilingualTopic(val en: String, val hi: String, val enBody: String, val hiBody: String)
private val commonTopics = listOf(
    PrepTopic("1. बाल विकास एवं शिक्षाशास्त्र / CDP (30)", "विकास / Development\nविकास के सिद्धांत, वंशानुक्रम और वातावरण, संज्ञानात्मक, सामाजिक एवं भावनात्मक विकास / principles, heredity and environment, cognitive and social-emotional development.\n\nअधिगम / Learning\nPiaget, Vygotsky, Kohlberg, अधिगम सिद्धांत, प्रेरणा, स्मृति, बुद्धि, व्यक्तिगत भिन्नताएँ / learning theories, motivation, memory, intelligence and individual differences.\n\nसमावेशी शिक्षा / Inclusion\nविविध शिक्षार्थी, विशेष शैक्षिक आवश्यकताएँ, लैंगिक समानता, बाल-केंद्रित कक्षा / diverse learners, special educational needs, equity and child-centred learning.\n\nशिक्षण एवं मूल्यांकन / Teaching & assessment\nकक्षा प्रबंधन, रचनात्मक अधिगम, आकलन, प्रतिक्रिया, उपचारात्मक शिक्षण / classroom management, constructive learning, assessment, feedback and remediation."),
    PrepTopic("2. हिंदी (15)", "भाषा एवं व्याकरण\nअपठित गद्यांश, संज्ञा, सर्वनाम, विशेषण, क्रिया, काल, लिंग, वचन, कारक, संधि, समास, उपसर्ग-प्रत्यय, पर्यायवाची, विलोम, मुहावरे, लोकोक्तियाँ, वर्तनी तथा वाक्य शुद्धि।"),
    PrepTopic("3. English (15)", "Language proficiency\nReading comprehension, parts of speech, articles, determiners, tenses, subject–verb agreement, prepositions, conjunctions, vocabulary, synonyms, antonyms, spelling, sentence correction, voice and narration."),
    PrepTopic("4. गणितीय योग्यता / Quantitative Aptitude (10)", "अंकगणित / Arithmetic\nसंख्या पद्धति, सरलीकरण, HCF–LCM, भिन्न, दशमलव, प्रतिशत, अनुपात-समानुपात, औसत / number system, simplification, fractions, decimals, percentages, ratio and averages.\n\nअनुप्रयोग / Applications\nलाभ-हानि, साधारण व चक्रवृद्धि ब्याज, समय एवं कार्य, चाल-समय-दूरी, मापन, आँकड़ा विश्लेषण / profit and loss, interest, work, speed, measurement and data interpretation."),
    PrepTopic("5. तर्कशक्ति / Reasoning (10)", "मौखिक एवं तार्किक / Verbal & logical\nसमानता, वर्गीकरण, संख्या-अक्षर श्रृंखला, कोडिंग-डिकोडिंग, रक्त संबंध, दिशा, क्रम, कथन-निष्कर्ष / analogy, classification, series, coding, relationships, directions, ordering and inference.\n\nचित्रात्मक / Non-verbal\nआकृति श्रृंखला, दर्पण प्रतिबिंब, पैटर्न और आकृति वर्गीकरण / figure series, mirror images and patterns."),
    PrepTopic("6. हरियाणा सामान्य ज्ञान / Haryana GK (10)", "इतिहास एवं संस्कृति / History & culture\nराज्य गठन, ऐतिहासिक स्थल, स्वतंत्रता आंदोलन, लोकनृत्य, लोकगीत, मेले, त्योहार, साहित्य / formation, historical sites, freedom movement and cultural traditions.\n\nभूगोल एवं अर्थव्यवस्था / Geography & economy\nजिले, नदियाँ, जलवायु, कृषि, सिंचाई, उद्योग, वन्यजीव और पर्यावरण / districts, rivers, climate, agriculture, irrigation, industries and biodiversity.\n\nराजव्यवस्था एवं समसामयिकी / Polity & current affairs\nराज्य प्रशासन, पंचायती राज, योजनाएँ, खेल, पुरस्कार, संस्थान और हाल की सत्यापित घटनाएँ / administration, local government, schemes, sports, awards and recent verified events.")
)
private val prtTopics = listOf(
    PrepTopic("गणित / Mathematics (30)", "संख्याएँ / Numbers\nगिनती, स्थानीय मान, संख्या तुलना, चार मूल संक्रियाएँ, गुणज-गुणनखंड, भिन्न और दशमलव / counting, place value, operations, factors, fractions and decimals.\n\nमापन एवं ज्यामिति / Measurement & geometry\nलंबाई, भार, धारिता, समय, मुद्रा, परिमाप, क्षेत्रफल, आकार, सममिति / length, weight, capacity, time, money, perimeter, area, shapes and symmetry.\n\nआँकड़े एवं शिक्षण / Data & pedagogy\nतालिका, चित्रलेख, पैटर्न, गतिविधि आधारित गणित, गलतियों का निदान और मूल्यांकन / tables, pictographs, patterns, activities, error diagnosis and assessment."),
    PrepTopic("पर्यावरण अध्ययन / Environmental Studies (30)", "परिवार एवं समाज / Family & society\nपरिवार, रिश्ते, समुदाय, कार्य, खेल, आवास, परिवहन और संचार / relationships, community, work, play, shelter, travel and communication.\n\nप्रकृति एवं स्वास्थ्य / Nature & health\nपौधे, पशु, भोजन, पानी, स्वच्छता, मानव शरीर, स्वास्थ्य और स्थानीय पर्यावरण / plants, animals, food, water, hygiene, body and surroundings.\n\nपर्यावरण एवं शिक्षण / Environment & pedagogy\nप्राकृतिक संसाधन, प्रदूषण, संरक्षण, अवलोकन, प्रयोग, भ्रमण, परियोजना और मूल्यांकन / resources, pollution, conservation, observation, inquiry, visits, projects and assessment.")
)
private val tgtTopics = listOf(
    PrepTopic("Social Studies / सामाजिक अध्ययन", "इतिहास, भूगोल, नागरिक शास्त्र, अर्थशास्त्र; maps, sources, democracy and development."),
    PrepTopic("Science / विज्ञान", "पदार्थ, गति, बल, ऊर्जा, प्रकाश, विद्युत, जीव जगत, मानव शरीर, पर्यावरण / physics, chemistry and biology fundamentals."),
    PrepTopic("Mathematics / गणित", "संख्या, बीजगणित, ज्यामिति, त्रिकोणमिति, क्षेत्रमिति, सांख्यिकी, प्रायिकता / core school mathematics."),
    PrepTopic("English", "Reading, grammar, vocabulary, school literature, language teaching."),
    PrepTopic("Hindi / हिंदी", "व्याकरण, गद्य, पद्य, साहित्य, भाषा शिक्षण।"),
    PrepTopic("Sanskrit / संस्कृत", "शब्दरूप, धातुरूप, संधि, समास, कारक, अनुवाद, साहित्य, शिक्षण।"),
    PrepTopic("Punjabi / पंजाबी; Urdu / उर्दू", "निर्धारित पाठ, व्याकरण, पठन, साहित्य, भाषा शिक्षण / prescribed texts and language skills."),
    PrepTopic("Physical Education / शारीरिक शिक्षा", "स्वास्थ्य, खेल नियम, फिटनेस अवधारणाएँ, खेल शिक्षण / health, sports and teaching."),
    PrepTopic("Home Science / गृह विज्ञान", "पोषण, संसाधन प्रबंधन, वस्त्र, परिवार, बाल विकास / nutrition and family studies."),
    PrepTopic("Art / कला; Music / संगीत", "कला तत्व, रंग, रचना, कला इतिहास; स्वर, ताल, राग और संगीत सिद्धांत / art and music foundations.")
)
private val pgtTopics = listOf(
    PrepTopic("Political Science / राजनीति विज्ञान", "राजनीतिक सिद्धांत, भारतीय संविधान, भारतीय राजनीति, अंतरराष्ट्रीय संबंध / political theory, constitution, Indian and world politics."),
    PrepTopic("History / इतिहास", "प्राचीन, मध्यकालीन, आधुनिक भारत, विश्व इतिहास, ऐतिहासिक स्रोत / Indian and world history."),
    PrepTopic("Geography / भूगोल", "भौतिक, मानव, आर्थिक और भारतीय भूगोल, मानचित्र / physical and human geography."),
    PrepTopic("Economics / अर्थशास्त्र", "सूक्ष्म, समष्टि, सांख्यिकी, भारतीय अर्थव्यवस्था / micro, macro, statistics and Indian economy."),
    PrepTopic("Sociology / समाजशास्त्र", "समाज, संस्थाएँ, स्तरीकरण, परिवर्तन, भारतीय समाज / institutions, stratification and social change."),
    PrepTopic("Psychology / मनोविज्ञान", "विकास, संज्ञान, व्यक्तित्व, मनोवैज्ञानिक प्रक्रियाएँ / development, cognition and personality."),
    PrepTopic("Commerce / वाणिज्य", "लेखाशास्त्र, व्यवसाय अध्ययन, वित्त, प्रबंधन / accounting, business and management."),
    PrepTopic("English", "Literature, comprehension, grammar, language and literary analysis."),
    PrepTopic("Hindi / हिंदी; Sanskrit / संस्कृत", "व्याकरण, गद्य-पद्य, साहित्य, काव्य एवं भाषा अध्ययन।"),
    PrepTopic("Punjabi / पंजाबी; Urdu / उर्दू", "निर्धारित साहित्य, व्याकरण, आलोचना और भाषा अध्ययन / literature and language."),
    PrepTopic("Mathematics / गणित", "समुच्चय, फलन, बीजगणित, कलन, सदिश, निर्देशांक ज्यामिति, प्रायिकता / algebra, calculus, geometry and probability."),
    PrepTopic("Physics / भौतिकी", "यांत्रिकी, ऊष्मा, दोलन, विद्युत, चुंबकत्व, प्रकाशिकी, आधुनिक भौतिकी / mechanics, thermal physics, electromagnetism and optics."),
    PrepTopic("Chemistry / रसायन विज्ञान", "परमाणु संरचना, बंधन, साम्य, ऊष्मागतिकी, कार्बनिक व अकार्बनिक रसायन / physical, organic and inorganic chemistry."),
    PrepTopic("Biology / जीवविज्ञान", "कोशिका, शरीर क्रिया विज्ञान, आनुवंशिकी, विकास, पारिस्थितिकी / cell biology, physiology, genetics and ecology."),
    PrepTopic("Computer Science / कंप्यूटर विज्ञान", "प्रोग्रामिंग, डेटा संरचना, डेटाबेस, नेटवर्क, डिजिटल तर्क / programming, data structures, databases and networks."),
    PrepTopic("Home Science / गृह विज्ञान", "पोषण, मानव विकास, वस्त्र, संसाधन प्रबंधन / nutrition, human development and textiles."),
    PrepTopic("Physical Education / शारीरिक शिक्षा", "खेल विज्ञान, शरीर रचना, स्वास्थ्य, खेल मनोविज्ञान / sports science, anatomy and psychology."),
    PrepTopic("Music / संगीत; Fine Arts / ललित कला", "संगीत सिद्धांत, राग-ताल; कला इतिहास, दृश्य कला, माध्यम एवं रचना / music theory, art history and composition.")
)
private val roadmaps = mapOf(
    "ctet" to listOf(
        BilingualTopic("Paper I — primary", "पेपर I — प्राथमिक", "Child development, inclusive education, language I and II, mathematics, environmental studies and respective pedagogy.", "बाल विकास, समावेशी शिक्षा, भाषा I व II, गणित, पर्यावरण अध्ययन और संबंधित शिक्षण विधियाँ।"),
        BilingualTopic("Paper II — upper primary", "पेपर II — उच्च प्राथमिक", "Child development, language I and II, mathematics and science OR social studies/social science; subject pedagogy.", "बाल विकास, भाषा I व II, गणित एवं विज्ञान अथवा सामाजिक अध्ययन/सामाजिक विज्ञान; विषय शिक्षण।")
    ),
    "ugc-net-political-science" to listOf(
        BilingualTopic("Paper I — teaching and research", "पेपर I — शिक्षण एवं शोध", "Teaching, research, comprehension, communication, mathematical and logical reasoning, data interpretation, ICT, environment, higher education.", "शिक्षण, शोध, बोध, संचार, गणितीय व तार्किक तर्क, आँकड़ा व्याख्या, ICT, पर्यावरण, उच्च शिक्षा।"),
        BilingualTopic("Political ideas and thinkers", "राजनीतिक विचार एवं विचारक", "Liberty, equality, justice, rights, democracy, power, ideologies; Western and Indian political thought.", "स्वतंत्रता, समानता, न्याय, अधिकार, लोकतंत्र, शक्ति, विचारधाराएँ; पाश्चात्य एवं भारतीय राजनीतिक चिंतन।"),
        BilingualTopic("Comparative politics and international relations", "तुलनात्मक राजनीति एवं अंतरराष्ट्रीय संबंध", "Approaches, political regimes, institutions, parties, movements, IR theories, global institutions, conflict, cooperation and Indian foreign policy.", "दृष्टिकोण, शासन प्रकार, संस्थाएँ, दल, आंदोलन, अंतरराष्ट्रीय सिद्धांत, वैश्विक संस्थाएँ, संघर्ष, सहयोग और भारतीय विदेश नीति।"),
        BilingualTopic("Indian politics and governance", "भारतीय राजनीति एवं शासन", "Constitution, institutions, federalism, political processes, public administration, public policy and accountability.", "संविधान, संस्थाएँ, संघवाद, राजनीतिक प्रक्रियाएँ, लोक प्रशासन, लोक नीति और जवाबदेही।")
    ),
    "ugc-net-education" to listOf(
        BilingualTopic("Paper I — common aptitude", "पेपर I — सामान्य अभिरुचि", "Teaching and research, comprehension, communication, reasoning, data, ICT, environment and higher education.", "शिक्षण एवं शोध, बोध, संचार, तर्क, आँकड़े, ICT, पर्यावरण और उच्च शिक्षा।"),
        BilingualTopic("Education foundations", "शिक्षा के आधार", "Philosophy, sociology, history, policy, equality and educational aims.", "दर्शन, समाजशास्त्र, इतिहास, नीति, समानता और शिक्षा के उद्देश्य।"),
        BilingualTopic("Learning and teacher education", "अधिगम एवं शिक्षक शिक्षा", "Development, cognition, learning theories, curriculum, pedagogy, assessment, professional development.", "विकास, संज्ञान, अधिगम सिद्धांत, पाठ्यचर्या, शिक्षण, मूल्यांकन, व्यावसायिक विकास।"),
        BilingualTopic("Research, management and inclusion", "शोध, प्रबंधन एवं समावेशन", "Research design, statistics, educational technology, leadership, administration and inclusive education.", "शोध अभिकल्प, सांख्यिकी, शैक्षिक तकनीक, नेतृत्व, प्रशासन एवं समावेशी शिक्षा।")
    ),
    "ssc" to listOf(
        BilingualTopic("Mathematics", "गणित", "Number system, percentages, ratios, profit and loss, interest, time and work, speed, geometry, mensuration, algebra, data.", "संख्या पद्धति, प्रतिशत, अनुपात, लाभ-हानि, ब्याज, समय-कार्य, चाल, ज्यामिति, क्षेत्रमिति, बीजगणित, आँकड़े।"),
        BilingualTopic("Reasoning", "तर्कशक्ति", "Analogy, classification, series, coding, directions, syllogism, non-verbal patterns.", "सादृश्य, वर्गीकरण, श्रृंखला, कोडिंग, दिशा, न्यायवाक्य, चित्रात्मक पैटर्न।"),
        BilingualTopic("English and general awareness", "अंग्रेजी एवं सामान्य जागरूकता", "Grammar, vocabulary, comprehension; history, geography, polity, economy, science and current affairs.", "व्याकरण, शब्दावली, बोध; इतिहास, भूगोल, राजव्यवस्था, अर्थव्यवस्था, विज्ञान एवं समसामयिकी।"),
        BilingualTopic("Exam-specific requirements", "परीक्षा-विशिष्ट आवश्यकताएँ", "For CGL, CHSL, MTS, GD and CPO, check the relevant notice for tiers, computer/skill or physical requirements and marking.", "CGL, CHSL, MTS, GD और CPO के लिए चरण, कंप्यूटर/कौशल या शारीरिक आवश्यकताएँ तथा अंक योजना संबंधित सूचना से देखें।")
    ),
    "railways" to listOf(
        BilingualTopic("Mathematics and reasoning", "गणित एवं तर्कशक्ति", "Arithmetic, algebra, geometry, data, patterns, classification and logic.", "अंकगणित, बीजगणित, ज्यामिति, आँकड़े, पैटर्न, वर्गीकरण और तर्क।"),
        BilingualTopic("Science and general awareness", "विज्ञान एवं सामान्य जागरूकता", "School-level physics, chemistry and biology; history, geography, polity and current affairs.", "स्कूल स्तर की भौतिकी, रसायन एवं जीव विज्ञान; इतिहास, भूगोल, राजव्यवस्था और समसामयिकी।"),
        BilingualTopic("Recruitment-specific preparation", "भर्ती-विशिष्ट तैयारी", "NTPC, Level 1, ALP and JE have different stages and technical or skill requirements; consult the matching CEN.", "NTPC, Level 1, ALP और JE के चरण एवं तकनीकी या कौशल आवश्यकताएँ भिन्न हैं; संबंधित CEN देखें।")
    ),
    "state-pcs" to listOf(
        BilingualTopic("General studies", "सामान्य अध्ययन", "History, geography, polity, economy, environment, science, current affairs and state-specific knowledge.", "इतिहास, भूगोल, राजव्यवस्था, अर्थव्यवस्था, पर्यावरण, विज्ञान, समसामयिकी और राज्य विशेष ज्ञान।"),
        BilingualTopic("Aptitude and mains", "अभिरुचि एवं मुख्य परीक्षा", "Reasoning, comprehension, numeracy; analytical writing, language, essay and subjects as specified by the commission.", "तर्क, बोध, संख्यात्मक योग्यता; विश्लेषणात्मक लेखन, भाषा, निबंध एवं आयोग के निर्धारित विषय।")
    ),
    "haryana-cet" to listOf(
        BilingualTopic("Haryana and general awareness", "हरियाणा एवं सामान्य जागरूकता", "State geography, history, culture, administration, economy; national awareness and science.", "राज्य भूगोल, इतिहास, संस्कृति, प्रशासन, अर्थव्यवस्था; राष्ट्रीय जागरूकता और विज्ञान।"),
        BilingualTopic("Aptitude and language", "अभिरुचि एवं भाषा", "Arithmetic, reasoning, Hindi and English grammar, comprehension and computer basics as applicable.", "अंकगणित, तर्क, हिंदी एवं अंग्रेजी व्याकरण, बोध और लागू कंप्यूटर आधार।")
    ),
    "teacher-recruitment" to listOf(
        BilingualTopic("Teaching foundations", "शिक्षण के आधार", "Child development, learning, inclusion, assessment and classroom management.", "बाल विकास, अधिगम, समावेशन, मूल्यांकन एवं कक्षा प्रबंधन।"),
        BilingualTopic("Subject preparation", "विषय तैयारी", "Post-specific PRT, TGT or PGT subject knowledge and pedagogy; confirm recruitment notification.", "पदवार PRT, TGT या PGT विषय ज्ञान एवं शिक्षण विधि; भर्ती सूचना से पुष्टि करें।")
    ),
    "banking" to listOf(
        BilingualTopic("Aptitude and English", "अभिरुचि एवं अंग्रेजी", "Numeracy, data interpretation, reasoning puzzles, grammar and comprehension.", "संख्यात्मक योग्यता, आँकड़ा व्याख्या, तार्किक पहेलियाँ, व्याकरण और बोध।"),
        BilingualTopic("Financial awareness", "वित्तीय जागरूकता", "Banking basics, monetary policy, financial inclusion, digital payments; post-specific pattern.", "बैंकिंग आधार, मौद्रिक नीति, वित्तीय समावेशन, डिजिटल भुगतान; पदवार पैटर्न।")
    ),
    "upsc-hpsc" to listOf(
        BilingualTopic("General studies", "सामान्य अध्ययन", "History, geography, polity, economy, science, environment, social issues and current affairs.", "इतिहास, भूगोल, राजव्यवस्था, अर्थव्यवस्था, विज्ञान, पर्यावरण, सामाजिक मुद्दे और समसामयिकी।"),
        BilingualTopic("Prelims and mains preparation", "प्रारंभिक एवं मुख्य परीक्षा", "Aptitude, analytical writing, essay, ethics and notified papers; UPSC and HPSC schemes differ.", "अभिरुचि, विश्लेषणात्मक लेखन, निबंध, नैतिकता एवं अधिसूचित पेपर; UPSC और HPSC योजनाएँ भिन्न हैं।")
    )
)

@Composable
internal fun NativeExamSyllabus(examId: String, hindi: Boolean, openTests: () -> Unit) {
    fun tr(en: String, hi: String) = if(hindi) hi else en
    Text(tr("KSOL preparation guide","KSOL तैयारी मार्गदर्शिका"), style = MaterialTheme.typography.titleMedium)
    Text(tr("Use the current official notification to confirm exam pattern and syllabus. This is a preparation outline, not an official syllabus document.",
        "परीक्षा पैटर्न और पाठ्यक्रम की पुष्टि वर्तमान आधिकारिक अधिसूचना से करें। यह तैयारी रूपरेखा है, आधिकारिक पाठ्यक्रम दस्तावेज नहीं।"), style = MaterialTheme.typography.bodySmall)
    if(examId == "htet") {
        var level by remember { mutableStateOf("PRT") }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            listOf("PRT","TGT","PGT").forEach { item ->
                FilterChip(level == item, { level = item }, label = { Text(item) })
            }
        }
        Text(tr("Common preparation topics","सामान्य तैयारी विषय"),style = MaterialTheme.typography.titleMedium)
        commonTopics.forEach { item -> key(level,item.title) { TopicPanel(item.title,item.body,hindi) } }
        HorizontalDivider()
        Text(tr("Level-specific preparation","स्तर-विशिष्ट तैयारी"),style = MaterialTheme.typography.titleMedium)
        val topics = when(level) { "TGT" -> tgtTopics; "PGT" -> pgtTopics; else -> prtTopics }
        topics.forEach { item -> key(level,item.title) { TopicPanel(item.title,item.body,hindi) } }
    } else {
        val topics = roadmaps[examId].orEmpty()
        if(topics.isEmpty()) Text(tr("Detailed preparation roadmap not yet available.","विस्तृत तैयारी रूपरेखा अभी उपलब्ध नहीं है।"))
        topics.forEach { item -> key(item.en) { TopicPanel(if(hindi) item.hi else item.en, if(hindi) item.hiBody else item.enBody,hindi) } }
    }
    Button(onClick = openTests, modifier = Modifier.fillMaxWidth()) { Text(tr("Practise published tests","प्रकाशित टेस्ट का अभ्यास करें")) }
}

@Composable
private fun TopicPanel(title: String, body: String, hindi: Boolean) {
    var expanded by remember { mutableStateOf(false) }
    OutlinedCard(onClick = { expanded = !expanded }, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp),verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(title,style = MaterialTheme.typography.titleMedium)
            if(expanded) Text(body,style = MaterialTheme.typography.bodyMedium)
            Text(if(expanded) { if(hindi) "कम देखें −" else "Show less −" } else { if(hindi) "विस्तार देखें +" else "View details +" },
                style = MaterialTheme.typography.labelMedium,color = MaterialTheme.colorScheme.primary)
        }
    }
}
