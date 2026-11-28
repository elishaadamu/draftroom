// Creates the three demo accounts. Run: npm run seed
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false } });
const PASSWORD = "draftroom-demo";
const users = [
  { email: "alice@draftroom.test", display_name: "Alice Mensah" },
  { email: "bob@draftroom.test", display_name: "Bob Okafor" },
  { email: "chen@draftroom.test", display_name: "Chen Liu" },
];

for (const u of users) {
  const { error } = await admin.auth.admin.createUser({
    email: u.email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { display_name: u.display_name },
  });
  if (error && !/already/i.test(error.message)) {
    console.error(`${u.email}: ${error.message}`);
    process.exitCode = 1;
  } else {
    console.log(`${u.email}: ${error ? "already exists" : "created"}`);
  }
}
console.log(`Password for all demo accounts: ${PASSWORD}`);
