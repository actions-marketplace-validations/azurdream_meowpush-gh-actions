# Implementation progress

- Grounded the v2 interface in the current v1 Action, the channel API documentation source and the Biz server's publishing implementation.
- Confirmed the shared `key` input and local `2.0.0` preparation with the maintainer.
- The existing metadata check and six focused push input tests passed before changes.
- Implemented both request and response paths, added the required mode and publication status to the Action metadata, and updated the package and lockfile versions.
- Rebuilt the bundle and added push and channel regression coverage, including the packaged Action entry point against the CI fixture server.
- The default sandbox blocked loopback listeners with `EPERM`. With loopback access, `npm run check` passed all 124 tests and verified the bundle against a fresh build. `npm run test:fixtures` passed four scenarios and verified one POST per fixture.
- Parsed the 14 Action examples in the two READMEs and checked their modes and input names against Action metadata. `git diff --check` passed.
- Updated the bilingual READMEs, changelog, release instructions and durable design. GitHub-hosted CI and live channel delivery are pending release-stage validation.
