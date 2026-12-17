export const EMAIL = 'faithqin@stanford.edu';

export const SOCIALS = [
  { name: 'GitHub', href: 'https://github.com/FaithQin', icon: 'github' },
  { name: 'LinkedIn', href: 'https://www.linkedin.com/in/faith-qin/', icon: 'linkedin' },
  { name: 'X', href: 'https://x.com/faith_qin', icon: 'x' },
  { name: 'Email', href: `mailto:${EMAIL}`, icon: 'mail' },
] as const;

export const INTRO = 'I build and train robot arms, then test how well they really work.';

export const RESUME = '/faith-qin-resume.pdf';

// Visits are counted with Umami, without cookies. Empty means nothing is counted.
export const UMAMI_ID = '3816223d-dd98-474c-a97a-3eadcf1f37c2';
