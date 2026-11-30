# Free Credentials Setup Guide (\$0 Cost)

Paste your keys into `d:\Hackhathon\backend\.env` and `d:\Hackhathon\frontend\.env.local`.

---

## 1. Supabase (Free PostgreSQL + `pgvector`)
1. Go to [supabase.com](https://supabase.com) → Sign in → **New Project** (choose any region close to you and set a strong DB password).
2. Click **Connect** (top bar) → **ORMs / Connection String** → copy the **Session pooler** URI (IPv4-friendly on Windows!):
   - Format: `postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres`
   - Paste it into `DATABASE_URL` in `backend/.env` (replace `postgresql://` with `postgresql+psycopg://` or leave it—our code auto-normalizes it).
3. Go to **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL` (backend) & `NEXT_PUBLIC_SUPABASE_URL` (frontend)
   - **anon public key** → `SUPABASE_ANON_KEY` (backend) & `NEXT_PUBLIC_SUPABASE_ANON_KEY` (frontend)
   - **service_role key** → `SUPABASE_SERVICE_ROLE_KEY` (backend only, never expose in frontend)
4. Run the auto-initializer to enable `pgvector`, create all 6 tables + HNSW indexes, and seed your taxonomy & jobs:
   ```powershell
   cd d:\Hackhathon\backend
   ..\.tools\uv\uv.exe run python ..\ml\pipelines\sync_to_supabase.py
   ```

---

## 2. Groq Free API (Primary LLM)
1. Go to [console.groq.com/keys](https://console.groq.com/keys) → **Create API Key**.
2. Paste into `GROQ_API_KEY` in `backend/.env`.
3. Default model is `llama-3.3-70b-versatile` (free tier, fast tool-calling).

---

## 3. Optional Local Ollama Fallback (100% Offline, Kept on `D:`)
To avoid filling `C:`, store Ollama models on `D:\ollama_models`:
```powershell
[Environment]::SetEnvironmentVariable("OLLAMA_MODELS", "D:\ollama_models", "User")
# Restart terminal after installing Ollama from https://ollama.com/download
ollama pull qwen2.5:3b
```
Our backend automatically detects Ollama at `http://localhost:11434/v1` and falls back to it if Groq is unreachable or rate-limited.
