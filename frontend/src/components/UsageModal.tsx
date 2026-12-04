import { useEffect, useState } from 'react'
import Modal from './Modal'
import Dropdown from './Dropdown'
import { getUsage, UsageReport, UsageRow } from '../services/api'
import { getErrorMessage } from '../utils/errors'
import './Usage.css'

const usd = (n: number) => (n === 0 ? '$0.00' : n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`)
const num = (n: number) => n.toLocaleString()
const tok = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${(n / 1e3).toFixed(0)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n))
const shortDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

const Cost = ({ r }: { r: UsageRow }) => (
  <>{usd(r.costUsd)}{r.unpricedRequests > 0 && <span className="u-star" title={`${r.unpricedRequests} request(s) use a model without a known price and are not included in this cost`}>*</span>}</>
)

interface Item { key: string; label: string; r: UsageRow }

const Breakdown = ({ title, hint, items }: { title: string; hint?: string; items: Item[] }) => {
  if (items.length === 0) return null
  const max = Math.max(1e-9, ...items.map((i) => i.r.costUsd))
  return (
    <section className="u-card">
      <header><h4>{title}</h4>{hint && <span>{hint}</span>}</header>
      <table>
        <colgroup><col /><col className="c-num" /><col className="c-tok" /><col className="c-cost" /></colgroup>
        <thead><tr><th>Name</th><th className="r">Requests</th><th className="r">Tokens in / out</th><th className="r">Cost</th></tr></thead>
        <tbody>
          {items.map(({ key, label, r }) => (
            <tr key={key}>
              <td title={label}><span className="u-name">{label}</span><span className="u-share" style={{ width: `${(r.costUsd / max) * 100}%` }} /></td>
              <td className="r">{num(r.requests)}</td>
              <td className="r">{tok(r.inputTokens)} / {tok(r.outputTokens)}</td>
              <td className="r u-cost"><Cost r={r} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

const UsageModal = ({ chatTitles, onClose }: { chatTitles: Record<string, string>; onClose: () => void }) => {
  const [days, setDays] = useState(30)
  const [data, setData] = useState<UsageReport | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setData(null); setError(null)
    getUsage(days).then(setData).catch((e) => setError(getErrorMessage(e, 'Could not load usage.')))
  }, [days])

  const maxDay = Math.max(1e-9, ...(data?.byDay.map((d) => d.costUsd) || [0]))
  const empty = data && data.total.requests === 0

  return (
    <Modal title="Usage & cost" onClose={onClose} size="lg">
      <div className="usage">
        <div className="u-bar">
          {data ? <span className="u-scope">{data.scope === 'all' ? 'All users · admin view' : 'Your usage'}</span> : <span />}
          <Dropdown label="Period" value={days} onChange={setDays} options={[{ value: 7, label: 'Last 7 days' }, { value: 30, label: 'Last 30 days' }, { value: 90, label: 'Last 90 days' }]} />
        </div>

        {error && <div className="gate-error" role="alert">{error}</div>}
        {!data && !error && <div className="u-skel" aria-label="Loading usage"><span /><span /><span /><span /></div>}
        {empty && <div className="u-empty"><strong>No usage yet</strong><span>Send a message and it will show up here.</span></div>}

        {data && !empty && (
          <>
            <div className="u-tiles">
              <div className="u-tile accent"><span>Estimated cost</span><b><Cost r={data.total} /></b></div>
              <div className="u-tile"><span>Requests</span><b>{num(data.total.requests)}</b></div>
              <div className="u-tile"><span>Input tokens</span><b>{tok(data.total.inputTokens)}</b></div>
              <div className="u-tile"><span>Output tokens</span><b>{tok(data.total.outputTokens)}</b></div>
            </div>

            <section className="u-card">
              <header><h4>Cost per day</h4><span>peak {usd(maxDay === 1e-9 ? 0 : maxDay)}</span></header>
              <div className="u-chart" role="img" aria-label="Cost per day">
                {data.byDay.map((d) => (
                  <div key={d.day} className="u-col" title={`${shortDay(d.day)}: ${usd(d.costUsd)} · ${d.requests} requests`}>
                    <div className="u-bar-fill" style={{ height: `${Math.max(3, (d.costUsd / maxDay) * 100)}%` }} />
                  </div>
                ))}
              </div>
              <div className="u-axis"><span>{shortDay(data.byDay[0].day)}</span><span>{shortDay(data.byDay[data.byDay.length - 1].day)}</span></div>
            </section>

            <Breakdown title="By chat" hint="your chats" items={data.byChat.map((r) => ({ key: r.chatId, label: chatTitles[r.chatId] || 'Deleted chat', r }))} />
            <Breakdown title="By model" items={data.byModel.map((r) => ({ key: r.model, label: r.model, r }))} />

            <details className="u-foot">
              <summary>How costs are estimated</summary>
              <p>Costs use list prices (USD per 1M tokens) for: {data.pricedModels.join(', ')}. Requests to other models are counted in tokens but not in cost, and are marked <b>*</b>. Add prices with <code>PRICES_JSON</code> in <code>backend/.env</code>.</p>
            </details>
          </>
        )}
      </div>
    </Modal>
  )
}

export default UsageModal
