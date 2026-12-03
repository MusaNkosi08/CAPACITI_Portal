/**
 * Offline placement coach: answers from a built-in knowledge base when no AI
 * provider is configured (or the provider is down), so the assistant always
 * works. Answers are in English. Matching is keyword-based and the replies
 * say what the coach can help with, so it never pretends to be more.
 */

const STAGE_TEXT = {
  enrolled: '**Enrolled** means you are registered on the programme. Next comes training: attend every session and get to know your stream.',
  training: '**In Training** is where you learn, build and present. The Tech Team scores your presentations and your TDC adds feedback. Act on each scorecard before the next one.',
  ready: '**Work Ready** means your TDC has confirmed you can go to employers. When they release you, recruiters can see your CV, your projects and the scorecards your TDC shares.',
  placed: '**Placed** means a host company has taken you on. Keep in touch with your TDC and keep learning on the job.',
  completed: '**Completed** means you have finished your placement. Congratulations! Keep your portfolio up to date for what comes next.',
};

const TOPICS = [
  {
    id: 'greeting',
    words: ['hello', 'hi', 'hey', 'sawubona', 'molo', 'dumela', 'thobela', 'hallo', 'good morning', 'good afternoon'],
    exact: true,
    answer: () =>
      "Hi! I'm your placement coach. I can help you with:\n\n" +
      '- **The placement stages** and what each one means\n' +
      '- **Scorecards** and how to improve them\n' +
      '- **Your CV and portfolio**\n' +
      '- **Interview preparation**, including the STAR method\n' +
      '- **Technical questions** for your stream\n\n' +
      'What would you like to work on?',
  },
  {
    id: 'thanks',
    words: ['thank', 'thanks', 'ngiyabonga', 'enkosi', 'dankie', 'ke a leboga'],
    answer: () => "You're welcome! Good luck, and come back any time you want to practise or check something.",
  },
  {
    id: 'personal',
    // Asking for their own data, not how to improve it.
    words: ['my status', 'my stage', 'my current stage', 'what are my scores', 'what is my score', 'my results', 'when is my interview', 'my interview date', 'when will i be placed', 'am i work ready', 'did i pass'],
    answer: () =>
      "I can't see your personal data, so I can't tell you your stage, scores or interview dates. You'll find all of that on your **Dashboard**:\n\n" +
      '- The **status bar** at the top shows your current stage\n' +
      '- **Scorecard feedback** shows your scores and TDC comments\n' +
      '- **Coming up** lists your interviews and bootcamps\n\n' +
      'If something there looks wrong, speak to your TDC.',
  },
  {
    id: 'change',
    words: ['move me', 'change my status', 'make me work ready', 'release me', 'place me', 'skip'],
    answer: () =>
      "I can't change statuses or make placement decisions. Only your TDC can move your status bar or release you to recruiters.\n\n" +
      'What I can do is help you get ready: review what scorecards look for, or practise interview questions with you.',
  },
  {
    id: 'hr',
    words: ['salary', 'stipend', 'contract', 'lawyer', 'legal', 'dismiss', 'fired', 'discrimination', 'leave days', 'payslip', 'tax'],
    answer: () =>
      "That's an HR or legal question, so I can't advise on it. Please speak to your TDC or the CAPACITI support team; they can give you the right answer for your situation.\n\n" +
      "I'm happy to help with interview prep, your CV or technical questions for your stream.",
  },
  {
    id: 'stages',
    words: ['stage', 'stages', 'status bar', 'journey', 'enrolled', 'in training', 'work ready', 'placed', 'completed', 'pipeline', 'process'],
    answer: (q) => {
      const ql = q.toLowerCase();
      const one = [['work ready', 'ready'], ['in training', 'training'], ['training', 'training'], ['enrolled', 'enrolled'], ['placed', 'placed'], ['completed', 'completed']]
        .find(([w]) => ql.includes(w));
      if (one && !/each|all|every|stages/.test(ql)) return `${STAGE_TEXT[one[1]]}\n\nYour TDC moves you one stage at a time, and only forward unless there's a written reason.`;
      return 'Your placement journey has five stages. Your TDC moves you through them one at a time:\n\n' +
        Object.values(STAGE_TEXT).map((t, i) => `${i + 1}. ${t}`).join('\n') +
        '\n\nThe status bar on your dashboard always shows where you are.';
    },
  },
  {
    id: 'scorecard',
    words: ['scorecard', 'score', 'scores', 'presentation', 'presenting', 'criteria', 'marks', 'graded', 'assessed'],
    answer: () =>
      'Scorecards rate each presentation from **1 to 5** on five things:\n\n' +
      '- **Communication:** can people follow you? Speak clearly and explain the "why".\n' +
      '- **Technical skill:** does your solution work, and do you understand how?\n' +
      '- **Problem solving:** how you broke the problem down and handled obstacles.\n' +
      '- **Presentation:** structure, timing and a clear demo.\n' +
      '- **Teamwork:** how you worked with others and gave credit.\n\n' +
      '**To raise your scores:** rehearse with a timer, open with the problem you solved, demo the working product early, and end with what you learned. Then read your TDC feedback and fix one thing before the next presentation.',
  },
  {
    id: 'portfolio',
    words: ['portfolio', 'project', 'projects', 'github', 'repo', 'showcase', 'upload'],
    answer: () =>
      'A strong portfolio has **2 to 4 finished projects** rather than many half-done ones. For each project:\n\n' +
      '- A **live link** recruiters can click, plus the **repo link**\n' +
      '- A clear **title and one-line description** of the problem it solves\n' +
      '- The **tools you used**, e.g. React, SQL, Azure\n' +
      '- A **screenshot**\n' +
      '- A **README** in the repo with setup steps and what you would improve\n\n' +
      'Pin your best repos on GitHub and keep your commit history honest. Recruiters notice steady, real work.',
  },
  {
    id: 'cv',
    words: ['cv', 'resume', 'résumé', 'curriculum'],
    answer: () =>
      'Tips for a CV that gets interviews:\n\n' +
      '- **Keep it to 1 or 2 pages.** Put the most relevant things first.\n' +
      '- **Professional summary:** 2 or 3 lines about what you do, your stream and what you are looking for.\n' +
      '- **Start bullets with action verbs** (built, fixed, automated, led) and add a number where you can, e.g. "cut load time by 40%".\n' +
      '- **Skills section:** list the tools you can actually use, not everything you have heard of.\n' +
      '- **Projects:** link to live work and code.\n' +
      '- **Check spelling** and use a plain, readable layout.\n\n' +
      'Open the **CV builder** in the menu: it scores your CV as you write and can turn it into the PDF recruiters see.',
  },
  {
    id: 'star',
    words: ['star', 'behavioural', 'behavioral', 'tell me about a time', 'situation', 'competency'],
    answer: () =>
      'Use **STAR** for "tell me about a time..." questions:\n\n' +
      '- **Situation:** set the scene in one or two sentences.\n' +
      '- **Task:** what you had to achieve.\n' +
      '- **Action:** what *you* did, step by step. This is the longest part.\n' +
      '- **Result:** what happened, ideally with a number, and what you learned.\n\n' +
      '**Example:** *"Our team demo was failing two days before presentation (S). I had to get the login working (T). I traced the bug to an expired token, wrote a test for it and fixed the refresh logic (A). We demoed on time and the test now catches it automatically (R)."*\n\n' +
      'Try the **Interview practice** page to rehearse with feedback.',
  },
  {
    id: 'interview',
    words: ['interview', 'interviews', 'nervous', 'prepare', 'preparation', 'questions to ask', 'what to wear', 'mock'],
    answer: () =>
      'How to prepare for an interview:\n\n' +
      '1. **Research the company:** what they build, who their clients are, one recent piece of news.\n' +
      '2. **Prepare 3 or 4 STAR stories** you can adapt: a challenge, a team conflict, a mistake, something you are proud of.\n' +
      '3. **Revise your own projects.** You will be asked how and why you built them.\n' +
      '4. **Practise out loud**, e.g. on the Interview practice page, which times you and gives feedback.\n' +
      '5. **Prepare two questions to ask them**, such as "What does a great first 90 days look like?"\n' +
      '6. **Logistics:** test your camera and microphone for online interviews, or plan to arrive 10 minutes early.\n\n' +
      "Feeling nervous is normal. Breathe, slow down, and it's fine to say *\"Let me think about that for a moment.\"*",
  },
  {
    id: 'certificates',
    words: ['certificate', 'certificates', 'certification', 'certified', 'exam', 'badge'],
    answer: () =>
      "Your stream's required certificates are listed on your **Dashboard** under *Certificates for your stream*. Tips:\n\n" +
      '- Do the **required** ones first, then optional ones that match the jobs you want.\n' +
      '- Use the official learning paths and practice exams.\n' +
      '- Add each certificate to your CV with the issuer and date.',
  },
];

