// Cloudflare Pages Functions — proxies all HoS metric endpoints
// Routes: /api/metrics/:endpoint

const BASE = 'https://stats.houseofstake.org/api/metrics'

export const onRequest = async ({ params }) => {
  const endpoint = params.endpoint
  const url = `${BASE}/${endpoint}`

  const res = await fetch(url, {
    headers: { 'Accept': 'application/json' },
  })

  if (!res.ok) {
    return new Response(JSON.stringify({ error: `Upstream ${res.status}` }), {
      status: res.status,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  const data = await res.json()
  return new Response(JSON.stringify(data), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300', // 5 min cache at edge
    },
  })
}
