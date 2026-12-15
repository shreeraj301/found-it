export const NOTE =
  "Illustrative personas and journey scores. These examples show how a subscription review can feel."
export const interviews = [
  {
    name: "Maya, 29",
    role: "Product designer",
    subs: 14,
    quote: "I knew I was paying for something twice. I just couldn’t find it.",
    insight: "Duplicate services hide behind different merchant names.",
  },
  {
    name: "Daniel, 41",
    role: "Father of three",
    subs: 9,
    quote: "The kids sign up for trials on my card and I never see them end.",
    insight: "Free trials that convert are the top source of surprise.",
  },
  {
    name: "Priya, 34",
    role: "Freelance writer",
    subs: 22,
    quote: "Every tool I use is $12. Twenty of them is rent.",
    insight: "Small charges feel harmless individually; totals shock.",
  },
  {
    name: "Tom, 52",
    role: "Contractor",
    subs: 6,
    quote: "I don’t want to link my bank to another app. Ever.",
    insight: "Privacy is a gate, not a feature. Local-first earns trust.",
  },
  {
    name: "Lena, 26",
    role: "Grad student",
    subs: 11,
    quote: "I noticed Netflix went up months after it happened.",
    insight: "Price increases are silent; people want to be told.",
  },
  {
    name: "Marcus, 38",
    role: "Sales manager",
    subs: 17,
    quote: "Cancelling is a maze. I give up halfway.",
    insight: "Cancellation needs step-by-step guidance, not just a link.",
  },
  {
    name: "Ana, 45",
    role: "Nurse",
    subs: 8,
    quote: "I opened the statement and went: there it is. Found it.",
    insight: "The moment of recognition is emotional, so design for relief.",
  },
  {
    name: "Sam, 31",
    role: "Engineer",
    subs: 19,
    quote: "Show me one number: what I pay a month. Then let me act.",
    insight: "A single total anchors every decision that follows.",
  },
]
export const journey = [
  { stage: "Unease", feel: 2, text: "Balance feels lower than expected." },
  { stage: "Searching", feel: 1, text: "Scrolls statements, gives up." },
  {
    stage: "Import",
    feel: 3,
    text: "Drops in a CSV. Nothing leaves the device.",
  },
  {
    stage: "Found it",
    feel: 5,
    text: "Sees every recurring charge, totalled.",
    key: true,
  },
  { stage: "Decide", feel: 4, text: "Flags increases and forgotten services." },
  { stage: "Cancel", feel: 4, text: "Follows guided steps, marks done." },
]
