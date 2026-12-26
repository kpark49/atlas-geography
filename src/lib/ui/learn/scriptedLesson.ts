/**
 * Plays a written lesson (#lib/learning/scripts.ts): narration with its
 * drawings, finding each country, cumulative practice, and the final
 * assessment. It decides what happens next; the page (LearnApp) owns the map,
 * the heading and the buttons, and is driven through `LessonHost`.
 */
import { shuffle } from '#lib/games/quiz.ts';
import { firstCheckHit, levelOf, markAnswer, meet, regionRecord } from '#lib/learning/course.ts';
import { nameChoices, Praise, practiceOrder, requeue, scoreAssessment, type AssessmentResult, type Part, type PartAnswer } from '#lib/learning/practice.ts';
import type { LearnProgress } from '#lib/learning/progress.ts';
import { numberWord } from '#lib/learning/scripts/parts.ts';
import { isTerritory, SCRIPTS, TERRITORIES, type Drawing, type LessonStep, type Narration, type Order, type Practice, type PracticeQuestion, type Recall, type RegionScript } from '#lib/learning/scripts.ts';
import { findPrompt, narrationLine, PRAISE, WHICH, withoutLead } from '#lib/learning/spokenLines.ts';
import { nameOf as countryName } from '#lib/learning/teaching.ts';
import type { RippleAnchor } from '#lib/map/effects.ts';
import type { Mark } from '#lib/map/palette.ts';

export interface LessonView {
  marks?: Record<string, Mark>;
  /** Places a click may choose; a territory looks like ordinary land while it is one of them. */
  can?: readonly string[];
  /** Places named on the map. */
  names?: readonly string[];
  drawings?: readonly Drawing[];
  /** Drawings to leave room for, when a later line will need it. */
  room?: readonly Drawing[];
  terrain?: boolean;
  /** Countries to keep in view; the whole region when left out. */
  view?: readonly string[];
  /** Mark the region's territory as one, with stripes and a tag. */
  territory?: boolean;
}

export interface LessonButton {
  label: string;
  run: () => void;
  primary?: boolean;
}

export interface LessonHost {
  readonly progress: LearnProgress;
  save(): void;
  show(view: LessonView): void;
  say(kicker: string, title: string, text?: string): void;
  note(text: string): void;
  setButtons(buttons: LessonButton[]): void;
  /** Names to choose from, or null for none. */
  setNames(names: { id: string; label: string }[] | null, run?: (id: string) => void): void;
  /** Open the box for typing a name, or close it (null). */
  setTyping(submit: ((text: string) => void) | null): void;
  /** Submit what is typed, as Enter does. */
  submitTyping(): void;
  /** Which place a typed name means: null when it isn't recognized, '' when nothing was typed. */
  matchName(text: string): string | null;
  onPick(run: ((id: string, anchor: RippleAnchor) => void) | null): void;
  /** Rings and a chime (or a low tone) for an answer: where it was clicked, or at a place. */
  ripple(at: RippleAnchor | string, right: boolean): void;
  /** Turn a place green or red for a moment, then let the color fade. */
  flash(id: string, right: boolean): void;
  later(run: () => void, ms: number): void;
  /**
   * Say a line aloud, then carry on once it has been heard. With sound off
   * (or no recording), carry on after `silentMs` instead.
   */
  speak(line: string, then?: () => void, silentMs?: number): void;
  /** Have a line ready to be said. */
  prepare(line: string): void;
  /** Clear timers, speech, clicks, typing and names. */
  clear(): void;
  /** An assessment has started or ended: the page hides its list of names meanwhile. */
  setTesting(testing: boolean): void;
  /** A lesson is over: carry on with whatever comes next. */
  next(): void;
  finish(result: AssessmentResult): void;
}

const nameOf = (id: string) => TERRITORIES[id]?.name ?? countryName(id);

