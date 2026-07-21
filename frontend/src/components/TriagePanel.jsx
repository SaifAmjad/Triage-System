import { startTransition, useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  List,
  Progress,
  Space,
  Tag,
  Typography,
  message,
} from 'antd'

const { Paragraph, Text, Title } = Typography
const { TextArea } = Input

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const TRIAGE_URL = API_BASE_URL ? `${API_BASE_URL}/triage` : '/triage'

function clampSimilarity(value) {
  const numericValue = Number(value)

  if (Number.isNaN(numericValue)) {
    return 0
  }

  return Math.max(0, Math.min(numericValue, 1))
}

function formatSimilarity(value) {
  return `${Math.round(clampSimilarity(value) * 100)}%`
}

function normalizeTickets(items) {
  if (!Array.isArray(items)) {
    return []
  }

  return items.slice(0, 5).map((item, index) => ({
    id: item?.id ?? `match-${index}`,
    subject: item?.subject ?? 'Untitled ticket',
    resolution: item?.resolution ?? 'No resolution text returned.',
    similarity: clampSimilarity(item?.similarity),
  }))
}

function countWords(value) {
  return value.trim() ? value.trim().split(/\s+/).length : 0
}

function getErrorMessage(error) {
  if (error instanceof Error && error.message) {
    return error.message
  }

  return 'Triage failed. Please try again.'
}

async function parseTriageError(response) {
  try {
    const payload = await response.json()

    if (typeof payload?.detail === 'string' && payload.detail.trim()) {
      return payload.detail
    }
  } catch {
    // Fall back to a generic message when the response body is not JSON.
  }

  return `Triage failed with status ${response.status}.`
}

function SectionHeader({ eyebrow, title, description, extra = null }) {
  return (
    <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          {eyebrow}
        </p>
        <Title level={4} className="!mb-2 !text-slate-950">
          {title}
        </Title>
        <Paragraph className="!m-0 !text-slate-600">{description}</Paragraph>
      </div>
      {extra}
    </div>
  )
}

