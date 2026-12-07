# HomeServices AI Engineering Governance

## Purpose

This document keeps human and AI contributors aligned on one durable target architecture while allowing reversible, verifiable implementation slices. It governs Codex, Claude Code, other agents, their skills, and model selection.

## Authority hierarchy

The leftmost layer has the highest authority:

`Architecture -> ADRs/specifications -> contracts -> skills -> agents/models -> code`

| Layer | Role | May change when |
|---|---|---|
| Architecture | Target boundaries, system of record, cross-cutting invariants, delivery phases | A deliberate architecture decision is approved and the architecture source is updated |
| ADRs/specifications | Context-specific decisions and behavior within the target architecture | Status, owner, consequences, migration, and supersession are reviewed |
| Contracts | Versioned API, event, schema, permission, and operational interfaces | Compatibility and consumer migration are explicit |
| Skills | Reusable procedures, invariants, and verification guidance | The higher layers and observed repository needs justify the change |
| Agents/models | Execution and reasoning capacity | Risk/cost routing changes; authority does not |
| Code | Current implementation evidence | It conforms to all applicable higher layers and passes gates |

Code can reveal that documentation is stale, but it cannot silently redefine intended architecture. An ADR cannot contradict the target architecture unless the architecture document is amended or explicitly delegates the decision.

## Country and market variation

`docs/MARKETS_IDENTITY_GEOGRAPHY.md` is the canonical architecture for country, operating-market, identity, geography, address, locale, currency, tax, payment, legal-policy, and related variation. Every such difference must be resolved by an explicit server-authoritative Market Policy, adapter, or closed registry. Product surfaces consume versioned contracts and never define national rules independently. Apply the COUNTRY/MARKET VARIATION GATE in that document before design or implementation.

## Conflict protocol

1. Identify the exact conflicting artifacts and affected consumers/data.
2. Pause only the conflicting part of implementation.
3. Prefer the higher-authority artifact and the safer, backward-compatible interpretation.
4. Request an ADR/product/security/legal decision when intent remains ambiguous.
5. Update the governing artifact before or with the implementation; do not leave the decision only in chat or code.

## Change protocol

For non-trivial changes:

1. Classify phase, domain, risk, capability tier, skills, escalation triggers, and verification.
2. Inspect current code and dirty worktree; preserve unrelated changes.
3. Locate architecture, ADR/specification, contract, and domain guidance.
4. Define invariants, authorization, data migration, compatibility, telemetry, tests, rollout, and rollback.
5. Implement the smallest slice that advances the final design rather than a throwaway substitute.
6. Record evidence and unresolved decisions.

Create an ADR for a new/changed bounded context, system of record, framework or provider strategy, public compatibility rule, financial invariant, identity/security boundary, data retention model, or irreversible migration strategy. Use `docs/adr/README.md`.

### Evidence-based closure

Git commit history, required CI for the exact SHA, migration/rehearsal output, release records, and
applicable human approvals are the authoritative completion evidence. GitHub Issues and Milestones track functional blocks and dependencies. GitHub Projects may mirror linked PR and Issue state with built-in workflows. No external tracker or synchronization is required.

A task or capability may be marked complete only when its acceptance criteria link the exact delivered
revision to all required successful checks. Historical CI, a different SHA, skipped required jobs,
generated code, mocks without required integration, screenshots without reproducible execution, or an
unverified narrative are insufficient. If Git/CI evidence is unavailable, stale, failed, or cannot be
read, the state remains pending, blocked, or in review. External legal, provider, store, infrastructure,
backup, staging, and production approvals remain independently required and time-bounded.

For routine LOW/MEDIUM changes, use the linked PR, diff and exact-SHA CI as the delivery record.
Group coherent work by functional block. Require independent DEEP review and a release record for
HIGH/CRITICAL changes. Create ADRs only for the architectural decisions listed above. Record formal
release evidence and human acceptance where the PRR requires them.

Link every delivery PR to its Issue. GitHub native closing keywords apply to eligible merges into
the default branch. Use them only when all required acceptance evidence is already verified for
the delivered revision. For non-default delivery branches or gates that run after merge, use
a plain issue reference and keep the Issue open until the exact integrated SHA and all applicable
gates pass. A Projects view may reflect PR integration automatically while the Issue remains open.

## Shared skill architecture

- Canonical skills: `.agents/skills/<name>/SKILL.md`.
- Codex: discovers canonical repository skills directly.
- Claude Code: `.claude/skills/<name>/SKILL.md` adapters point to canonical skills.
- Shared instructions: `AGENTS.md`, `CLAUDE.md`, and this directory.
- External dependencies: lockfiles plus the external skill register; never mix external content into the first-party pack without attribution and review.

Change a skill only when repository evidence or a higher-authority artifact changes its decisions. Keep descriptions discriminating and bodies focused; add scripts only for deterministic repeated work.

## Human authorization boundaries

Agent instructions, skills, model tier, and tool availability never grant business authority. Production deployment, secret rotation, destructive data operations, live financial actions, privilege grants, policy publication, and high-impact advertising require explicit authorized human approval at the moment of action.

Legal policy text and country interpretations require qualified review. Agents may implement approved controls and evidence models, not invent binding policy.

## Maintenance

Review this governance, the model map, skill descriptions, external register, and adapters whenever architecture changes, a model/provider is replaced, a skill dependency is upgraded, or a post-incident review identifies an instruction failure.

## Governed engineering skill constraints

The first controlled launch targets the complete transactional core for Spain (ES). Defer nonessential F9/F10/F11 scope; retain the durable architecture and all applicable product, security, financial, privacy, migration and release gates for the launched scope. CI executes verification and PRR governs acceptance. Human gates and authorization for each PRR remain in force.

Verification-before-completion is permanent:

implementation -> local verification -> tests -> contract gates -> security gates -> CI
-> exact-SHA evidence -> acceptance gate.

Report the scope and result of each executed check and explicitly identify missing evidence.
Do not claim fixed, done, complete or production ready from intent, generated code, a partial
suite or a different-SHA CI run. Do not skip required tests, weaken assertions, remove tests
for green results, ignore CI or alter acceptance gates. For tooling-only work use relevant
format/discovery/scope verification; it does not satisfy product acceptance gates.

Production, market and CASH activation, live financial actions and F11 activation require explicit authorization at the moment of action. Load
`systematic-engineering` for dependency planning/root-cause/TDD procedure and
`api-contract-engineering` for runtime-authoritative contract analysis. Read-only preparation
of PRR-105 is not permission to implement it or start PRR-106.