/** Wait this long before offering a hint. */
const HINT_AFTER = 8000;
/** Speech waits this long after an answer, so it doesn't talk over the chime. */
const AFTER_CHIME = 550;
/** How long a right answer in practice, and any answer in the final, stays up before the next question. */
const AFTER_ANSWER = 900;
/** How long a line stays up before the next: an unhurried reading pace. */
const dwell = (text: string) => 1600 + 62 * text.replace(/<[^>]+>/g, '').length;
/** A line that opens with a short exclamation ("Exactly! …") has that as its title. */
function splitLead(text: string, fallback: string): [title: string, rest: string] {
  const lead = /^([^.!?<]{1,24}!) (.+)$/s.exec(text);
  return lead ? [lead[1], lead[2]] : [fallback, text];
}

export class ScriptedLesson {
  private readonly host: LessonHost;
  private readonly regionId: string;
  private readonly countries: readonly string[];
  private readonly script: RegionScript;
  private steps: LessonStep[] = [];
  private lesson = 0;
  private answers: PartAnswer[] = [];
  private readonly praise = new Praise(PRAISE);
  /** What the current step keeps in view. */
  private view: readonly string[] | undefined;

  constructor(host: LessonHost, regionId: string, countries: readonly string[]) {
    this.host = host;
    this.regionId = regionId;
    this.countries = countries;
    this.script = SCRIPTS[regionId];
  }

  private show(view: LessonView): void {
    this.host.show({ view: this.view, ...view });
  }

  private get notOne(): string {
    return `That isn’t one of the ${numberWord(this.countries.length)} countries. Try again.`;
  }

  private get record() {
    return regionRecord(this.host.progress, this.regionId);
  }

  /* ---------- opening ---------- */

  intro(): void {
    this.narrate(this.script.intro, 'Learn', () => this.offerAssessment(), { label: 'Skip intro', run: () => this.offerAssessment() });
  }

  private offerAssessment(): void {
    this.narrate(this.script.assessment, 'Initial assessment', () => this.assess(), { label: 'Skip assessment', run: () => this.endAssessment() }, 'Start');
  }

  private endAssessment(): void {
    this.record.tested = true;
    this.host.save();
    this.host.setTesting(false);
    this.host.next();
  }

  /**
   * What is known already. Names come one at a time to find on the map; with
   * the name list open, a place can also be clicked first and then named.
   * Nothing says whether an answer was right.
   */
  private assess(): void {
    const { host, countries } = this;
    host.setTesting(true);
    let left = shuffle(countries);
    let listOpen = false;
    let selected: string | null = null;
    let hits = 0;
    const before: Record<string, boolean> = {};
    let spoken = '';

    const answer = (name: string, picked: string | null) => {
      before[name] = picked === name;
      if (picked === name) firstCheckHit(host.progress, name, ++hits, Date.now());
      left = left.filter((id) => id !== name);
      selected = null;
      ask(picked ? 'Answer saved.' : '');
    };
    const ask = (note = '') => {
      host.clear();
      if (!left.length) {
        this.record.before = before;
        this.record.tested = true;
        host.save();
        host.setTesting(false);
        host.show({});
        host.say('Initial assessment', ...splitLead(this.script.assessed, 'Great!'));
        host.speak(this.script.assessed);
        return host.setButtons([{ label: 'Start learning', run: () => host.next(), primary: true }]);
      }
      const name = left[0];
      host.show({ can: countries, marks: selected ? { [selected]: 'target' } : {} });
      host.say(
        `Initial assessment · ${countries.length - left.length + 1} of ${countries.length}`,
        selected ? 'Which country is this?' : `Find ${nameOf(name)}`,
        selected ? 'Choose its name from the list.' : note || (listOpen ? 'Or click any country, then choose its name.' : ''),
      );
      if (!selected && spoken !== name) host.speak(findPrompt(nameOf(name)));
      spoken = name;
      host.onPick((id) => {
        if (!countries.includes(id)) return host.note(this.notOne);
        if (!listOpen) return answer(name, id);
        selected = id;
        ask();
      });
      if (listOpen) {
        host.setNames(
          [...left].sort((a, b) => nameOf(a).localeCompare(nameOf(b))).map((id) => ({ id, label: nameOf(id) })),
          (id) => {
            if (selected) return answer(id, selected);
            left = [id, ...left.filter((x) => x !== id)];
            ask();
          },
        );
      }
      host.setButtons([
        { label: 'I don’t know', run: () => answer(name, null) },
        {
          label: listOpen ? 'Hide name list' : 'Show name list',
          run: () => {
            listOpen = !listOpen;
            selected = null;
            ask();
          },
        },
        { label: 'Skip assessment', run: () => this.endAssessment() },
      ]);
    };
    ask();
  }

