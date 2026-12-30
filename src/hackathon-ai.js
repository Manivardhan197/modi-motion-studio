/**
 * Responsive Hackathon Mentor AI Engine (100% local, stage-safe, zero-failure fallback).
 * Also supports an optional user-supplied OpenAI-compatible / Gemini / Ollama endpoint
 * stored purely in memory for open-ended live Q&A during the event.
 */

export const FINALE_SPEECHES = {
  en: [
    {
      text: "Good afternoon, everyone! Welcome to the final day of our three-day hackathon.",
      emotion: "warm",
    },
    {
      text: "Before we begin, take a moment to look at your teammates.",
      emotion: "reflective",
      pauseMs: 520,
    },
    {
      text: "Think of the first idea you sketched together, and the first time something finally worked.",
      emotion: "warm",
      pauseMs: 420,
    },
    {
      text: "Who spotted the bug? Who asked the question that changed your design? Who kept the team going?",
      emotion: "encouraging",
      pauseMs: 480,
    },
    {
      text: "Give those people a round of applause!",
      emotion: "energetic",
      pauseMs: 1100,
    },
    {
      text: "Every team here has put real effort into building something. Today, let us turn that effort into a successful demonstration.",
      emotion: "proud",
    },
    {
      text: "Choose one problem, show us who faces it, and walk us through the moment your project makes their life easier.",
      emotion: "encouraging",
    },
    {
      text: "If one feature is unfinished, be honest about it. Tell us what you learned and how you would test the next version.",
      emotion: "reflective",
    },
    {
      text: "A special thank you to our mentor, Sai Satish Dhamaraju, for guiding us through all three days and helping us use AI tools effectively.",
      emotion: "warm",
      pauseMs: 520,
    },
    {
      text: "Carry that lesson forward. Ask good questions, check the answers, and understand the code you present.",
      emotion: "proud",
    },
    {
      text: "Now, take a breath. Trust your preparation. Give every teammate a chance to shine.",
      emotion: "warm",
      pauseMs: 480,
    },
    {
      text: "You have spent three days building your projects. Today, let us see what you built!",
      emotion: "energetic",
    },
  ],
  hi: [
    {
      text: "नमस्ते दोस्तों! इस तीन दिन के हैकाथॉन के आखिरी दिन आप सभी युवा साथियों को बहुत-बहुत बधाई।",
      emotion: "warm",
    },
    {
      text: "तीन दिन पहले आप एक विचार और कुछ सवाल लेकर यहाँ आए थे। आज आप अपने बनाए हुए असली प्रोजेक्ट्स के साथ खड़े हैं।",
      emotion: "proud",
    },
    {
      text: "आप सबने जो मेहनत की है — रातों को जागकर कोड ठीक करना, टीम के साथ मिलकर सोचना, और हर मुश्किल का हल ढूँढना — यही एक सच्चे इंजीनियर की पहचान है।",
      emotion: "encouraging",
    },
    {
      text: "मैं आपके मेंटर और गाइड साई सतीश धमाराजू जी का विशेष धन्यवाद करना चाहता हूँ, जिन्होंने इन तीन दिनों में आपको सिखाया कि AI टूल्स का सही और समझदारी से इस्तेमाल कैसे किया जाता है।",
      emotion: "warm",
    },
    {
      text: "याद रखिए, टेक्नोलॉजी रास्ता दिखाती है, लेकिन असली ताकत आपकी सोच और आपकी ईमानदारी में होती है।",
      emotion: "reflective",
    },
    {
      text: "आज जब आप अपना प्रोजेक्ट प्रेजेंट करें, तो पूरे आत्मविश्वास के साथ बताएं कि आपने कौन सी समस्या चुनी, क्या समाधान बनाया, और उससे समाज को क्या फायदा होगा।",
      emotion: "encouraging",
    },
    {
      text: "हार-जीत से बढ़कर है सीखना और आगे बढ़ते रहना। आप सभी को आपके फाइनल प्रेजेंटेशन के लिए ढेर सारी शुभकामनाएँ। जय हिन्द!",
      emotion: "energetic",
    },
  ],
  hinglish: [
    {
      text: "Namaste doston! Teen din ke is amazing hackathon ke final day par aap sabko dil se congratulations.",
      emotion: "warm",
    },
    {
      text: "Day one pe sirf ideas aur blank laptops the. Aaj aap sabne apne efforts se real working projects successfully khade kar diye hain — that takes genuine grit and teamwork.",
      emotion: "proud",
    },
    {
      text: "A special shoutout aur thanks to your mentor and guide, Sai Satish Dhamaraju! Unhone in teen dinon mein aap sabko sikhaya ki AI tools ko smartly, responsibly, aur effectively kaise use kiya jata hai.",
      emotion: "warm",
    },
    {
      text: "Ab jab aap stage pe project present karein, to stress bilkul mat lijiye. Simple rakhna — pehle problem batao, phir apna live demo dikhao, aur honestly share karo ki aapne kya seekha.",
      emotion: "encouraging",
    },
    {
      text: "Yaad rakhiye, B.Tech aur hackathons sirf marks ya trophies ke liye nahi hain — ye aapka confidence aur problem-solving mindset build karne ke liye hain. All the very best, aur shandaar presentation dena. Jai Hind!",
      emotion: "energetic",
    },
  ],
};

