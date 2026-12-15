# MediAssist AI: login + Supabase setup

## 1. Supabase (about 5 minutes)
1. supabase.com > New project (any name, choose a region near Pakistan, save the database password).
2. SQL Editor > New query > paste everything from `supabase/schema.sql` > Run.
3. Project Settings > API: copy the **Project URL** and the **anon public** key.
4. Open `supabase-config.js` and paste both values.
5. Authentication > URL Configuration: set **Site URL** to your Netlify address (e.g. https://yoursite.netlify.app) and add the same address under **Redirect URLs**. This makes confirmation and password-reset emails come back to your site.
6. (Optional) Authentication > Providers > Email: turn "Confirm email" off if you want doctors to log in immediately after signing up.

## 2. Hosting & Secrets (Netlify / Cloudflare Pages)
1. In your hosting dashboard (**Netlify → Site configuration → Environment variables** or **Cloudflare Pages → Settings → Environment variables**), add:
   - `GEMINI_API_KEY` = your Google Gemini API key (server-side secret only)
   - `SUPABASE_URL` = your Project URL
   - `SUPABASE_ANON_KEY` = your anon public key
   (The AI functions verify signed-in users via Supabase and call Gemini server-side.)
2. See `GEMINI-DEPLOYMENT.md` for detailed Cloudflare Pages and Netlify deployment steps.

## 3. Test
Open the site > Create account > confirm email (if enabled) > sign in. Save a doctor profile, open the site on another device, sign in: it should appear.


## 4. Administrator dashboard (new)
1. Deploy the updated website files and run the updated `supabase/schema.sql` in Supabase SQL Editor. It preserves the existing `user_data` table and adds a separate, protected administrator-role table and functions.
2. Create your own doctor account on the website and complete email confirmation if enabled.
3. In Supabase, open **SQL Editor** and run the bootstrap statement at the bottom of `supabase/schema.sql`. Replace `YOUR_ADMIN_EMAIL` with the exact email address you used to create your website account. This assigns administrator access to your account.
4. Sign out and sign back in. You will see **Admin Dashboard** in the top bar.
5. The dashboard shows registered account emails, join dates and roles. You can grant or remove administrator access for other accounts. Patient records and clinical data are not exposed in the admin dashboard.

Security notes:
- Never paste a Supabase service-role key into website JavaScript or share it publicly.
- Admin permissions are checked by Supabase on every privileged database request; hiding the dashboard button is not the security boundary.
- Keep the bootstrap SQL private and run it only for the account you control.


## 4. Admin approval of doctor registrations
See `ADMIN-SETUP.md`. New doctor accounts are pending until an administrator approves them from the Admin Dashboard. Existing accounts are preserved as approved when the new schema is first run.
