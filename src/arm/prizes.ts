import type { ToyName } from './toys.ts';

export type Prize = {
  toy: ToyName;
  name: string;
  when: string;
  note: string;
  /** The project page it belongs to, by file name in src/content/work. */
  project?: string;
  /** Somewhere else to read about it. */
  link?: { text: string; href: string };
};

// What you can win: work first, oldest to newest, then hobbies.
export const PRIZES: Prize[] = [
  {
    toy: 'bolt',
    name: 'BIOWATT',
    when: '2023 to 2024',
    note: 'My electrified floating reef design won Battelle’s National Climate Challenge and was awarded $5,000!',
    link: { text: 'Read the interview', href: 'https://naomiulsted.com/interview-with-faith-qin-climate-change-scientist/' },
  },
  {
    toy: 'biochar',
    name: 'Biochar',
    when: '2024 to 2025',
    note: 'I led a study on using biochar to filter PFAS out of drinking water, and presented it at MIT.',
    link: {
      text: 'Old Dominion’s article',
      href: 'https://www.odu.edu/civil-environmental-engineering/article/high-school-students-present-biomass-research-at-mit',
    },
  },
  {
    toy: 'algae',
    name: 'Algae',
    when: '2024 to 2025',
    note: 'As a NOAA eeBLUE fellow, I built ocean-data models to forecast harmful algal blooms.',
    link: {
      text: 'About the fellowship',
      href: 'https://naaee.org/news/press-room/press-release-15-high-school-students-selected-champion-environmental-issues-their',
    },
  },
  {
    toy: 'oyster',
    name: 'Oyster',
    when: '2025 to 2026',
    note: 'I co-founded Electrocean to sequester carbon and cultivate oysters using low-voltage electricity.',
    project: 'electrocean',
    link: { text: 'In The Stanford Daily', href: 'https://stanforddaily.com/2026/02/19/inaugural-global-sustainability-final/' },
  },
  {
    toy: 'carbon',
    name: 'Carbon',
    when: '2025',
    note: 'My startup, Electrocean, won the OpenAir Carbon Removal Challenge.',
    link: {
      text: 'OpenAir’s announcement',
      href: 'https://openair.beehiiv.com/p/announcing-the-2025-carbon-removal-challenge-finalists-d60a',
    },
  },
  {
    toy: 'dinner',
    name: 'Dinner',
    when: 'Since 2026',
    note: 'I’m VP of Stanford Energy Club. I host dinners and coffee chats that pair students with climate founders and investors.',
  },
  {
    toy: 'bulb',
    name: 'Light bulb',
    when: 'Since 2026',
    note: 'I scout energy founders and build partnerships at StartX.',
  },
  {
    toy: 'tube',
    name: 'Test tube',
    when: 'Summer 2026',
    note: 'I taught an SO-101 arm to insert test tubes into racks over the summer!',
    project: 'so101',
  },
  {
    toy: 'bubble',
    name: 'Text bubble',
    when: 'Since Sep 2026',
    note: 'I built Juno, an AI agent that runs my school life!',
    project: 'juno',
  },
  {
    toy: 'gripper',
    name: 'ARMLab',
    when: 'Since Oct 2026',
    note: 'I’m an undergrad researcher working on dexterous manipulation and tactile sensing.',
    link: { text: 'The lab’s site', href: 'https://arm.stanford.edu' },
  },
  { toy: 'teapot', name: 'Teapot', when: 'Hobby', note: 'I throw pottery, and I’m a Chinese tea enthusiast!' },
  { toy: 'shoe', name: 'Climbing shoe', when: 'Hobby', note: 'I love to summit rocks!' },
];
