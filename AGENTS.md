# Network Engineering Toolkit — Repository Instructions

## Architecture and privacy
- Keep each tool under `tools/<tool-name>/` independently maintainable and add completed tools to the hub.
- Preserve the browser-only workflow; do not transmit uploaded configuration or results to external services.
- Keep dependencies minimal; include only synthetic examples and tests. Never commit or publish real customer configurations, hostnames, IP lists, logs, exports, credentials, or identifiable validation details.

## Required release process for future updates

The repository owner requests that every completed toolkit update include a GitHub Release with Release Notes. This applies to new tools, improvements, fixes, and released documentation changes.

1. Read existing `CHANGELOG.md`, current GitHub Releases and tool versions before making changes. Keep all prior entries.
2. Assign a new toolkit version using SemVer (`vMAJOR.MINOR.PATCH`): breaking changes → major; backward-compatible new features or tools → minor; fixes or documentation-only releases → patch. Tool versions are separate; change only affected tool versions and keep the hub and tool README consistent.
3. Record user-visible changes under Unreleased during development. For a completed release, move those changes into a dated version entry. Use Traditional Chinese with clear section names: Added, Changed, Fixed, Security (when applicable), Verification, Known limitations. Only include relevant sections, and distinguish verified results from untested items. Never disclose confidential data.
4. Run affected tests and regression checks, verify the browser workflow as appropriate, and commit the change together with updated `CHANGELOG.md`, tool documentation and applicable version labels. Do not claim a test passed unless verified.
5. After the release-ready commit is on `main`, verify GitHub Pages deployment when the site is affected. Create an unused tag pointing to the exact tested commit and publish a GitHub Release with notes derived from the matching changelog entry. Never move an existing release tag or overwrite historical notes for new changes. Verify the published release, target commit and latest status.
6. Report the new version, commit, test/deployment status and release URL to the owner. If publication is blocked by permissions or authentication, report it explicitly and obtain the necessary access rather than claiming publication.

No automatic publication of incomplete work or every WIP commit. A completed user-requested update is the release boundary. For the initial history, v1.0.0 is the toolkit launch and v1.1.0 adds NCM Config Splitter.
