# Parallel module work

Read [AGENTS.md](../AGENTS.md) for project setup, style and verification.
Agree on file ownership and shared interfaces before editing. Keep changes in
the assigned files and leave commits, pushes and cache stamping to the person
integrating the changes unless the team agrees otherwise.

Keep modules used in Node tests importable without a browser. Defer DOM access
to the code path that needs it. When handing off a change, include the affected
files, any public API changes, test results, a reproducible scene or studio URL
and any checks that still need hardware or visual review.
