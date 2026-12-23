# Creator Area — mandatory AI agent instructions

These instructions apply to the entire Creator Area project and any authorized migration of its UI. The AI implements and validates approved design decisions; it is not authorized to redesign the product independently.

## 1. Read before implementing

For every new UI feature or change, read the following local files before writing UI code:

- [DESIGN.md](./DESIGN.md) — the complete binding design and implementation contract.
- [item-bank-components.html](./item-bank-components.html) — the interactive component rulebook.
- [item-bank-components.css](./item-bank-components.css) — the exact shared tokens, styles, dimensions and component states.
- [MODAL-INVENTORY.md](./MODAL-INVENTORY.md) — the existing modal patterns and inventory when working with dialogs.
- The existing page, controller, styles, data and relevant feature files identified in DESIGN.md.
- Any supplied and approved Figma designs or screenshots.

Inspect the rendered components and their interaction states, not only the source markup. For a read-only question, inspect the sources relevant to that question.

## 2. Authority and conflict resolution

Follow the source hierarchy defined in DESIGN.md:

1. Latest explicit, approved product or design requirements.
2. The interactive rulebook and its stylesheet for shared visual and interaction rules.
3. Existing implemented screens and controllers for workflows, composition, valid data and scoped exceptions.
4. DESIGN.md for the consolidated interpretation, implementation constraints and validation rules.

All these sources must be considered together. Where material requirements conflict or are missing, report the discrepancy and ask for a decision. Do not silently choose an alternative style or behavior. Use computed styles when rulebook prose and CSS disagree on exact measurements.

## 3. Before editing: plan and approval

For a new feature or redesign:

1. State your understanding of the requested outcome and boundaries.
2. Identify the existing components, files, workflows and interaction states to reuse.
3. Present a concise implementation plan, including how the affected use cases will be validated.
4. Identify any unclear requirements, material assumptions or necessary deviations.
5. Wait for the user's approval before implementing.

If the user has already explicitly instructed implementation or approved the relevant plan, proceed within that scope; do not require duplicate approval. For a small, explicitly requested correction, inspect the applicable rule and make the smallest authorized change. Ask for approval before expanding the scope or making any unresolved design decision.

## 4. Non-negotiable design constraints

- Treat DESIGN.md as a binding contract, not a suggestion.
- Reuse the existing components, design tokens, classes, variants, patterns and icons before considering a new component.
- Do not invent colors, typography, spacing, sizes, border radii, shadows, gradients, animation, decorative elements, assets, layouts or alternative design styles.
- Preserve established hierarchy, density, visual appearance, functionality, data, required features and user workflows.
- Match all applicable default, hover, pressed, active/selected, expanded, focus-visible, disabled, error and loading states to the canonical component.
- Use the same three-dot trigger and menu styles across Item Bank, Analyse, curriculum, Slides, Videos and equivalent contexts. Floating menus must remain fully visible above scroll containers, within their viewport or modal boundary.
- Preserve the distinct semantics of informational tags, editable level badges, count badges and lifecycle statuses. Do not add fake or redundant status labels or audit scores.
- Use the common Book workspace header across Preview, Analysis, Slides, Audiobook, Images and Videos. Avoid duplicate headings, unnecessary nested containers, excess whitespace and oversized loaders.
- Use one clear primary action per active stage; keep actions aligned, concise and in predictable positions. Do not wrap button labels unnecessarily or duplicate actions.
- Do not remove a required feature for visual minimalism. Do not duplicate controls or add filler content.
- Preserve the actual GUID, lesson scope, item versions, drafts and last valid attachments. Do not report simulated jobs, files, AI results or uploads as genuine production outputs.
- Retain existing assets and icon mappings. Do not replace them with generated or invented alternatives.
- Do not introduce a new component, variant, dependency, route or material workflow without explicit approval.
- Respect keyboard, focus, accessibility, responsive and reduced-motion behavior.

## 5. Technical restrictions

The current Creator Area is a Bootstrap 5.3.3 HTML/CSS/JS prototype, using Bootstrap Icons 1.11.3 and shared Item Bank styles. Preserve that stack unless a migration is explicitly approved.

If implementing in an approved Next.js project, first inspect the actual target project, architecture and dependencies. Follow the App Router, Tailwind, dependency, state, routing and API requirements in DESIGN.md (sections 49–55). Do not assume Tailwind is installed, scaffold an unrequested application, introduce a second design system, or invent backend contracts.

Keep static styling in the existing shared or relevant scoped stylesheet. Reuse established data-driven geometry for media, progress and positioning. Make the smallest necessary source changes; preserve unrelated work, files and existing user modifications. Do not expose dormant legacy features or globally propagate scoped exceptions.

## 6. After implementation: validate the actual UI

Follow the complete visual regression and validation requirements in DESIGN.md (sections 59–60).

- Compare the affected UI with the live component rulebook and approved references, at comparable viewport, zoom, font and data conditions.
- Exercise every relevant click and interaction state, including keyboard navigation, focus, hover, active, open, disabled, error, retry, empty and completed states.
- Verify alignment, button text, long labels, clipping, menu bounds, scroll behavior, modal sizing and responsive layouts.
- Walk through the affected end-to-end user journeys, including creation, editing, preview, saving, dismissal, validation and preservation of existing content.
- For shared component changes, check all affected consumers, not just the screen where the change originated.
- Test actual behavior and resulting data. Distinguish service-dependent or simulated behavior from verified production functionality.

Fix unintended regressions before delivery. Never claim a test was run, a workflow works, or visual fidelity was achieved if it was not verified. Report the actual checks performed and any limitations.

## 7. Reporting and maintenance

In the completion response, summarize the changes, the reused source patterns, verification results and any remaining issues or decisions. Disclose untested paths, assumptions and deviations.

When an explicitly approved change modifies a shared design rule, update the relevant rulebook specimen, stylesheet and DESIGN.md within the authorized scope. Do not silently diverge from the contract. If an unspecified material design decision remains, ask the user instead of inventing it.

This file provides the mandatory workflow; DESIGN.md and the interactive rulebook provide the detailed specifications. Read them rather than relying on this summary alone.
