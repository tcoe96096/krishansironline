package online.krishansir.shared.exam

import kotlinx.serialization.json.*

internal data class ExamSnapshot(val questions:List<ExamQuestion>,val draft:ServerDraft)
internal object ExamSnapshotContract {
    fun questions(rows:JsonArray,language:String):List<ExamQuestion> {
        require(language in setOf("en","hi") && rows.size in 1..500)
        val slots=mutableListOf<String>()
        val result=rows.map { entry ->
            val q=entry.jsonObject
            check(q.keys==setOf("id","prompt_en","prompt_hi","options_en","options_hi"))
            fun text(value:JsonElement?,max:Int):String? =
                (value as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull?.takeIf { it.isNotBlank() && it.length<=max }
            fun options(value:JsonElement?):List<String>? {
                val array=value as? JsonArray ?: return null
                if(array.size !in 2..8) return null
                return array.map { text(it,4000) ?: return null }
            }
            val id=text(q["id"],200) ?: error("Invalid ID")
            val en=text(q["prompt_en"],12000) ?: error("Invalid question")
            val enOptions=options(q["options_en"]) ?: error("Invalid options")
            val hi=text(q["prompt_hi"],12000)
            val hiOptions=options(q["options_hi"])
            if(language=="hi" && hi!=null && hiOptions?.size==enOptions.size) {
                slots.add("hi"); ExamQuestion(id,hi,hiOptions)
            } else {
                slots.add("en"); ExamQuestion(id,en,enOptions)
            }
        }
        check(result.map { it.id }.distinct().size==result.size)
        return ReadingPassages.expand(result,slots)
    }
}
