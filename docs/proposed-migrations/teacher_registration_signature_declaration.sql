-- Additive teacher registration evidence. No existing teacher or application is rewritten.
BEGIN;
CREATE TABLE private.teacher_registration_signatures(
 teacher_user_id uuid PRIMARY KEY REFERENCES public.teacher_profiles(user_id),
 image_bytes bytea NOT NULL CHECK(octet_length(image_bytes) BETWEEN 16 AND 262144),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE private.teacher_registration_declarations(
 teacher_user_id uuid NOT NULL REFERENCES public.teacher_profiles(user_id),
 profile_revision integer NOT NULL CHECK(profile_revision>0),
 declaration_version text NOT NULL CHECK(declaration_version='KSOL-TEACHER-2026-12-08-v1'),
 accepted_at timestamptz NOT NULL DEFAULT now(),
 signature_sha256 text CHECK(signature_sha256 IS NULL OR signature_sha256 ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY(teacher_user_id,profile_revision)
);
ALTER TABLE private.teacher_registration_signatures ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.teacher_registration_declarations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.teacher_registration_signatures,private.teacher_registration_declarations FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.teacher_v2_upload_signature(p_webp_base64 text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid(); v_bytes bytea;
BEGIN
 IF v_uid IS NULL OR NOT private.teacher_v2_feature_enabled('registration') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_webp_base64 IS NULL OR char_length(p_webp_base64)>349528 THEN RAISE EXCEPTION 'Invalid signature size' USING ERRCODE='22023'; END IF;
 v_bytes:=pg_catalog.decode(p_webp_base64,'base64');
 IF octet_length(v_bytes) NOT BETWEEN 16 AND 262144 OR substring(v_bytes from 1 for 4)<>pg_catalog.decode('52494646','hex') OR substring(v_bytes from 9 for 4)<>pg_catalog.decode('57454250','hex') THEN RAISE EXCEPTION 'Invalid signature image' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,0));
 IF NOT EXISTS(SELECT 1 FROM public.teacher_profiles p WHERE p.user_id=v_uid AND p.archived_at IS NULL AND p.status='pending' AND p.submitted_at IS NULL) THEN RAISE EXCEPTION 'Save an editable draft first' USING ERRCODE='42501'; END IF;
 INSERT INTO private.teacher_registration_signatures(teacher_user_id,image_bytes) VALUES(v_uid,v_bytes)
 ON CONFLICT(teacher_user_id) DO UPDATE SET image_bytes=excluded.image_bytes,updated_at=now();
 RETURN true;
END $$;

CREATE FUNCTION public.teacher_v2_registration_evidence(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE v jsonb;
BEGIN
 IF auth.uid() IS NULL OR p_user_id IS NULL OR (auth.uid()<>p_user_id AND NOT coalesce(public.is_super_admin(),false)) THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT jsonb_build_object('signature',CASE WHEN s.image_bytes IS NOT NULL THEN pg_catalog.encode(s.image_bytes,'base64') ELSE NULL END,
 'signature_updated_at',s.updated_at,'declaration_version',d.declaration_version,'accepted_at',d.accepted_at,'revision',p.revision,
 'signature_matches_declaration',CASE WHEN d.signature_sha256 IS NULL OR s.image_bytes IS NULL THEN false ELSE d.signature_sha256=pg_catalog.encode(pg_catalog.sha256(s.image_bytes),'hex') END)
 INTO v FROM public.teacher_profiles p LEFT JOIN private.teacher_registration_signatures s ON s.teacher_user_id=p.user_id
 LEFT JOIN private.teacher_registration_declarations d ON d.teacher_user_id=p.user_id AND d.profile_revision=p.revision WHERE p.user_id=p_user_id;
 RETURN v;
END $$;

CREATE FUNCTION public.teacher_v2_submit_with_declaration(p_profile jsonb,p_qualifications jsonb,p_scopes jsonb,p_reason text,p_expected_revision integer,p_declaration_version text,p_truthful boolean,p_privacy boolean,p_conduct boolean)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_uid uuid:=auth.uid();v_revision integer;v_hash text;
BEGIN
 IF v_uid IS NULL OR p_declaration_version IS DISTINCT FROM 'KSOL-TEACHER-2026-12-08-v1' OR p_truthful IS DISTINCT FROM true OR p_privacy IS DISTINCT FROM true OR p_conduct IS DISTINCT FROM true THEN RAISE EXCEPTION 'Declaration and consent required' USING ERRCODE='22023'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text,0));
 SELECT pg_catalog.encode(pg_catalog.sha256(image_bytes),'hex') INTO v_hash FROM private.teacher_registration_signatures WHERE teacher_user_id=v_uid;
 v_revision:=public.teacher_v2_save_application(p_profile,p_qualifications,p_scopes,p_reason,true,p_expected_revision);
 INSERT INTO private.teacher_registration_declarations(teacher_user_id,profile_revision,declaration_version,signature_sha256) VALUES(v_uid,v_revision,p_declaration_version,v_hash);
 RETURN v_revision;
END $$;

REVOKE ALL ON FUNCTION public.teacher_v2_upload_signature(text),public.teacher_v2_registration_evidence(uuid),public.teacher_v2_submit_with_declaration(jsonb,jsonb,jsonb,text,integer,text,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.teacher_v2_upload_signature(text),public.teacher_v2_registration_evidence(uuid),public.teacher_v2_submit_with_declaration(jsonb,jsonb,jsonb,text,integer,text,boolean,boolean,boolean) TO authenticated;
COMMIT;
-- Rollout note: legacy submit RPC stays compatible until the new UI is confirmed live.
-- Do not mark earlier submissions as consented or treat an uploaded image as a certified digital signature.