export const QUICK_QUESTIONS = [
  { label: "What to do in B.Tech?", q: "What should students focus on and do during their B.Tech?" },
  { label: "How to present well?", q: "How should we present our hackathon project confidently to judges?" },
  { label: "About Sai Satish Dhamaraju", q: "Can you appreciate our mentor Sai Satish Dhamaraju who helped us with AI tools these 3 days?" },
  { label: "Use AI effectively", q: "How can students use AI tools effectively and responsibly without losing their fundamentals?" },
  { label: "Final-day motivation", q: "Give us a short motivation message for the last day of our 3-day hackathon!" },
  { label: "Stage fright / bugs", q: "What if our demo has a bug or we feel nervous presenting on stage?" },
];

/**
 * Local human-toned, responsible, grounded Q&A knowledge engine.
 * Always responds naturally like a thoughtful mentor speaking directly to students.
 */
const INTENTS = [
  {
    name: "mentor",
    match: /(sai\s*satish|dhamaraju|mentor|guide|teacher|sir\b|thank)/i,
    responses: [
      {
        text: "Honestly, good mentorship is one of the rarest blessings in a student's life. Over these three days, Sai Satish Dhamaraju has not just helped you debug faster — he has shown you how to think alongside AI tools, ask sharper questions, and turn raw ideas into working prototypes. The best way to thank a mentor like him is to carry that habit forward: stay curious, verify what AI generates, and someday mentor juniors the same way he guided you.",
        emotion: "warm",
      },
    ],
  },
  {
    name: "btech",
    match: /(b\.?\s*tech|btech|engineering|college|degree|semester|cgpa|campus|student.*do|what should students)/i,
    responses: [
      {
        text: "If I were giving honest advice to a B.Tech student today, I would say balance four things. First, do not skip the fundamentals — data structures, networking, databases, math, and clear writing never go out of fashion. Second, build real things every semester instead of only reading slides — even small messy projects teach more than ten certificates. Third, use AI tools as a patient tutor to understand why something works, never just to copy-paste answers before an exam. And fourth, invest in people: join hackathons, talk to mentors like Sai Satish Dhamaraju, work in teams, learn to speak clearly in front of a room, take care of your sleep and health, and protect your friendships. Your degree opens the first door, but your curiosity, character, and ability to solve real problems build your whole career.",
        emotion: "warm",
      },
      {
        text: "During B.Tech, don't chase every hype trend all at once. Pick one solid foundation each year — build strong coding and problem-solving basics early, explore internships and open-source in the middle years, and ship meaningful end-to-end projects that solve a real need around you. Keep your academics healthy, participate in hackathons to test yourself under pressure, and learn how to communicate your work simply. Remember, companies and communities don't hire a list of buzzwords — they trust someone who can learn fast, collaborate kindly, and finish what they start.",
        emotion: "reflective",
      },
    ],
  },
  {
    name: "present",
    match: /(present|pitch|demo|judge|slide|explain|speak on stage|showcase)/i,
    responses: [
      {
        text: "A great hackathon presentation is simply a clear story told honestly. Take your first thirty seconds to state the exact real-world problem and who feels it. Then jump straight into your working demo — judges always remember a live product over twenty cluttered slides. Explain one or two smart engineering choices you made, be upfront about what still needs work, and close with the next step you would build in thirty days. Speak calmly, make eye contact, and let every teammate who contributed have a moment to share their part.",
        emotion: "encouraging",
      },
    ],
  },
  {
    name: "nervous",
    match: /(nervous|scared|fear|bug|crash|fail|stress|tired|anxious|stage fright)/i,
    responses: [
      {
        text: "Take a slow breath — every great builder has felt their heart race right before a demo. If a bug happens on stage, stay calm, smile, and explain what was supposed to happen and how you diagnosed it. Judges respect honesty and composure far more than a fake flawless screen. And remember, pause for one second before you answer any question. You already did the hardest part — you built something real across three demanding days.",
        emotion: "warm",
      },
    ],
  },
  {
    name: "ai_tools",
    match: /(ai\b|artificial intelligence|chatgpt|gemini|prompt|tool|hallucinat|responsible|ethic|replace|job)/i,
    responses: [
      {
        text: "Use AI the way a skilled architect uses modern software — to move faster, explore more designs, and catch blind spots, while you stay responsible for the final structure. Break your problem into small clear prompts, always test and read the code AI writes, verify facts before presenting them, and never paste private or sensitive data into public tools. AI won't replace thoughtful engineers who understand users and own outcomes — it amplifies them. That is exactly the effective workflow Sai Satish Dhamaraju has been helping you build over these three days.",
        emotion: "reflective",
      },
    ],
  },
  {
    name: "motivation",
    match: /(motivat|inspir|last day|final|effort|hackathon|proud|congrat|win|lose|trophy|prize)/i,
    responses: [
      {
        text: "Think about where you were on day one versus right now. In just seventy-two hours, you turned caffeine, teamwork, and persistence into working software. Not every team can take home the first trophy, and that is completely okay — the real prize is the muscle you built inside your head this weekend. You proved you can learn fast, lean on mentors like Sai Satish Dhamaraju, ship under a deadline, and stand up proudly behind your work. Keep that momentum alive tomorrow morning!",
        emotion: "energetic",
      },
    ],
  },
  {
    name: "teamwork",
    match: /(team|leader|collaborat|friend|group|conflict)/i,
    responses: [
      {
        text: "Strong teams don't mean everyone agrees on everything — they mean everyone listens before defending their own idea. In a hackathon, divide roles clearly, appreciate the quiet teammate who fixes the bug nobody noticed, and celebrate small milestones together. Long after the scores are forgotten, you will remember the people who stood beside you on day three helping push the final commit.",
        emotion: "warm",
      },
    ],
  },
  {
    name: "career",
    match: /(career|startup|job|placement|future|higher stud|masters|mtech|ms\b)/i,
    responses: [
      {
        text: "Whether you choose a job, a startup, research, or higher studies, focus on becoming genuinely useful to real people. Employers look for proof of execution — clean GitHub projects, problems you actually solved, internships where you took ownership, and clear communication. Stay adaptable because technology changes every year, keep learning alongside AI, and surround yourself with peers and mentors who push you to grow.",
        emotion: "encouraging",
      },
    ],
  },
  {
    name: "hello",
    match: /^(hi|hello|hey|namaste|good (morning|afternoon|evening))/i,
    responses: [
      {
        text: "Namaste! It is wonderful to speak with all of you on this final day of your three-day hackathon. Congratulations on bringing your projects together — ask me anything about B.Tech, presenting your project, using AI tools responsibly, or staying motivated!",
        emotion: "warm",
      },
    ],
  },
];

