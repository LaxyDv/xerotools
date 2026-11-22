export interface NavLink {
  name: string;
  path: string;
}

export interface FloatingCard {
  title: string;
  color: "violet" | "lime" | "orange";
  tilt: string;
  delay: number;
}

export interface ToolItem {
  id: string;
  number: string;
  name: string;
  description: string;
  featureDescription?: string;
  color: "violet" | "lime" | "white" | "orange" | "black" | "pink";
  textColor?: "white" | "ink";
  shadowColor?: "violet" | "black";
  isHot?: boolean;
  colSpan?: number;
  path: string;
  buttonText: string;
  iconType: "download" | "image" | "maximize" | "send" | "message-circle" | "layers";
}

export interface BeliefCard {
  title: string;
  description: string;
  color: "lime" | "violet" | "pink";
  textColor: "ink" | "white";
}

export interface FaqItem {
  id: number;
  question: string;
  answer: string;
  defaultOpen?: boolean;
}

export const siteContent = {
  brand: {
    namePrefix: "xero",
    nameChip: "tools",
    badge: "POWERED BY XQD",
    tagline: "A site of tools to download media and remove backgrounds in one clean place.",
    copyright: "© 2026 XeroTools Inc. All rights reserved.",
    statusText: "All systems operational",
  },

  nav: {
    links: [
      { name: "Home", path: "/" },
      { name: "Features", path: "/features" },
      { name: "About Us", path: "/about" },
      { name: "FAQ", path: "/faq" },
    ] as NavLink[],
    loginText: "Log in",
    ctaText: "Get Started",
  },

  home: {
    hero: {
      badge: "POWERED BY XQD",
      headlineLine1: "Media tools,",
      headlineLine2: "minus the",
      headlineLine3: "friction.",
      subtext: "Download media, remove backgrounds, and create viral video effects all in one clean place.",
      primaryCta: "Explore Tools",
      secondaryCta: "How it works",
    },
    floatingCards: [
      {
        title: "Multi Downloader",
        color: "violet",
        tilt: "-8deg",
        delay: 0,
      },
      {
        title: "Background Remover",
        color: "lime",
        tilt: "6deg",
        delay: 0.6,
      },
      {
        title: "Newspaper Match Cut",
        color: "orange",
        tilt: "-3deg",
        delay: 1.2,
      },
    ] as FloatingCard[],
    marqueeItems: ["X", "Reddit", "Instagram", "YouTube", "Facebook"],
    precisionTools: {
      heading: "Precision tools & Viral Effects",
      viewAllText: "View all tools",
      viewAllLink: "/features",
    },
    finalCta: {
      heading: "Ready to simplify your workflow?",
      subtext: "Stop juggling ad-filled websites. Get every tool in one clean place.",
      chips: ["Minimal ads, no tracking", "Highest quality output"],
      buttonText: "Start Now",
    },
  },

  tools: [
    {
      id: "multi-downloader",
      number: "01",
      name: "Multi Downloader",
      description: "Paste a social media link and download in the highest quality. No ads, no redirects.",
      featureDescription: "Grab a social media link, paste it and download in the highest quality without any ads. We try to give the highest quality possible for free, and unlike other websites we don't add ads while you click download.",
      color: "violet",
      textColor: "white",
      isHot: true,
      colSpan: 1,
      path: "/tools/multi-downloader",
      buttonText: "Launch Tool",
      iconType: "download",
    },
    {
      id: "bg-remover",
      number: "02",
      name: "Background Remover",
      description: "Remove backgrounds in 5-10 seconds. No quality loss, no ads, no watermark.",
      featureDescription: "Remove backgrounds in 5-10 seconds without losing image quality. We don't show any ads while removing and downloading, and there is no watermark for free.",
      color: "lime",
      textColor: "ink",
      colSpan: 1,
      path: "/tools/bg-remover",
      buttonText: "Launch Tool",
      iconType: "image",
    },
    {
      id: "newspaper-match",
      number: "03",
      name: "Newspaper Match Cut",
      description: "Generate viral newspaper headline transition videos with kinetic typography and sound FX.",
      featureDescription: "Create trending newspaper match cut transition videos for Reels and TikTok. Customize words, highlight color, aspect ratio, sound effects, and speed.",
      color: "orange",
      textColor: "ink",
      isHot: true,
      colSpan: 1,
      path: "/tools/newspaper-match",
      buttonText: "Launch Tool",
      iconType: "layers",
    },
    {
      id: "flight-map",
      number: "04",
      name: "Flight Map",
      description: "Animate 3D flight routes between world cities with distance counters and map themes.",
      featureDescription: "Generate 3D animated flight route maps between any departure and arrival city. Choose custom map themes, airport codes, country flags, and plane sound FX.",
      color: "white",
      textColor: "ink",
      colSpan: 1,
      path: "/tools/flight-map",
      buttonText: "Launch Tool",
      iconType: "send",
    },
    {
      id: "thumbnail-tool",
      number: "05",
      name: "Thumbnail Grabber",
      description: "Extract HD YouTube thumbnails instantly and launch the studio editor.",
      featureDescription: "Grab maximum-resolution cover art from any YouTube video URL in one click, download HD JPG files, or jump straight into the Thumbnail Editor.",
      color: "pink",
      textColor: "ink",
      isHot: true,
      colSpan: 1,
      path: "/tools/thumbnail",
      buttonText: "Launch Tool",
      iconType: "image",
    },
  ] as ToolItem[],

  features: {
    badge: "POWERED BY XQD",
    headlinePrefix: "All the tools",
    headlineSticker: "you need.",
    openToolText: "Open Tool",
  },

  about: {
    badge: "POWERED BY XQD",
    headlinePrefix: "Built for the",
    headlineAccent: "obsessive.",
    intro: "We got tired of searching different websites for tools to download music, video and images, or to remove backgrounds, with a lot of ads getting in the way while editing. So we built XeroTools, where every tool is found in one place for everyone.",
    philosophyTitle: "Our philosophy",
    philosophyText: "We got tired of tools that ask for your email before you can even download a file. Tired of sites that track everything you do. Tired of being bombarded with ads just to use a simple converter or downloader. So we built something different.",
    beliefsTitle: "Here's what we believe in",
    beliefs: [
      {
        title: "Your privacy matters",
        description: "You don't need to create an account here. No login, no email, no data sitting on our servers. We don't save what you upload or download. Your files are yours, period.",
        color: "lime",
        textColor: "ink",
      },
      {
        title: "Tools should just work",
        description: "No paywalls, no popups. Just free, functional tools that do what they're supposed to do. Different tools, all in one place, so you don't have to bookmark ten different websites.",
        color: "violet",
        textColor: "white",
      },
      {
        title: "Less noise, more help",
        description: "We keep ads minimal because we know how annoying it is to hunt for the actual download button among five fake ones. We're here to help you get stuff done, not waste your time.",
        color: "pink",
        textColor: "ink",
      },
    ] as BeliefCard[],
    whatsNextTitle: "What's next?",
    whatsNextText: "We're not perfect yet, but we're working on it. Our goal is to keep adding better, faster and more useful tools that actually make your life easier. We listen, we improve, and we build what people actually need.",
  },

  faq: {
    badge: "POWERED BY XQD",
    headlinePrefix: "Frequently asked",
    headlineSticker: "questions",
    subtext: "Everything you need to know about XeroTools.",
    items: [
      {
        id: 1,
        question: "Do I need to create an account to use XeroTools?",
        answer: "Nope! You can use most of our tools without signing up for anything. If you want to track your XQD coins or save some preferences, you can create a simple guest account. No Google, Apple or email required. Just pick a username and you're good to go.",
        defaultOpen: true,
      },
      {
        id: 2,
        question: "Is XeroTools really free?",
        answer: "Yes, completely 100% free. There are no subscriptions, paywalls, or surprise credit card prompts. Every tool is available for anyone to use.",
      },
      {
        id: 3,
        question: "What are XQD coins and how do I get them?",
        answer: "XQD coins are lightweight platform credits used to prioritize high-speed media processing operations. You receive free daily refills automatically.",
      },
      {
        id: 4,
        question: "Do you save my files or data?",
        answer: "Never. Everything is streamed in real-time or processed in volatile RAM and immediately discarded once sent to your browser. Your files remain strictly yours.",
      },
      {
        id: 5,
        question: "What quality can I download in?",
        answer: "We deliver the maximum quality allowed by each source platform—up to 4K 60fps for supported videos and uncompressed high-bitrate audio for audio extraction.",
      },
      {
        id: 6,
        question: "Why do some tools show ads?",
        answer: "Media servers require dedicated bandwidth and compute. To keep XeroTools completely free without paywalls, we display minimal, unobtrusive sponsors. We never show popups, tricky fake download buttons, or malware redirects.",
      },
      {
        id: 7,
        question: "Can I use XeroTools on my phone?",
        answer: "Yes! XeroTools is built mobile-first. It works seamlessly on iOS Safari, Android Chrome, and all modern mobile devices with instant native downloads.",
      },
      {
        id: 8,
        question: "Is my data safe?",
        answer: "Yes. All connections are secured via SSL/TLS encryption. We do not store cookies for tracking, nor do we build advertising profiles on our users.",
      },
      {
        id: 9,
        question: "Something's not working. What do I do?",
        answer: "When third-party social platforms update their APIs, links can temporarily time out. You can switch to our alternate failover backend nodes in the tool interface, or retry in a few moments.",
      },
      {
        id: 10,
        question: "Will you add more tools?",
        answer: "Definitely. We are currently testing video audio extractors, batch image compressors, and AI auto-captioners. If there's a tool you need, let us know!",
      },
    ] as FaqItem[],
  },

  footer: {
    columns: [
      {
        title: "Company",
        links: [
          { name: "Home", path: "/" },
          { name: "Features", path: "/features" },
          { name: "About Us", path: "/about" },
          { name: "FAQ", path: "/faq" },
        ],
      },
      {
        title: "Tools & Viral Effects",
        links: [
          { name: "Multi Downloader", path: "/tools/multi-downloader" },
          { name: "Thumbnail Grabber", path: "/tools/thumbnail" },
          { name: "Background Remover", path: "/tools/bg-remover" },
          { name: "Newspaper Match Cut", path: "/tools/newspaper-match" },
          { name: "Flight Map", path: "/tools/flight-map" },
        ],
      },
      {
        title: "Legal",
        links: [
          { name: "Privacy Policy", path: "#privacy" },
          { name: "Terms of Service", path: "#terms" },
          { name: "Cookie Policy", path: "#cookies" },
        ],
      },
    ],
  },
};

