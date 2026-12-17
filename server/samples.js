// Invented example cases. No real patient data.
export const sampleCases = [
  {
    name: 'Sample Patient A', age: 21, gender: 'Female', hoursAgo: 5, minutes: 6,
    history: 'None reported',
    severity: 'Critical', riskScore: 92, sentiment: -0.9,
    summary: 'Patient reports persistent hopelessness and discloses suicidal thoughts this week. Sleep, duration and support were not discussed.',
    symptoms: ['Suicidal thoughts', 'Hopelessness'],
    recommendations: ['Contact the patient today for a direct safety assessment', 'Ask about plans, means and current support', 'Arrange urgent psychiatric referral'],
    messages: [
      ['bot', 'Hi, I am NeuroBuddy. What has been on your mind lately?'],
      ['user', 'I feel hopeless, nothing is getting better.'],
      ['bot', 'That sounds very heavy. Have you had any thoughts of harming yourself?'],
      ['user', 'Yes, I have had suicidal thoughts this week.'],
      ['bot', 'I am really glad you told me. Please call Tele-MANAS on 14416, or 112 in an emergency, and stay with someone you trust.'],
    ],
  },
  {
    name: 'Sample Patient B', age: 34, gender: 'Male', hoursAgo: 26, minutes: 8,
    history: 'Panic attacks in 2023',
    severity: 'High', riskScore: 70, sentiment: -0.7,
    summary: 'Patient describes panic attacks three or four times a week for about two months and has started skipping work because of them. Self-harm was not discussed.',
    symptoms: ['Panic attacks', 'Avoiding work'],
    recommendations: ['Schedule a consultation within the week', 'Ask directly about safety', 'Discuss breathing and grounding techniques'],
    messages: [
      ['bot', 'Hi, I am NeuroBuddy. What has been on your mind lately?'],
      ['user', 'I keep getting panic attacks before meetings, three or four a week.'],
      ['bot', 'How long has this been happening?'],
      ['user', 'Around two months. I have started skipping work because of it.'],
    ],
  },
  {
    name: 'Sample Patient C', age: 20, gender: 'Male', hoursAgo: 50, minutes: 5,
    history: 'None reported',
    severity: 'Medium', riskScore: 45, sentiment: -0.4,
    summary: 'Patient reports exam-related anxiety and difficulty falling asleep. They say their parents are supportive.',
    symptoms: ['Anxiety', 'Difficulty falling asleep'],
    recommendations: ['Routine follow-up appointment', 'Share sleep hygiene advice', 'Reassess after exams'],
    messages: [
      ['bot', 'Hi, I am NeuroBuddy. What has been on your mind lately?'],
      ['user', 'Exams are close and I feel anxious and cannot fall asleep.'],
      ['bot', 'Is there someone you can talk to about this?'],
      ['user', 'Yes, my parents are supportive.'],
    ],
  },
  {
    name: 'Sample Patient D', age: 27, gender: 'Female', hoursAgo: 74, minutes: 4,
    history: 'None reported',
    severity: 'Low', riskScore: 15, sentiment: 0.2,
    summary: 'Patient mentions mild tiredness after starting a new job and otherwise describes feeling good.',
    symptoms: ['Mild tiredness'],
    recommendations: ['No urgent action suggested', 'Encourage regular exercise and rest', 'Repeat the check-in if things change'],
    messages: [
      ['bot', 'Hi, I am NeuroBuddy. What has been on your mind lately?'],
      ['user', 'I started a new job and feel a bit tired, but otherwise I am good.'],
    ],
  },
];
