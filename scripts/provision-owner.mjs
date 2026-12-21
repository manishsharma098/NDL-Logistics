import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";

function loadEnv(file) {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv(".env.local");
loadEnv(".env");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.OWNER_EMAIL?.trim();
const password = process.env.OWNER_PASSWORD ?? "";
const name = process.env.OWNER_NAME?.trim();
const companyName = process.env.COMPANY_NAME?.trim() || "NDL Logistics";

if (!url || !serviceKey || !email || !name || password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OWNER_EMAIL, OWNER_PASSWORD, and OWNER_NAME.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data: existingOwners, error: existingError } = await admin
  .from("profiles")
  .select("id")
  .eq("role", "owner")
  .limit(1);
if (existingError) {
  console.error(existingError.message);
  process.exit(1);
}
if (existingOwners?.length) {
  console.error("An owner already exists. This script does not create another one.");
  process.exit(1);
}

const { data: created, error: createError } = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
});
if (createError || !created.user) {
  console.error(createError?.message ?? "Could not create the auth user.");
  process.exit(1);
}

const { data: company, error: companyError } = await admin
  .from("companies")
  .insert({ name: companyName })
  .select("id")
  .single();
if (companyError || !company) {
  await admin.auth.admin.deleteUser(created.user.id);
  console.error(companyError?.message ?? "Could not create the company.");
  process.exit(1);
}

const { error: profileError } = await admin.from("profiles").insert({
  id: created.user.id,
  company_id: company.id,
  role: "owner",
  full_name: name,
  email,
  status: "active",
});
if (profileError) {
  await admin.from("companies").delete().eq("id", company.id);
  await admin.auth.admin.deleteUser(created.user.id);
  console.error(profileError.message);
  process.exit(1);
}

console.log(`Owner ready for ${email}. Sign in at /login. Public registration stays closed.`);