// Stream-specific technical knowledge.
const TECH = {
  'Web Development': {
    words: ['html', 'css', 'javascript', 'js', 'react', 'vue', 'angular', 'frontend', 'front-end', 'responsive', 'accessibility', 'dom', 'api', 'web'],
    answer:
      'Core skills for **Web Development** interviews:\n\n' +
      '- **HTML and accessibility:** semantic elements, labels on every input, keyboard navigation, alt text.\n' +
      '- **CSS:** flexbox and grid, responsive design with media queries, mobile-first.\n' +
      '- **JavaScript:** `let`/`const`, array methods (`map`, `filter`, `reduce`), promises and `async/await`, `fetch` for APIs.\n' +
      '- **A framework** such as React or Vue: components, props, state, and when a component re-renders.\n' +
      '- **Git:** branches, pull requests, resolving merge conflicts.\n\n' +
      'Common question: *"What happens when you type a URL into the browser?"* Cover DNS lookup, the HTTP request, the server response, and the browser parsing HTML, CSS and JS before rendering.',
  },
  'Software Engineering': {
    words: ['oop', 'object oriented', 'class', 'solid', 'design pattern', 'algorithm', 'data structure', 'big o', 'testing', 'unit test', 'java', 'c#', 'python', 'debug', 'git', 'backend', 'back-end', 'database'],
    answer:
      'Core skills for **Software Engineering** interviews:\n\n' +
      '- **OOP:** encapsulation, inheritance, polymorphism and abstraction, with an example of each.\n' +
      '- **SOLID principles**, especially single responsibility.\n' +
      '- **Data structures:** arrays, lists, stacks, queues, hash maps, trees, and when to use each.\n' +
      '- **Big O:** e.g. a lookup in a hash map is O(1) on average; searching an unsorted list is O(n).\n' +
      '- **Testing:** unit tests vs integration tests, and why you write them.\n' +
      '- **Git and code review:** small commits, clear messages.\n\n' +
      'Common question: *"How would you find a bug you can\'t reproduce?"* Talk about logs, narrowing down inputs, writing a failing test, then fixing it.',
  },
  'IT Support': {
    words: ['network', 'networking', 'ip', 'dns', 'dhcp', 'printer', 'troubleshoot', 'ticket', 'helpdesk', 'help desk', 'windows', 'active directory', 'password reset', 'hardware', 'itil', 'support'],
    answer:
      'Core skills for **IT Support** interviews:\n\n' +
      '- **Troubleshooting method:** identify the problem, form a theory, test it, plan and fix, verify, then document.\n' +
      '- **Networking basics:** IP addresses, DNS (names to addresses), DHCP (hands out addresses), and `ping`, `ipconfig` and `tracert`.\n' +
      '- **Windows and Active Directory:** user accounts, password resets, group policies, permissions.\n' +
      '- **Tickets and ITIL:** logging incidents clearly, priorities, escalating, and closing the loop with the user.\n' +
      '- **Customer service:** stay calm, avoid jargon, and confirm the fix with the user.\n\n' +
      'Common question: *"A user says the internet is down. What do you do?"* Check whether it\'s one user or everyone, check cables or Wi-Fi, check the IP address, ping the gateway, then ping a website.',
  },
  'Data Analytics': {
    words: ['sql', 'excel', 'power bi', 'powerbi', 'tableau', 'dashboard', 'visualisation', 'visualization', 'cleaning', 'pivot', 'statistics', 'mean', 'median', 'join', 'python', 'pandas', 'data'],
    answer:
      'Core skills for **Data Analytics** interviews:\n\n' +
      '- **SQL:** `SELECT`, `WHERE`, `GROUP BY` with `HAVING`, `JOIN` types (inner, left), and window functions such as `ROW_NUMBER()`.\n' +
      '- **Excel:** pivot tables, XLOOKUP or VLOOKUP, cleaning text and dates.\n' +
      '- **Power BI or Tableau:** a clear dashboard that answers one business question.\n' +
      '- **Data cleaning:** duplicates, missing values, inconsistent formats, and saying what you assumed.\n' +
      '- **Basic statistics:** mean vs median (the median resists outliers), and correlation vs causation.\n\n' +
      'Common question: *"Tell me about a dashboard you built."* Say who it was for, the question it answered, the data source, how you cleaned it, and what decision it helped with.',
  },
  'Cloud Computing': {
    words: ['cloud', 'aws', 'azure', 'gcp', 'iaas', 'paas', 'saas', 'virtual machine', 'vm', 'docker', 'container', 'kubernetes', 'serverless', 'devops', 'ci/cd', 'region', 'scalability'],
    answer:
      'Core skills for **Cloud Computing** interviews:\n\n' +
      '- **Service models:** IaaS (you manage the VM), PaaS (you manage the app), SaaS (you just use it).\n' +
      '- **Core services** on AWS or Azure: compute (EC2 or VMs), storage (S3 or Blob), databases, networking (VPC or VNet).\n' +
      '- **Security:** least privilege with IAM roles, never hard-code keys, encrypt data.\n' +
      '- **Containers:** what Docker solves, and what Kubernetes adds.\n' +
      '- **Cost and scale:** auto-scaling, regions and availability zones, shutting down unused resources.\n\n' +
      'Common question: *"How would you make a web app highly available?"* Run it in more than one availability zone behind a load balancer, with auto-scaling and a managed database with backups.',
  },
};

