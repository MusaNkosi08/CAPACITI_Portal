/**
 * Built-in interview questions, used when no AI provider is configured.
 * Each has keywords a good answer usually mentions and an outline of a strong
 * answer, which the offline feedback uses. Content is in English.
 */
const BEHAVIOURAL = [
  { q: 'Tell me about yourself.', keywords: ['capaciti', 'project', 'skills', 'learn', 'team', 'goal', 'experience'], outline: 'Two minutes, present to future: what you are doing now (CAPACITI, your stream), one or two things you have built and what you learned, then why this role fits where you want to go.' },
  { q: 'Tell me about a time you faced a difficult problem. How did you solve it?', keywords: ['problem', 'research', 'tried', 'fixed', 'result', 'learned', 'debug', 'step'], outline: 'Use STAR. Situation: the problem in one sentence. Task: what you had to achieve. Action: the steps you took (research, testing, asking for help). Result: what worked, ideally with a number, and what you would do differently.' },
  { q: 'Describe a time you worked in a team that disagreed. What did you do?', keywords: ['team', 'listen', 'agree', 'compromise', 'communicate', 'decision', 'result'], outline: 'Show that you listened, kept it about the work not the person, found common ground or a way to test both ideas, and that the team delivered.' },
  { q: 'Tell me about a mistake you made and what you learned from it.', keywords: ['mistake', 'learned', 'fixed', 'responsibility', 'now', 'process', 'checked'], outline: 'Choose a real but recoverable mistake. Own it, explain how you fixed it, and focus on the habit you changed so it does not happen again.' },
  { q: 'How do you handle tight deadlines or pressure?', keywords: ['prioritise', 'plan', 'list', 'communicate', 'deadline', 'focus', 'break'], outline: 'Describe your method (break the work down, prioritise, flag risks early), then give one real example where you delivered on time.' },
  { q: 'Why do you want to work for our company?', keywords: ['research', 'company', 'value', 'product', 'grow', 'contribute', 'client'], outline: 'Name something specific about the company (product, clients, values, news), connect it to your skills and goals, and say what you would bring.' },
  { q: 'What is one thing you are proud of building or achieving?', keywords: ['built', 'proud', 'users', 'result', 'learned', 'feature', 'team'], outline: 'Pick something concrete, explain your part, the challenge, the result for users or the team, and what it taught you.' },
  { q: 'Where do you see yourself in two years?', keywords: ['grow', 'learn', 'skills', 'certification', 'responsibility', 'team', 'role'], outline: 'Show ambition that fits the role: skills you will deepen, certifications you plan, and more responsibility within the team.' },
  { q: 'How do you keep learning new technical skills?', keywords: ['course', 'documentation', 'practice', 'project', 'community', 'certification', 'daily'], outline: 'Give your actual routine (docs, courses, side projects, communities) and a recent example of something you taught yourself and used.' },
  { q: 'Tell me about a time you received critical feedback.', keywords: ['feedback', 'listened', 'improved', 'changed', 'scorecard', 'thank', 'next'], outline: 'Show you listened without getting defensive, made a specific change, and that the next result was better (a scorecard is a good example).' },
];

