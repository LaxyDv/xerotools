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
    tagline: "A site of tools to download media, remove background, upscale resolution and more.",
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
      subtext: "Download media, remove backgrounds, upscale to 4K and generate comments, all in one place.",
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
        title: "Upscale to 4K",
        color: "orange",
        tilt: "-3deg",
        delay: 1.2,
      },
    ] as FloatingCard[],
    marqueeItems: ["X", "Reddit", "Instagram", "YouTube", "Facebook"],
    precisionTools: {
      heading: "Precision tools",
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
      colSpan: 2,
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
      path: "/tools/bg-remover",
      buttonText: "Launch Tool",
      iconType: "image",
    },
    {
      id: "upscaler",
      number: "03",
      name: "Resolution Upscaler",
      description: "Enhance images and upscale them up to 4K. Free and watermark-free.",
      featureDescription: "We try to enhance your image and upscale it to the highest quality possible, up to 4K, without any watermark and for free.",
      color: "white",
      textColor: "ink",
      path: "/tools/upscaler",
      buttonText: "Launch Tool",
      iconType: "maximize",
    },
    {
      id: "yt-auto-sender",
      number: "04",
      name: "Auto Sender",
      description: "Schedule and distribute your content across channels automatically.",
      featureDescription: "Automate scheduling and distribution of content to your channels.",
      color: "orange",
      textColor: "ink",
      path: "/tools/auto-sender",
      buttonText: "Launch Tool",
      iconType: "send",
    },
    {
      id: "insta-dm",
      number: "05",
      name: "Insta Pilot",
      description: "Manage direct messages and engagement at scale.",
      featureDescription: "Manage direct messages and engagement at scale automatically.",
      color: "black",
      textColor: "white",
      shadowColor: "violet",
      path: "/tools/insta-pilot",
      buttonText: "Launch Tool",
      iconType: "message-circle",
    },
    {
      id: "comment-maker",
      number: "06",
      name: "Comment Maker",
      description: "Generate engaging comments in seconds to boost your reach.",
      featureDescription: "Generate comments easily using our tools to boost engagement.",
      color: "pink",
      textColor: "ink",
      path: "/tools/comment-maker",
      buttonText: "Launch Tool",
      iconType: "layers",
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
        answer: "XQD coins are lightweight platform credits used to prioritize high-compute operations such as 4K image upscaling. You receive free daily refills automatically, with zero real money spent. [CONFIRM]",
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
        answer: "Media servers and GPU upscalers require dedicated bandwidth and compute. To keep XeroTools completely free without paywalls, we display minimal, unobtrusive sponsors. We never show popups, tricky fake download buttons, or malware redirects.",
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
        title: "Tools",
        links: [
          { name: "Multi Downloader", path: "/tools/multi-downloader" },
          { name: "Background Remover", path: "/tools/bg-remover" },
          { name: "Resolution Upscaler", path: "/tools/upscaler" },
          { name: "Auto Sender", path: "/tools/auto-sender" },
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
