import { useState, useEffect } from 'react'

const API = 'https://stats.houseofstake.org/api/metrics'

// ──────────────────────────────────────────────
// Research-Backed Decentralization Metrics
// ──────────────────────────────────────────────

/**
 * 1. Gini Coefficient
 * Standard inequality measure (0 = equal, 1 = max inequality)
 * Source: Zhang et al. 2021, Fritsch et al. 2022
 * Input: array of VP values per wallet
 */
function calcGini(vpValues) {
  const sorted = [...vpValues].sort((a, b) => a - b)
  const n = sorted.length
  if (n === 0) return 0
  const sum = sorted.reduce((a, b) => a + b, 0)
  if (sum === 0) return 0
  // G = (Σ (2i - n - 1) * x_i) / (n * Σ x_i)
  let num = 0
  for (let i = 0; i < n; i++) {
    num += (2 * (i + 1) - n - 1) * sorted[i]
  }
  const gini = num / (n * sum)
  return gini // 0-1, higher = more unequal
}

/**
 * 2. Herfindahl-Hirschman Index (HHI)
 * Market concentration measure (0 = distributed, 10000 = monopoly)
 * Source: US DOJ, Optimism governance, DAO scoring platforms
 * Input: array of market shares as percentages (0-100)
 */
function calcHHI(shares) {
  return shares.reduce((sum, s) => sum + s * s, 0)
}

/**
 * 3. Shannon Entropy
 * Information diversity measure
 * Source: Zhang et al. 2021, "SoK: Blockchain Decentralization"
 * Input: array of probabilities (must sum to 1)
 * Returns raw entropy; normalize by ln(n) for 0-1 score
 */
function calcShannon(probabilities) {
  let h = 0
  for (const p of probabilities) {
    if (p > 0) h -= p * Math.log(p)
  }
  return h
}

/**
 * 4. Nakamoto Coefficient
 * Min entities to control >50%
 * Source: Srinivasan 2017
 * Already provided by API
 */

/**
 * 5. Voting-Bloc Entropy (VBE) — Partial Proxy
 * Measures vote outcome entropy across proposals
 * Source: Fábrega et al. 2025 (arXiv:2509.22620)
 * We approximate using for/against/abstain VP distributions per proposal
 */
function calcVBEProxy(controversy, participation) {
  if (!controversy || controversy.length === 0) return { raw: 0, normalized: 0 }
  let totalEntropy = 0
  for (const prop of controversy) {
    const forVP = parseFloat(prop.forVP) || 0
    const againstVP = parseFloat(prop.againstVP) || 0
    const abstainVP = parseFloat(prop.abstainVP) || 0
    const total = forVP + againstVP + abstainVP
    if (total === 0) continue
    // Entropy of the vote split
    const probs = [forVP / total, againstVP / total, abstainVP / total].filter(p => p > 0)
    const h = -probs.reduce((sum, p) => sum + p * Math.log(p), 0)
    // Max entropy for 3 outcomes = ln(3) ≈ 1.099
    totalEntropy += h
  }
  const avgEntropy = totalEntropy / controversy.length
  const maxEntropy = Math.log(3) // ln(3)
  const normalized = (avgEntropy / maxEntropy) * 100
  return { raw: avgEntropy, normalized }
}

/**
 * 6. Participation Gap
 * Ratio of count-based to VP-based participation
 * Source: Derived from DAO governance literature (DAO apathy studies)
 * 1.0 = perfect (small holders vote as much as whales)
 */
function calcParticipationGap(participation) {
  if (!participation || participation.length === 0) return { ratio: 0, score: 0 }
  const latest = participation[participation.length - 1]
  const countPart = parseFloat(latest.countParticipationRate)
  const vpPart = parseFloat(latest.vpParticipationRate)
  const ratio = vpPart > 0 ? countPart / vpPart : 0
  // Score: ratio of 1.0 = 100, ratio of 0 = 0
  const score = Math.min(100, ratio * 100)
  return { ratio, score, countPart, vpPart }
}

// ── Score normalizers ──

function giniToScore(gini) {
  // Invert: 0 inequality = 100 score, 1 inequality = 0 score
  return Math.round((1 - gini) * 100)
}

