# kaitisclauding · claudia branch

Marketplace repo for **Claudia**, a Claude Code plugin: Claude account switching, any model provider (Anthropic API key, OpenAI, Responses/Codex, Gemini, relays), a live system prompt editor and lazy mode. Details: [`claudia/`](claudia/README.md).

## Install

```
git clone -b claudia https://github.com/sykait/kaitisclauding
claude plugin marketplace add ./kaitisclauding
claude plugin install claudia@claudia
```

Installed from a local folder, changes load with `/reload-plugins`.

- Tests: `claude plugin test ./claudia`
- Validate: `claude plugin validate .`

**Never put keys or tokens (`sk-...`) in the repo.** They live only in `~/.claudia/`.
