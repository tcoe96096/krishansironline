// REVIEW ONLY — not a deployed Edge Function. Requires paired database change and release verification.

import { createClient } from 'npm:@supabase/supabase-js@2'

// The HMAC secret must retain the exact old key bytes; it is NOT the new API key.
const url = Deno.env.get('SUPABASE_URL')
const apiKey = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default
const hmacKey = Deno.env.get('KSOL_OTP_HMAC_KEY')
if (!url || typeof apiKey !== 'string' || !apiKey.startsWith('sb_secret_') || !hmacKey) {
  throw new Error('Email service configuration incomplete')
}
const db = createClient(
  url,
  apiKey,
  {
    global: {fetch: (input, init) => {
      const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
      if (headers.get('Authorization') === 'Bearer ' + apiKey) headers.delete('Authorization')
      headers.set('apikey', apiKey)
      return fetch(input, {...init,headers})
    }},
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  }
)

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization,apikey,content-type,x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
}

const reply = (value: unknown) =>
  Response.json(value, { headers })

// Fail closed when the paired database release has not completed.
async function unifiedSignupReady() {
  if (Deno.env.get('KSOL_UNIFIED_EMAIL_SIGNUP') !== 'true') return false
  const {data,error} = await db.rpc('ksol_email_signup_v2_ready')
  return !error && data === true
}

const encode = (s: string) =>
  new TextEncoder().encode(s)

const mac = crypto.subtle.importKey(
  'raw',
  encode(hmacKey),
  {
    name: 'HMAC',
    hash: 'SHA-256'
  },
  false,
  ['sign']
)

async function readBoundedJson(req: Request) {
  const limit = 8192
  const length = req.headers.get('content-length')
  if (length !== null && (!/^\d+$/.test(length) || Number(length)>limit)) throw Error('Invalid request')
  const reader = req.body?.getReader()
  if (!reader) throw Error('Missing body')
  const bytes = new Uint8Array(limit)
  let total=0
  try {
    while (true) {
      const {done,value}=await reader.read()
      if(done)break
      if(total+value.byteLength>limit){await reader.cancel();throw Error('Invalid request')}
      bytes.set(value,total);total+=value.byteLength
    }
  } finally { reader.releaseLock() }
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,total)))
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid request')
  return value
}

function generate() {
  let n: number

  do {
    n = crypto.getRandomValues(
      new Uint32Array(1)
    )[0]
  } while (n >= 4294000000)

  return String(n % 1000000).padStart(6, '0')
}

