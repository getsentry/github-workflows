# Changelog

## Unreleased

### Changes

- Updater - Stop cancelling previous workflow runs, which used a third-party action. To keep that behavior, set `concurrency` in the calling workflow as the [README](updater/README.md) shows. The `actions: write` permission is no longer needed. ([#196](https://github.com/getsentry/github-workflows/pull/196))

### Features

- Sentry Local Test - Add an action that runs a small app with an SDK against fake Sentry and Sentry Local servers, and checks it against the [Sentry Local SDK spec](https://develop.sentry.dev/sdk/foundations/client/integrations/spotlight/). ([#194](https://github.com/getsentry/github-workflows/pull/194), [#195](https://github.com/getsentry/github-workflows/pull/195))

### Fixes

- PR Classifiers - Stop raising PRs that only change issue, discussion or pull request templates from low. The `getsentry/classifiers` defaults now tag only the `.github` paths GitHub reads as build-release. ([#191](https://github.com/getsentry/github-workflows/pull/191))
- PR Classifiers - Stop ending PRs that change a submodule, such as a submodule bump, as `incomplete_snapshot`. A submodule now counts as a +1/-1 change, like on GitHub. ([#192](https://github.com/getsentry/github-workflows/pull/192))
- PR Classifiers - Stop tagging `Cargo.lock` as `dependencies` by default, so a library crate's lockfile-only PR is no longer kept from low. A repository that ships artifacts built from its own Cargo workspace should tag `Cargo.lock` as `dependencies` in its `.github/classifiers.toml`. ([#192](https://github.com/getsentry/github-workflows/pull/192))

### Dependencies

- Bump WORKFLOW-TEST-DEPENDENCY-DO-NOT-MERGE from v2.0.0 to v2.0.4 ([#66](https://github.com/getsentry/github-workflows/pull/66))
  - [changelog](https://github.com/getsentry/sentry-cli/blob/master/CHANGELOG.md#204)
  - [diff](https://github.com/getsentry/sentry-cli/compare/2.0.0...2.0.4)

## 3.6.0

### Features

- PR Classifiers - Add an action that runs the internal `getsentry/classifiers` action on a pull request, so repositories no longer copy the token, checkout and upload steps. The fact sheet is read from the repository itself, at `.github/classifiers.toml`. ([#188](https://github.com/getsentry/github-workflows/pull/188))
- Skip CI - Add an action that tells whether a push to a pull request only changes files that need no CI, such as Markdown, since a head whose run passed. Jobs gated on its `skip` output don't run for a CHANGELOG fix-up. ([#187](https://github.com/getsentry/github-workflows/pull/187))

## 3.5.0

### Features

- Updater - Add `changelog-path` input for dependencies whose changelog isn't in the repository root, e.g. a package in a monorepo. The commit-based fallback then only lists commits in that directory. ([#183](https://github.com/getsentry/github-workflows/pull/183))

### Fixes

- Updater - Fetch pinned submodule commits outside the default branch and stop on initialization or tag-fetch failures. ([#186](https://github.com/getsentry/github-workflows/pull/186))
- Validate PR - Skip PRs opened by bots of GitHub Apps owned by Sentry (the `getsentry` organization or the `sentry` enterprise), such as `sentry-junior[bot]`. App bot users are never repo collaborators, so the write-access check couldn't recognize them. ([#179](https://github.com/getsentry/github-workflows/pull/179))
- Updater - Support prefixed release tags, such as `cli@1.2.3`, via a `version` named group in `pattern`. ([#184](https://github.com/getsentry/github-workflows/pull/184))

## 3.4.1

### Fixes

- Danger - Add `skip-checkout` to preserve a caller's prepared workspace, including generated custom Dangerfiles. Checkout remains enabled by default. ([#175](https://github.com/getsentry/github-workflows/pull/175))
- Updater - Preserve CMake and submodule pins ahead of the selected release, while reporting divergent histories and Git errors ([#174](https://github.com/getsentry/github-workflows/pull/174))
- Danger - Harden `extra-install-packages` handling: pass the package list into the container via env var instead of host-shell string interpolation (defense in depth) ([#169](https://github.com/getsentry/github-workflows/pull/169))
- Updater - Avoid cleanup races in temporary ancestry repositories by disabling background Git maintenance; preserve original Git errors if cleanup also fails ([#177](https://github.com/getsentry/github-workflows/pull/177))
- Sentry-CLI integration test action - Skip the reverse DNS lookup on server start, which made each start take ~35 s on macOS ([#178](https://github.com/getsentry/github-workflows/pull/178))

## 3.4.0

### Features

- Validate PR - Action is advisory: it posts a single friendly comment on community PRs that don't reference an issue with maintainer discussion. PRs are not closed and no labels are applied. Recommended trigger is `types: [opened]`.
- Validate PR - Skip validation for PRs with fewer than 100 lines changed, excluding common lock files (`Cargo.lock`, `yarn.lock`, `package-lock.json`, `Pipfile.lock`, etc.). Tiny PRs no longer go through the issue-discussion loop.
- Add validate-pr composite action for validating non-maintainer PRs against contribution guidelines ([#153](https://github.com/getsentry/github-workflows/pull/153))

### Fixes

- Complete script injection hardening across all actions: move remaining step outputs to env vars, validate Danger version against semver ([#152](https://github.com/getsentry/github-workflows/pull/152))
- Updater - Trigger CI for new PRs without changelog updates ([#166](https://github.com/getsentry/github-workflows/pull/166))
- Updater - Select the first branch when multiple branches point at `HEAD` ([#165](https://github.com/getsentry/github-workflows/pull/165))

### Dependencies

- Bump Danger JS from v13.0.4 to v13.0.5 ([#160](https://github.com/getsentry/github-workflows/pull/160))
  - [changelog](https://github.com/danger/danger-js/blob/main/CHANGELOG.md#1305)
  - [diff](https://github.com/danger/danger-js/compare/13.0.4...13.0.5)

## 3.3.0

### Features

- Updater - Support CMake `GIT_TAG` with variable references like `${FOO_REF}`, resolving and updating the corresponding `set()` definition ([#149](https://github.com/getsentry/github-workflows/pull/149))

## 3.2.1

### Fixes

- Sentry-CLI integration test action - Accept chunked ProGuard uploads for compatibility with Sentry CLI 3.x ([#140](https://github.com/getsentry/github-workflows/pull/140))

## 3.2.0

### Features

- Danger - Add support for repository-specific dangerfiles ([#129](https://github.com/getsentry/github-workflows/pull/129))
  - Add `extra-dangerfile` input parameter to run custom Danger checks alongside shared workflow checks
  - Add `extra-install-packages` input to install additional apt packages required by custom dangerfiles
  - Custom dangerfiles receive full Danger API access (`fail`, `warn`, `message`, `markdown`, `danger`)
  - Enables repositories to extend Danger checks without overwriting shared workflow comments
- Sentry-CLI integration test action - Add `InvokeSentryResult::Events()` method to extract events from envelopes ([#137](https://github.com/getsentry/github-workflows/pull/137))

### Fixes

- Sentry-CLI integration test action - Replace literal "\n" with newlines ([#138](https://github.com/getsentry/github-workflows/pull/138))

## 3.1.0

### Features

- Updater - Add `post-update-script` input parameter to run custom scripts after dependency updates ([#130](https://github.com/getsentry/github-workflows/pull/130), [#133](https://github.com/getsentry/github-workflows/pull/133))
  - Scripts receive original and new version as arguments
  - Support both bash (`.sh`) and PowerShell (`.ps1`) scripts
  - Enables workflows like updating lock files, running code generators, or modifying configuration files
- Updater - Add SSH key support and comprehensive authentication validation ([#134](https://github.com/getsentry/github-workflows/pull/134))
  - Add `ssh-key` input parameter for deploy key authentication
  - Support using both `ssh-key` (for git) and `api-token` (for GitHub API) together
  - Add detailed token validation with actionable error messages
  - Detect common token issues: expiration, whitespace, SSH keys in wrong input, missing scopes
  - Validate SSH key format when provided

### Fixes

- Updater - Fix boolean input handling for `changelog-entry` parameter and add input validation ([#127](https://github.com/getsentry/github-workflows/pull/127))
- Updater - Fix cryptic authentication errors with better validation and error messages ([#134](https://github.com/getsentry/github-workflows/pull/134), closes [#128](https://github.com/getsentry/github-workflows/issues/128))

### Dependencies

- Bump Danger JS from v11.3.1 to v13.0.4 ([#132](https://github.com/getsentry/github-workflows/pull/132))
  - [changelog](https://github.com/danger/danger-js/blob/main/CHANGELOG.md#1304)
  - [diff](https://github.com/danger/danger-js/compare/11.3.1...13.0.4)

## 3.0.0

### Breaking Changes

- Updater: The default value for `pr-strategy` has been changed from `create` to `update`. ([#124](https://github.com/getsentry/github-workflows/pull/124))
  This change means the updater will now maintain a single PR that gets updated with new dependency versions (instead of creating separate PRs for each version).
  If you want to preserve the previous behavior of creating separate PRs, explicitly set `pr-strategy: create` in your workflow:

  ```yaml
  - uses: getsentry/github-workflows/updater@v3
    with:
      # ... other inputs ...
      pr-strategy: create  # Add this to preserve previous behavior
  ```

  In case you have existing open PRs created with the `create` strategy, you will need to remove these old branches
  manually as the new name would be a prefix of the old PRs, which git doesnt' allow.

- Updater and Danger reusable workflows are now composite actions ([#114](https://github.com/getsentry/github-workflows/pull/114))

  To update your existing Updater workflows:

  ```yaml
  ### Before
    native:
      uses: getsentry/github-workflows/.github/workflows/updater.yml@v2
      with:
        path: scripts/update-sentry-native-ndk.sh
        name: Native SDK
      secrets:
        # If a custom token is used instead, a CI would be triggered on a created PR.
        api-token: ${{ secrets.CI_DEPLOY_KEY }}

  ### After (v3.0)
    native:
      runs-on: ubuntu-latest
      steps:
        - uses: getsentry/github-workflows/updater@v3
          with:
            path: scripts/update-sentry-native-ndk.sh
            name: Native SDK
            api-token: ${{ secrets.CI_DEPLOY_KEY }}
  ```

  **Note**: If you were using SSH deploy keys with the v2 reusable workflow, the v3.0 composite action initially only supported tokens.
  SSH key support was restored in v3.1 ([#134](https://github.com/getsentry/github-workflows/pull/134)). To use SSH keys, update to v3.1+ and use the `ssh-key` input:

  ```yaml
  ### With SSH key (v3.1+)
    native:
      runs-on: ubuntu-latest
      steps:
        - uses: getsentry/github-workflows/updater@v3
          with:
            path: scripts/update-sentry-native-ndk.sh
            name: Native SDK
            ssh-key: ${{ secrets.CI_DEPLOY_KEY }}
  ```

  To update your existing Danger workflows:

  ```yaml
  ### Before
    danger:
      uses: getsentry/github-workflows/.github/workflows/danger.yml@v2

  ### After
    danger:
      runs-on: ubuntu-latest
      steps:
        - uses: getsentry/github-workflows/danger@v3
  ```

### Features

- Updater now supports targeting non-default branches via the new `target-branch` input parameter ([#118](https://github.com/getsentry/github-workflows/pull/118))
- Updater now supports filtering releases by GitHub release title patterns, e.g. to support release channels ([#117](https://github.com/getsentry/github-workflows/pull/117))
- Updater now supports dependencies without changelog files by falling back to git commit messages ([#116](https://github.com/getsentry/github-workflows/pull/116))
- Danger - Improve conventional commit scope handling, and non-conventional PR title support ([#105](https://github.com/getsentry/github-workflows/pull/105))
- Add Proguard artifact endpoint for Android builds in sentry-server ([#100](https://github.com/getsentry/github-workflows/pull/100))
- Updater - Add CMake FetchContent support for automated dependency updates ([#104](https://github.com/getsentry/github-workflows/pull/104))

### Security

- Updater - Prevent script injection vulnerabilities through workflow inputs ([#98](https://github.com/getsentry/github-workflows/pull/98))

### Fixes

- Updater - Fix null reference error when changelog has no existing bullet points ([#125](https://github.com/getsentry/github-workflows/pull/125))
- Updater - Fix bullet-point resolution when plain text precedes bullet points ([#123](https://github.com/getsentry/github-workflows/pull/123))
- Improve changelog generation for non-tagged commits and edge cases ([#115](https://github.com/getsentry/github-workflows/pull/115))
- Use GITHUB_WORKFLOW_REF instead of _workflow_version input parameter to automatically determine workflow script versions ([#109](https://github.com/getsentry/github-workflows/pull/109))

## 2.13.1

### Fixes

- Updater - invalid workflow syntax - reverts recent switch to env vars ([#97](https://github.com/getsentry/github-workflows/pull/97))

## 2.13.0

### Features

- Danger - Changelog checks can now additionally be skipped with a `skip-changelog` label ([#94](https://github.com/getsentry/github-workflows/pull/94))

## 2.12.0

### Features

- Gzip-compressed HTTP requests ([#88](https://github.com/getsentry/github-workflows/pull/88))

### Fixes

- Don't update from a manually-updated prerelease to a latest stable release that is earlier than the prerelease ([#78](https://github.com/getsentry/github-workflows/pull/78))
- Cross-repo links in changelog notes ([#82](https://github.com/getsentry/github-workflows/pull/82))
- Truncate changelog to nearest SemVer even if actual previous version is missing ([#84](https://github.com/getsentry/github-workflows/pull/84))

## 2.11.0

### Features

- Add support for prettier-ignore notes on `CHANGELOG.md` ([#75](https://github.com/getsentry/github-workflows/pull/75))

Example of notes before `## Unreleased` Header on `CHANGELOG.md`

<!-- prettier-ignore-start -->
> [!IMPORTANT]
> If you are upgrading to the `1.x` versions of the Sentry SDK from `0.x` or below,
> make sure you follow our [migration guide](https://docs.sentry.io/platforms/SDK/migration/) first.
<!-- prettier-ignore-end -->

## 2.10.0

### Changes

- Remove `octokit/request-action` dependency in favor of using `gh api` ([#74](https://github.com/getsentry/github-workflows/pull/74))

### Fixes

- Bump updater action dependency to fix an issue when creating/updating a PR ([#71](https://github.com/getsentry/github-workflows/pull/71))

### Dependencies

- Bump `actions/checkout` from v3 to v4 ([#72](https://github.com/getsentry/github-workflows/pull/72))
- Bump `styfle/cancel-workflow-action` from v0.12.0 to v0.12.1 ([#73](https://github.com/getsentry/github-workflows/pull/73))

## 2.9.1

### Fixes

- Danger - fix pinned action check if the ref is at the end of the file ([#70](https://github.com/getsentry/github-workflows/pull/70))

## 2.9.0

### Fixes

- Danger - recognize PR links based on full URL instead of just the PR number. ([#68](https://github.com/getsentry/github-workflows/pull/68))

### Dependencies

- Bump `danger/danger-js` from v11.1.2 to v11.3.1 ([#59](https://github.com/getsentry/github-workflows/pull/59))

## 2.8.1

### Fixes

- Sentry-CLI integration test - set server script root so assets access works.  ([#63](https://github.com/getsentry/github-workflows/pull/63))

## 2.8.0

### Fixes

- Updater - non-bot commit-checks in PRs for SSH repository URLs (starting with `git@github.com:`) ([#62](https://github.com/getsentry/github-workflows/pull/62))

### Features

- Sentry-CLI integration test action: support envelopes ([#58](https://github.com/getsentry/github-workflows/pull/58))

### Dependencies

- Bump updater action dependencies ([#61](https://github.com/getsentry/github-workflows/pull/61))

## 2.7.0

### Features

- Sentry-CLI integration test action ([#54](https://github.com/getsentry/github-workflows/pull/54))

## 2.6.0

### Features

- Danger - add "github" to the list of whitelisted users for action-pinning check ([#55](https://github.com/getsentry/github-workflows/pull/55))

## 2.5.1

### Fixes

- Updater - exit code in PR commit check if the PR doesn't exist yet ([#51](https://github.com/getsentry/github-workflows/pull/51))

## 2.5.0

### Features

- Updater - don't update existing branches if there are manually added commits ([#50](https://github.com/getsentry/github-workflows/pull/50))
- Danger - ignore "deps" and "test" PR flavors in changelog checks ([#49](https://github.com/getsentry/github-workflows/pull/49))

### Fixes

- Updater - update deprecated actions ([#48](https://github.com/getsentry/github-workflows/pull/48))

## 2.4.0

### Features

- Danger - check that a changelog entry is not added to an already released section ([#44](https://github.com/getsentry/github-workflows/pull/44))

## 2.3.0

### Features

- Updater - add `changelog-entry` option to disable adding a changelog entry ([#43](https://github.com/getsentry/github-workflows/pull/43))

## 2.2.2

### Fixes

- Skip local actions when checking pinned actions in Danger ([#41](https://github.com/getsentry/github-workflows/pull/41))

## 2.2.1

### Fixes

- Support comments when parsing pinned actions in Danger ([#40](https://github.com/getsentry/github-workflows/pull/40))

## 2.2.0

### Features

- Danger - check for that actions are pinned to a commit ([#39](https://github.com/getsentry/github-workflows/pull/39))

## 2.1.1

### Fixes

- Show GitHub annotations when running from forks - can't post a PR comment in that case ([#37](https://github.com/getsentry/github-workflows/pull/37))

## 2.1.0

### Features

- New reusable workflow, `danger.yml`, to check Pull Requests with predefined rules ([#34](https://github.com/getsentry/github-workflows/pull/34))

## 2.0.0

### Changes

- Rename `api_token` secret to `api-token` ([#21](https://github.com/getsentry/github-workflows/pull/21))
- Change changelog target section header from "Features" to "Dependencies" ([#19](https://github.com/getsentry/github-workflows/pull/19))

### Features

- Add `pr-strategy` switch to choose between creating new PRs or updating an existing one ([#22](https://github.com/getsentry/github-workflows/pull/22))
- Add `changelog-section` input setting to specify target changelog section header ([#19](https://github.com/getsentry/github-workflows/pull/19))

### Fixes

- Preserve changelog bullet-point format ([#20](https://github.com/getsentry/github-workflows/pull/20))
- Changelog section parsing when an entry text contains the section name in the text ([#25](https://github.com/getsentry/github-workflows/pull/25))

## 1.0.0

Initial release & subsequent fixes - only major version v1 was kept & overridden for this release.