function has(q, words, exact) {
  const ql = ` ${q.toLowerCase().replace(/[^\p{L}\p{N}#+/ ]/gu, ' ')} `;
  return words.some((w) => (exact ? ql.trim() === w || ql.startsWith(` ${w} `) : ql.includes(` ${w} `) || ql.includes(` ${w}s `)));
}

// Suggestion chips send a topic, so they work in every language.
const INTENTS = { stages: 'stages', scorecard: 'scorecard', portfolio: 'portfolio', interview: 'interview', cv: 'cv', star: 'star' };

/** Returns markdown for the latest question. */
function answer(question, stream, intent) {
  if (intent === 'tech' && TECH[stream]) return TECH[stream].answer;
  if (INTENTS[intent]) return TOPICS.find((t) => t.id === INTENTS[intent]).answer(intent === 'stages' ? 'all stages' : '');
  const q = String(question || '').trim();
  if (!q) return TOPICS[0].answer(q);

  // Personal-data, decision and HR questions are answered before anything else.
  for (const id of ['personal', 'change', 'hr']) {
    const t = TOPICS.find((x) => x.id === id);
    if (has(q, t.words)) return t.answer(q);
  }
  // Technical question for the candidate's own stream first, then any stream.
  const streams = [stream, ...Object.keys(TECH).filter((s) => s !== stream)].filter((s) => TECH[s]);
  const techHit = streams.find((s) => has(q, TECH[s].words));
  const topicHit = TOPICS.find((t) => !['personal', 'change', 'hr'].includes(t.id) && has(q, t.words, t.exact));
  if (topicHit && topicHit.id !== 'greeting' && topicHit.id !== 'thanks') return topicHit.answer(q);
  if (techHit) return TECH[techHit].answer;
  if (topicHit) return topicHit.answer(q);
  // "What should I revise / study / learn for my stream?" -> their stream's essentials.
  if (TECH[stream] && has(q, ['revise', 'revision', 'study', 'learn', 'stream', 'skills', 'topics', 'technical', 'tech', 'know', 'focus on'])) {
    return TECH[stream].answer;
  }

  return (
    "I'm not sure I understood that one. I can help with:\n\n" +
    '- **Placement stages:** "What does Work Ready mean?"\n' +
    '- **Scorecards:** "How can I improve my scores?"\n' +
    '- **Your CV and portfolio:** "What makes a good CV?"\n' +
    '- **Interviews:** "How do I use the STAR method?"\n' +
    `- **Technical skills${stream && TECH[stream] ? ` for ${stream}` : ''}:** "What should I revise?"\n\n` +
    'Try asking it another way.'
  );
}

/** Splits markdown into small chunks so the offline reply streams like the AI one. */
function* chunks(text) {
  const parts = text.split(/(\s+)/);
  let buf = '';
  for (const p of parts) {
    buf += p;
    if (buf.length > 12) {
      yield buf;
      buf = '';
    }
  }
  if (buf) yield buf;
}

module.exports = { answer, chunks, TECH };
