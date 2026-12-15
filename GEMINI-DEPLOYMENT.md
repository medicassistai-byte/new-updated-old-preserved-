# MediAssist AI — Google Gemini Deployment & Configuration Guide

## 1. Environment Variables (Server-Side Secrets Only)

Configure the following secrets in your hosting provider's dashboard (**never** put `GEMINI_API_KEY` in `index.html`, `ai-support.js`, `supabase-config.js`, or any client file):

- `GEMINI_API_KEY` — Your Google AI Studio / Gemini API key.
- `SUPABASE_URL` — `https://ufsdingwwbpqtcpstpvr.supabase.co` (matching `supabase-config.js`).
- `SUPABASE_ANON_KEY` — Your Supabase project's `anon` public key (matching `supabase-config.js`).
- `GEMINI_MODEL` *(optional)* — Defaults to `gemini-2.5-flash`. Set e.g. `gemini-2.5-pro` if desired.

---

## 2. Deploy to Cloudflare Pages

This project includes native Cloudflare Pages Functions at:
- `functions/api/clinical-support.js` → `POST /api/clinical-support`
- `functions/api/drug-safety-check.js` → `POST /api/drug-safety-check`
- `wrangler.toml` (with `pages_build_output_dir = "."` and `nodejs_compat`)

### Option A: Git-connected Cloudflare Pages (Recommended)
1. Push the contents of `mediassist-deploy/` to a GitHub/GitLab repository.
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**:
   - **Framework preset**: `None`
   - **Build command**: *(leave blank — Cloudflare installs `package.json` dependencies automatically for Functions, or use `npm install` if needed)*
   - **Build output directory**: `.`
3. Under **Settings → Environment variables** (Production & Preview), add:
   - `GEMINI_API_KEY` (Encrypt / Secret)
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
4. Deploy. Cloudflare gives you a public HTTPS URL (`https://<project>.pages.dev`).

### Option B: Direct CLI Deploy (`wrangler`)
```bash
npm install
npx wrangler pages deploy . --project-name=mediassist-ai
```
Then set secrets in Cloudflare Dashboard or via CLI:
```bash
npx wrangler pages secret put GEMINI_API_KEY --project-name=mediassist-ai
npx wrangler pages secret put SUPABASE_URL --project-name=mediassist-ai
npx wrangler pages secret put SUPABASE_ANON_KEY --project-name=mediassist-ai
```

---

## 3. Deploy to Netlify

This project preserves Netlify Functions v2 at:
- `netlify/functions/clinical-support.mjs`
- `netlify/functions/drug-safety-check.mjs`
- `netlify/lib/ai.mjs`
- `netlify.toml` (also maps `/api/*` → `/.netlify/functions/:splat`)

### Option A: Git-connected Netlify or CLI (`netlify-cli`)
*(Note: Netlify drag-and-drop does NOT run `npm install` for `@google/genai` unless bundled via Git or `netlify deploy --build` CLI.)*
1. Connect the repository in **Netlify → Add new site → Import an existing project** (or run `netlify deploy --prod --build` from `mediassist-deploy/`):
   - **Publish directory**: `.`
   - **Functions directory**: `netlify/functions`
2. In **Site configuration → Environment variables**, add:
   - `GEMINI_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
3. Trigger a deploy.

---

## 4. Supabase Configuration

No database schema migration is required if you have already run `supabase/schema.sql`.
If deploying a new/separate Supabase project, run `supabase/schema.sql` in **Supabase → SQL Editor**.

After deploying to your new public HTTPS URL (e.g. `https://your-new-site.pages.dev` or `https://your-new-site.netlify.app`):
1. Open **Supabase Dashboard → Authentication → URL Configuration**.
2. Add your new HTTPS URL to **Redirect URLs** (keep your existing site URL intact if running both side-by-side; update **Site URL** only if migrating primary domain).

---

## 5. Offline PWA & Verification Checklist

- **Offline features** (login session cache, `data/medications.json`, `data/medication-products.json`, Urdu directions, patient search, all 20 A4 prescription templates, printing) continue working offline via `sw.js` (`mediassist-v7`).
- **Gemini AI features** (`/api/clinical-support`, `/api/drug-safety-check`, `/.netlify/functions/*`) bypass the service worker cache and require internet + valid doctor login token.