  /* ---------- lessons ---------- */

  /** Begin, or come back to, the lesson the learner is on. */
  start(): void {
    const { lessons } = this.script;
    // Never past a lesson with a country they haven't met (progress saved by an older version of the script).
    const unmet = lessons.findIndex((l) => l.meet.some((id) => levelOf(this.host.progress, id) === 0));
    this.lesson = Math.min(this.record.lesson, unmet < 0 ? lessons.length - 1 : unmet);
    this.steps = [...lessons[this.lesson].steps];
    this.step();
  }

  private tag(name = this.script.lessons[this.lesson].name): string {
    const { first, of } = this.script.numbering ?? { first: 1, of: this.script.lessons.length };
    return `Lesson ${first + this.lesson} of ${of} · ${name}`;
  }

  private step(): void {
    const step = this.steps.shift();
    if (!step) {
      this.record.lesson = this.lesson + 1;
      this.host.save();
      return this.host.next();
    }
    this.view = step.view ?? this.script.lessons[this.lesson].view;
    if (step.kind === 'narrate') return this.narrate(step, this.tag(), () => this.step());
    if (step.kind === 'recall') return this.recall(step);
    if (step.kind === 'order') return this.inOrder(step);
    this.practise(step, this.tag(step.name), () => this.step());
  }

  /** One line at a time, each with its drawings. Lines move on by themselves; the last waits for its button. */
  private narrate(narration: Narration, kicker: string, then: () => void, skip?: LessonButton, onward = 'Continue'): void {
    const { host } = this;
    const { beats, title, lit = [], teaches, names = teaches ? [teaches] : [] } = narration;
    const room = beats.flatMap((b) => b.drawings ?? []);
    const finish = () => {
      if (teaches && levelOf(host.progress, teaches) === 0) {
        meet(host.progress, teaches, Date.now());
        host.save();
      }
      then();
    };
    const line = (at: number) => {
      const beat = beats[at];
      const shown = beat.lit ?? lit;
      host.clear();
      this.show({ marks: Object.fromEntries(shown.map((id) => [id, 'target'])), names: beat.drawings?.some((d) => d.draw === 'sizes' || d.draw === 'word' || d.draw === 'tags') ? [] : names, drawings: beat.drawings, room, terrain: beat.terrain, ...(beat.view ? { view: beat.view } : {}) });
      host.say(kicker, title, beat.text);
      const last = at === beats.length - 1;
      host.setButtons([
        ...(last && beats.length > 1 ? [{ label: 'Replay', run: () => line(0) }] : []),
        last ? { label: onward, run: finish, primary: true } : { label: 'Next', run: () => line(at + 1), primary: true },
        ...(skip ? [skip] : []),
      ]);
      const said = narrationLine(narration, at);
      if (last) return host.speak(said);
      host.speak(said, () => line(at + 1), dwell(beat.text));
      host.prepare(narrationLine(narration, at + 1));
    };
    line(0);
  }

  /** Everything a click can choose: a territory only once it is being asked about. */
  private places(asked: readonly { id: string }[]): string[] {
    return [...this.countries, ...new Set(asked.map((q) => q.id).filter(isTerritory))];
  }

  /** A click on a territory while it isn't an answer doesn't count. */
  private isStray(id: string, can: readonly string[]): boolean {
    if (can.includes(id)) return false;
    if (isTerritory(id)) this.host.note(`That’s ${nameOf(id)}, ${TERRITORIES[id].status}. Try again.`);
    return true;
  }

  private mark(id: string, right: boolean, picked: string | null, helped: boolean, typed = false): void {
    if (isTerritory(id)) return;
    markAnswer(this.host.progress, id, { right, picked: picked && isTerritory(picked) ? null : picked, helped, typed }, Date.now());
    this.host.save();
  }

