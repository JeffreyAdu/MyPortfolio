/**
 * Site-wide identity, navigation and contact details. The studio is the root
 * (/), so the old /ask/ entry is gone: /ask/ redirects there.
 * Copy here is provisional — positioning will be refined later.
 */
export const SITE = {
  url: "https://jeffreyadu.com",
  name: "Jeffrey Adu",
  title: "Jeffrey Adu — AI & Software Engineer",
  roles: ["AI Engineer", "Software Engineer", "Founder"],
  tagline:
    "I build intelligent systems that turn complex information and workflows into usable software.",
  description:
    "Jeffrey Adu is an AI and software engineer and the founder of Learnly AI. He builds retrieval, agentic and media-processing systems, and writes about the engineering behind them.",
  locale: "en_CA",
  location: "Ottawa, Canada",
  email: "jeffreyadu3@gmail.com",
  resume: "/files/jeffrey-adu-resume.pdf",
  /** Optional social handle for twitter:site / twitter:creator. Leave undefined until one exists. */
  twitterHandle: undefined as string | undefined,
} as const;

export interface NavItem {
  label: string;
  href: string;
}

export const NAV: NavItem[] = [
  { label: "Work", href: "/work/" },
  { label: "Writing", href: "/writing/" },
  { label: "About", href: "/about/" },
  { label: "Contact", href: "/contact/" },
];

export interface SocialLink {
  label: string;
  href: string;
  handle: string;
}

export const SOCIALS: SocialLink[] = [
  { label: "GitHub", href: "https://github.com/JeffreyAdu", handle: "JeffreyAdu" },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/jeffrey-adu-635b4b189/",
    handle: "jeffrey-adu",
  },
  {
    label: "YouTube",
    href: "https://www.youtube.com/watch?v=4lheBL8K_k8",
    handle: "Intro video",
  },
];
