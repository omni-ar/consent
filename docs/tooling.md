# Design and QA tooling

The UI for this project is held to a high design bar. These agent skills and tools are used at every UI milestone. Where any tool's rules conflict with `DESIGN.md`, `DESIGN.md` wins.

| Tool                                                                             | Role here                                                                        |
| -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [Taste Skill](https://github.com/Leonxlnx/taste-skill) (`design-taste-frontend`) | Checker and critic: consistency/gate scripts at 1440/1024/820/768/390            |
| [Web Design Guidelines](https://github.com/vercel-labs/agent-skills)             | Review on every UI change: accessibility, focus, forms, motion, typography, i18n |
| [Image to Code](https://github.com/Leonxlnx/imagegen-skills) (`image-to-code`)   | Build from design comps in `docs/design/comps/`                                  |
| [Awesome DESIGN.md](https://github.com/VoltAgent/awesome-design-md)              | Section structure for our own `DESIGN.md` (no brand identity copied)             |
| [Playwright CLI](https://github.com/microsoft/playwright-cli)                    | Look at every screen in a real browser; screenshots, console errors, overflow    |

## Install (Git Bash, from the repo root)

Requires Node 22+ and Chrome or Edge.

```bash
npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"
npx skills add vercel-labs/agent-skills --skill "web-design-guidelines"
npx skills add https://github.com/Leonxlnx/imagegen-skills --skill "image-to-code"
npm install -g @playwright/cli@latest
playwright-cli install --skills
playwright-cli install-browser chromium
```

If a prompt asks where to install, choose **Project**. The skills CLI puts them in `.agents/skills/` (gitignored, since they are third-party code) and pins their exact versions in `skills-lock.json` (committed). Playwright CLI puts its skill in `.claude/skills/playwright-cli/`.

## UI milestone loop

1. Build the signature moment.
2. Open it with Playwright CLI at 1440 / 1024 / 768 / 390, in EN and HI, and with reduced motion. Check for overflow and console errors.
3. Run the Web Design Guidelines review on the changed files. Resolve every finding.
4. Run the Taste checker.
5. Self-critique: list three things that still look generic and fix at least two.
6. Lighthouse: CLS < 0.05, fonts < 150 KB on first load, accessibility 100.
