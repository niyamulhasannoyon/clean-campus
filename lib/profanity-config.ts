/**
 * Extendable profanity & abuse word list (English + Bengali + Romanized Banglish).
 * Matching runs against normalized whitespace/lowercase tokens on the server.
 */
export const PROFANITY_WORDS: readonly string[] = [
  // English severe profanity / slurs / abuse
  "fuck",
  "fucking",
  "motherfucker",
  "bitch",
  "asshole",
  "bastard",
  "dickhead",
  "slut",
  "whore",
  "cunt",
  "scammer",
  // Romanized Banglish abuse
  "magi",
  "khanki",
  "bokachoda",
  "choda",
  "madarchod",
  "bainchod",
  "harami",
  "haramjada",
  "kuttar baccha",
  "shala",
  // Bengali script abuse
  "মাগি",
  "খানকি",
  "বকাচোদা",
  "মাদারচোদ",
  "বাইনচোদ",
  "হারামি",
  "হারামজাদা",
  "কুত্তার বাচ্চা",
];
