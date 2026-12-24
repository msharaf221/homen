/* HOMEN — backend configuration
 *
 * Fill these two values in for your own install, and nothing else.
 *
 *   1. Create a free project at supabase.com
 *   2. Project settings → API → copy "Project URL" into url
 *   3. Project settings → API → copy the "anon public" key into anonKey
 *   4. Run supabase/schema.sql once in the SQL editor
 *   5. Create the owner's login under Authentication → Users → Add user
 *
 * Leave both empty and the shop still runs, reading and writing this browser
 * only, which is what local development uses. The admin panel refuses to open
 * on a real host until these are filled in.
 *
 * The anon key is public by design: it identifies the project, it does not
 * grant anything. What a visitor may read and write is decided by the row-level
 * security policies in supabase/schema.sql.
 */
window.HOMEN_SUPABASE = {
  url: 'https://krhqolowrjiegskxgwlu.supabase.co',
  anonKey: 'sb_publishable_HIWMgKYIAK9o11cHDLgIIg_HhqD2uBb'
};