Deno.serve(async req => {

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers })
  }

  const fail = () => reply({ ok: false })

  try {

    if (
      req.method !== 'POST' ||
      Number(req.headers.get('content-length')) > 8192
    ) {
      return fail()
    }

    const body = await readBoundedJson(req)

    const from = Deno.env.get('KSOL_OTP_FROM')
    const api = Deno.env.get('BREVO_API_KEY')

    const ready = Boolean(from && api)

    const addr = String(body.email || '')
      .trim()
      .toLowerCase()

    const kind = body.kind

    // OTP service status

    if (body.op === 'status') {

      const { data, error } = await db.rpc(
        'ksol_mail_gate',
        {
          op: 'status',
          addr: '',
          kind: '',
          digest_code: ''
        }
      )

      return reply({
        ...data,
        ready: ready && !error,
        unified_signup: ready && !error && data?.signup === true && await unifiedSignupReady()
      })
    }

    // Request validation

    if (
      !ready ||
      !['signup', 'recovery'].includes(kind) ||
      addr.length > 254 ||
      !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(addr) ||
      addr.endsWith('@login.krishansir.online')
    ) {
      return fail()
    }

    if (!['send', 'check'].includes(body.op)) {
      return fail()
    }

    const code = body.op === 'send'
      ? generate()
      : String(body.code)

    if (!/^\d{6}$/.test(code)) {
      return fail()
    }

    const digest_code = btoa(
      String.fromCharCode(
        ...new Uint8Array(
          await crypto.subtle.sign(
            'HMAC',
            await mac,
            encode(
              JSON.stringify([
                'ksol-email-v1',
                addr,
                kind,
                code
              ])
            )
          )
        )
      )
    )

    async function gate(
      op: string,
      ticket?: number
    ) {

      const { data, error } = await db.rpc(
        'ksol_mail_gate',
        {
          op,
          addr,
          kind,
          digest_code,
          ticket: ticket ?? null
        }
      )

      if (error) {
        throw Error('mail gate')
      }

      return data
    }

    // Send email OTP

    if (body.op === 'send') {

      const issue = await gate('send')

      if (issue.ticket) {

        const deliver = async () => {

          let accepted = false

          try {

            const res = await fetch(
              'https://api.brevo.com/v3/smtp/email',
              {
                method: 'POST',
                signal: AbortSignal.timeout(10000),

                headers: {
                  'api-key': api!,
                  'Content-Type': 'application/json'
                },

                body: JSON.stringify({

                  sender: {
                    name: 'Krishan Sir Online Learning',
                    email: from
                  },

                  to: [
                    { email: addr }
                  ],

                  subject: kind === 'signup'
                    ? 'KSOL • Verify your email'
                    : 'KSOL • Password reset',

                  textContent:
                    'KSOL verification code: ' +
                    code +
                    '\nValid for ' +
                    issue.minutes +
                    ' minutes. Never share this code.' +
                    '\nकोड किसी से साझा न करें।' +
                    ' आपने अनुरोध नहीं किया है तो इस ईमेल को अनदेखा करें।'
                })
              }
            )

            accepted = res.ok

            // Safe delivery error logging

            if (!res.ok) {
              console.error(
                'Brevo delivery failed:',
                res.status
              )
            }

            await res.body?.cancel()

          } finally {

            await gate(
              accepted ? 'accepted' : 'failed',
              issue.ticket
            )
          }
        }

        EdgeRuntime.waitUntil(
          deliver().catch(() =>
            console.error('Mail delivery unavailable')
          )
        )
      }

      return reply({ ok: true })
    }

    // Password validation

    const pw = body.password

    if (
      typeof pw !== 'string' ||
      pw.length < 8 ||
      encode(pw).length > 72 ||
      !/[a-z]/i.test(pw) ||
      !/[0-9]/.test(pw)
    ) {
      return fail()
    }

    const p = body.profile || {}

    // Unified signup is advertised only after coordinated database and server release.
    const unifiedEnabled = kind === 'signup' && await unifiedSignupReady()
    const unified = kind === 'signup' && p.schema_version === 2
    const short = (value: unknown, max: number, required = false) =>
      (value == null && !required) || (typeof value === 'string' &&
        (!required || !!value.trim()) && value.trim().length <= max)
    if (kind === 'signup') {
      if (!/^\+91[6-9]\d{9}$/.test(p.mobile_number) ||
          !['village','town','city'].includes(p.area_type) ||
          !short(p.locality_name,160,true) || /[@/\u0000-\u001f\u007f]/.test(p.locality_name)) return fail()
      if (unified) {
        if (!unifiedEnabled ||
            !['school','competitive','higher','general'].includes(p.learner_type) ||
            !short(p.full_name,120,true) || !short(p.state,80,true) ||
            !short(p.district,80,true) || /[@/\u0000-\u001f\u007f]/.test(p.district) ||
            !['guardian','adult_self'].includes(p.contact_kind) ||
            (p.contact_kind==='guardian' && p.guardian_authorized !== true) || p.terms_accepted !== true ||
            (p.whatsapp_consent!==undefined && typeof p.whatsapp_consent !== 'boolean') ||
            (p.learner_type === 'school' && (!['6','7','8','9','10','11','12'].includes(p.student_class) || p.contact_kind !== 'guardian')) ||
            (p.learner_type !== 'school' && p.student_class != null) ||
            !short(p.school_name,160) || !short(p.roll_no,40) ||
            !short(p.education_board,80) || !short(p.course,120,p.learner_type==='higher') ||
            !short(p.institution_name,160) || !short(p.learning_interest,160) ||
            !Array.isArray(p.target_exams) || p.target_exams.length > 11 ||
            (p.learner_type === 'competitive' && !p.target_exams.length) ||
            p.target_exams.some((x:unknown)=>!short(x,120,true)) ||
            new Set(p.target_exams.map((x:string)=>x.trim())).size !== p.target_exams.length) return fail()
      } else if (unifiedEnabled || !['6','7','8','9','10','11','12'].includes(p.student_class) ||
                 !short(p.full_name,200,true) || !short(p.school_name,200,true) ||
                 !short(p.roll_no,200,true)) return fail()
    }

    // Check category, state, exam targets and known conflicts before consuming OTP.
    if (unified) {
      const checkedProfile = {...p, target_exams:p.target_exams.map((x:string)=>x.trim()),
        guardian_authorized:p.contact_kind==='guardian' ? p.guardian_authorized : false,
        whatsapp_consent:p.whatsapp_consent===true}
      const {data,error}=await db.rpc('ksol_validate_email_signup_v2',{v_data:checkedProfile})
      if(error||data!==true)return fail()
    }

    // Verify OTP

    const check = await gate('check')

    if (!check.ok) {
      return fail()
    }

    // Forgot password

    if (kind === 'recovery') {

      if (!check.uid) {
        return fail()
      }

      const { data, error } =
        await db.auth.admin.getUserById(check.uid)

      if (
        error ||
        data.user.email?.toLowerCase() !== addr ||
        !data.user.email_confirmed_at
      ) {
        return fail()
      }

      const result =
        await db.auth.admin.updateUserById(
          check.uid,
          { password: pw }
        )

      return reply({
        ok: !result.error
      })
    }

    // Student registration
    // Unified account creation is reached only after the existing one-use OTP gate succeeds.
    if (unified) {
      const metadata: Record<string,unknown> = {
        account_type: 'student', login_method: 'email', country: 'India',
        learner_type: p.learner_type, student_class: p.student_class ?? null,
        class_level: p.learner_type==='school' ? p.student_class : null,
        audience_type: ['school','competitive'].includes(p.learner_type) ? p.learner_type : null,
        target_exams: p.target_exams.map((x:string)=>x.trim()),
        mobile_number: p.mobile_number, contact_kind: p.contact_kind,
        guardian_authorized: p.contact_kind==='guardian' && p.guardian_authorized===true, terms_accepted: true, whatsapp_consent: p.whatsapp_consent===true
      }
      for (const field of ['full_name','school_name','roll_no','education_board','course','institution_name','learning_interest','state','district','area_type','locality_name']) {
        metadata[field] = typeof p[field]==='string' ? p[field].trim() : null
      }
      const {data,error} = await db.auth.admin.createUser({
        email: addr, password: pw, email_confirm: true,
        app_metadata: {ksol_otp_signup_v2:true},
        user_metadata: metadata
      })
      if (error || !data.user?.id) return fail()
      // Account creation does not independently prove stored approval. The signed-in owner reads their actual profile under RLS.
      return reply({ok:true,unified_signup:true})
    }


    const metadata: Record<string, string> = {
      account_type: 'student',
      login_method: 'email'
    }

    for (const field of [

      'full_name',
      'school_name',
      'student_class',
      'roll_no',
      'mobile_number',
      'country',
      'state',
      'district',
      'area_type',
      'locality_name',
      'pin_code'

    ]) {

      metadata[field] = String(p[field] ?? '')
        .trim()
        .slice(0, 200)
    }

    const { error } =
      await db.auth.admin.createUser({

        email: addr,
        password: pw,
        email_confirm: true,
        user_metadata: metadata

      })

    return reply({
      ok: !error
    })

  } catch {

    return fail()

  }
})
