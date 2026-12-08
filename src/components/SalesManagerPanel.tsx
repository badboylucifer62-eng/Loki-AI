import React, { useMemo, useState } from 'react';
import { BarChart3, Briefcase, Mic, Send } from 'lucide-react';
import type {
  EmailDraft,
  FollowUp,
  LanguageCode,
  Lead,
  LearningProgress,
  SalesManagerPlan,
  SessionRecord,
} from '../types';

const MANAGER_COMMANDS = [
  'Prepare my daily sales plan',
  'Give me prospecting ideas for my pipeline',
  'Prepare me for an upcoming customer meeting',
  'Diagnose how to improve lead conversion',
  'Help me hit my weekly activity targets',
];

interface SalesManagerPanelProps {
  language: LanguageCode;
  leads: Lead[];
  followUps: FollowUp[];
  sessions: SessionRecord[];
  drafts: EmailDraft[];
  learningProgress: LearningProgress[];
  userPitch: string;
  onDiscussWithVoiceManager: () => void;
}

export const SalesManagerPanel: React.FC<SalesManagerPanelProps> = ({
  language,
  leads,
  followUps,
  sessions,
  drafts,
  learningProgress,
  userPitch,
  onDiscussWithVoiceManager,
}) => {
  const [command, setCommand] = useState(MANAGER_COMMANDS[0]);
  const [plan, setPlan] = useState<SalesManagerPlan | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const metrics = useMemo(() => {
    const totalLeads = leads.length;
    const converted = leads.filter((l) => l.stage === 'converted' || l.stage === 'closed').length;
    const conversionPct = totalLeads > 0 ? Math.round((converted / totalLeads) * 100) : 0;

    const totalTasks = followUps.length;
    const completedTasks = followUps.filter((f) => f.completed).length;
    const taskRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const scoredCalls = sessions.filter((s) => s.mode === 'call_sim' && typeof s.score === 'number');
    const avgCallScore =
      scoredCalls.length > 0
        ? Math.round(scoredCalls.reduce((acc, s) => acc + (s.score || 0), 0) / scoredCalls.length)
        : null;

    const completedLessons = new Set(
      learningProgress.filter((p) => p.completed).map((p) => p.topicSlug),
    ).size;

    const stageCounts = [
      { label: 'New', count: leads.filter((l) => l.stage === 'new').length },
      { label: 'Contacted', count: leads.filter((l) => l.stage === 'contacted').length },
      { label: 'Qualified', count: leads.filter((l) => l.stage === 'qualified' || l.stage === 'discovery').length },
      { label: 'Interested', count: leads.filter((l) => l.stage === 'interested').length },
      { label: 'Meeting', count: leads.filter((l) => l.stage === 'meeting_scheduled').length },
      { label: 'Converted', count: converted },
      { label: 'Lost', count: leads.filter((l) => l.stage === 'lost').length },
    ];

    return {
      totalLeads,
      converted,
      conversionPct,
      totalTasks,
      completedTasks,
      taskRate,
      scoredCalls,
      avgCallScore,
      completedLessons,
      stageCounts,
    };
  }, [followUps, leads, learningProgress, sessions]);

  const runSalesManager = async (cmdText: string) => {
    const clean = cmdText.trim();
    if (!clean) return;
    setCommand(clean);
    setIsLoading(true);
    setError('');
    try {
      const leadsSummary = leads
        .slice(0, 15)
        .map((l) => `${l.name} (${l.company}) [${l.stage}]${l.nextFollowUpAt ? ` · next ${l.nextFollowUpAt}` : ''}`)
        .join('\n');
      const tasksSummary = followUps
        .filter((f) => !f.completed)
        .slice(0, 12)
        .map((f) => `${f.dueDate} (${f.priority}): ${f.title}`)
        .join('\n');
      const analyticsSummary = `Total Leads: ${metrics.totalLeads}, Converted: ${metrics.converted} (${metrics.conversionPct}%), Tasks Completed: ${metrics.completedTasks}/${metrics.totalTasks}, Avg Call Sim Score: ${metrics.avgCallScore ?? 'N/A'}, SDR Topics Completed: ${metrics.completedLessons}/20, Saved Drafts: ${drafts.length}`;

      const res = await fetch('/api/sales-manager', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: clean,
          language,
          leadsContext: leadsSummary,
          tasksContext: tasksSummary,
          analyticsContext: analyticsSummary,
          userPitch,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sales Manager request failed.');
      setPlan(data as SalesManagerPlan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run Sales Manager.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Real Database Performance Analytics Strip */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-sky-400" />
            <h2 className="text-base font-semibold text-white">Real Performance Analytics</h2>
          </div>
          <span className="text-xs text-slate-400">
            Computed directly from your saved leads, calls, tasks, and academy records
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400">Lead Conversion</div>
            <div className="text-2xl font-mono font-semibold text-white mt-1">
              {metrics.conversionPct}%
            </div>
            <div className="text-xs text-slate-500 mt-1 font-mono">
              {metrics.converted}/{metrics.totalLeads} leads converted
            </div>
          </div>

          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400">Avg Call Sim Score</div>
            <div className="text-2xl font-mono font-semibold text-emerald-400 mt-1">
              {metrics.avgCallScore !== null ? `${metrics.avgCallScore}/100` : '—'}
            </div>
            <div className="text-xs text-slate-500 mt-1 font-mono">
              {metrics.scoredCalls.length} evaluated calls
            </div>
          </div>

          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400">Task Completion</div>
            <div className="text-2xl font-mono font-semibold text-sky-400 mt-1">
              {metrics.taskRate}%
            </div>
            <div className="text-xs text-slate-500 mt-1 font-mono">
              {metrics.completedTasks}/{metrics.totalTasks} follow-ups done
            </div>
          </div>

          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-4">
            <div className="text-xs text-slate-400">SDR Academy</div>
            <div className="text-2xl font-mono font-semibold text-amber-400 mt-1">
              {metrics.completedLessons}/20
            </div>
            <div className="text-xs text-slate-500 mt-1 font-mono">
              {drafts.length} outreach drafts saved
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800">
          <div className="text-xs text-slate-400 mb-2.5">Pipeline Stage Breakdown</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {metrics.stageCounts.map((s) => (
              <div
                key={s.label}
                className="bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-2 flex items-center justify-between"
              >
                <span className="text-xs text-slate-400">{s.label}</span>
                <span className="text-xs font-mono font-semibold text-white">{s.count}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Personal AI Sales Manager */}
      <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-4 h-4 text-sky-400" />
            <div>
              <h2 className="text-base font-semibold text-white">AI Personal Sales Manager</h2>
              <p className="text-xs text-slate-400">
                Daily planning, prospecting angles, meeting prep, and target coaching from your real CRM state
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDiscussWithVoiceManager}
            className="px-4 py-2 rounded-lg border border-sky-500/40 bg-sky-500/10 text-sky-300 text-xs font-semibold hover:bg-sky-500/20 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Talk to Sales Manager on Mic</span>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {MANAGER_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => void runSalesManager(cmd)}
              className="px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-300 hover:border-sky-500/60 hover:text-white transition-colors"
            >
              {cmd}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSalesManager(command);
          }}
          className="flex items-center gap-3"
        >
          <input
            type="text"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
            placeholder="Ask your Sales Manager (e.g., Prepare my agenda for Priya Sharma call)..."
            className="flex-1 h-10 px-3.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={isLoading || !command.trim()}
            className="h-10 px-4 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 disabled:opacity-50 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isLoading ? 'Planning...' : 'Ask Manager'}</span>
          </button>
        </form>

        {error && <p className="text-xs text-red-400">{error}</p>}

        {plan && (
          <div className="space-y-4 pt-2 border-t border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-white">{plan.headline}</h3>
              <p className="text-xs text-slate-300 leading-relaxed mt-1">{plan.strategySummary}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-sky-400">Today's Execution Plan</h4>
                <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                  {plan.actionPlan.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-2">
                <h4 className="text-xs font-semibold text-emerald-400">Priority Outreach</h4>
                <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4">
                  {plan.priorityOutreach.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-1">
              <div className="text-xs font-semibold text-amber-400">Coaching Focus</div>
              <p className="text-xs text-slate-300 leading-relaxed">{plan.coachingFocus}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
