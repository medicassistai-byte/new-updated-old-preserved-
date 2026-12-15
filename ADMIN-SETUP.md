# MediAssist Admin and Doctor Approval Setup

## One-time database setup
1. Deploy this updated website.
2. In your Supabase project, open **SQL Editor**.
3. Open `supabase/schema.sql` from this ZIP, copy the full contents, paste them into SQL Editor, and click **Run**.
4. The schema automatically makes **chatai110022@gmail.com** an administrator if that account already exists in Supabase Auth. If it does not exist yet, create an account on the website using this exact email; the database trigger will automatically grant it administrator access.
5. Sign out and sign in again. Your **Admin Dashboard** should appear.

You do not need to run a separate manual `insert` statement for the designated email. The email must be the exact email used to register in this Supabase project.

## Approving new doctors
- A newly registered doctor receives a pending status.
- They cannot open the clinical workspace or sync patient data until approved.
- In Admin Dashboard, find their email and press **Approve**.
- They can then sign out and sign in again to access MediAssist.
- Use **Reject** to block an account. You can later approve it if appropriate.
- The dashboard also lets you grant/remove administrator roles.
- The dashboard displays account identity and approval status only; it does not expose patient records. Approval is enforced by Supabase Row Level Security for synced data, not only by hiding the interface.

Never place a Supabase service-role key in browser code.



## Doctor registration form and dashboard
New registrations collect the doctor's full name, PMDC registration number, CNIC, and phone number. These details appear on separate Pending, Approved, and Rejected tabs in the dark Admin Dashboard. Verify PMDC registration independently before approving an account.