  /** Only the first answer counts, and one given after a hint is not counted as remembered. */
  private recall({ id, prompt, right, wrong, recap }: Recall): void {
    const { host, countries } = this;
    const tag = this.tag();
    let helped = false;
    let missed = false;
    const clue = withoutLead(wrong);
    const miss = (picked: string | null) => {
      if (!missed) this.mark(id, false, picked, false);
      missed = true;
      host.clear();
      this.show({ marks: { [id]: 'target', ...(picked ? { [picked]: 'wrong' as Mark } : {}) }, names: picked ? [picked] : [], drawings: recap });
      host.say(tag, picked ? 'Not quite!' : `This is ${nameOf(id)}`, clue);
      host.setButtons([{ label: 'Try again', run: ask, primary: true }]);
      host.later(() => host.speak(clue, ask, dwell(wrong)), picked ? AFTER_CHIME : 0);
    };
    const ask = () => {
      host.clear();
      this.show({ can: countries });
      host.say(tag, prompt);
      host.speak(prompt);
      const buttons: LessonButton[] = [{ label: 'I don’t know', run: () => miss(null) }];
      host.setButtons(buttons);
      host.later(() => {
        host.setButtons([
          {
            label: 'Hint',
            run: () => {
              helped = true;
              host.note(clue);
              host.speak(clue);
              host.setButtons(buttons);
            },
          },
          ...buttons,
        ]);
      }, HINT_AFTER);
      host.onPick((picked, anchor) => {
        if (this.isStray(picked, countries)) return;
        host.ripple(anchor, picked === id);
        if (picked !== id) return miss(picked);
        if (!missed) this.mark(id, true, id, helped);
        host.clear();
        this.show({ marks: { [id]: 'correct' }, names: [id] });
        host.say(tag, ...splitLead(right, 'Correct'));
        host.setButtons([{ label: 'Continue', run: () => this.step(), primary: true }]);
        host.later(() => host.speak(right, () => this.step(), dwell(right)), AFTER_CHIME);
      });
    };
    ask();
  }

  /** A chain of countries, clicked one after another. Each stays marked, so the chain grows across the map. */
  private inOrder({ ids, prompt }: Order): void {
    const { host } = this;
    const ask = (at: number) => {
      const id = ids[at];
      const found = ids.slice(0, at);
      const marks = Object.fromEntries(found.map((x) => [x, 'correct' as Mark]));
      host.clear();
      if (!id) {
        this.show({ marks, names: ids });
        host.say(this.tag('In order'), 'Nice job!', 'That’s the whole chain.');
        return host.setButtons([{ label: 'Continue', run: () => this.step(), primary: true }]);
      }
      this.show({ can: this.places(ids.map((x) => ({ id: x }))).filter((x) => !found.includes(x)), marks, names: found });
      host.say(`${this.tag('In order')} · ${at + 1} of ${ids.length}`, prompt);
      if (!at) host.speak(prompt);
      const miss = (picked: string | null) => {
        this.mark(id, false, picked, false);
        host.clear();
        this.show({ can: [id], marks: { ...marks, [id]: 'target', ...(picked ? { [picked]: 'wrong' as Mark } : {}) }, names: [...found, id, ...(picked ? [picked] : [])] });
        host.say(picked ? `Not quite · that’s ${nameOf(picked)}` : 'Here it is', `Click ${nameOf(id)}`, this.script.feedback.reminders[id]);
        host.later(() => host.speak(this.script.feedback.reminders[id]), picked ? AFTER_CHIME : 0);
        host.onPick((again, anchor) => {
          if (again !== id) return;
          host.ripple(anchor, true);
          ask(at + 1);
        });
      };
      host.setButtons([{ label: 'I don’t know', run: () => miss(null) }]);
      host.onPick((picked, anchor) => {
        if (found.includes(picked) || this.isStray(picked, this.countries)) return;
        host.ripple(anchor, picked === id);
        if (picked !== id) return miss(picked);
        this.mark(id, true, id, false);
        ask(at + 1);
      });
    };
    ask(0);
  }