function hhiToScore(hhi) {
  // DOJ scale: <1500 competitive, 1500-2500 moderate, >2500 concentrated
  // Normalize: 0 HHI = 100 score, 10000 HHI = 0 score
  return Math.round(Math.max(0, (10000 - hhi) / 10000 * 100))
}

function nakamotoToScore(n) {
  // No hard cap in literature; practical DAO range is 1-50
  // Map: 1=0, 10=40, 25+=100
  return Math.min(100, Math.round((n / 25) * 100))
}

function entropyToScore(rawEntropy, n) {
  // Normalize by max possible entropy (ln(n))
  const maxEntropy = Math.log(n)
  if (maxEntropy === 0) return 0
  return Math.round((rawEntropy / maxEntropy) * 100)
}

// ── Color helpers ──

function colorFor(score) {
  if (score >= 60) return '#22c55e'
  if (score >= 40) return '#eab308'
  if (score >= 20) return '#f97316'
  return '#ef4444'
}

function gradeFor(score) {
  if (score >= 70) return { text: 'Decentralized', bg: 'rgba(34,197,94,0.15)', color: '#22c55e' }
  if (score >= 45) return { text: 'Moderate', bg: 'rgba(234,179,8,0.15)', color: '#eab308' }
  if (score >= 25) return { text: 'Concentrated', bg: 'rgba(249,115,22,0.15)', color: '#f97316' }
  return { text: 'Highly Concentrated', bg: 'rgba(239,68,68,0.15)', color: '#ef4444' }
}

// ── Components ──

function ScoreRing({ score }) {
  const c = colorFor(score)
  const r = 85
  const circumference = 2 * Math.PI * r
  const offset = circumference - (score / 100) * circumference
  return (
    <div className="score-ring">
      <svg width="200" height="200">
        <circle cx="100" cy="100" r={r} fill="none" stroke="#1e1e2e" strokeWidth="12" />
        <circle
          cx="100" cy="100" r={r} fill="none" stroke={c} strokeWidth="12"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 1.5s ease' }}
        />
      </svg>
      <div className="score-number" style={{ color: c }}>{score}</div>
    </div>
  )
}

function MetricCard({ icon, name, score, raw, formula, source, metrics, note }) {
  const c = colorFor(score)
  return (
    <div className="pillar">
      <div className="pillar-header">
        <div className="pillar-name">{icon} {name}</div>
        <div className="pillar-score" style={{ color: c }}>{score}</div>
      </div>
      <div className="pillar-bar">
        <div className="pillar-fill" style={{ width: score + '%', background: c }} />
      </div>
      {note && <div className="pillar-note">{note}</div>}
      <div className="pillar-metrics">
        {metrics.map((m, i) => (
          <span key={i} className="metric-chip">{m.label}: <strong>{m.value}</strong></span>
        ))}
      </div>
      <div className="pillar-source">
        <span className="raw-value">Raw: {raw}</span>
        {source && <a href={source.url} target="_blank" rel="noopener">{source.name}</a>}
      </div>
    </div>
  )
}

function ControversyBar({ score }) {
  const width = Math.min(100, score)
  const c = colorFor(score === 0 ? 10 : score)
  return (
    <>
      <span className="controversy-bar" style={{ width: width + 'px', background: c }} />
      {score.toFixed(1)}
    </>
  )
}

// ── Main App ──