let lastUsed = {};

export function getLocalMentorReply(question) {
  const q = (question || '').trim();
  if (!q) {
    return {
      text: "Please go ahead and ask a question — whether it is about your B.Tech journey, presenting your project today, or using AI tools effectively!",
      emotion: "warm",
      source: "local",
    };
  }

  for (const intent of INTENTS) {
    if (intent.match.test(q)) {
      const idx = ((lastUsed[intent.name] ?? -1) + 1) % intent.responses.length;
      lastUsed[intent.name] = idx;
      return { ...intent.responses[idx], source: "local" };
    }
  }

  // Thoughtful conversational fallback echoing the user's question warmly
  const cleanSnippet = q.replace(/[?.!]+$/, '').slice(0, 75);
  return {
    text: `That is a very thoughtful question about "${cleanSnippet}." Here is how I look at it: start with clarity on the core problem, break it into one small step you can actually test today, and stay honest about what works and what still needs refinement. Use AI tools thoughtfully — the way your mentor Sai Satish Dhamaraju guided you over these three days — to explore options, but let your own curiosity, ethics, and human judgment make the final call. Keep asking sharp questions like this, because that mindset will carry you far beyond this hackathon.`,
    emotion: "reflective",
    source: "local",
  };
}

/**
 * Optional live LLM call for truly open-ended stage Q&A.
 * Accepts any OpenAI-compatible endpoint (e.g. local Ollama http://localhost:11434/v1/chat/completions
 * or cloud API with user-supplied key). Falls back seamlessly to local engine on any error.
 */
