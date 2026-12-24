# Working on Dusk Rally

Read REMAKE.md first: what Gus decided, who owns which folder, the contracts and the checks.

- Check the branch, git status and recent commits before editing. Keep local changes intact.
- Run `node --test next/tests/*.mjs`, then `node next/tools/drive.mjs`, and open the pictures it saves. A passing test does not show that it looks right.
- Never loosen or re-record `next/tests/approved-feel.json`: it is the driving feel Gus approved.
- Say what you checked and what you did not.
