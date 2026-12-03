import { createClient } from "@supabase/supabase-js";

// La dirección y la llave PÚBLICA de Supabase. Viajan en la página: cualquiera puede verlas.
// Lo que protege los datos son las reglas de la base (RLS), no esconder esta llave.
export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  { auth: { persistSession: false } },
);
