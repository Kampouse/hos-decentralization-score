# House of Stake — Decentralization Score

Live dashboard computing real-time decentralization metrics for the NEAR Protocol's House of Stake governance system.

**Live:** https://hos-decentralization-score.pages.dev/

## Metrics

Uses 6 peer-reviewed decentralization metrics:

| Metric | Source |
|---|---|
| Gini Coefficient | Zhang et al. 2021 |
| Herfindahl-Hirschman Index (HHI) | US DOJ standard |
| Nakamoto Coefficient | Srinivasan 2017 |
| Shannon Entropy | Zhang et al. 2021 |
| Voting-Bloc Entropy (Proxy) | Fábrega et al. 2025 |
| Participation Gap | DAO governance literature |

## Data

All data fetched live from the [House of Stake Stats API](https://stats.houseofstake.org/api/openapi).

## Tech Stack

- React + Vite
- Cloudflare Pages (deployment)
- Cloudflare Pages Functions (API proxy)
- No backend — fully client-side computation

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npx wrangler pages deploy dist --project-name=hos-decentralization-score
```

## License

MIT