  /** Each question comes back until it is answered right with no help. */
  private practise(practice: Practice, kicker: string, then: () => void): void {
    const { host } = this;
    const { reminders } = this.script.feedback;
    const asked = [...practice.questions, ...(practice.extra ?? [])];
    const can = this.places(asked);
    let queue = practiceOrder(practice);
    const pool = [...new Set(asked.map((q) => q.id))];

    const next = () => {
      const question = queue.shift();
      if (!question) return then();
      ask(question);
    };
    const ask = (question: PracticeQuestion) => {
      const { id, prompt } = question;
      host.clear();
      this.show({ can });
      const left = queue.length + 1;
      host.say(`${kicker} · ${left} to go`, prompt ?? findPrompt(nameOf(id)));
      host.speak(prompt ?? findPrompt(nameOf(id)));
      const miss = (picked: string | null) => {
        this.mark(id, false, picked, false);
        queue = requeue(queue, question, pool);
        host.clear();
        this.show({ marks: { [id]: 'correct', ...(picked ? { [picked]: 'wrong' as Mark } : {}) }, names: picked ? [id, picked] : [id], can: [id] });
        host.say(picked ? `Not quite · that’s ${nameOf(picked)}` : 'Here it is', `Click ${nameOf(id)}`, reminders[id]);
        host.later(() => host.speak(reminders[id]), picked ? AFTER_CHIME : 0);
        host.onPick((picked, anchor) => {
          if (picked !== id) return;
          host.onPick(null);
          host.ripple(anchor, true);
          host.later(next, 500);
        });
      };
      host.setButtons([{ label: 'I don’t know', run: () => miss(null) }]);
      host.onPick((picked, anchor) => {
        if (this.isStray(picked, can)) return;
        host.ripple(anchor, picked === id);
        if (picked !== id) return miss(picked);
        this.mark(id, true, id, false);
        host.clear();
        this.show({ marks: { [id]: 'correct' }, names: [id] });
        const praise = this.praise.next();
        host.say(kicker, praise ?? 'Correct');
        if (praise) host.speak(praise, next, AFTER_ANSWER);
        else host.later(next, AFTER_ANSWER);
      });
    };
    next();
  }

  /** Before trying the assessment again: the countries it showed to be shaky. */
  review(ids: readonly string[]): void {
    this.view = undefined;
    this.practise({ kind: 'practice', name: 'Review', questions: ids.map((id) => ({ id })) }, 'Review', () => this.final());
  }

  /* ---------- the final assessment ---------- */

  final(): void {
    const { host } = this;
    this.view = undefined;
    this.answers = [];
    host.clear();
    host.setTesting(true);
    host.show({});
    const [title, text] = this.script.final.locate;
    host.say('Final assessment · Part 1 of 3', title, text);
    host.speak(this.script.final.locate.join(' '));
    host.setButtons([
      { label: 'Begin', run: () => this.locate(shuffle(this.countries)), primary: true },
    ]);
  }

  private save(part: Part, id: string, right: boolean, since?: number): void {
    this.answers.push({ part, id, right, ...(since === undefined ? {} : { ms: performance.now() - since }) });
  }

  /**
   * Say whether an answer in the final was right. The color fades and nothing stays marked, so nobody can work
   * out the rest by elimination; a miss doesn't show the answer either, as the place comes up again in other parts.
   */
  private judge(right: boolean, place: string | null, at: RippleAnchor | string | null = place): string {
    const { host } = this;
    if (place) host.flash(place, right);
    if (at) host.ripple(at, right);
    const praise = right ? this.praise.next() : null;
    if (praise) host.speak(praise);
    return praise ?? (right ? 'Correct.' : 'Not quite.');
  }

  /** Part 1: click the named country. */
  private locate(left: string[]): void {
    const { host, countries } = this;
    const id = left[0];
    if (!id) return this.nameIt(shuffle(countries));
    host.clear();
    host.show({ can: countries });
    host.say(`Final assessment · Part 1 of 3 · ${countries.length - left.length + 1} of ${countries.length}`, `Find ${nameOf(id)}`);
    host.speak(findPrompt(nameOf(id)));
    const since = performance.now();
    const settle = (picked: string | null, anchor: RippleAnchor | null) => {
      const right = picked === id;
      host.onPick(null);
      host.setButtons([]);
      this.save('locate', id, right, since);
      host.note(picked ? this.judge(right, picked, anchor) : 'Skipped.');
      host.later(() => this.locate(left.slice(1)), AFTER_ANSWER);
    };
    host.onPick((picked, anchor) => {
      if (!countries.includes(picked)) return host.note(this.notOne);
      settle(picked, anchor);
    });
    host.setButtons([{ label: 'I don’t know', run: () => settle(null, null) }]);
  }

