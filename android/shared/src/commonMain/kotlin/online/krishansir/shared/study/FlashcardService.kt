package online.krishansir.shared.study

import io.ktor.client.HttpClient
import io.ktor.client.plugins.HttpTimeout
import io.ktor.client.request.*
import io.ktor.client.statement.bodyAsChannel
import io.ktor.utils.io.readRemaining
import kotlinx.io.readByteArray
import io.ktor.http.*
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.*
import online.krishansir.shared.auth.*
import kotlin.time.Clock
import kotlin.time.ExperimentalTime

internal data class RevisionDeck(val id:String,val title:JsonObject,val subject:String,val level:String?,val version:String)
internal data class RevisionCard(val id:String,val front:JsonObject,val back:JsonObject)
internal data class RevisionProgress(val state:String,val count:Int,val version:String)
internal data class RevisionSet(val deck:RevisionDeck,val cards:List<RevisionCard>,val progress:Map<String,RevisionProgress>)

internal fun revisionText(value:JsonObject,lang:String):String? {
    fun read(key:String)=(value[key] as? JsonPrimitive)?.takeIf{it.isString}?.contentOrNull?.takeIf{it.isNotBlank()&&it.length<=16000}
    return read(lang)?:read(if(lang=="hi")"en" else "hi")
}
internal class FlashcardService(private val config:MobileAuthConfig,private val controller:StudentSessionController) {
    private val client=HttpClient {
        expectSuccess=false;followRedirects=false
        install(HttpTimeout){requestTimeoutMillis=15000;connectTimeoutMillis=8000}
    }
    private val root=config.projectUrl+"/rest/v1/"
    suspend fun owner()=controller.verifiedSession()?.takeUnless{it.isExpired()}?.userId
    private suspend fun session(owner:String)=controller.verifiedSession()?.takeIf{it.userId==owner&&!it.isExpired()}
    private fun HttpRequestBuilder.auth(s:VerifiedStudentSession){
        check(!s.isExpired());header("apikey",config.publishableKey);bearerAuth(s.accessToken)
    }
    private suspend fun rows(s:VerifiedStudentSession,table:String,columns:String,filters:Map<String,String>,limit:Int,offset:Int=0):JsonArray? {
        val response=client.get(root+table){
            auth(s);parameter("select",columns);parameter("limit",limit);parameter("offset",offset)
            filters.forEach{(k,v)->parameter(k,v)}
        }
        if(!response.status.isSuccess())return null
        val bytes=response.bodyAsChannel().readRemaining(1500001L).readByteArray()
        if(bytes.size>1500000)return null
        return Json.parseToJsonElement(bytes.decodeToString()).jsonArray.takeIf{it.size<=limit}
    }
    private fun JsonObject.field(key:String,max:Int=200)=getValue(key).jsonPrimitive.content.also{check(it.isNotBlank()&&it.length<=max&&it.none(Char::isISOControl))}
    private fun deck(row:JsonObject):RevisionDeck {
        val id=row.field("id");check(TeacherAccessContract.uuid.matches(id)&&row["is_published"]==JsonPrimitive(true))
        val title=row.getValue("title").jsonObject;check(revisionText(title,"en")!=null)
        val level=row["class_level"]?.jsonPrimitive?.contentOrNull
        return RevisionDeck(id,title,row.field("subject"),level,row.field("updated_at",100))
    }
    private val deckFields="id,title,subject,class_level,updated_at,is_published"
    suspend fun catalogue(owner:String,offset:Int):List<RevisionDeck>? {
        if(offset !in 0..100000)return null
        return try{
            val s=session(owner)?:return null
            val list=rows(s,"flashcard_decks",deckFields,mapOf("is_published" to "eq.true","order" to "updated_at.desc,id.asc"),30,offset)
                ?.map{deck(it.jsonObject)}?:return null
            if(this.owner()==owner&&list.map{it.id}.distinct().size==list.size)list else null
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    private suspend fun fetchDeck(s:VerifiedStudentSession,id:String):Pair<RevisionDeck,List<RevisionCard>>? {
        if(!TeacherAccessContract.uuid.matches(id))return null
        val row=rows(s,"flashcard_decks",deckFields+",cards",mapOf("is_published" to "eq.true","id" to "eq."+id),2)
            ?.singleOrNull()?.jsonObject?:return null
        val info=deck(row);check(info.id==id)
        val array=row.getValue("cards").jsonArray;check(array.size in 1..500)
        val cards=array.map{
            val card=it.jsonObject
            val front=card.getValue("front").jsonObject;val back=card.getValue("back").jsonObject
            check(revisionText(front,"en")!=null&&revisionText(back,"en")!=null)
            RevisionCard(card.field("id"),front,back)
        }
        check(cards.map{it.id}.distinct().size==cards.size)
        return info to cards
    }
    private val progressFields="student_id,deck_id,card_id,review_state,review_count,updated_at"
    private fun progress(row:JsonObject,owner:String,deckId:String):Pair<String,RevisionProgress>{
        check(row["student_id"]==JsonPrimitive(owner)&&row["deck_id"]==JsonPrimitive(deckId))
        val card=row.field("card_id");val state=row.field("review_state")
        val count=row.getValue("review_count").jsonPrimitive.int
        check(state in setOf("learning","known")&&count in 0..Int.MAX_VALUE)
        return card to RevisionProgress(state,count,row.field("updated_at",100))
    }
    suspend fun load(owner:String,id:String):RevisionSet?=try{
        val s=session(owner)
        if(s==null)null else {
            val entry=fetchDeck(s,id)
            if(entry==null)null else {
                val (deck,cards)=entry
                val list=rows(s,"student_flashcard_progress",progressFields,
                    mapOf("student_id" to "eq."+owner,"deck_id" to "eq."+id,"order" to "card_id.asc"),1000)
                if(list==null||list.size==1000||this.owner()!=owner)null
                else {
                    val pairs=list.map{progress(it.jsonObject,owner,id)}
                    check(pairs.map{it.first}.distinct().size==pairs.size)
                    RevisionSet(deck,cards,pairs.toMap().filterKeys{key->cards.any{it.id==key}})
                }
            }
        }
    }catch(e:CancellationException){throw e}catch(_:Exception){null}
    @OptIn(ExperimentalTime::class)
    suspend fun review(owner:String,deck:RevisionDeck,cardId:String,state:String):RevisionProgress? {
        if(state !in setOf("known","learning")||cardId.isBlank()||cardId.length>200)return null
        return try{
            val s=session(owner)?:return null
            val current=fetchDeck(s,deck.id)?:return null
            if(current.first.version!=deck.version||current.second.none{it.id==cardId})return null
            val filters=mapOf("student_id" to "eq."+owner,"deck_id" to "eq."+deck.id,"card_id" to "eq."+cardId)
            val existing=rows(s,"student_flashcard_progress",progressFields,filters,2)?:return null
            if(existing.size>1||this.owner()!=owner)return null
            val previous=existing.singleOrNull()?.jsonObject?.let{progress(it,owner,deck.id)}
            if(previous!=null&&previous.first!=cardId)return null
            val count=previous?.second?.count?:0
            if(count==Int.MAX_VALUE)return null
            val now=Clock.System.now().toString()
            val payload=buildJsonObject{
                put("review_state",state);put("review_count",count+1);put("last_reviewed_at",now);put("updated_at",now)
                if(previous==null){put("student_id",owner);put("deck_id",deck.id);put("card_id",cardId)}
            }
            val response=if(previous==null)client.post(root+"student_flashcard_progress"){
                auth(s);parameter("on_conflict","student_id,deck_id,card_id");parameter("select",progressFields)
                header("Prefer","resolution=ignore-duplicates,return=representation")
                contentType(ContentType.Application.Json);setBody(payload.toString())
            }else client.patch(root+"student_flashcard_progress"){
                auth(s);filters.forEach{(k,v)->parameter(k,v)}
                parameter("updated_at","eq."+previous.second.version);parameter("review_count","eq."+count)
                parameter("select",progressFields);header("Prefer","return=representation")
                contentType(ContentType.Application.Json);setBody(payload.toString())
            }
            if(!response.status.isSuccess())return null
            val bytes=response.bodyAsChannel().readRemaining(16385L).readByteArray()
            if(bytes.size>16384)return null
            val row=Json.parseToJsonElement(bytes.decodeToString()).jsonArray.singleOrNull()?.jsonObject?:return null
            val saved=progress(row,owner,deck.id)
            saved.second.takeIf{saved.first==cardId&&it.state==state&&it.count==count+1&&this.owner()==owner}
        }catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    fun close()=client.close()
}
