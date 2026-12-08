# Start Here

- Start with the [documentation index](docs/README.md), [project intent](docs/intent.md), [decisions](docs/decisions.md) and [current progress](docs/progress.md). Use the linked PRs, source and verification results to check what applies to your revision.
- Follow the relevant section of the [task workflow](docs/task-workflow.md) when starting or resuming work, preparing a PR, merging, or closing a task. Check the worktree, index and outstanding tasks before editing.
- For behavior changes, choose scenarios from the [feature acceptance matrix](docs/acceptance.md) and use the [development checks](docs/development/testing.md) to run them. For changes involving dictionary data or packaging, also read [dictionary policy and maintenance](docs/dictionary/README.md). For distribution, use [release validation](docs/releases/release-validation-policy.md) and [installation and distribution](DISTRIBUTION.md).
- In the primary checkout, read the local `docs/ai-workflow.md` when present for the development board and machine-specific installation, rollback and publishing procedures. Match any workflow command to the Git ref that will run it.
- Before ending any round with changes, update the original [task record](docs/tasks/README.md) with the result, evidence and next action. Use the record command to regenerate [progress](docs/progress.md). Reuse the task ID in relevant commits and PRs.
- Update [intent](docs/intent.md) and [decisions](docs/decisions.md) when the project scope or a confirmed decision changes. Preserve the confirmation and its source. Keep raw device receipts, signing materials and private data local.

# UI Theme Requirements

When adding or changing UI, verify the `midnight` theme in addition to the default theme.

- Use the semantic theme variables in `src/index.css` for reusable surfaces and interaction states whenever possible.
- Do not introduce a light `bg-*` utility for selected, active, hover, disabled, or focus states unless its midnight-theme mapping is included in `src/index.css`.
- Check default, hover, selected, disabled, and keyboard-focus states for readable contrast before completing UI work.

# Product Scope and Minimalist Design

- The current product targets English learning only. Do not expand learning-language support or add language-selection flows by default. Chinese remains available for the interface and explanations.
- Apply minimalism to all future feature design and UI/UX work, not only the first release. The core flow is: import material → understand on demand → save with context → recall on re-encounter.
- Add a feature only when it directly improves that flow or supports reliability, data protection, or accessibility. First consider removing, combining, or resolving it through sensible defaults.
- Give each screen one clear primary action. Keep one clear entry for each task, reveal secondary controls when needed, and minimize configuration, form filling, and navigation.
- Prefer concise copy, consistent components, readable contrast, and useful whitespace over decoration. Minimalism must not remove necessary feedback, undo, or keyboard access.
- Review both user benefit and added complexity before accepting new features or UI. Do not add scope whose benefit is unclear.
- When retiring non-English learning support, preserve existing records for backup, viewing, and export; do not silently delete them or keep them active in the new learning flow.
