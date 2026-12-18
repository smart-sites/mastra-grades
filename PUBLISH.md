# Publishing @gradescom/mastra

npm trusted publishing (no stored token, with provenance) can only be attached to a package that already exists,
so the first release is manual. Everything after that is a tag push.

The package is scoped to the `@gradescom` npm organization (the same scope as `@gradescom/nuxt` and
`@gradescom/piece-grades`); the repository is `smart-sites/mastra-grades`.

## One time

1. Check out the repo at the commit to release and run the tests:
   ```sh
   npm ci && npm test
   npm pack --dry-run        # builds dist/ (prepack) and should list only dist/, README.md, LICENSE, package.json
   ```
2. Sign in and publish the first version by hand (security key):
   ```sh
   npm publish --access public --provenance=false --auth-type=web
   ```
   (`prepack` builds `dist/` first. `--provenance=false` because provenance needs a CI runner; the later releases
   from GitHub Actions carry it.)
3. On npmjs.com open the package > Settings > Trusted Publisher > GitHub Actions, and enter:
   - Organization or user: `smart-sites`
   - Repository: `mastra-grades`
   - Workflow filename: `publish.yml`
   - Environment name: `npm`
4. The GitHub environment `npm` already exists in the repo (Settings > Environments). No secrets are needed.
5. Optional but recommended: in the package's Settings > Publishing access choose "Require two-factor
   authentication and disallow tokens".

## Every later release

```sh
npm version patch        # or minor / major; this commits and creates the vX.Y.Z tag
git push --follow-tags
```

The `Publish` workflow checks the tag matches `package.json`, runs the tests (which build `dist/`) and publishes
with provenance. Keep `VERSION` in `src/index.ts` (sent in the User-Agent) in step with `package.json`.

## Mastra docs listing (mastra.ai/docs Integrations > Tools), only after the package is on npm

mastra-ai/mastra does not accept pull requests from outside contributors (CONTRIBUTING.md: "disabled pull requests
for outside contributors"); new integrations go through the "Integration Request" issue form. The issue text is in
`docs/mastra-integration-issue.md` and points to a ready docs page in their format (`docs/grades.mdx`). File it
after the first publish:

```sh
gh issue create --repo mastra-ai/mastra --title "[INTEGRATION] Grades.com review tools (@gradescom/mastra)" --label integration --label enhancement --body-file docs/mastra-integration-issue.md
```

If `--label` is refused for a non-member, run it again without the two `--label` flags (the form adds them).
