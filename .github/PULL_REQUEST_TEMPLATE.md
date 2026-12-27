## Summary

<!-- Briefly describe what this PR changes and why. -->

Fixes #

## Verification

```bash
cargo test --offline --locked --manifest-path src/zen/rust/zen_lite_core/Cargo.toml
node --test scripts/tests/zen_lite_unloader.test.mjs scripts/tests/zen_lite_tokens.test.mjs scripts/tests/zen_lite_cross_platform.test.mjs
npm run tokens -- --check
```

## Checklist

- [ ] I have starred this repository (required by [`.github/workflows/star-check.yml`](.github/workflows/star-check.yml))
- [ ] Changes target `main` and stay focused on a single issue or improvement
- [ ] Relevant `Zen Lite CI` checks pass locally
