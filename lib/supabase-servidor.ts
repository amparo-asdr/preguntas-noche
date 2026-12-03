import "server-only";
import { createClient } from "@supabase/supabase-js";

// Llave SECRETA de Supabase: solo vive en el servidor (Vercel y .env.local).
// Nunca en el navegador ni en git. "server-only" hace fallar el build si alguien la importa en una página.
export function supabaseServidor() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