export async function askMentorAI(question, llmConfig = {}) {
  const endpoint = (llmConfig.endpoint || '').trim();
  const apiKey = (llmConfig.apiKey || '').trim();
  const model = (llmConfig.model || '').trim() || 'gpt-4o-mini';

  if (!endpoint) {
    return getLocalMentorReply(question);
  }

  const systemPrompt = [
    "You are an AI-simulated inspirational mentor voice speaking live on the final day (Day 3) of a 3-day student hackathon.",
    "Speak warmly, naturally, concisely (3 to 5 spoken sentences max, plain text with no markdown bullets or asterisks), like a wise, encouraging human speaker addressing B.Tech students.",
    "When relevant, celebrate the students' 3 days of hard work and appreciate their mentor Sai Satish Dhamaraju, who guided them on using AI tools effectively.",
    "Be grounded, balanced, ethical, and practical. Never claim to be the real Narendra Modi speaking officially; remain a helpful, responsible educational speaker.",
  ].join(' ');

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        temperature: 0.7,
        max_tokens: 220,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: question },
        ],
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content?.trim();
    if (!raw) throw new Error('Empty response');
    const clean = raw.replace(/[*_`#]+/g, '').replace(/\s+/g, ' ').trim();
    return { text: clean, emotion: 'warm', source: 'llm' };
  } catch {
    const fallback = getLocalMentorReply(question);
    return { ...fallback, source: 'local-fallback' };
  }
}

/**
 * Splits a long answer into natural spoken sentences so lip-sync, emotion,
 * and projector teleprompter subtitles stay crisp and well-paced.
 */
export function chunkForSpeech(text, defaultEmotion = 'warm') {
  const parts = (text || '')
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return [];
  return parts.map((p, i) => ({
    text: p,
    emotion: i === parts.length - 1 ? 'encouraging' : defaultEmotion,
  }));
}
