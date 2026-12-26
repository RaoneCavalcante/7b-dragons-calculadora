// Configuração pública do site (sem segredos — tudo aqui é visível para qualquer visitante).
// O build sobrescreve com variáveis de ambiente: CALC9D_SUPABASE_URL, CALC9D_SUPABASE_ANON_KEY.
window.CALC9D_CONFIG = {
  dados: "data/",          // raiz dos dados (relativa ao index.html): manifest.json, packs/, thumbs/, snapshot.js
  build: "__BUILD__",      // hash do build (cache-busting), preenchido pelo build
  pwa: true,               // service worker só em https
  contrib: { supabaseUrl: "__SUPABASE_URL__", supabaseAnonKey: "__SUPABASE_ANON_KEY__", provedores: ["discord"] }, // login liberado: acrescente "google" quando o provedor estiver ligado no Supabase
};
