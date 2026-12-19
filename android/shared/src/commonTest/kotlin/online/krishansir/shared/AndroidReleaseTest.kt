package online.krishansir.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class AndroidReleaseTest {
    private fun row(code: Int, draft: Boolean = false, name: String = "KSOL.apk", state: String = "uploaded",
        link: String = "https://github.com/tcoe96096/krishansironline/releases/download/android-v$code/KSOL.apk",
        checksum: Boolean = true, duplicate: Boolean = false, prerelease: Boolean = false): String {
        val root = "https://github.com/tcoe96096/krishansironline/releases/download/android-v$code"
        val apk = """{"name":"$name","state":"$state","size":123,"browser_download_url":"$link"}"""
        val hash = """{"name":"KSOL.apk.sha256","state":"uploaded","size":75,"browser_download_url":"$root/KSOL.apk.sha256"}"""
        val assets = listOfNotNull(apk, hash.takeIf { checksum }, apk.takeIf { duplicate }).joinToString(",")
        return """{"draft":$draft,"prerelease":$prerelease,"tag_name":"android-v$code","assets":[$assets]}"""
    }

    @Test fun selectsLatestOfficialApk() {
        assertEquals(14, parseAndroidRelease("[${row(3)},${row(12)},${row(13,draft=true)},${row(14,prerelease=true)}]")?.code)
    }
    @Test fun rejectsWrongAssetsAndLinks() {
        assertNull(parseAndroidRelease("[${row(4,name="artifact.zip")},${row(5,state="new")},${row(6,link="https://example.com/KSOL.apk")}]"))
    }
    @Test fun rejectsIncompleteOrDuplicateAssetsAndOldVersions() {
        assertNull(parseAndroidRelease("[${row(2)},${row(4,checksum=false)},${row(5,duplicate=true)}]"))
    }
    @Test fun acceptsEmptyStore() {
        assertNull(parseAndroidRelease("[]"))
    }
}
