# Release

This package uses npm Trusted Publishing with GitHub Actions OIDC.

Do not add `NPM_TOKEN` or long-lived npm tokens to GitHub Secrets.

## One-time npm setup

On npmjs.com, configure Trusted Publishing for this package:

- Publisher: GitHub Actions
- Repository: `eiei114/pi-roblox-docs`
- Workflow filename: `publish.yml`

## Publish

Merging or pushing to `main` does not create a release and does not publish to npm. Bump the version in a pull request (`package.json` and `CHANGELOG.md` together).

To ship a release, manually dispatch `.github/workflows/auto-release.yml` (Auto Release) on `main` from GitHub Actions. It is `workflow_dispatch`-only and its job runs only when dispatched on `main` (`if: github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/main'`). It reads the `package.json` version, and if the `v<version>` tag does not exist yet, it creates the tag, creates the GitHub Release, then explicitly dispatches `.github/workflows/publish.yml` for that tag. If the tag already exists, it skips.

`.github/workflows/publish.yml` runs CI and publishes to npm on:

- `v*.*.*` tag pushes (for example when a tag is pushed manually)
- a published GitHub Release
- manual `workflow_dispatch`, with an optional `ref` input selecting the git ref to publish (defaults to the selected ref)

The workflow skips `name@version` if that exact package version already exists on npm.

## Workflow guardrail

Do not ship a new Pi OSS package or version bump with only `package.json` changes.
The repository must include the release workflow pair:

- `.github/workflows/auto-release.yml` creates `v<version>` tags and GitHub Releases when manually dispatched on `main` after a version bump.
- `.github/workflows/publish.yml` publishes to npm through Trusted Publishing.

Important: tags or releases created by `GITHUB_TOKEN` do not reliably fan out into another workflow through normal `push.tags` or `release.published` triggers. This repository keeps publishing reliable by having `auto-release.yml` explicitly dispatch `publish.yml` after creating the tag/release.

## GitHub Actions requirements

- `permissions: id-token: write`
- `permissions: actions: write` on auto-release so it can dispatch `publish.yml`
- `auto-release.yml` must call `gh workflow run publish.yml --ref "$TAG" -f ref="$TAG"`, or `publish.yml` must have an equivalent explicit handoff trigger such as `workflow_run`
- GitHub-hosted runner
- Node.js 24, so the release job uses a current npm CLI for Trusted Publishing
- No `NPM_TOKEN`
- `npm publish` from the configured workflow file

## First release checklist

- [ ] `package.json` name is final
- [ ] `repository.url` points to the real GitHub repository
- [ ] npm Trusted Publisher is configured
- [ ] `npm run check` passes
- [ ] `npm pack --dry-run` contains only intended files
- [ ] `CHANGELOG.md` has the release date
