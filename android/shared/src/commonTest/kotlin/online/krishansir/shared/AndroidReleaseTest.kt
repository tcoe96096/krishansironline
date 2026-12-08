package online.krishansir.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class AndroidReleaseTest {
    private fun row(code: Int, draft: Boolean = false, name: String = "KSOL.apk", state: String = "uploaded", link: String = "https://github.com/tcoe96096/krishansironline/releases/download/android-v$code/KSOL.apk") =
        """{"draft":$draft,"tag_name":"android-v$code","assets":[{"name":"$name","state":"$state","size":123,"browser_download_url":"$link"}]}"""

    @Test fun selectsLatestOfficialApk() {
        assertEquals(12, parseAndroidRelease("[${row(3)},${row(12)},${row(13,draft=true)}]")?.code)
    }
    @Test fun rejectsWrongAssetsAndLinks() {
        assertNull(parseAndroidRelease("[${row(4,name="artifact.zip")},${row(5,state="new")},${row(6,link="https://example.com/KSOL.apk")}]"))
    }
    @Test fun acceptsEmptyStore() {
        assertNull(parseAndroidRelease("[]"))
    }
}