  /** Part 2: name the highlighted country, from four that are easily confused. */
  private nameIt(left: string[]): void {
    const { host, countries } = this;
    const id = left[0];
    if (!id) return this.offerComplete();
    host.clear();
    host.show({ marks: { [id]: 'target' } });
    host.say(`Final assessment · Part 2 of 3 · ${countries.length - left.length + 1} of ${countries.length}`, WHICH);
    // Said once: twelve times over would only get in the way.
    if (left.length === countries.length) host.speak(WHICH);
    const since = performance.now();
    host.setNames(
      nameChoices(id, this.script.final.lookalikes[id]).map((x) => ({ id: x, label: nameOf(x) })),
      (picked) => {
        host.setNames(null);
        this.save('name', id, picked === id, since);
        host.show({});
        host.note(this.judge(picked === id, id));
        host.later(() => this.nameIt(left.slice(1)), AFTER_ANSWER);
      },
    );
  }

  private offerComplete(): void {
    const { host } = this;
    host.clear();
    host.show({});
    const [title, text] = this.script.final.complete;
    host.say('Final assessment · Part 3 of 3', title, text);
    host.speak(this.script.final.complete.join(' '));
    host.setButtons([{ label: 'Begin', run: () => this.fillIn(new Set(), null), primary: true }]);
  }

  /** Part 3: click any place and type its name. Answered places go back to blank, so the map never fills in. */
  private fillIn(answered: Set<string>, selected: string | null, note = ''): void {
    const { host, countries } = this;
    const { territory } = this.script;
    const places = [...countries, ...(territory ? [territory] : [])];
    if (places.every((id) => answered.has(id))) return this.finish();
    const named = countries.filter((id) => answered.has(id)).length;
    host.clear();
    host.show({
      can: places,
      marks: selected ? { [selected]: 'target' } : {},
      territory: true,
      view: places,
    });
    host.say(
      `Final assessment · Part 3 of 3 · ${named} of ${countries.length} answered`,
      selected ? (selected === territory ? 'Which territory is this?' : 'Which country is this?') : 'Click a country, then name it',
      note || (selected || !territory ? '' : `The striped territory isn’t one of the ${numberWord(countries.length)}. It’s scored on its own.`),
    );
    host.onPick((id) => {
      if (!places.includes(id)) return;
      if (answered.has(id)) return host.note('You’ve already answered that one. Try another.');
      this.fillIn(answered, id);
    });
    const left = countries.length - named;
    const stop = { label: left ? `Finish with ${left} blank` : 'Finish', run: () => this.finish(), primary: !left && !selected };
    // With nothing marked, the last few could be hard to find.
    const pick = { label: 'Pick one for me', run: () => this.fillIn(answered, shuffle(places.filter((id) => !answered.has(id)))[0]) };
    if (!selected) return host.setButtons([pick, stop]);
    const settle = (right: boolean, tried = true) => {
      this.save('complete', selected, right);
      host.clear();
      host.show({ territory: true, view: places });
      host.note(tried ? this.judge(right, selected) : 'Skipped.');
      host.later(() => this.fillIn(answered.add(selected), null), AFTER_ANSWER);
    };
    const submit = (text: string) => {
      const guess = host.matchName(text);
      if (guess === '') return host.note('Type a name first.');
      if (guess === null) return host.note('That name isn’t recognized. Check the spelling and try again.');
      settle(guess === selected);
    };
    host.setTyping(submit);
    host.setButtons([{ label: 'Save', run: () => host.submitTyping(), primary: true }, { label: 'I don’t know', run: () => settle(false, false) }, stop]);
  }

  private finish(): void {
    this.host.clear();
    this.host.setTesting(false);
    this.host.finish(scoreAssessment(this.countries, this.answers, this.script.territory));
  }
}
