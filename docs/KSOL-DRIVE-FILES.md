# KSOL working files in Google Drive

## Windows पर पहली बार नया Gmail जोड़ें

1. अपने भरोसेमंद Windows कंप्यूटर पर नए Gmail की अलग ब्राउज़र प्रोफ़ाइल खोलें। [Google Drive API चालू करें](https://console.cloud.google.com/flows/enableapi?apiid=drive.googleapis.com) और इसके लिए अलग प्रोजेक्ट चुनें या बनाएँ। [Standard Tier](https://developers.google.com/workspace/drive/api/guides/quotas) पर रहें। बिलिंग या Scaled Tier चालू न करें।
2. Google Auth Platform में [Branding और Audience](https://developers.google.com/workspace/guides/configure-oauth-consent) सेट करें। व्यक्तिगत Gmail के लिए **External** चुनें। **Test users** में केवल नया Gmail जोड़ें। Data Access में इस काम के लिए सिर्फ़ `https://www.googleapis.com/auth/drive.file` चुनें। **Clients → Create Client → Desktop app** से [OAuth JSON डाउनलोड करें](https://developers.google.com/workspace/drive/api/quickstart/nodejs#authorize_credentials_for_a_desktop_application)। इसे प्रोजेक्ट, साझा फ़ोल्डर और क्लाउड सिंक से बाहर निजी जगह रखें।
3. पुराने बैकअप खाते की पहले से सत्यापित 64 अक्षरों की पहचान (SHA-256) तैयार रखें। अगर वह उपलब्ध नहीं है, तो नीचे उसके लिए अलग प्रक्रिया है। यहाँ बैकअप खाते का पासवर्ड, टोकन या उसकी OAuth फ़ाइल कभी इस्तेमाल न करें।
4. [Node.js 24 LTS](https://nodejs.org/) का इस्तेमाल करें। प्रोजेक्ट का ZIP पूरा निकालें। `scripts\drive\KSOL-Drive-Setup.cmd` पर डबल-क्लिक करें। अलग से npm पैकेज इंस्टॉल करने की ज़रूरत नहीं है।
5. पहले नई OAuth JSON फ़ाइल का पूरा पथ दें, फिर नया Gmail और फिर पुरानी सत्यापित पहचान या `backup-about.json` का पूरा पथ दें। पहली बार निजी फ़ोल्डर बनाने के लिए जानकारी जाँचकर `CREATE` लिखें। दिखाई गई लिंक इसी कंप्यूटर पर खोलें। केवल नया Gmail चुनें। खाते और अनुमतियों की जाँच के बाद ही सहमति दें।
6. सफल होने पर ड्राइव पर निजी **KSOL Working Files** फ़ोल्डर और कंप्यूटर पर `%LOCALAPPDATA%\.ksol-working-files\connection.env` बनेंगे। इस फ़ाइल में एन्क्रिप्शन कुंजी और लॉगिन की गोपनीय जानकारी है। इसे सुरक्षित रखें और इसकी एक सुरक्षित रिकवरी कॉपी बनाएं। इसे चैट, GitHub या स्क्रीनशॉट में न भेजें।
7. वही CMD दोबारा चलाने पर पुरानी सेटिंग की जाँच होगी। **Verified** मिलने पर रुकें। इससे वेबसाइट पर Drive से फ़ाइलें पढ़ना या Supabase से उन्हें कॉपी करना चालू नहीं होता। अगर फ़ोल्डर पहले से है और सेटिंग नहीं मिलती, तो पहले सुरक्षित कॉपी ढूँढें। पुराना फ़ोल्डर या कुंजी न हटाएँ।

### पुरानी बैकअप पहचान कैसे प्राप्त करें

बैकअप वाले खाते की अलग, विश्वसनीय प्रोफ़ाइल में ही [Google Drive About → Try it](https://developers.google.com/workspace/drive/api/reference/rest/v3/about/get) खोलें। `fields` में `user(me,permissionId)` भरें। खाता जाँचें और केवल `drive.file` की अनुमति से अनुरोध करें। अगर अधिक अनुमति ज़रूरी लगे या खाते पर संदेह हो तो रुकें। केवल उत्तर का JSON भाग `backup-about.json` में निजी रूप से सहेजें। उसमें सिर्फ़ `user` और उसके अंदर `me` (true) और `permissionId` होने चाहिए। अनुरोध, हेडर या लॉगिन की जानकारी कॉपी न करें। सेटअप इसी पहचान से दोनों खाते अलग होने की जाँच करता है।

Google के **External / Testing** मोड में इस अनुमति का [refresh token सात दिनों में समाप्त होता है](https://developers.google.com/identity/protocols/oauth2#expiration)। नियमित इस्तेमाल से पहले दीर्घकालीन अनुमति और कुंजी की रिकवरी जाँचें। मौजूदा कनेक्शन को बदलने के लिए नया फ़ोल्डर या नई कुंजी न बनाएँ।

The files login and encrypted backup login are separate. Keep the existing backup credentials isolated. The service stores encrypted, opaque parts in a private folder in the files account. OAuth credentials and encryption keys belong only in protected server settings. The public app receives neither Drive identifiers nor Drive tokens.

## Current rollout

- The ledger covers presentation originals, rendered slides and covers, result cards, teacher resumes and photos, studio media and support screenshots. Existing uploads, conversion, scoring, the resume scanner and backup jobs keep their current source.
- Super Admin can use Website Health → Resource & Usage → Google Drive. Check status, verify the account and choose one part or a batch of up to eight 4 MiB parts. Each copy button transfers real source data. The source inventory includes new files on each batch. There is no deletion or automated background transfer.
- The worker binds each receipt to one object version, the dedicated account, folder, encryption key and part ID. A changed source cannot be served from that receipt. Incomplete or uncertain writes are held for review. The opaque name is the part UUID followed by -1.bin. Reconcile held objects against the private ledger before retrying. Never clear a held record blindly.
- Authorized website reads can use verified copies for signed-in study materials, teacher photos, clean resumes and support attachments. The server checks the original Storage policies before and after each part. Guest delivery, studio editing, native clients and the special result release workflow retain their existing access paths. Keep original bytes available. Backup recovery still uses the original source.
- The migration leaves prior R2 schema and controls locked. Never enable another login as a fallback.

## Controls

The Edge Function ksol-drive-files requires JWT verification. Only the existing Super Admin can inspect progress or request transfers. The source database and Storage client use server-side credentials. No browser can submit a source path for a copy job.

Configure KSOL_FILES_DRIVE_JSON only in Edge Function secrets. Required fields are clientId, clientSecret, refreshToken, filesPin, backupPin, folderId, key and standardTierConfirmed. Use a dedicated Drive OAuth client with drive.file scope, a private app-created My Drive folder, and a separate random 32-byte base64 key. Confirm free API configuration independently. Preserve the key in secure recovery custody. Each pin is the accountPin result for a verified Google Drive user permission ID. Obtain the backup identifier in the existing isolated backup environment. Do not transfer its OAuth credentials. Never put the connection JSON in source, chat, web build settings or logs.

Leave KSOL_FILES_TRANSFER and KSOL_FILES_READ unset during setup. Check the folder ownership, actual separate login and space with preflight. The private preflight reports free space after a 1 GiB reserve. The panel allows up to eight full parts, each including 28 bytes of encryption overhead. An older worker only confirms a single part, so only the single-part button can be used. The server checks space again before every write. The server budget indicator reports a configured cap. In Resource & Usage, save the current cycle dates and both egress readings from the official Supabase Usage page. An expired, missing or over-target reading pauses the copy controls. The panel checks this before each part and allows account verification while copying is paused. The reading stays in this browser. The server enforces its own budget independently.

Set KSOL_FILES_BUDGET only after reviewing current official usage. Its window is the actual billing-cycle start date YYYY-MM-DD, ends is its exclusive ending timestamp, checkedAt is an ISO UTC observation under 24 hours old and limitBytes is the cumulative permitted source payload in that window. Allow for retries and other traffic. Preserve the same window start for the cycle. This is a conservative operator budget for the copy job, independent of provider billing. Do not proceed with zero remaining allowance.

Set KSOL_FILES_TRANSFER to enabled only to allow owner-initiated batches. Set KSOL_FILES_READ to enabled only after testing an authorized read, revoked access, key recovery and transfer costs. Unset each switch to pause. No automatic switch occurs. If credentials change, verify all bindings before continuing. Never delete the original data as part of this process.

## Verification

Use Node 22.18+ or 24 and run `node --test tests/drive*.mjs`. Tests use synthetic fixtures. Live setup requires a new files login. No source file transfer or restored-backup claim is implied by deployment.

## Owner setup on a trusted desktop

Use a dedicated [Google OAuth desktop client](https://developers.google.com/identity/protocols/oauth2/native-app) with Drive API enabled. Keep the downloaded installed-client JSON and the output file in a private folder outside the repository. The helper starts a temporary loopback callback, requests only [drive.file](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), compares the separate login before creating a private folder, verifies refreshed access and saves the settings without printing tokens. The helper never signs into the backup account. Do not run it to replace an already active key.

1. Supply the previously verified backup identity hash as KSOL_BACKUP_ACCOUNT_PIN in the local environment. Use the SHA-256 hex digest of the UTF-8 prefix `ksol-drive-v1/` followed by the backup Drive user's permissionId, calculated in its isolated context. Never use a made-up identifier or the new account's ID.
2. Confirm the free Standard tier and set KSOL_FILES_STANDARD_TIER to `confirmed`. From this checkout run `node scripts/drive/connect-files.mjs <absolute-desktop-client-json> <absolute-private-output-env> --create-private-files-folder`. Follow the local URL using only the new files account.
3. Keep the resulting parameters in secure recovery custody. Set the single secret KSOL_FILES_DRIVE_JSON using [Supabase Edge Function secrets](https://supabase.com/docs/guides/functions/secrets). If using the dashboard, paste only the JSON value after the first equals sign. Never put this file in chat, a website or GitHub. Leave both switches off for the initial account check.
4. A transfer budget has this shape, with real values supplied privately. `{"window":"YYYY-MM-DD","ends":"ISO-UTC-TIMESTAMP","checkedAt":"ISO-UTC-TIMESTAMP","limitBytes":0}` blocks all transfers until a valid, measured positive budget is configured. Use an initial small allowance for a pilot. Reconcile the actual bytes and permissions before any wider rollout.


## Check an existing connection before the website release

On the trusted desktop, use the private settings file created above. Keep it outside the repository. Avoid repeating setup if an account and key are already bound. With Node 22.18+ or 24, run the following from the Drive integration checkout, substituting the absolute path on your computer.

```sh
node scripts/drive/verify-files.mjs "<absolute-private-output-env>"
```

This read-only check refreshes the dedicated files login, verifies the account and private folder, and reports usable bytes after the reserve. It reads no Supabase objects and makes no Drive file changes. It requires neither a live website update nor a Supabase transfer budget. An absent or incorrect account, a shared folder or an unknown quota blocks the check.

After confirming the free API tier and the account, the following optional command writes one private sample. It generates 1,024 random bytes, encrypts them, checks the uploaded bytes, reloads the saved settings and decrypts the sample for a byte comparison.

```sh
node scripts/drive/verify-files.mjs "<absolute-private-output-env>" --write-one-private-sample
```

The 1,052-byte encrypted sample remains in the private folder. It is separate from the migration ledger. Each explicit invocation creates a fresh sample. If the result is uncertain, inspect the folder before trying again. Keep the settings file private. Never paste its content into a support request.

A successful sample confirms the files account and key work together. Before enabling real transfers, also verify the current egress budget, the website's access controls and recovery from the independently held backup. Continue to keep both server switches off during these checks.
