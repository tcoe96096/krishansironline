package online.krishansir.shared.study

import androidx.compose.runtime.compositionLocalOf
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

internal data class SavedLearningItem(val id: String,val type: String,val itemId: String,val title: String)
internal val LocalBookmarks = compositionLocalOf<BookmarkService?> { null }

internal class BookmarkService(private val config: MobileAuthConfig,private val controller: StudentSessionController) {
    private val client=HttpClient {
        expectSuccess=false; followRedirects=false
        install(HttpTimeout) { requestTimeoutMillis=12000; connectTimeoutMillis=8000 }
    }
    private val endpoint=config.projectUrl+"/rest/v1/student_bookmarks"
    private val fields="id,student_id,item_type,item_id,title"
    suspend fun owner()=controller.verifiedSession()?.takeUnless { it.isExpired() }?.userId
    private suspend fun session(owner: String)=controller.verifiedSession()?.takeIf { it.userId==owner && !it.isExpired() }
    private fun HttpRequestBuilder.auth(session: VerifiedStudentSession) {
        check(!session.isExpired());header("apikey",config.publishableKey);bearerAuth(session.accessToken)
    }
    private fun validId(id: String)=id.isNotBlank()&&id.length<=200&&id.none(Char::isISOControl)
    private fun parse(raw: ByteArray,owner: String): List<SavedLearningItem> {
        check(raw.size<=256000)
        val rows=Json.parseToJsonElement(raw.decodeToString()).jsonArray
        check(rows.size<=50)
        return rows.map {
            val row=it.jsonObject
            fun field(key:String)=row.getValue(key).jsonPrimitive.content
            check(field("student_id")==owner)
            val id=field("id");val type=field("item_type");val target=field("item_id");val title=field("title")
            check(TeacherAccessContract.uuid.matches(id)&&type in setOf("test","material")&&validId(target)&&title.length in 1..1000)
            SavedLearningItem(id,type,target,title)
        }.also { check(it.map { row->row.id }.distinct().size==it.size) }
    }
    suspend fun list(owner: String,offset: Int=0): List<SavedLearningItem>? {
        if(offset !in 0..100000)return null
        return try {
            val verified=session(owner)?:return null
            val response=client.get(endpoint) {
                auth(verified);parameter("select",fields);parameter("student_id","eq."+owner)
                parameter("item_type","in.(test,material)");parameter("order","created_at.desc,id.asc")
                parameter("limit",50);parameter("offset",offset)
            }
            if(!response.status.isSuccess())return null
            val rows=parse(response.bodyAsChannel().readRemaining(256001L).readByteArray(),owner)
            if(this.owner()==owner)rows else null
        } catch(e:CancellationException){throw e}catch(_:Exception){null}
    }
    /** Ignore duplicates to preserve snapshots already stored by the website. */
    suspend fun save(owner:String,type:String,target:String,title:String):Boolean {
        if(type !in setOf("test","material")||!validId(target)||title.length !in 1..1000)return false
        return try {
            val verified=session(owner)?:return false
            val response=client.post(endpoint) {
                auth(verified);parameter("on_conflict","student_id,item_type,item_id")
                header("Prefer","resolution=ignore-duplicates,return=minimal")
                contentType(ContentType.Application.Json)
                setBody(buildJsonObject {
                    put("student_id",owner);put("item_type",type);put("item_id",target);put("title",title);put("snapshot",buildJsonObject {})
                }.toString())
            }
            if(!response.status.isSuccess())return false
            val confirmation=client.get(endpoint) {
                auth(verified);parameter("select",fields);parameter("student_id","eq."+owner)
                parameter("item_type","eq."+type);parameter("item_id","eq."+target);parameter("limit",2)
            }
            confirmation.status.isSuccess() && parse(confirmation.bodyAsChannel().readRemaining(256001L).readByteArray(),owner)
                .singleOrNull()?.let { it.type==type && it.itemId==target }==true && this.owner()==owner
        }catch(e:CancellationException){throw e}catch(_:Exception){false}
    }
    suspend fun remove(owner:String,id:String):Boolean {
        if(!TeacherAccessContract.uuid.matches(id))return false
        return try {
            val verified=session(owner)?:return false
            val response=client.delete(endpoint) {
                auth(verified);parameter("student_id","eq."+owner);parameter("id","eq."+id)
                parameter("select",fields);header("Prefer","return=representation")
            }
            response.status.isSuccess() && parse(response.bodyAsChannel().readRemaining(256001L).readByteArray(),owner)
                .singleOrNull()?.id==id && this.owner()==owner
        }catch(e:CancellationException){throw e}catch(_:Exception){false}
    }
    fun close()=client.close()
}
