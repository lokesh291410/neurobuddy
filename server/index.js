import { app } from './app.js';
import { geminiEnabled } from './ai.js';

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`NeuroBuddy is running on http://localhost:${port}`);
  console.log(geminiEnabled() ? 'AI: Gemini' : 'AI: built-in keyword engine (set GEMINI_API_KEY to use Gemini)');
});