const TECHNICAL = {
  'Web Development': [
    { q: 'What is the difference between HTML, CSS and JavaScript?', keywords: ['structure', 'style', 'behaviour', 'content', 'layout', 'interactive', 'dom'], outline: 'HTML gives structure and meaning, CSS handles presentation and layout, JavaScript adds behaviour and interactivity by working with the DOM.' },
    { q: 'How do you make a website responsive?', keywords: ['media queries', 'flexbox', 'grid', 'mobile first', 'viewport', 'relative units', 'images'], outline: 'Mobile-first CSS, the viewport meta tag, flexible layouts with flexbox or grid, relative units, media queries for breakpoints, and responsive images.' },
    { q: 'How do you make a web page accessible?', keywords: ['semantic', 'alt', 'label', 'keyboard', 'contrast', 'aria', 'screen reader'], outline: 'Semantic HTML, labels on form fields, alt text, keyboard access with visible focus, enough colour contrast, and ARIA only where native HTML is not enough. Test with a screen reader.' },
    { q: 'Explain the difference between let, const and var in JavaScript.', keywords: ['scope', 'block', 'reassign', 'hoisting', 'function', 'const'], outline: 'var is function-scoped and hoisted; let and const are block-scoped. const cannot be reassigned (objects can still change). Prefer const, then let.' },
    { q: 'How would you fetch data from an API and show it on a page?', keywords: ['fetch', 'async', 'await', 'json', 'loading', 'error', 'state'], outline: 'Use fetch with async/await, check the response, parse JSON, store it in state, and render it. Show a loading state and handle errors.' },
    { q: 'What happens when you type a URL into the browser and press Enter?', keywords: ['dns', 'http', 'server', 'request', 'response', 'render', 'tcp'], outline: 'DNS lookup, TCP/TLS connection, HTTP request, server response, then the browser parses HTML, loads CSS and JS, builds the DOM and renders the page.' },
    { q: 'What is a component in React or Vue, and why are components useful?', keywords: ['reusable', 'props', 'state', 'ui', 'separate', 'maintain'], outline: 'A reusable piece of UI with its own markup, logic and style. Props pass data in, state holds local data. They keep code organised, testable and reusable.' },
  ],
  'Software Engineering': [
    { q: 'Explain the four principles of object-oriented programming.', keywords: ['encapsulation', 'inheritance', 'polymorphism', 'abstraction', 'class', 'object'], outline: 'Encapsulation (hide internal state), abstraction (expose only what matters), inheritance (reuse via parent classes), polymorphism (one interface, many implementations), each with a short example.' },
    { q: 'What is the difference between an array and a linked list?', keywords: ['index', 'memory', 'insert', 'access', 'o(1)', 'o(n)', 'contiguous'], outline: 'Arrays store items contiguously with O(1) index access but costly inserts in the middle; linked lists allow cheap inserts and deletes but O(n) access.' },
    { q: 'What is Big O notation? Give an example.', keywords: ['complexity', 'time', 'grows', 'input', 'o(n)', 'o(1)', 'loop'], outline: 'It describes how time or memory grows with input size. A single loop is O(n), nested loops O(n²), a hash map lookup O(1) on average.' },
    { q: 'Why do we write unit tests?', keywords: ['bugs', 'confidence', 'refactor', 'regression', 'automated', 'function'], outline: 'They check small pieces of code automatically, catch regressions early, document behaviour and give confidence to refactor.' },
    { q: 'How do you approach debugging a bug you cannot reproduce?', keywords: ['logs', 'reproduce', 'isolate', 'test', 'environment', 'inputs', 'steps'], outline: 'Gather details and logs, compare environments, narrow down inputs, add logging, write a failing test once you find a trigger, then fix and verify.' },
    { q: 'What is the single responsibility principle?', keywords: ['solid', 'one reason', 'change', 'class', 'responsibility', 'maintain'], outline: 'A class or module should have one reason to change. It keeps code easier to test, understand and maintain.' },
    { q: 'Describe a good Git workflow for a team.', keywords: ['branch', 'pull request', 'review', 'commit', 'merge', 'main', 'conflict'], outline: 'Short-lived feature branches, small clear commits, pull requests with code review and tests, merge into main, and resolve conflicts early.' },
  ],
  'IT Support': [
    { q: 'A user says their internet is not working. How do you troubleshoot?', keywords: ['one user', 'cable', 'wifi', 'ip', 'ping', 'gateway', 'dns', 'restart'], outline: 'Ask questions to scope it (one user or everyone), check the physical connection or Wi-Fi, check the IP address, ping the gateway, ping an external IP, then test DNS. Document and confirm with the user.' },
    { q: 'What do DNS and DHCP do?', keywords: ['dns', 'names', 'ip address', 'dhcp', 'assigns', 'automatically'], outline: 'DNS turns names like google.com into IP addresses. DHCP automatically gives devices an IP address, gateway and DNS server.' },
    { q: 'How do you handle an angry user who needs help urgently?', keywords: ['listen', 'calm', 'empathy', 'priority', 'update', 'ticket', 'escalate'], outline: 'Stay calm, listen and acknowledge, ask focused questions, set clear expectations, keep them updated, escalate if needed, and log everything in the ticket.' },
    { q: 'Walk me through resetting a password for a user in Active Directory.', keywords: ['verify', 'identity', 'active directory', 'reset', 'change at next logon', 'unlock', 'ticket'], outline: 'Verify the user’s identity first, find the account in AD, reset the password, tick "must change at next logon", unlock if needed, and record it in the ticket.' },
    { q: 'What is the difference between an incident and a service request?', keywords: ['incident', 'broken', 'request', 'new', 'itil', 'priority'], outline: 'An incident is something broken or degraded that needs restoring; a service request is a standard ask like new access or software. Both are logged, prioritised differently.' },
    { q: 'A printer is not printing. What would you check?', keywords: ['power', 'paper', 'queue', 'driver', 'network', 'restart', 'spooler'], outline: 'Power, paper and error lights, then the print queue, whether it is online on the network, drivers, and restarting the print spooler.' },
    { q: 'How do you keep good records in a ticketing system?', keywords: ['clear', 'steps', 'notes', 'priority', 'close', 'knowledge base', 'time'], outline: 'Clear titles, steps taken, outcome, time spent, correct priority and category, closing only after the user confirms, and adding fixes to the knowledge base.' },
  ],
  'Data Analytics': [
    { q: 'What is the difference between an INNER JOIN and a LEFT JOIN?', keywords: ['matching', 'both tables', 'all rows', 'left', 'null', 'join'], outline: 'INNER JOIN returns only rows that match in both tables; LEFT JOIN returns all rows from the left table plus matches, with NULLs where there is no match.' },
    { q: 'How would you clean a messy dataset?', keywords: ['duplicates', 'missing', 'format', 'outliers', 'consistent', 'document', 'validate'], outline: 'Profile it first, remove duplicates, handle missing values, standardise formats (dates, text), check outliers, validate against the source, and document every step.' },
    { q: 'When would you use the median instead of the mean?', keywords: ['outliers', 'skewed', 'median', 'mean', 'average', 'salary'], outline: 'When data is skewed or has outliers, such as salaries or house prices; the median is not pulled by extreme values.' },
    { q: 'What makes a good dashboard?', keywords: ['audience', 'question', 'kpi', 'simple', 'filters', 'clear', 'decision'], outline: 'It answers specific questions for a specific audience, shows a few key KPIs clearly, uses the right chart types, has sensible filters, and helps someone make a decision.' },
    { q: 'Explain GROUP BY and HAVING in SQL.', keywords: ['group', 'aggregate', 'sum', 'count', 'having', 'where', 'filter'], outline: 'GROUP BY groups rows so you can aggregate them (SUM, COUNT); HAVING filters groups after aggregation, while WHERE filters rows before.' },
    { q: 'What is the difference between correlation and causation?', keywords: ['correlation', 'causation', 'relationship', 'cause', 'third factor', 'experiment'], outline: 'Correlation means two things move together; causation means one causes the other. A third factor can explain a correlation, so causation needs experiments or stronger evidence.' },
    { q: 'Tell me about a time you turned data into a recommendation.', keywords: ['question', 'data', 'analysis', 'found', 'recommend', 'stakeholder', 'result'], outline: 'Use STAR: the business question, the data and method, the insight, the recommendation and what happened as a result.' },
  ],
  'Cloud Computing': [
    { q: 'Explain IaaS, PaaS and SaaS with an example of each.', keywords: ['infrastructure', 'platform', 'software', 'virtual machine', 'manage', 'example'], outline: 'IaaS gives you infrastructure such as VMs (you manage the OS); PaaS gives a platform to deploy apps (e.g. App Service); SaaS is finished software you use (e.g. Microsoft 365).' },
    { q: 'How would you make a web application highly available in the cloud?', keywords: ['availability zones', 'load balancer', 'auto scaling', 'backup', 'redundancy', 'health check'], outline: 'Run instances in multiple availability zones behind a load balancer, use auto-scaling and health checks, a managed database with replicas and backups, and monitoring.' },
    { q: 'What is the principle of least privilege?', keywords: ['minimum', 'permissions', 'iam', 'role', 'access', 'security'], outline: 'Give users and services only the permissions they need and nothing more, using IAM roles and policies, and review access regularly.' },
    { q: 'What problem do containers like Docker solve?', keywords: ['environment', 'consistent', 'dependencies', 'image', 'portable', 'works on my machine'], outline: 'They package an app with its dependencies into an image that runs the same everywhere, fixing "it works on my machine" and making deployment consistent.' },
    { q: 'How would you keep cloud costs under control?', keywords: ['monitor', 'budget', 'shut down', 'right-size', 'reserved', 'tags', 'alerts'], outline: 'Set budgets and alerts, tag resources, right-size instances, shut down unused resources, use auto-scaling and reserved or spot pricing where it fits.' },
    { q: 'What is the difference between a region and an availability zone?', keywords: ['region', 'geographic', 'availability zone', 'data centre', 'isolated', 'latency'], outline: 'A region is a geographic area; availability zones are separate data centres within a region, isolated from each other so one failing does not take down the others.' },
    { q: 'What is CI/CD and why does it matter?', keywords: ['continuous integration', 'deployment', 'pipeline', 'automated', 'tests', 'build'], outline: 'Continuous integration builds and tests every change automatically; continuous delivery or deployment releases it through a pipeline. It catches problems early and makes releases routine.' },
  ],
};

function shuffle(list, seed = Date.now()) {
  const a = [...list];
  let s = seed % 2147483647;
  for (let i = a.length - 1; i > 0; i -= 1) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Pick questions for a session. type: behavioural | technical | mixed */
function pick({ stream, type, count }) {
  const tech = TECHNICAL[stream] || TECHNICAL['Software Engineering'];
  const b = shuffle(BEHAVIOURAL).map((x) => ({ ...x, type: 'behavioural' }));
  const t = shuffle(tech).map((x) => ({ ...x, type: 'technical' }));
  if (type === 'behavioural') return b.slice(0, count);
  if (type === 'technical') return t.slice(0, count);
  const out = [];
  for (let i = 0; out.length < count; i += 1) {
    const from = i % 2 === 0 ? t : b;
    if (from.length) out.push(from.shift());
    if (!t.length && !b.length) break;
  }
  return out;
}

module.exports = { BEHAVIOURAL, TECHNICAL, pick };
