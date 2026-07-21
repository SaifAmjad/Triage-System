import { Typography } from 'antd'
import TriagePanel from './components/TriagePanel'

const { Paragraph, Title } = Typography

function App() {
  return (
    <main className="min-h-screen">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 md:px-6 md:py-10">
        <section className="mb-6 rounded-[28px] border border-white/70 bg-white/70 px-5 py-6 shadow-[0_18px_60px_rgba(15,23,42,0.08)] backdrop-blur-xl md:px-8 md:py-8">
          <div className="max-w-3xl">
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700">
              Ticket Triage Engine
            </p>
            <Title className="!mb-3 !text-[clamp(2rem,4vw,3.5rem)] !leading-[1] !tracking-[-0.05em] !text-slate-950">
              Review the ticket, compare similar cases, and finalize the reply.
            </Title>
            <Paragraph className="!m-0 !max-w-2xl !text-base !leading-7 !text-slate-600">
              Paste a customer request, run triage, inspect the five closest historical
              tickets, and edit the generated draft before approval.
            </Paragraph>
          </div>
        </section>

        <TriagePanel />
      </div>
    </main>
  )
}

export default App
