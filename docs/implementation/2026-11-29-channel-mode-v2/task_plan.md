# MeowPush Action v2 implementation plan

Prepare `2.0.0` in the current checkout. Require `mode: push` or `mode: channel` without a default. Preserve the push request and result contracts and share `key` between modes. Channel mode publishes with a Bearer key and reports HTTP 202 admission and the returned delivery snapshot.

## Phase 1 — Runtime and metadata

Status: complete

- Add mode-specific inputs, request mapping, validation and response handling.
- Share the existing bounded transport and credential redaction.
- Update Action metadata and version the npm package and lockfile.

## Phase 2 — Verification

Status: complete

- Cover mode validation, channel admission and errors, and push regressions.
- Exercise the bundle locally and add channel fixtures to the existing six-platform CI matrix.
- Rebuild the distribution and run the repository checks.

## Phase 3 — Documentation

Status: complete

- Update both READMEs and the changelog with the v2 contract and migration.
- Record the final design and local verification results.

The deliverable is the source, distribution, documentation and local checks for `2.0.0`. Git commits, tags, remote publication and live acceptance are separate release steps.
