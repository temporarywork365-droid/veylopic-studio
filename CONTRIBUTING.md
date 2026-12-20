# Contributing to Veylopic Studio

Thank you for contributing! We welcome bug reports, provider adapters, safe built-in tools, workflow node handlers, and documentation improvements.

## Local Development

```bash
npm ci
npm run setup
npm run dev
```

## Checks Before Submitting a PR

```bash
npm run lint
npm test
npm run build
npm run test:browser
```

Please keep new tools free of `eval`, arbitrary shell execution, or unguarded outbound fetches.
