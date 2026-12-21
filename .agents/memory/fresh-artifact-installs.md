---
name: Fresh artifact installs
description: Handling dependency installation after creating a new pnpm workspace artifact.
---

When a newly scaffolded artifact is missing from the workspace lockfile, a frozen install cannot resolve it. In a noninteractive shell, pnpm may also refuse to recreate the modules directory unless CI mode is enabled.

**Why:** A new artifact scaffold can leave the lockfile and installed workspace graph out of sync until the next install.

**How to apply:** If a newly created artifact has dependencies but no `node_modules`, check lockfile alignment first. When it is stale, run `CI=true pnpm install --no-frozen-lockfile`, then use the ordinary locked workflow for later installs.
