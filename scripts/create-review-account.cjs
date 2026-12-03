// Creates the account Apple's App Review signs in with (lib/review-account.ts).
//   node scripts/create-review-account.cjs                    create it, or check it
//   node scripts/create-review-account.cjs --reset-password   give it a new password
//
// Uses NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local, so it
// acts on the live database. Running it again is safe: an existing account keeps its
// password unless --reset-password is given. After a reset, update the password under
// App Review Information in App Store Connect.
//
// The account:
// - can sign in with a password at once (email_confirm), because its inbox does not exist
// - is a normal free account, so the reviewer can buy Premium with a sandbox Apple ID
// - has its premium row with marketing_opt_out, so the reminder and job-alert emails skip it
//
// The password is written to a file in your home folder, outside the repository, and is
// never printed. Give it to App Store Connect from there.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { loadEnvConfig } = require('@next/env');
const { createClient } = require('@supabase/supabase-js');

const root = path.resolve(__dirname, '..');
loadEnvConfig(root);

const EMAIL = fs.readFileSync(path.join(root, 'lib/review-account.ts'), 'utf8')
  .match(/REVIEW_ACCOUNT_EMAIL = "([^"]+)"/)[1];
const PASSWORD_FILE = path.join(os.homedir(), 'cvfixaren-app-review-account.txt');
const RESET = process.argv.includes('--reset-password');

/** Easy to type on a phone: no 0/O, 1/l/I. About 80 bits. */
function newPassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const group = () => Array.from({ length: 4 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
  return `Granska-${group()}-${group()}-${group()}-${group()}`;
}

async function findUser(admin, email) {
  for (let page = 1; page < 100; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    const user = data.users.find((u) => (u.email || '').toLowerCase() === email);
    if (user) return user;
    if (data.users.length < 1000) return null;
  }
  return null;
}

function savePassword(password) {
  fs.writeFileSync(
    PASSWORD_FILE,
    [
      'CVfixaren: the App Review account (App Store Connect > the app > App Review Information).',
      `Written ${new Date().toISOString()} by scripts/create-review-account.cjs.`,
      '',
      `User name: ${EMAIL}`,
      `Password:  ${password}`,
      '',
      'In the app: Mina CV > Logga in, type the address and tap Fortsätt. The password field opens.',
      '',
    ].join('\n'),
    { mode: 0o600 },
  );
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (.env.local)');
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  let user = await findUser(admin, EMAIL);
  if (!user) {
    const password = newPassword();
    const { data, error } = await admin.auth.admin.createUser({
      email: EMAIL,
      password,
      email_confirm: true,
      user_metadata: { email: EMAIL, app_review: true },
    });
    if (error) throw error;
    user = data.user;
    savePassword(password);
    console.log(`Created ${EMAIL}. Password written to ${PASSWORD_FILE}`);
  } else if (RESET) {
    const password = newPassword();
    const { error } = await admin.auth.admin.updateUserById(user.id, { password, email_confirm: true });
    if (error) throw error;
    savePassword(password);
    console.log(`${EMAIL} has a new password, written to ${PASSWORD_FILE}. Update it in App Store Connect.`);
  } else {
    console.log(`${EMAIL} exists already; its password is unchanged (--reset-password makes a new one).`);
  }

  // The premium row every account gets at signup, without marketing email.
  const now = new Date().toISOString();
  const { data: row, error: readError } = await admin.from('premium').select('uid, premium, marketing_opt_out').eq('uid', user.id).maybeSingle();
  if (readError) throw readError;
  if (!row) {
    const { error } = await admin.from('premium').insert({ uid: user.id, email: EMAIL, premium: 'false', marketing_opt_out: true, created_at: now, updated_at: now });
    if (error) throw error;
    console.log('Premium row created: free account, no marketing email.');
  } else if (row.marketing_opt_out !== true) {
    const { error } = await admin.from('premium').update({ marketing_opt_out: true, updated_at: now }).eq('uid', user.id);
    if (error) throw error;
    console.log('Premium row: marketing email switched off.');
  } else {
    console.log(`Premium row in place (premium: ${row.premium}, no marketing email).`);
  }
}

main().catch((error) => {
  console.error('Failed:', error.message || error);
  process.exit(1);
});
