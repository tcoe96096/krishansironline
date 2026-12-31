
import { createClient } from 'npm:@supabase/supabase-js@2'

const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const db = createClient(
  Deno.env.get('SUPABASE_URL')!,
  key,
  {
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

const encode = (s: string) =>
  new TextEncoder().encode(s)

const mac = crypto.subtle.importKey(
  'raw',
  encode(key),
  {
    name: 'HMAC',
    hash: 'SHA-256'
  },
  false,
  ['sign']
)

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

    const body = await req.json()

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
        ready: ready && !error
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

      if (kind === 'recovery' && issue.site_limit_reached === true) {
        return reply({ ok: false, reason: 'site_limit_reached' })
      }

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

    // Mandatory mobile and student details

    if (
      kind === 'signup' &&
      (
        !/^\+91[6-9]\d{9}$/.test(p.mobile_number) ||
        p.guardian_authorized !== true ||
        !['village','town','city'].includes(p.area_type) ||
        typeof p.locality_name !== 'string' || !p.locality_name.trim() ||
        p.locality_name.trim().length > 160 || /[@/\u0000-\u001f\u007f]/.test(p.locality_name) ||
        typeof p.state !== 'string' || !p.state.trim() ||
        p.state.trim().length > 80 || /[@/\\\u0000-\u001f\u007f]/.test(p.state) ||
        typeof p.district !== 'string' || !p.district.trim() ||
        p.district.trim().length > 80 || /[@/\\\u0000-\u001f\u007f]/.test(p.district) ||

        !['6', '7', '8', '9', '10', '11', '12']
          .includes(p.student_class) ||

        [
          p.full_name,
          p.school_name,
          p.roll_no
        ].some(
          v =>
            typeof v !== 'string' ||
            !v.trim() ||
            v.length > 200
        )
      )
    ) {
      return fail()
    }

    // Preflight learner category open check before consuming OTP or creating an Auth user.
    // The database finalizer also re-verifies category status atomically.
    if (kind === 'signup') {
      const cat = await db.rpc('ksol_registration_categories')
      if (!cat.error && Array.isArray(cat.data)) {
        const schoolRow = cat.data.find(
          (row: { category?: string; enabled?: boolean }) => row?.category === 'school'
        )
        if (!schoolRow || schoolRow.enabled !== true) {
          return reply({ ok: false, reason: 'category_closed' })
        }
      }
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

    // Student registration (never trust client-supplied approval/role/app_metadata fields)

    const metadata: Record<string, string> = {
      account_type: 'student',
      login_method: 'email',
      guardian_authorized: 'true'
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

    const { data: created, error } =
      await db.auth.admin.createUser({

        email: addr,
        password: pw,
        email_confirm: true,
        app_metadata: {
          ksol_signup_source: 'email_otp_v1'
        },
        user_metadata: metadata

      })

    if (error || !created.user?.id) {
      return reply({ ok: false })
    }

    const finalized = await db.rpc(
      'ksol_finalize_verified_email_student_v2',
      {
        p_student_id: created.user.id,
        p_email: addr,
        p_mobile: p.mobile_number,
        p_guardian_authorized: true,
        p_mail_event_seq: typeof check.event_seq === 'number' ? check.event_seq : null
      }
    )

    if (finalized.error || finalized.data?.ok !== true) {
      try {
        await db.rpc('ksol_cleanup_failed_email_signup', { p_student_id: created.user.id })
      } catch {
        // Best-effort cleanup of unapproved orphan profile.
      }
      try {
        await db.auth.admin.deleteUser(created.user.id)
      } catch {
        // Best-effort cleanup of unfinalized Auth user.
      }
      return reply({ ok: false })
    }

    const isApproved = finalized.data.approved === true

    return reply({
      ok: true,
      approved: isApproved,
      approval_status: isApproved ? 'approved' : 'pending'
    })

  } catch {

    return fail()

  }
})
