/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_EXAM_SERVER_AUTOSAVE_ENABLED?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_RESULT_TEMPLATE_ENABLED?: 'true' | 'false';
  readonly VITE_RESULT_CARD_BACKEND_ENABLED?: 'true' | 'false';
  readonly VITE_RESULT_AUTOMATIC_GENERATION_ENABLED?: 'true' | 'false';
  readonly VITE_RESULT_MANUAL_UPLOAD_ENABLED?: 'true' | 'false';
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
