import React, { useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  CheckSquare,
  Square,
  Search,
  Upload,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type { FollowUp, FollowUpPriority, LanguageCode, Lead, LeadStage } from '../types';
import { LANGUAGE_LABELS } from '../types';

const STAGES: { id: LeadStage; label: string; colorClass: string }[] = [
  { id: 'new', label: 'New', colorClass: 'text-slate-300' },
  { id: 'contacted', label: 'Contacted', colorClass: 'text-sky-400' },
  { id: 'qualified', label: 'Qualified', colorClass: 'text-emerald-400' },
  { id: 'interested', label: 'Interested', colorClass: 'text-cyan-400' },
  { id: 'meeting_scheduled', label: 'Meeting Scheduled', colorClass: 'text-amber-400' },
  { id: 'converted', label: 'Converted', colorClass: 'text-emerald-300' },
  { id: 'lost', label: 'Lost', colorClass: 'text-red-400' },
];

interface LeadsTrackerProps {
  language: LanguageCode;
  leads: Lead[];
  followUps: FollowUp[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onAddLead: (input: {
    name: string;
    company: string;
    role?: string;
    email?: string;
    phone?: string;
    contact?: string;
    industry?: string;
    location?: string;
    leadSource?: string;
    requirements?: string;
    stage: LeadStage;
    language: LanguageCode;
    notes?: string;
    nextFollowUpAt?: string;
  }) => Promise<void>;
  onUpdateStage: (leadId: string, stage: LeadStage) => Promise<void>;
  onDeleteLead: (leadId: string) => Promise<void>;
  onAddFollowUp: (input: {
    title: string;
    dueDate: string;
    reminderTime?: string;
    priority: FollowUpPriority;
    leadId?: string;
    leadName?: string;
  }) => Promise<void>;
  onToggleFollowUp: (followUpId: string, completed: boolean) => Promise<void>;
  onDeleteFollowUp: (followUpId: string) => Promise<void>;
}

export const LeadsTracker: React.FC<LeadsTrackerProps> = ({
  language,
  leads,
  followUps,
  isSignedIn,
  onSignIn,
  onAddLead,
  onUpdateStage,
  onDeleteLead,
  onAddFollowUp,
  onToggleFollowUp,
  onDeleteFollowUp,
}) => {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | LeadStage>('all');
  const [taskFilter, setTaskFilter] = useState<'all' | 'today' | 'pending' | 'completed'>('pending');

  // 14 CRM lead form fields
  const [leadName, setLeadName] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [industry, setIndustry] = useState('');
  const [location, setLocation] = useState('');
  const [leadSource, setLeadSource] = useState('Outbound');
  const [stage, setStage] = useState<LeadStage>('new');
  const [lang, setLang] = useState<LanguageCode>('en');
  const [nextFollowUpAt, setNextFollowUpAt] = useState('');
  const [requirements, setRequirements] = useState('');
  const [notes, setNotes] = useState('');
  const [showExtendedFields, setShowExtendedFields] = useState(false);

  // CSV Import state
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvStatus, setCsvStatus] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  // AI Lead Summary state
  const [summarizingId, setSummarizingId] = useState<string | null>(null);
  const [leadSummaries, setLeadSummaries] = useState<Record<string, string>>({});

  // Task / Follow-up form
  const [fuTitle, setFuTitle] = useState('');
  const [fuDate, setFuDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fuTime, setFuTime] = useState('10:00');
  const [fuPriority, setFuPriority] = useState<FollowUpPriority>('high');
  const [fuLeadId, setFuLeadId] = useState('');

  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter((l) => {
      if (stageFilter !== 'all' && l.stage !== stageFilter) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        (l.role || '').toLowerCase().includes(q) ||
        (l.industry || '').toLowerCase().includes(q) ||
        (l.email || '').toLowerCase().includes(q)
      );
    });
  }, [leads, search, stageFilter]);

  const filteredTasks = useMemo(() => {
    return followUps.filter((f) => {
      if (taskFilter === 'today') return !f.completed && f.dueDate === todayIso;
      if (taskFilter === 'pending') return !f.completed;
      if (taskFilter === 'completed') return f.completed;
      return true;
    });
  }, [followUps, taskFilter, todayIso]);

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadName.trim() || !company.trim()) return;
    await onAddLead({
      name: leadName,
      company,
      role,
      email,
      phone,
      industry,
      location,
      leadSource,
      requirements,
      stage,
      language: lang,
      notes,
      nextFollowUpAt,
    });
    setLeadName('');
    setCompany('');
    setRole('');
    setEmail('');
    setPhone('');
    setIndustry('');
    setLocation('');
    setRequirements('');
    setNotes('');
    setNextFollowUpAt('');
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) {
      setCsvStatus('Provide a header row plus at least one data row (name,company,email,phone,role,industry,location).');
      return;
    }

    setIsImporting(true);
    setCsvStatus('');
    try {
      const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
      const existingEmails = new Set(leads.map((l) => (l.email || '').trim().toLowerCase()).filter(Boolean));
      const existingPhones = new Set(leads.map((l) => (l.phone || '').trim()).filter(Boolean));

      let imported = 0;
      let skipped = 0;
      for (const row of lines.slice(1)) {
        const cols = row.split(',').map((c) => c.trim());
        const getCol = (key: string) => {
          const idx = headers.indexOf(key);
          return idx >= 0 ? cols[idx] || '' : '';
        };
        const nameVal = getCol('name');
        const companyVal = getCol('company');
        const emailVal = getCol('email').toLowerCase();
        const phoneVal = getCol('phone');

        if (!nameVal || !companyVal) {
          skipped++;
          continue;
        }
        if ((emailVal && existingEmails.has(emailVal)) || (phoneVal && existingPhones.has(phoneVal))) {
          skipped++;
          continue;
        }
        if (emailVal) existingEmails.add(emailVal);
        if (phoneVal) existingPhones.add(phoneVal);

        await onAddLead({
          name: nameVal,
          company: companyVal,
          role: getCol('role'),
          email: emailVal,
          phone: phoneVal,
          industry: getCol('industry'),
          location: getCol('location'),
          leadSource: getCol('source') || 'CSV Import',
          stage: 'new',
          language,
        });
        imported++;
      }
      setCsvStatus(`Imported ${imported} leads · Skipped ${skipped} duplicate/incomplete rows.`);
      if (imported > 0) setCsvText('');
    } finally {
      setIsImporting(false);
    }
  };

  const handleSummarizeLead = async (lead: Lead) => {
    setSummarizingId(lead.id);
    try {
      const res = await fetch('/api/leads/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead, language }),
      });
      const data = await res.json();
      if (res.ok && data.summary) {
        setLeadSummaries((prev) => ({ ...prev, [lead.id]: data.summary }));
      }
    } finally {
      setSummarizingId(null);
    }
  };

  const handleCreateFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fuTitle.trim() || !fuDate.trim()) return;
    const matchedLead = leads.find((l) => l.id === fuLeadId);
    await onAddFollowUp({
      title: fuTitle,
      dueDate: fuDate,
      reminderTime: fuTime,
      priority: fuPriority,
      leadId: matchedLead?.id,
      leadName: matchedLead ? `${matchedLead.name} (${matchedLead.company})` : undefined,
    });
    setFuTitle('');
  };

  if (!isSignedIn) {
    return (
      <div className="bg-[#111827] border border-slate-800 rounded-xl p-8 max-w-xl mx-auto text-center space-y-4">
        <h1 className="text-lg font-semibold text-white">CRM Leads & Task Schedule</h1>
        <p className="text-sm text-slate-400">
          Sign in with Google to manage your 7-stage pipeline, import CSV leads with duplicate protection, schedule tasks, and let LOKI AI log leads automatically during voice calls.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="px-5 py-2.5 rounded-lg bg-sky-500 text-slate-950 text-sm font-semibold hover:bg-sky-400 transition-colors"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pipeline Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Total Leads</div>
          <div className="text-2xl font-semibold font-mono text-white mt-1">{leads.length}</div>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Qualified / Interested</div>
          <div className="text-2xl font-semibold font-mono text-amber-400 mt-1">
            {leads.filter((l) => l.stage === 'qualified' || l.stage === 'interested' || l.stage === 'discovery').length}
          </div>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Meetings / Converted</div>
          <div className="text-2xl font-semibold font-mono text-emerald-400 mt-1">
            {leads.filter((l) => l.stage === 'meeting_scheduled' || l.stage === 'converted' || l.stage === 'closed').length}
          </div>
        </div>
        <div className="bg-[#111827] border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Open Follow-Ups</div>
          <div className="text-2xl font-semibold font-mono text-sky-400 mt-1">
            {followUps.filter((f) => !f.completed).length}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Leads Table, CSV Import & 14-Field Form */}
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-base font-semibold text-white">7-Stage Prospect Pipeline</h2>
              <div className="flex items-center gap-2 flex-wrap">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search leads..."
                    className="h-8 pl-8 pr-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                  />
                </div>
                <select
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value as 'all' | LeadStage)}
                  className="h-8 px-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="all">All Stages</option>
                  {STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowCsvModal((v) => !v)}
                  className="h-8 px-3 rounded-lg border border-slate-700 text-xs text-slate-200 hover:border-slate-500 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Import CSV</span>
                </button>
              </div>
            </div>

            {showCsvModal && (
              <form
                onSubmit={handleCsvImport}
                className="p-4 rounded-lg bg-[#0B0F17] border border-slate-800 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-200">
                    Bulk CSV Import (Duplicate email/phone auto-skipped)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowCsvModal(false)}
                    className="text-xs text-slate-400 hover:text-white"
                  >
                    Close
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder={`name,company,email,phone,role,industry,location\nPriya Sharma,FinStack,priya@finstack.io,+919876543210,VP Sales,FinTech,Bengaluru`}
                  className="w-full rounded-lg bg-[#111827] border border-slate-800 px-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
                {csvStatus && <p className="text-xs text-sky-400">{csvStatus}</p>}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isImporting}
                    className="px-3.5 py-1.5 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 disabled:opacity-50"
                  >
                    {isImporting ? 'Importing...' : 'Run Import'}
                  </button>
                </div>
              </form>
            )}

            {filteredLeads.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No leads match your filter. Add a prospect below or import a CSV.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Prospect</th>
                      <th className="py-2.5 pr-4 font-medium">Company & Contact</th>
                      <th className="py-2.5 pr-4 font-medium">Stage</th>
                      <th className="py-2.5 pr-4 font-medium">Follow-Up</th>
                      <th className="py-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-xs">
                    {filteredLeads.map((lead) => {
                      const stageMeta = STAGES.find((s) => s.id === lead.stage) || STAGES[0];
                      const aiBrief = leadSummaries[lead.id];
                      return (
                        <React.Fragment key={lead.id}>
                          <tr className="hover:bg-slate-900/40">
                            <td className="py-3 pr-4">
                              <div className="font-medium text-slate-100">{lead.name}</div>
                              <div className="text-slate-500">
                                {[lead.role, lead.location, LANGUAGE_LABELS[lead.language]?.native]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            </td>
                            <td className="py-3 pr-4 text-slate-300">
                              <div>
                                {lead.company}
                                {lead.industry ? (
                                  <span className="text-slate-500"> · {lead.industry}</span>
                                ) : null}
                              </div>
                              {(lead.email || lead.phone || lead.contact) && (
                                <div className="text-slate-500 font-mono">
                                  {lead.email || lead.phone || lead.contact}
                                </div>
                              )}
                            </td>
                            <td className="py-3 pr-4">
                              <select
                                value={lead.stage}
                                onChange={(e) => onUpdateStage(lead.id, e.target.value as LeadStage)}
                                className={`bg-[#0B0F17] border border-slate-800 rounded-md px-2 py-1 text-xs font-medium ${stageMeta.colorClass} focus:outline-none focus:border-sky-500`}
                              >
                                {STAGES.map((s) => (
                                  <option key={s.id} value={s.id}>
                                    {s.label}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 pr-4 font-mono text-slate-400">
                              {lead.nextFollowUpAt || '—'}
                            </td>
                            <td className="py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => void handleSummarizeLead(lead)}
                                disabled={summarizingId === lead.id}
                                className="p-1.5 text-slate-400 hover:text-sky-400 transition-colors mr-1"
                                title="Generate AI account brief"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteLead(lead.id)}
                                className="p-1.5 text-slate-500 hover:text-red-400 transition-colors"
                                title="Delete lead"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                          {aiBrief && (
                            <tr className="bg-[#0B0F17]/60">
                              <td colSpan={5} className="px-4 py-2.5 text-xs text-slate-300 leading-relaxed">
                                <span className="text-sky-400 font-semibold mr-2">AI Account Brief:</span>
                                {aiBrief}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Add New Lead Form (14 CRM Fields) */}
          <form
            onSubmit={handleCreateLead}
            className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Add Prospect Lead</h3>
              <button
                type="button"
                onClick={() => setShowExtendedFields((v) => !v)}
                className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1"
              >
                <span>{showExtendedFields ? 'Fewer CRM fields' : 'All 14 CRM fields'}</span>
                {showExtendedFields ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={leadName}
                onChange={(e) => setLeadName(e.target.value)}
                placeholder="Full name *"
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <input
                type="text"
                required
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Company *"
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="Role / Title"
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Phone number"
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <select
                value={stage}
                onChange={(e) => setStage(e.target.value as LeadStage)}
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              >
                {STAGES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            {showExtendedFields && (
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Industry (e.g., FinTech)"
                  className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Location (e.g., Hyderabad)"
                  className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
                <input
                  type="text"
                  value={leadSource}
                  onChange={(e) => setLeadSource(e.target.value)}
                  placeholder="Lead Source (Outbound, LinkedIn)"
                  className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
                <select
                  value={lang}
                  onChange={(e) => setLang(e.target.value as LanguageCode)}
                  className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="en">English</option>
                  <option value="te">Telugu (తెలుగు)</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
                <input
                  type="text"
                  value={requirements}
                  onChange={(e) => setRequirements(e.target.value)}
                  placeholder="Requirements / Key Pain Points..."
                  className="sm:col-span-4 h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="date"
                value={nextFollowUpAt}
                onChange={(e) => setNextFollowUpAt(e.target.value)}
                className="h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Discovery notes or next step..."
                className="sm:col-span-2 h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-sky-500 text-slate-950 text-xs font-semibold hover:bg-sky-400 transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Lead</span>
              </button>
            </div>
          </form>
        </div>

        {/* Right: Daily/Weekly Follow-Up Queue & Reminders */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-white">Task & Reminder Queue</h2>
              <div className="flex items-center gap-1 p-0.5 bg-[#0B0F17] border border-slate-800 rounded-lg">
                {(['today', 'pending', 'completed', 'all'] as const).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setTaskFilter(tf)}
                    className={`px-2 py-1 text-[11px] rounded-md capitalize transition-colors ${
                      taskFilter === tf
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreateFollowUp} className="space-y-3 pb-4 border-b border-slate-800">
              <input
                type="text"
                required
                value={fuTitle}
                onChange={(e) => setFuTitle(e.target.value)}
                placeholder="Task / reminder (e.g., Send pricing deck)"
                className="w-full h-9 px-3 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  required
                  value={fuDate}
                  onChange={(e) => setFuDate(e.target.value)}
                  className="h-9 px-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                />
                <input
                  type="time"
                  value={fuTime}
                  onChange={(e) => setFuTime(e.target.value)}
                  className="h-9 px-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                />
                <select
                  value={fuPriority}
                  onChange={(e) => setFuPriority(e.target.value as FollowUpPriority)}
                  className="h-9 px-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              {leads.length > 0 && (
                <select
                  value={fuLeadId}
                  onChange={(e) => setFuLeadId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="">Link to lead (optional)</option>
                  {leads.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.company})
                    </option>
                  ))}
                </select>
              )}
              <button
                type="submit"
                className="w-full py-2 rounded-lg bg-slate-100 text-slate-900 text-xs font-semibold hover:bg-white transition-colors"
              >
                Schedule Task
              </button>
            </form>

            {filteredTasks.length === 0 ? (
              <p className="text-xs text-slate-400">No tasks in this schedule view.</p>
            ) : (
              <div className="divide-y divide-slate-800/80 max-h-96 overflow-y-auto pr-1">
                {filteredTasks.map((fu) => (
                  <div key={fu.id} className="py-3 flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleFollowUp(fu.id, !fu.completed)}
                      className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                    >
                      {fu.completed ? (
                        <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-medium ${
                            fu.completed ? 'line-through text-slate-500' : 'text-slate-200'
                          }`}
                        >
                          {fu.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono">
                            {fu.dueDate}
                            {fu.reminderTime ? ` ${fu.reminderTime}` : ''}
                          </span>
                          <span aria-hidden="true"> · </span>
                          <span
                            className={
                              fu.priority === 'high'
                                ? 'text-red-400'
                                : fu.priority === 'medium'
                                  ? 'text-amber-400'
                                  : 'text-slate-400'
                            }
                          >
                            {fu.priority}
                          </span>
                          {fu.leadName && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{fu.leadName}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFollowUp(fu.id)}
                      className="p-1 text-slate-500 hover:text-red-400 transition-colors shrink-0"
                      title="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
