import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  ListChecks,
  Sigma,
  Sparkles,
} from 'lucide-react';

export interface AgentExample {
  name: string;
  description: string;
  recommendedTools: string[];
}

const examples = [
  {
    label: 'Research',
    icon: BookOpen,
    name: 'Research assistant',
    prompt: 'What changed in our travel policy?',
    steps: ['Search the team handbook', 'Compare the two policy versions'],
    result: 'Train travel now qualifies for reimbursement on trips under 300 km.',
    description:
      'Compare documents in a knowledge collection and explain what changed. Ask for references to the original passages.',
    recommendedTools: ['Knowledge search', 'Document comparison instructions'],
  },
  {
    label: 'Analysis',
    icon: Sigma,
    name: 'Budget analyst',
    prompt: 'How much of our $800 budget is left?',
    steps: ['Read the $476 expense total', 'Subtract expenses from the budget'],
    result: 'You have $324 left, or 40.5% of the original budget.',
    description:
      'Give this agent your budget and itemized expenses. Have it calculate remaining funds and check the math before making decisions.',
    recommendedTools: ['Calculator', 'Structured responses'],
  },
  {
    label: 'Writing',
    icon: FileText,
    name: 'Release editor',
    prompt: 'Turn these changes into a release note.',
    steps: ['Read the changelog', 'Summarize the new dashboard filters'],
    result: 'Find a run faster by filtering the dashboard by agent or status.',
    description:
      'Draft a short update from your changelog. Check the wording before sharing the draft with customers.',
    recommendedTools: ['Knowledge search', 'Style guide in agent instructions'],
  },
];

interface Props {
  onPrimaryAction: () => void;
  onSecondaryAction: () => void;
  onSelectAgent: (example: AgentExample) => void;
}

export function StudioHero({ onPrimaryAction, onSecondaryAction, onSelectAgent }: Props) {
  const [selected, select] = useState(0);
  const example = examples[selected];
  return (
    <section aria-labelledby="studio-heading" className="px-4 sm:px-6 pt-28 sm:pt-36 pb-16 sm:pb-24">
      <div className="max-w-[1220px] mx-auto grid lg:grid-cols-2 items-center gap-12 lg:gap-8">
        <div className="max-w-[620px] mx-auto lg:ml-0">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-blue-700 dark:text-cyan-300">
            <span className="w-7 h-px bg-current" /> Open source · Self-hosted
          </div>
          <h1
            id="studio-heading"
            className="mt-6 font-display text-[clamp(2.15rem,9.2vw,4.35rem)] lg:text-[clamp(3rem,5.15vw,4.4rem)] font-semibold tracking-[-0.05em] leading-[1.1]"
          >
            Build AI agents.
            <br />
            <em className="text-[#365ee9] dark:text-[#86aaff]">Run them yourself.</em>
          </h1>
          <p className="mt-6 text-[17px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-[490px]">
            Connect your own AI provider or a local model. Give each agent tools and follow every run on your
            computer or server.
          </p>
          <div className="flex flex-wrap gap-3 mt-8">
            <button
              type="button"
              onClick={onPrimaryAction}
              className="flex items-center justify-center gap-2 w-full sm:w-auto font-semibold text-sm text-white bg-[#315aea] hover:bg-blue-700 rounded-xl px-5 py-4 shadow-lg shadow-blue-600/15 transition-colors cursor-pointer"
            >
              Set up your own studio <ArrowRight size={17} />
            </button>
            <button
              type="button"
              onClick={onSecondaryAction}
              className="w-full sm:w-auto font-semibold text-sm border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl px-5 py-4 transition-colors cursor-pointer"
            >
              Open dashboard
            </button>
          </div>
          <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Free under MIT. You supply hosting and any paid AI credits.
          </p>
        </div>
        <div className="relative isolate overflow-hidden bg-[#163196] rounded-[30px] pt-7 pb-10 px-3 sm:px-10">
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full -z-10"
            viewBox="0 0 600 520"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <linearGradient id="dawn" x2="0" y2="1">
                <stop stopColor="#304fe2" />
                <stop offset=".5" stopColor="#8bcfff" />
                <stop offset=".83" stopColor="#ffdca0" />
              </linearGradient>
            </defs>
            <path fill="url(#dawn)" d="M0 0H600V520H0z" />
            <circle cx="496" cy="184" r="98" fill="#fff1b8" />
            <path fill="#8b7dec" d="M0 176 158 320 394 344 600 230V520H0Z" />
            <path fill="#5860dc" d="M0 248Q181 370 280 370T600 282V520H0Z" />
            <path fill="#274ac8" d="M0 290Q190 477 600 403V520H0Z" />
            <path fill="#192f96" d="M0 489Q333 474 600 340V520H0Z" />
            <path fill="#101f72" d="M0 411Q266 543 600 483V520H0Z" />
          </svg>
          <div className="flex justify-center items-center gap-2 text-white text-xs font-semibold tracking-wide mb-6">
            <ListChecks size={17} /> Example run
          </div>
          <div className="max-w-[410px] mx-auto rounded-[20px] bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-50 shadow-2xl shadow-indigo-950/30">
            <div
              role="group"
              aria-label="Choose an example"
              className="flex gap-1 p-2 border-b border-slate-200 dark:border-slate-800"
            >
              {examples.map(({ icon: Icon, label }, i) => (
                <button
                  type="button"
                  key={label}
                  aria-pressed={selected === i}
                  onClick={() => select(i)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-[11px] sm:text-xs font-semibold aria-pressed:bg-blue-50 aria-pressed:text-blue-700 dark:aria-pressed:bg-blue-950 dark:aria-pressed:text-blue-200 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Icon size={14} className="hidden sm:block" />
                  {label}
                </button>
              ))}
            </div>
            <div className="p-5 sm:p-6" aria-live="polite">
              <div key={example.label} className="motion-safe:animate-[oaEnter_.3s_ease-out]">
                <p className="text-[17px] font-semibold tracking-tight leading-snug min-h-12">
                  {example.prompt}
                </p>
                <ol className="my-4 space-y-3">
                  {example.steps.map((step) => (
                    <li
                      key={step}
                      className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <span className="p-1 bg-emerald-100 text-emerald-800 rounded-full">
                        <Check size={12} />
                      </span>
                      {step}
                    </li>
                  ))}
                </ol>
                <div className="flex gap-3 text-sm leading-relaxed p-4 bg-slate-50 dark:bg-slate-900 rounded-xl min-h-24">
                  <Sparkles size={17} className="mt-0.5 shrink-0 text-blue-500" />
                  {example.result}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectAgent(example)}
                className="mt-5 flex w-full justify-between items-center text-sm font-semibold cursor-pointer text-blue-700 dark:text-blue-300 hover:underline"
              >
                Explore this agent <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
