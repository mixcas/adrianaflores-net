## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

Before any `gh` command that writes (create, edit, label, comment, or close issues or PRs), chain an authoritative identity check into the same shell call: `gh api user --jq .login | grep -qx mixcas && gh <your command>`. Unlike `gh auth status`, this checks the credentials actually in effect. If the chain fails, stop and run `gh auth switch --user mixcas` before retrying. Never write here under another account.

### Triage labels

Skills use the five canonical triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`) as GitHub labels. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
