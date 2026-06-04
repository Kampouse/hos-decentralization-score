// Cloudflare Pages Function — returns all metrics in one response
// Route: /api/metrics (no sub-path)

const BASE = 'https://stats.houseofstake.org/api/metrics'
const ENDPOINTS = [
  'participation', 'first-time-voters', 'controversy',
  'governance-activation', 'delegation-split', 'growth',
  'lock-value', 'top-wallets', 'voting-power', 'voting-power-distribution'
]

export const onRequest = async () => {
  try {
    const results = await Promise.all(
      ENDPOINTS.map(e =>
        fetch(`${BASE}/${e}`).then(r => {
          if (!r.ok) throw new Error(`${e}: ${r.status}`)
          return r.json()
        })
      )
    )
    const data = {}
    ENDPOINTS.forEach((e, i) => { data[e] = results[i] })
    return new Response(JSON.stringify(data), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300',
      },
    })
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    })
  }
}