export default function App() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    const endpoints = [
      'participation', 'first-time-voters', 'controversy',
      'governance-activation', 'delegation-split', 'growth',
      'lock-value', 'top-wallets', 'voting-power', 'voting-power-distribution'
    ]
    fetch('/api/metrics')
      .then(r => r.json())
      .then(all => {
        const d = {}
        endpoints.forEach(e => d[e] = all[e])
        setData(d)
      })
      .catch(() => {
        Promise.all(endpoints.map(e =>
          fetch(`${API}/${e}`).then(r => r.json())
        )).then(results => {
          const d = {}
          endpoints.forEach((e, i) => d[e] = results[i])
          setData(d)
        }).catch(e => setError(e.message))
      })
  }, [])

  if (error) return (
    <div className="hero">
      <h1>🏛️ House of Stake — Decentralization Score</h1>
      <div style={{ color: '#ef4444', marginTop: 20 }}>Failed to load: {error}</div>
    </div>
  )
  if (!data) return (
    <div className="loading">
      <div className="spinner" />
      <div>Loading House of Stake metrics...</div>
    </div>
  )

  // ── Extract wallet data ──
  const wallets = data['top-wallets'].wallets
  const totalVP = data['top-wallets'].totalVP
  const vp = data['voting-power']
  const dist = data['voting-power-distribution']
  const n = dist.totalWallets

  // VP values for all known wallets (top 50 = 99.96% of VP)
  const vpValues = wallets.map(w => w.vp)
  const shares = wallets.map(w => w.pctOfTotal)

  // ── Calculate 6 research-backed metrics ──

  // 1. Gini
  const gini = calcGini(vpValues)
  const giniScore = giniToScore(gini)

  // 2. HHI
  const hhi = calcHHI(shares)
  const hhiScore = hhiToScore(hhi)

  // 3. Nakamoto
  const nakamoto = vp.delegatesForSimpleMajority
  const nakamotoScore = nakamotoToScore(nakamoto)

  // 4. Shannon Entropy
  const probs = wallets.map(w => w.vp / totalVP)
  const entropyRaw = calcShannon(probs)
  const entropyScore = entropyToScore(entropyRaw, wallets.length)

  // 5. VBE Proxy
  const vbe = calcVBEProxy(data['controversy'], data['participation'])

  // 6. Participation Gap
  const gap = calcParticipationGap(data['participation'])

  // ── Composite (weighted average, equal weights) ──
  const composite = Math.round(
    (giniScore + hhiScore + nakamotoScore + entropyScore + vbe.normalized + gap.score) / 6
  )
  const grade = gradeFor(composite)

  // DOJ classification for HHI
  const hhiLabel = hhi < 1500 ? 'Competitive' : hhi < 2500 ? 'Moderately Concentrated' : 'Highly Concentrated'
  const hhiColor = hhi < 1500 ? '#22c55e' : hhi < 2500 ? '#eab308' : '#ef4444'

  // Entropy interpretation
  const maxEntropy50 = Math.log(50) // max for 50 wallets
  const entropyPct = (entropyRaw / maxEntropy50 * 100).toFixed(1)

  return (
    <div className="container">
      <div className="hero">
        <h1>🏛️ House of Stake — Decentralization Score</h1>
        <div className="subtitle">Composite index using peer-reviewed decentralization metrics</div>
        <ScoreRing score={composite} />
        <div className="score-label">/ 100</div>
        <div className="score-grade" style={{ background: grade.bg, color: grade.color }}>
          {grade.text}
        </div>
        <div className="methodology-note">
          Equal-weighted composite of 6 research-backed metrics · Data from top 50 wallets ({((wallets.reduce((s,w) => s + w.vp, 0) / totalVP) * 100).toFixed(2)}% of VP)
        </div>
      </div>

      <div className="section-title">Research-Backed Metrics</div>
      <div className="pillars">
        <MetricCard
          icon="📐"
          name="Gini Coefficient"
          score={giniScore}
          raw={gini.toFixed(4)}
          source={{ name: 'Zhang et al. 2021', url: 'https://arxiv.org/pdf/2101.10699' }}
          note="0 = equal distribution, 1 = max inequality. Standard inequality measure from economics."
          metrics={[
            { label: 'Gini', value: gini.toFixed(4) },
            { label: 'Wallets', value: wallets.length },
            { label: 'Interpretation', value: gini > 0.9 ? 'Extreme inequality' : gini > 0.7 ? 'High inequality' : 'Moderate' },
          ]}
        />

        <MetricCard
          icon="📊"
          name="Herfindahl-Hirschman Index"
          score={hhiScore}
          raw={hhi.toLocaleString()}
          source={{ name: 'US DOJ / DAO Gov', url: 'https://gov.optimism.io/t/measuring-the-concentration-of-power-in-the-collective/8956' }}
          note={`Scale: 0–10,000. ${hhiLabel}.`}
          metrics={[
            { label: 'HHI', value: hhi.toLocaleString() },
            { label: 'Classification', value: hhiLabel },
            { label: 'DOJ Threshold', value: '≥2,500 = Concentrated' },
          ]}
        />

        <MetricCard
          icon="🎯"
          name="Nakamoto Coefficient"
          score={nakamotoScore}
          raw={String(nakamoto)}
          source={{ name: 'Srinivasan 2017', url: 'https://news.earn.com/quantifying-decentralization-e39db233c28e' }}
          note="Min wallets to control >50% of VP. Higher = more resilient to collusion."
          metrics={[
            { label: 'Simple Majority', value: `${nakamoto} wallets` },
            { label: 'Supermajority', value: `${vp.delegatesForSupermajority} wallets` },
            { label: 'Total VP', value: Math.round(totalVP).toLocaleString() },
          ]}
        />

        <MetricCard
          icon="🔮"
          name="Shannon Entropy"
          score={entropyScore}
          raw={`${entropyRaw.toFixed(4)} (max ln(${wallets.length})=${Math.log(wallets.length).toFixed(4)})`}
          source={{ name: 'Zhang et al. 2021', url: 'https://arxiv.org/pdf/2101.10699' }}
          note="Information diversity. Higher = less predictable = more decentralized."
          metrics={[
            { label: 'Entropy H', value: entropyRaw.toFixed(4) },
            { label: 'Max Possible', value: Math.log(wallets.length).toFixed(4) },
            { label: '% of Max', value: entropyPct + '%' },
          ]}
        />

        <MetricCard
          icon="🗳️"
          name="Voting-Bloc Entropy (Proxy)"
          score={Math.round(vbe.normalized)}
          raw={vbe.raw.toFixed(4)}
          source={{ name: 'Fábrega et al. 2025 (VBE)', url: 'https://arxiv.org/abs/2509.22620' }}
          note="Vote outcome entropy across proposals. Measures whether voting blocs form. Proxy — true VBE needs per-wallet vote data."
          metrics={[
            { label: 'Avg Vote Entropy', value: vbe.raw.toFixed(4) },
            { label: 'Max (ln 3)', value: Math.log(3).toFixed(4) },
            { label: 'Normalized', value: vbe.normalized.toFixed(1) + '%' },
          ]}
        />

        <MetricCard
          icon="👥"
          name="Participation Gap"
          score={Math.round(gap.score)}
          raw={gap.ratio.toFixed(4)}
          source={{ name: 'DAO Apathy Studies', url: 'https://www.mdpi.com/2076-3387/13/11/241' }}
          note="Count participation ÷ VP participation. 100% = small holders vote as much as whales."
          metrics={[
            { label: 'Count Turnout', value: gap.countPart?.toFixed(1) + '%' },
            { label: 'VP Turnout', value: gap.vpPart?.toFixed(1) + '%' },
            { label: 'Gap Ratio', value: gap.ratio.toFixed(3) },
          ]}
        />
      </div>

      <div className="section-title">Score Comparison</div>
      <div className="data-card">
        <table className="proposals-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>Score</th>
              <th>Raw Value</th>
              <th>Scale</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>📐 Gini Coefficient</td>
              <td style={{ color: colorFor(giniScore) }}>{giniScore}</td>
              <td>{gini.toFixed(4)}</td>
              <td>0–1 (inverted)</td>
              <td>Zhang et al. 2021</td>
            </tr>
            <tr>
              <td>📊 HHI</td>
              <td style={{ color: colorFor(hhiScore) }}>{hhiScore}</td>
              <td>{hhi.toLocaleString()}</td>
              <td style={{ color: hhiColor }}>{hhiLabel}</td>
              <td>DOJ standard</td>
            </tr>
            <tr>
              <td>🎯 Nakamoto Coefficient</td>
              <td style={{ color: colorFor(nakamotoScore) }}>{nakamotoScore}</td>
              <td>{nakamoto}</td>
              <td>wallets</td>
              <td>Srinivasan 2017</td>
            </tr>
            <tr>
              <td>🔮 Shannon Entropy</td>
              <td style={{ color: colorFor(entropyScore) }}>{entropyScore}</td>
              <td>{entropyRaw.toFixed(4)}</td>
              <td>H / ln(n)</td>
              <td>Zhang et al. 2021</td>
            </tr>
            <tr>
              <td>🗳️ VBE (Proxy)</td>
              <td style={{ color: colorFor(vbe.normalized) }}>{Math.round(vbe.normalized)}</td>
              <td>{vbe.raw.toFixed(4)}</td>
              <td>0 – ln(3)</td>
              <td>Fábrega et al. 2025</td>
            </tr>
            <tr>
              <td>👥 Participation Gap</td>
              <td style={{ color: colorFor(gap.score) }}>{Math.round(gap.score)}</td>
              <td>{gap.ratio.toFixed(4)}</td>
              <td>0–1 ratio</td>
              <td>DAO governance lit</td>
            </tr>
            <tr style={{ borderTop: '2px solid #2e2e3e' }}>
              <td><strong>Composite (Equal Weight)</strong></td>
              <td style={{ color: colorFor(composite), fontSize: '1.2rem' }}><strong>{composite}</strong></td>
              <td colSpan={3}><strong>{grade.text}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="section-title">Proposal Vote Splits (VBE Source Data)</div>
      <div className="data-card">
        <table className="proposals-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Title</th>
              <th>For VP</th>
              <th>Against VP</th>
              <th>Abstain VP</th>
              <th>Vote Entropy</th>
              <th>Controversy</th>
              <th>Approval</th>
            </tr>
          </thead>
          <tbody>
            {data['controversy'].map((p, i) => {
              const forVP = parseFloat(p.forVP)
              const againstVP = parseFloat(p.againstVP)
              const abstainVP = parseFloat(p.abstainVP)
              const total = forVP + againstVP + abstainVP
              const probs3 = [forVP/total, againstVP/total, abstainVP/total].filter(x => x > 0)
              const voteH = -probs3.reduce((s, p) => s + p * Math.log(p), 0)
              const voteHPct = (voteH / Math.log(3) * 100).toFixed(1)
              return (
                <tr key={i}>
                  <td>{p.label}</td>
                  <td style={{ maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {p.title}
                  </td>
                  <td style={{ color: '#22c55e' }}>{forVP.toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                  <td style={{ color: '#ef4444' }}>{againstVP.toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                  <td style={{ color: '#71717a' }}>{abstainVP.toLocaleString(undefined, {maximumFractionDigits: 0})}</td>
                  <td>
                    <span className="controversy-bar" style={{ width: parseFloat(voteHPct) + 'px', background: colorFor(parseFloat(voteHPct)) }} />
                    {voteHPct}%
                  </td>
                  <td><ControversyBar score={parseFloat(p.controversyScore)} /></td>
                  <td>{parseFloat(p.approvalRate).toFixed(1)}%</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="section-title">Top 20 Wallets (Concentration Source Data)</div>
      <div className="data-card">
        <div className="wallets-grid">
          {wallets.slice(0, 20).map(w => (
            <div key={w.rank} className="wallet-item">
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.8rem' }}>#{w.rank}</div>
                <div className="wallet-addr">{w.address}</div>
              </div>
              <div className="wallet-pct">{w.pctOfTotal.toFixed(2)}%</div>
            </div>
          ))}
        </div>
      </div>

      <div className="footer">
        Metrics computed using peer-reviewed formulas from blockchain decentralization literature ·
        Data from <a href="https://stats.houseofstake.org/api/openapi" target="_blank" rel="noopener">House of Stake Stats API</a> ·
        Top 50 wallets used ({((wallets.reduce((s,w) => s + w.vp, 0) / totalVP) * 100).toFixed(2)}% of total VP) ·
        <a href="https://arxiv.org/pdf/2101.10699" target="_blank" rel="noopener"> Zhang et al. 2021</a> ·
        <a href="https://arxiv.org/abs/2509.22620" target="_blank" rel="noopener"> Fábrega et al. 2025</a>
      </div>
    </div>
  )
}
