# Student lessons on R2

Keep the bucket private. Disable public bucket domains and r2.dev.
The Worker gives anyone read access to supported files under `pilot/`.
Keep source recordings outside that prefix.

    originals/Prahlada/recording.m4a
    pilot/assignment.txt
    pilot/Prahlada/lines.txt
    pilot/Prahlada/captions.txt
    pilot/Prahlada/captions-devanagari.txt
    pilot/Prahlada/001.wav
    pilot/Prahlada/002.wav

1. Create a private R2 bucket named `meerly-lessons`. From this directory
   run `npx wrangler deploy` with an authorized Cloudflare account.
   The LESSONS binding is configured in wrangler.toml.
2. Run the aligner with a fresh output directory for each lesson to avoid
   leftover clips. Extract the ZIP and upload its contents under
   `pilot/<lesson name>/`. Alternatively upload the output folder's contents
   with clips inside wavs/. Use one layout per lesson. Remove old clips
   when replacing a lesson with fewer lines. Devanagari is optional.
3. Upload assignment.txt last. Use the exact folder name on one line and
   the inclusive range on the next, repeating for each assignment.

       Prahlada
       1-2

4. Check the Worker URL lists the lesson. Set MEERLY_R2_URL in js/student/state.js
   to the HTTPS Worker origin and publish the student app. No credentials
   go into the app. Reload to pick up replacements and assignment changes.
   An empty URL restores Drive. The separate teacher page remains unchanged.

Check the published link on a phone, including repeat, speed, both scripts
and assigned ranges. The Worker does not accept uploads. Manage files
through the Cloudflare dashboard. Review R2 and Worker usage during rollout.
