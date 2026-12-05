interface ProjectBook {
  id: string;
  title: string;
  category: string;
  color: 'yellow' | 'green' | 'red' | 'paper';
  description: string;
  body: string;
  role: string;
  stack: string[];
  status: string;
  link?: string;
}

export const projectBooks: ProjectBook[] = [
  {
    id: 'aurora',
    title: 'Aurora',
    category: 'iOS / macOS',
    color: 'yellow',
    description: 'A smart caffeine tracker for iOS and macOS.',
    body: 'Aurora models your caffeine as a curve over the day instead of a daily total. It projects how much caffeine will still be in your system at bedtime, shows a cutoff time for your last dose, and lets you test what-if doses against a ghost curve before you drink.',
    role: 'Designed and built by me.',
    stack: ['Swift', 'SwiftUI', 'HealthKit'],
    status: 'In development.',
    link: 'https://github.com/nmapaye/aurora',
  },
  {
    id: 'daily-gospel',
    title: 'Daily Gospel',
    category: 'iOS app',
    color: 'green',
    description: 'The Daily Gospel app for Gospel Community Church, Santa Cruz.',
    body: "An iOS app that carries the church's Bible-in-a-Year plan as daily guides: the day's passages, a short written guide, a memory verse, and a heart check, with progress through the plan kept front and center.",
    role: "Sole developer, working with Pastor Brandon O'Sullivan and the GCC staff on content and branding.",
    stack: ['Swift', 'SwiftUI'],
    status: 'Limited TestFlight alpha.',
  },
  {
    id: 'theorem-pilot',
    title: 'theorem-pilot',
    category: 'Formal verification',
    color: 'paper',
    description: 'Formal theorem proving in Lean.',
    body: 'A Lean project of 154 declarations, every one passing a fresh rebuild at --trust=0 with a full axiom audit, so nothing in the project rests on an unproven assumption.',
    role: 'Designed and built by me.',
    stack: ['Lean 4'],
    status: 'Complete.',
  },
  {
    id: 'dap-band',
    title: 'Dap Band',
    category: 'Hardware',
    color: 'red',
    description: 'A hardware project, currently in design.',
    body: 'A wearable band designed from requirements up: schematic captured as code, board layout done at file level with scripted routing, and ERC/DRC checks run headless after every change. Firmware comes last, from the final netlist.',
    role: 'Designed and built by me.',
    stack: ['KiCad', 'Freerouting'],
    status: 'Pre-fabrication; the design stops at my own manufacturing review before anything is ordered.',
  },
];