function TriagePanel() {
  const [ticketText, setTicketText] = useState('')
  const [draftReply, setDraftReply] = useState('')
  const [similarTickets, setSimilarTickets] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [isApproved, setIsApproved] = useState(false)
  const [messageApi, contextHolder] = message.useMessage()

  const canTriage = ticketText.trim().length > 0 && !isLoading
  const hasResults = similarTickets.length > 0 || draftReply.trim().length > 0
  const ticketWordCount = useMemo(() => countWords(ticketText), [ticketText])
  const draftWordCount = useMemo(() => countWords(draftReply), [draftReply])
  const topSimilarity = similarTickets.length
    ? Math.max(...similarTickets.map((ticket) => ticket.similarity))
    : 0

  const matchSummary = useMemo(() => {
    if (!similarTickets.length) {
      return 'Waiting for results'
    }

    return `${similarTickets.length} matches`
  }, [similarTickets])

  async function handleTriage() {
    if (!ticketText.trim()) {
      setErrorMessage('Paste a ticket before running triage.')
      return
    }

    setIsLoading(true)
    setErrorMessage('')
    setIsApproved(false)

    try {
      const response = await fetch(TRIAGE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ticket_text: ticketText.trim(),
        }),
      })

      if (!response.ok) {
        throw new Error(await parseTriageError(response))
      }

      const payload = await response.json()

      startTransition(() => {
        setSimilarTickets(normalizeTickets(payload?.similar_tickets))
        setDraftReply(typeof payload?.draft_reply === 'string' ? payload.draft_reply : '')
      })
    } catch (error) {
      setSimilarTickets([])
      setDraftReply('')
      setErrorMessage(getErrorMessage(error))
    } finally {
      setIsLoading(false)
    }
  }

  function handleApprove() {
    setIsApproved(true)
    messageApi.success('Draft reply approved and ready for handoff.')
  }

  return (
    <>
      {contextHolder}
      <section className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_360px]">
        <div className="flex flex-col gap-6">
          <Card
            bordered={false}
            className="rounded-[28px] border border-white/70 bg-white/78 shadow-[0_18px_60px_rgba(15,23,42,0.08)] backdrop-blur-xl"
            styles={{ body: { padding: 24 } }}
          >
            <SectionHeader
              eyebrow="Incoming"
              title="Customer ticket"
              description="Paste the raw ticket content here, then run triage against the backend."
              extra={
                <Tag className="!m-0 rounded-full border-0 bg-cyan-50 px-3 py-1 text-cyan-700">
                  {ticketWordCount} words
                </Tag>
              }
            />

            <TextArea
              value={ticketText}
              onChange={(event) => setTicketText(event.target.value)}
              placeholder="Paste the customer ticket here..."
              autoSize={{ minRows: 10, maxRows: 18 }}
              className="rounded-2xl !border-slate-300/70 !bg-white !px-4 !py-3.5 !text-[0.98rem] !leading-7 shadow-none transition hover:!border-slate-400 focus:!border-cyan-400 focus:!shadow-[0_0_0_4px_rgba(34,211,238,0.12)]"
            />

            <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <Space size={12} wrap>
                <Button
                  type="primary"
                  size="large"
                  onClick={handleTriage}
                  loading={isLoading}
                  disabled={!canTriage}
                  className="!h-11 rounded-full !border-0 !bg-slate-950 text-white! px-6 !shadow-[0_12px_30px_rgba(15,23,42,0.16)] hover:!bg-cyan-700"
                >
                  Triage
                </Button>
               
              </Space>

              <Text className="!text-sm !text-slate-500">
                Retrieves the five closest resolved tickets.
              </Text>
            </div>
          </Card>

          {errorMessage ? (
            <Alert
              type="error"
              showIcon
              message={errorMessage}
              className="rounded-2xl border border-rose-200 bg-rose-50"
            />
          ) : null}

          <Card
            bordered={false}
            className="rounded-[28px] border border-white/70 bg-white/78 shadow-[0_18px_60px_rgba(15,23,42,0.08)] backdrop-blur-xl"
            styles={{ body: { padding: 24 } }}
          >
            <SectionHeader
              eyebrow="Draft"
              title="Reply editor"
              description="The generated draft appears here and can be edited before approval."
              extra={
                <div className="flex flex-wrap gap-2">
                  <Tag className="!m-0 rounded-full border-0 bg-slate-100 px-3 py-1 text-slate-600">
                    {draftWordCount} words
                  </Tag>
                  <Tag
                    className={`!m-0 rounded-full border-0 px-3 py-1 ${
                      isApproved
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {isApproved ? 'Approved' : 'Needs review'}
                  </Tag>
                </div>
              }
            />

            <TextArea
              value={draftReply}
              onChange={(event) => {
                setDraftReply(event.target.value)
                setIsApproved(false)
              }}
              placeholder="Run triage to generate a draft reply."
              autoSize={{ minRows: 10, maxRows: 18 }}
              className="rounded-2xl !border-slate-300/70 !bg-white !px-4 !py-3.5 !text-[0.98rem] !leading-7 shadow-none transition hover:!border-slate-400 focus:!border-emerald-400 focus:!shadow-[0_0_0_4px_rgba(52,211,153,0.12)]"
            />

            <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <Space size={12} wrap>
                <Button
                  size="large"
                  disabled={!draftReply.trim()}
                  onClick={handleApprove}
                  className="!h-11 rounded-full border-slate-300 px-6 font-medium text-slate-700 hover:!border-emerald-400 hover:!text-emerald-700"
                >
                  Approve draft
                </Button>
              </Space>

              <Text className="!text-sm !text-slate-500">
                Approval is currently local UI state.
              </Text>
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
            <Card
              bordered={false}
              className="rounded-[24px] border border-white/70 bg-white/78 shadow-[0_18px_50px_rgba(15,23,42,0.06)] backdrop-blur-xl"
              styles={{ body: { padding: 20 } }}
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                Matches
              </p>
              <p className="m-0 text-3xl font-semibold tracking-[-0.04em] text-slate-950">
                {similarTickets.length}
              </p>
              <p className="mt-2 mb-0 text-sm leading-6 text-slate-600">
                Similar tickets returned by retrieval.
              </p>
            </Card>

            <Card
              bordered={false}
              className="rounded-[24px] border border-cyan-200/80 bg-cyan-50/90 shadow-[0_18px_50px_rgba(8,145,178,0.08)]"
              styles={{ body: { padding: 20 } }}
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-cyan-700">
                Top match
              </p>
              <p className="m-0 text-3xl font-semibold tracking-[-0.04em] text-slate-950">
                {formatSimilarity(topSimilarity)}
              </p>
              <p className="mt-2 mb-0 text-sm leading-6 text-slate-600">
                Highest similarity score in the result set.
              </p>
            </Card>

            <Card
              bordered={false}
              className="rounded-[24px] border border-emerald-200/80 bg-emerald-50/90 shadow-[0_18px_50px_rgba(16,185,129,0.08)]"
              styles={{ body: { padding: 20 } }}
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-700">
                Status
              </p>
              <p className="m-0 text-3xl font-semibold tracking-[-0.04em] text-slate-950">
                {isApproved ? 'Ready' : hasResults ? 'Drafted' : 'Idle'}
              </p>
              <p className="mt-2 mb-0 text-sm leading-6 text-slate-600">
                Current stage of the triage workflow.
              </p>
            </Card>
          </div>

          <Card
            bordered={false}
            className="rounded-[28px] border border-white/70 bg-white/78 shadow-[0_18px_60px_rgba(15,23,42,0.08)] backdrop-blur-xl"
            styles={{ body: { padding: 24 } }}
          >
            <SectionHeader
              eyebrow="Context"
              title="Similar tickets"
              description="Use these retrieved resolutions as supporting context for the draft."
              extra={
                <Tag className="!m-0 rounded-full border-0 bg-indigo-50 px-3 py-1 text-indigo-700">
                  {matchSummary}
                </Tag>
              }
            />

            {hasResults ? (
              <List
                itemLayout="vertical"
                dataSource={similarTickets}
                renderItem={(ticket, index) => (
                  <List.Item key={ticket.id} className="!border-slate-200/85 !py-5">
                    <Space direction="vertical" size={12} className="w-full">
                      <div className="flex items-start gap-4">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-slate-950 text-sm font-semibold text-white">
                          {index + 1}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="mb-2 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0">
                              <Text strong className="block !text-slate-900">
                                {ticket.subject}
                              </Text>
                              <Text type="secondary">Ticket #{ticket.id}</Text>
                            </div>

                            <Tag className="!m-0 w-fit rounded-full border-0 bg-cyan-50 px-3 py-1 text-cyan-700">
                              {formatSimilarity(ticket.similarity)}
                            </Tag>
                          </div>

                          <Progress
                            percent={Math.round(ticket.similarity * 100)}
                            size="small"
                            strokeColor={{ from: '#0891b2', to: '#2563eb' }}
                            trailColor="rgba(148, 163, 184, 0.18)"
                            showInfo={false}
                          />

                          <Paragraph className="!mt-3 !mb-0 !text-slate-600">
                            {ticket.resolution}
                          </Paragraph>
                        </div>
                      </div>
                    </Space>
                  </List.Item>
                )}
              />
            ) : (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description="Run triage to inspect similar historical tickets."
              />
            )}
          </Card>
        </div>
      </section>
    </>
  )
}

export default TriagePanel
