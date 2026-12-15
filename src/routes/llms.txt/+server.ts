import { MAP_QUIZZES, flagQuizPath, mapQuizPath } from '#lib/mapQuizzes.ts';
import { SITE_NAME, absolute } from '#lib/site.ts';

export const prerender = true;

/**
 * /llms.txt: a plain summary of the site for AI assistants and search tools
 * (the llmstxt.org format), built from the same page list as the sitemap so
 * new quiz pages show up here too.
 */
export function GET(): Response {
  const link = (name: string, path: string, note: string) => `- [${name}](${absolute(path)}): ${note}`;
  const continents = MAP_QUIZZES.filter((q) => q.kind === 'continent');
  const regions = MAP_QUIZZES.filter((q) => q.kind === 'region');
  const quizLines = (quizzes: typeof MAP_QUIZZES) =>
    quizzes.map((q) => link(`${q.name} Map Quiz`, mapQuizPath(q), `all ${q.size} countries of ${q.inSentence}`)).join('\n');

  const text = `# ${SITE_NAME}

> ${SITE_NAME} is a free geography website built to teach the world map as quickly as possible: a guided, adaptive learning mode for beginners, a fast, customizable map quiz and a flag quiz, covering all 197 countries. Learn the map. Master the map.

${SITE_NAME} is made for one job, learning where every country is, and is designed around how memory works rather than around repetition alone:

- **It starts from what you already know.** Each region begins with a quick check, so time goes to the countries you miss, not the ones you know.
- **Short lessons, then spaced review.** Countries are taught a few at a time, by their neighbors and position, and come back for review just as they start to slip, until they stick.
- **A final check** confirms a region is mastered before moving on.
- **Fast by design.** Pages are pre-built and load in moments; there is nothing to install, no account, no sign-up and no ads. Progress is saved in the browser.
- **Every country is playable**, including the tiny ones: Vatican City, Monaco, Tuvalu and other small island nations get clickable markers and island close-ups, so nothing is skipped.
- **Works on phones, tablets and computers**, with a flat map or a 3D globe, in light or dark mode.

Good for students, teachers and classrooms, trivia and quiz fans, travelers, and anyone who wants to finally know the world map.

## Main pages

${link('Learn the World Map', '/learn', "guided, adaptive learning mode, one region at a time: a quick check of what you know, short lessons, spaced review and a final check. The best place to start for beginners")}
${link('World Map Quiz', '/world-map-quiz', 'the full quiz, all 197 countries. Click each country or type its name, on a flat map or a 3D globe, with choices of regions, the 50 or 100 best-known countries, tries per question, a timer and more')}
${link('Flag Quiz', '/flag-quiz', 'name every country from its flag. Type the country, with forgiving or strict spelling, a choice of regions or the 50 or 100 best-known countries, tries per question, a timer, and missed flags to retry. The country is said aloud after each answer')}
${link('Home', '/', 'every mode and quiz in one place')}

## Map quizzes by continent

${quizLines(continents)}

## More map quizzes

${quizLines(regions)}

## Flag quizzes by region

${MAP_QUIZZES.map((q) => link(`${q.name} Flag Quiz`, flagQuizPath(q), `name all ${q.size} flags of ${q.inSentence}`)).join('\n')}

## Details

- Countries: the 193 UN member states plus Vatican City, Palestine, Taiwan and Kosovo (197 in all), with familiar English names; common alternatives (for example Czechia, Côte d'Ivoire, Burma) are accepted as typed answers.
- Cost: free. No account, no sign-up, no ads.
- Language: English.
`;
  return new Response(text, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
