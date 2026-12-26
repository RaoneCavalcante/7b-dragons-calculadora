// Pacote do supabase-js para o navegador (dist/assets/supabase.js). Só é carregado pelo adaptador (contrib/api.js)
// quando config.js tem URL + chave anon do Supabase — quem só usa a calculadora nunca baixa este arquivo.
import { createClient } from "@supabase/supabase-js";
globalThis.Calc9dSupabase = { createClient };
