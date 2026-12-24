# HOMEN — backend

One file holds the setup: **[RUNBOOK.md](RUNBOOK.md)**. Follow it in order, top to bottom.

- `schema.sql` — the tables, the functions and the security policies. Paste the whole file into the SQL editor once; running it again is safe, and running it again over an older version is how an existing project picks up a fix.
- `config.js` — the only file with a project in it. Fill in `url` and `anonKey`, commit, and the site is connected for every visitor. Empty means "this browser only".
- `RUNBOOK.md` — what the owner does once, in what order and why; what the database enforces; and how to test the policies yourself.

Nothing else in this folder is setup documentation, on purpose: two files saying how to connect a shop is one file too many.
