package online.krishansir.shared.exam

/** Same labelled, inline passage convention as the website.
 * Preserve question and answer-index order, and never infer missing content.
 */
internal object ReadingPassages {
    internal data class Part(val id:String,val passage:String?,val question:String)
    private val blocks=Regex("\\r?\\n[ \\t]*\\r?\\n")
    private val enHeading=Regex("^Passage (\\d+):\\s*\\S",RegexOption.IGNORE_CASE)
    private val hiHeading=Regex("^गद्यांश (\\d+):\\s*\\S")
    private val enRef=Regex("^Based on Passage (\\d+):\\s*([\\s\\S]+)$",RegexOption.IGNORE_CASE)
    private val hiRef=Regex("^गद्यांश (\\d+) के आधार पर:\\s*([\\s\\S]+)$")

    fun parse(value:String,language:String):Part? {
        val parts=value.split(blocks)
        val heading=(if(language=="hi") hiHeading else enHeading).find(parts.first())
        if(heading!=null && parts.size>=3 && parts.drop(1).all { it.isNotBlank() }) {
            return Part(heading.groupValues[1],parts.dropLast(1).joinToString("\n\n"),parts.last())
        }
        val reference=(if(language=="hi") hiRef else enRef).matchEntire(value) ?: return null
        return Part(reference.groupValues[1],null,reference.groupValues[2])
    }
    /** Complete, unambiguous groups only. Conflicting definitions are left untouched. */
    fun expand(questions:List<ExamQuestion>,slots:List<String>):List<ExamQuestion> {
        require(questions.size==slots.size && slots.all { it=="en" || it=="hi" })
        val parsed=questions.mapIndexed { i,q -> parse(q.prompt,slots[i]) }
        val passages=mutableMapOf<Pair<String,String>,String>()
        val ambiguous=mutableSetOf<Pair<String,String>>()
        parsed.forEachIndexed { i,p ->
            if(p?.passage!=null) {
                val key=slots[i] to p.id
                val previous=passages[key]
                if(previous!=null && previous!=p.passage) ambiguous.add(key)
                else passages[key]=p.passage
            }
        }
        return questions.mapIndexed { i,q ->
            val part=parsed[i] ?: return@mapIndexed q
            val key=slots[i] to part.id
            val passage=passages[key]
            if(passage==null || key in ambiguous) q
            else q.copy(prompt=part.question,passage=passage)
        }
    }
}
