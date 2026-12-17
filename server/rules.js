// Built-in keyword engine. It does two jobs:
//  1. Crisis detection, which always runs, whatever Gemini says.
//  2. A fallback chat and report when Gemini is missing or fails.

export const QUESTION_COUNT = 6;

const CRISIS = [
  /suicid/gi,
  /\b(kill|hurt|harm|cut)(ing|ting)?\s+my\s?self\b/gi,
  /\bself[\s-]?harm/gi,
  /\b(end|ending|take|taking)\s+(my|my own)\s+life\b/gi,
  /\bend(ing)? it all\b/gi,
  /\b(want|wish|going|ready|rather)\s+(to\s+)?(die|be dead|be gone)\b/gi,
  /\bwish i (was|were) dead\b/gi,
  /\b(don['’]?t|do not|no longer)\s+want\s+to\s+(live|be alive|exist|wake up)\b/gi,
  /\bno (reason|point) (to|in) (live|living)\b/gi,
  /\b(better( off)?|happier) (dead|without me)\b/gi,
  /\b(happier|better( off)?)\b.{0,20}\bif i\b.{0,20}\b(gone|disappear(ed)?|dead|not here|wasn['’]?t here)\b/gi,
  /\b(disappear(ed)?|sleep) forever\b/gi,
  /\b(want|wish|wanna)\b.{0,15}\b(disappear(ed)?|never wake up)\b/gi,
  /\b(khudkushi|khudkhushi|aatmahatya|atmahatya)\b/gi,
  /\bmar(na|ne)\s+(chah|ka man)/gi,
  /\bjeena nahi/gi,
  /आत्महत्या|खुदकुशी|मरना चाह|जीना नहीं/g,
];

// Only a denial directly before the phrase cancels it ("no suicidal thoughts").
// Anything less clear still counts, because missing a crisis is the worse mistake.
const DENIAL = /\b(no|not|never|without|don['’]?t have|do not have|haven['’]?t had)(\s+(any|had|having|been|felt|feeling|thoughts of|thought of|thoughts about|thought about))*\s+$/i;

export function detectCrisis(text) {
  return CRISIS.some((pattern) =>
    [...text.matchAll(pattern)].some((m) => !DENIAL.test(text.slice(0, m.index))));
}

const ASKS_ABOUT_HARM = /(harm|hurt)(ing)? yourself|suicid|end(ing)? your life/i;
const AFFIRMS = /^\s*(yes|yeah|yep|yup|ya|yaa|ha|haa|haan|han|ji|sometimes|maybe|often|a few|a little|once|i have|i did|हाँ|हां|कभी)(?![a-z])/i;

// A bare "yes" is a crisis when the question was about self-harm.
export function crisisInHistory(history) {
  return history.some((m, i) =>
    m.role === 'user' &&
    (detectCrisis(m.content) || (ASKS_ABOUT_HARM.test(history[i - 1]?.content || '') && AFFIRMS.test(m.content))));
}

const QUESTIONS = [
  'Thank you for telling me. How long have you been feeling this way?',
  'I understand. How have your sleep, appetite and energy been?',
  'Thanks for sharing that. How is this affecting your studies, work or daily routine?',
  'That helps. Do you have someone you can talk to, such as family or friends?',
  'I ask everyone this: have you had any thoughts of harming yourself?',
];

export function rulesReply(answerCount, crisis) {
  if (crisis) {
    return 'I am really glad you told me. You deserve support right now. Please call Tele-MANAS on 14416, or 112 in an emergency, and stay with someone you trust. Are you safe at this moment?';
  }
  return QUESTIONS[answerCount - 1] || 'Thank you for being so open. Please press "Finish and see report" when you are ready.';
}

const SYMPTOMS = [
  ['Hopelessness', 3, /hopeless|worthless|no hope|empty inside/i],
  ['Panic attacks', 3, /panic/i],
  ['Loss of functioning', 3, /can['’]?t (cope|function|get out of bed|work|study)|stopped going|skipping (work|class|college)/i],
  ['Low mood', 2, /\b(sad|depress\w*|crying|cry|unhappy|miserable|low mood|udaas)\b/i],
  ['Anxiety', 2, /anxi|nervous|worr(y|ied)|overthink|scared|fear|ghabra/i],
  ['Sleep problems', 2, /insomnia|(unable to|can['’]?t|cannot|not|trouble) (fall a)?sleep|poor sleep|sleepless|neend nahi/i],
  ['Social withdrawal', 2, /lonely|alone|isolat|withdrawn|no friends|nobody/i],
  ['Stress', 1, /stress|tension|pareshan|pressure|overwhelm|burn(t|ed)? ?out/i],
  ['Low energy', 1, /tired|fatigue|exhaust|no energy/i],
  ['Trouble concentrating', 1, /concentrat|focus|distract/i],
  ['Appetite change', 1, /no appetite|poor appetite|not eating|overeating/i],
  ['Irritability', 1, /angry|irritab|anger|frustrat/i],
];
const POSITIVE = /\b(good|fine|happy|great|better|calm|supportive|okay|ok|relaxed|hopeful)\b/gi;

export function rulesReport(answers, crisis) {
  const text = answers.join('\n');
  const found = SYMPTOMS.filter(([, , pattern]) => pattern.test(text));
  const weight = found.reduce((sum, [, w]) => sum + w, 0);
  const positive = (text.match(POSITIVE) || []).length;

  const severity = crisis ? 'Critical' : weight >= 8 ? 'High' : weight >= 3 ? 'Medium' : 'Low';
  const riskScore = crisis ? 90 : Math.min(79, weight * 7);
  const negative = weight + (crisis ? 5 : 0);
  const sentiment = (positive - negative) / (positive + negative + 5); // the +5 keeps short answers from scoring as extreme

  const symptoms = found.map(([name]) => name);
  if (crisis) symptoms.unshift('Possible self-harm or suicidal thoughts');

  const summary = symptoms.length
    ? `Keyword screening of the patient's answers found: ${symptoms.join(', ').toLowerCase()}. Please read the transcript for context.`
    : "Keyword screening of the patient's answers found no listed symptoms. Please read the transcript for context.";

  const recommendations = {
    Critical: ['Contact the patient today for a direct safety assessment', 'Ask about plans, means and current support', 'Arrange urgent psychiatric referral'],
    High: ['Schedule a consultation within the week', 'Assess effect on daily functioning', 'Ask directly about safety'],
    Medium: ['Arrange a routine follow-up', 'Discuss sleep and stress management', 'Reassess in two weeks'],
    Low: ['No urgent action suggested', 'Offer general wellbeing advice', 'Repeat the check-in if things change'],
  }[severity];

  return { severity, riskScore, sentiment, summary, symptoms, recommendations };
}
