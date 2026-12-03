import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { db, get, migrate, run, transaction } from './db.js';
import { normalizePhrase, type Category } from './lib/constants.js';

/**
 * Demo data: realistic dictionary entries, example accounts, community submissions, votes and history.
 * This is seed content written by hand for the demo — all live translations come from the AI.
 */

type Seed = [phrase: string, plain: string, explanation: string, category: Category, example: string, humour: number];

const PHRASES: Seed[] = [
  ["Let's circle back on this", "I don't want to deal with this right now.", 'Used to postpone a topic indefinitely while sounding proactive. The circle rarely closes.', 'Meetings', '"Great question, let\'s circle back on this after the offsite."', 7],
  ["Let's take this offline", 'Please stop talking about this in front of everyone.', 'Ends an awkward or off-topic discussion in a group setting by promising a private chat that may never happen.', 'Meetings', '"Interesting point about the budget overrun — let\'s take this offline."', 6],
  ['This meeting could have been an email', 'You have wasted 45 minutes of my life.', 'A widely shared sentiment, rarely said out loud to the organiser.', 'Meetings', '"Not to be that person, but this meeting could have been an email."', 8],
  ['Can everyone see my screen?', 'Please wait while I fight the video-call software.', 'The opening ritual of every remote meeting, followed by sharing the wrong window.', 'Meetings', '"Okay, can everyone see my screen? …How about now?"', 6],
  ["Let's put a pin in it", "We are never discussing this again, but I won't say that.", 'A softer cousin of "circle back"; the pin is permanent.', 'Meetings', '"Love the energy, let\'s put a pin in it for Q3."', 6],
  ["You're on mute", 'We have heard nothing you said for the past two minutes.', 'The most-spoken phrase of the remote-work era.', 'Meetings', '"Sorry Dave, you\'re on mute. Still on mute. Dave."', 7],
  ['Per my last email', 'Can you read? I already told you this.', 'The politest possible way to say "I told you so" in writing.', 'Emails', '"Per my last email, the deadline is Friday."', 9],
  ['Just looping in…', "I'm adding a witness / your boss so you'll finally respond.", 'Adding someone to an email thread, often to apply gentle pressure.', 'Emails', '"Just looping in Sarah for visibility."', 8],
  ['Gentle reminder', 'This is your second warning and I am losing patience.', 'Nothing about it is gentle. Escalates to "friendly reminder", then "urgent".', 'Emails', '"Gentle reminder that the report was due yesterday."', 7],
  ['Hope this email finds you well', 'I do not care how you are; here is my request.', 'Obligatory email opener that signals a request is coming.', 'Emails', '"Hope this email finds you well! I need the numbers by 3pm."', 5],
  ['Thanks in advance', 'You are doing this whether you like it or not.', 'Pre-emptively thanking someone so declining feels rude.', 'Emails', '"Could you cover the weekend shift? Thanks in advance!"', 7],
  ['Leverage our synergies', 'Get different teams to work together.', 'Classic buzzword combo meaning collaboration, usually announced in a slide deck with arrows.', 'Management', '"Post-merger, we need to leverage our synergies across regions."', 9],
  ["We're like a family here", 'We will expect unpaid overtime and loyalty without raises.', 'Often a red flag in job adverts and team meetings about "going the extra mile".', 'HR', '"At this company, we\'re like a family here — so about that weekend work…"', 9],
  ['Low-hanging fruit', 'The easy stuff we should have done ages ago.', 'Tasks that are easy wins; the fruit is often already rotten.', 'Productivity', '"Let\'s grab the low-hanging fruit before the board meeting."', 6],
  ['Move the needle', 'Make any measurable difference at all.', 'Refers to producing a noticeable impact, usually on a metric nobody understands.', 'Management', '"This campaign really needs to move the needle on engagement."', 6],
  ['Bandwidth', 'Time, energy, or the will to live.', 'Borrowed from networking to describe human capacity, implying people are routers.', 'Productivity', '"I don\'t have the bandwidth to take on another project."', 6],
  ['Touch base', 'Talk briefly, probably about nothing new.', 'A baseball metaphor for a short check-in that could have been a message.', 'Meetings', '"Let\'s touch base on Monday to see where we are."', 5],
  ['Deep dive', 'A very long meeting about a slide.', 'A thorough examination of a topic, often scheduled for two hours on a Friday.', 'Meetings', '"We\'ll do a deep dive into the churn numbers next week."', 6],
  ['Boil the ocean', "Try to do everything at once, which won't work.", 'Warning against an over-ambitious scope. Usually said by the person who expanded the scope.', 'Project Management', '"Let\'s not boil the ocean — just fix the login page."', 7],
  ['Scope creep', 'The project keeps growing and the deadline does not.', 'Gradual expansion of requirements after the project starts.', 'Project Management', '"The \'small tweak\' turned into a new app. Classic scope creep."', 6],
  ["It's on the roadmap", 'It will never happen.', 'A polite way of deferring feature requests to an undefined future.', 'Project Management', '"Dark mode? Great idea — it\'s on the roadmap."', 8],
  ['Quick win', 'Something I can claim credit for by Friday.', 'A small, fast achievement used to show momentum to leadership.', 'Project Management', '"Fixing the typo on the homepage is a nice quick win."', 5],
  ['Hard stop', "I'm leaving at that time, even mid-sentence.", 'Signals a strict end time to a meeting, often used as an escape hatch.', 'Deadlines', '"Just a heads up, I have a hard stop at 2."', 5],
  ['EOD', 'Some time before midnight, possibly tomorrow morning.', '"End of day" — whose day and which time zone remain unclear.', 'Deadlines', '"Can you get me those numbers by EOD?"', 6],
  ['ASAP', 'Yesterday.', 'As soon as possible; in practice it means drop everything else.', 'Deadlines', '"Need the deck updated ASAP, CEO is asking."', 6],
  ['Tight turnaround', 'We messed up the planning and now it is your problem.', 'A short deadline caused by someone else\'s delay.', 'Deadlines', '"Sorry for the tight turnaround — the client needs it in an hour."', 7],
  ["We're going in a different direction", "You're fired / your idea is rejected.", 'Gentle phrasing for a rejection, used in hiring, design reviews, and layoffs.', 'HR', '"Thanks for interviewing; we\'ve decided to go in a different direction."', 8],
  ['Right-sizing', 'Layoffs.', 'Corporate euphemism for cutting jobs, as though the company was the wrong size before.', 'HR', '"As part of our right-sizing initiative, some roles will be affected."', 9],
  ['Opportunity for growth', 'Something you are bad at.', 'Performance-review language for weaknesses.', 'HR', '"Time management is an opportunity for growth for you this year."', 7],
  ['Competitive salary', 'Below market rate, but we will not tell you the number.', 'Common in job adverts that avoid disclosing pay.', 'HR', '"We offer a competitive salary and free fruit on Fridays."', 8],
  ["That's an interesting perspective", 'That is a terrible idea.', 'A polite way to disagree without starting a fight.', 'Office Politics', '"That\'s an interesting perspective, Greg. Anyone else?"', 8],
  ['With all due respect', 'With absolutely no respect.', 'A prefix that signals an incoming insult wrapped in politeness.', 'Office Politics', '"With all due respect, that plan will bankrupt us."', 8],
  ["Let's align on this", 'Agree with me.', 'Requests consensus, typically on the speaker\'s own position.', 'Office Politics', '"Before we present, let\'s align on the messaging."', 6],
  ['I hear what you are saying', 'I am going to ignore what you are saying.', 'Acknowledges input without committing to act on it.', 'Office Politics', '"I hear what you\'re saying, but we\'re keeping the deadline."', 7],
  ['Visibility', 'So my manager knows I did something.', 'Usually requested when someone wants credit or a paper trail.', 'Office Politics', '"CC\'ing the VP for visibility."', 7],
  ['Think outside the box', 'Come up with ideas, but not ones that cost money or change anything.', 'Encourages creativity within strict, unspoken limits.', 'Productivity', '"We really need to think outside the box on this — with zero budget."', 7],
  ['Wear many hats', 'Do three jobs for one salary.', 'Job-advert code for an understaffed role.', 'HR', '"In this startup role, you\'ll wear many hats."', 8],
  ['Paradigm shift', 'We changed one small thing and made a slide about it.', 'Originally a scientific concept, now applied to new expense-report software.', 'Management', '"The new intranet represents a paradigm shift in how we collaborate."', 8],
  ['North star metric', 'The one number the CEO checks.', 'The single metric a company prioritises above all others.', 'Management', '"Daily active users is our north star metric."', 5],
  ['Run it up the flagpole', 'Ask the boss before anyone commits to anything.', 'Testing an idea with leadership before proceeding.', 'Management', '"Let me run it up the flagpole and see who salutes."', 7],
  ['Action item', 'A task nobody volunteered for but someone now owns.', 'A follow-up task assigned in a meeting, usually to whoever was late.', 'Productivity', '"Action item for you: update the spreadsheet."', 5],
  ['Ping me', 'Send me a message that I will reply to in three days.', 'Request for a quick message via chat or email.', 'Productivity', '"Ping me if anything comes up."', 4],
  ["Let's revisit the proposed direction", "Your idea isn't working and we need to change course.", 'A soft way of rejecting or redirecting someone\'s plan without saying it failed.', 'Office Politics', '"Given the feedback, I think we should revisit the proposed direction."', 6],
  ["Let's explore alternative approaches", "I don't like your approach.", 'A diplomatic way of rejecting an idea while appearing open-minded.', 'Office Politics', '"Thanks for this. Let\'s explore alternative approaches before we commit."', 6],
];

const USERS = [
  { email: 'demo@corptranslator.app', password: 'synergy123', name: 'Alex Rivera', title: 'Senior Associate, Strategic Things', color: 'violet', bio: 'Fluent in English and Corporate. Still learning Passive Aggressive.' },
  { email: 'priya@corptranslator.app', password: 'synergy123', name: 'Priya Shah', title: 'Head of Alignment', color: 'orange', bio: 'I have opinions about meeting invites.' },
  { email: 'marcus@corptranslator.app', password: 'synergy123', name: 'Marcus Chen', title: 'VP of Circling Back', color: 'sky', bio: 'Will circle back on writing a bio.' },
  { email: 'jo@corptranslator.app', password: 'synergy123', name: 'Jo Okafor', title: 'Chief Vibes Officer', color: 'emerald', bio: null },
  { email: 'sam@corptranslator.app', password: 'synergy123', name: 'Sam Lindqvist', title: 'Junior Synergy Intern', color: 'rose', bio: 'Here for the free coffee.' },
];

const COMMUNITY: [userIdx: number, ...Seed][] = [
  [1, "Let's not reinvent the wheel", "Copy whatever we did last time, even though it didn't work.", 'Used to discourage new approaches by favouring existing solutions, whatever their quality.', 'Project Management', '"Let\'s not reinvent the wheel — reuse last year\'s deck."', 6],
  [2, 'Open the kimono', 'Share the real numbers with us.', 'An outdated, cringe-worthy phrase for revealing confidential information to partners.', 'Management', '"We\'ll need them to open the kimono on their revenue before we sign."', 7],
  [3, 'Drink from the firehose', 'You will be overwhelmed for your first three months.', 'Describes onboarding with an overwhelming amount of information.', 'HR', '"Your first week will be like drinking from the firehose."', 7],
  [1, 'Ducks in a row', 'Get organised before anyone important notices.', 'Ensuring everything is prepared and in order.', 'Project Management', '"Let\'s get our ducks in a row before the audit."', 5],
  [4, 'Socialise the idea', 'Talk to people one by one until they stop objecting.', 'Informally sharing a proposal to build support before a formal decision.', 'Office Politics', '"Let me socialise the idea with the leadership team first."', 7],
  [2, 'Value-add', 'A reason for me to be in this meeting.', 'Describing the extra benefit of a contribution, often vaguely.', 'Management', '"What\'s the value-add of this initiative for our customers?"', 6],
  [0, 'Out of pocket', "I'm unavailable, and probably at the beach.", 'Means unreachable for a period; confusingly also means paying with your own money.', 'Emails', '"I\'ll be out of pocket Thursday afternoon."', 5],
];

const TRANSLATIONS = [
  { u: 0, input: "Let's circle back on this after aligning with the relevant stakeholders.", p: 'brutally_honest', out: "I don't want to deal with this right now. Ask me again never.", hidden: 'I need someone more senior to make this decision so it isn\'t my fault.', exp: '"Circle back" means revisit later; "aligning with stakeholders" means getting the right people to agree first.', cat: 'Meetings', h: 8, j: 82 },
  { u: 1, input: "Let's circle back on this after aligning with the relevant stakeholders.", p: 'sarcastic', out: 'Let\'s orbit this topic like a lost satellite until everyone forgets it existed.', hidden: 'No one wants to own this decision.', exp: 'Postponing a decision until the right people have agreed.', cat: 'Meetings', h: 8, j: 82 },
  { u: 2, input: "Let's circle back on this after aligning with the relevant stakeholders.", p: 'gen_z', out: "ngl this convo is giving 'not my problem rn', we'll vibe check w the bosses later", hidden: null, exp: 'A postponement pending agreement from decision makers.', cat: 'Meetings', h: 7, j: 82 },
  { u: 0, input: 'We need to leverage our synergies to maximise cross-functional collaboration.', p: 'professional', out: 'We need different departments to work together.', hidden: 'Teams are currently not talking to each other.', exp: '"Leverage synergies" and "cross-functional collaboration" are buzzwords for teamwork between departments.', cat: 'Management', h: 9, j: 95 },
  { u: 3, input: 'We need to leverage our synergies to maximise cross-functional collaboration.', p: 'office_gossip', out: 'Okay so apparently Marketing and Sales haven\'t spoken since the Christmas party, and now leadership wants a group hug.', hidden: 'A reorg might be coming.', exp: 'Corporate-speak for teamwork between departments.', cat: 'Office Politics', h: 9, j: 95 },
  { u: 4, input: 'Per my last email, please action this ASAP.', p: 'passive_aggressive', out: 'As I ALREADY said, which you would know if you read things, do it now. Thanks!!', hidden: 'I am screenshotting this for HR.', exp: '"Per my last email" points out repetition; "action" used as a verb means "do".', cat: 'Emails', h: 8, j: 64 },
];

const H2C = [
  { u: 0, input: "I don't want to do this.", i: 9, out: 'At this juncture, I propose we strategically re-evaluate resource allocation to ensure optimal alignment of deliverable ownership with our core value-driving priorities.', hidden: 'No.', exp: 'Turned a refusal into a "re-evaluation", added nominalisations and stacked buzzwords.', cat: 'Productivity', h: 9 },
  { u: 2, input: "I don't want to do this.", i: 4, out: "I'd like to revisit the scope and priorities of this request before committing.", hidden: 'I am not doing this.', exp: 'Polite deferral framed as prioritisation.', cat: 'Productivity', h: 5 },
  { u: 1, input: 'This meeting is pointless.', i: 7, out: "I'm not sure this forum is the most efficient vehicle for driving actionable outcomes — shall we async this going forward?", hidden: 'I want to leave.', exp: 'Reframed boredom as a concern about efficiency and proposed asynchronous work.', cat: 'Meetings', h: 7 },
];

export async function seed(opts: { reset?: boolean } = {}) {
  if (opts.reset) {
    db.exec(`DROP TABLE IF EXISTS favourites; DROP TABLE IF EXISTS phrase_votes; DROP TABLE IF EXISTS daily_phrases;
             DROP TABLE IF EXISTS translations; DROP TABLE IF EXISTS corporate_phrases; DROP TABLE IF EXISTS users;`);
    migrate();
  }

  const hash = await bcrypt.hash(USERS[0].password, 10);
  transaction(() => {
    const userIds: number[] = USERS.map((u, i) => {
      const existing = get<{ id: number }>('SELECT id FROM users WHERE email = ?', u.email);
      if (existing) return existing.id;
      return Number(
        run(
          `INSERT INTO users (email, password_hash, display_name, job_title, bio, avatar_color, created_at)
           VALUES (?, ?, ?, ?, ?, ?, datetime('now', ?))`,
          u.email, hash, u.name, u.title, u.bio, u.color, `-${30 - i * 4} days`,
        ).lastInsertRowid,
      );
    });

    const insertPhrase = (s: Seed, userId: number | null, daysAgo: number) => {
      const [phrase, plain, exp, cat, example, humour] = s;
      const r = run(
        `INSERT OR IGNORE INTO corporate_phrases
          (phrase, phrase_normalized, plain_english, explanation, category, example_usage, humour_rating, user_id, is_community, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))`,
        phrase, normalizePhrase(phrase), plain, exp, cat, example, humour, userId, userId ? 1 : 0, `-${daysAgo} days`, `-${daysAgo} days`,
      );
      return r.changes ? Number(r.lastInsertRowid) : get<{ id: number }>('SELECT id FROM corporate_phrases WHERE phrase_normalized = ?', normalizePhrase(phrase))!.id;
    };

    const phraseIds = PHRASES.map((s, i) => insertPhrase(s, null, 40 - (i % 20)));
    const communityIds = COMMUNITY.map(([u, ...s], i) => insertPhrase(s, userIds[u], 9 - i));

    // Votes: deterministic spread so "popular" lists look realistic.
    const vote = (u: number, p: number, v: 1 | -1) =>
      run('INSERT OR IGNORE INTO phrase_votes (user_id, phrase_id, value) VALUES (?, ?, ?)', userIds[u], p, v);
    phraseIds.forEach((pid, i) => {
      // Funnier phrases get more upvotes (humour 9 → 5 votes, 5 → 1), with the odd downvote for realism.
      const ups = Math.max(0, Math.min(userIds.length, PHRASES[i][5] - 4));
      userIds.forEach((_, u) => {
        const voter = (u + i) % userIds.length;
        if (u < ups) vote(voter, pid, 1);
        else if ((i + u) % 11 === 0) vote(voter, pid, -1);
      });
    });
    communityIds.forEach((pid, i) => {
      const author = COMMUNITY[i][0];
      vote(author, pid, 1);
      userIds.forEach((_, u) => {
        if (u !== author && (i * 5 + u) % 4 !== 0) vote(u, pid, 1);
      });
    });

    const hasHistory = get<{ n: number }>('SELECT COUNT(*) AS n FROM translations')!.n > 0;
    if (!hasHistory) {
      TRANSLATIONS.forEach((t, i) =>
        run(
          `INSERT INTO translations (user_id, direction, personality, input_text, input_normalized, translated_text, explanation,
             hidden_meaning, category, humour_rating, jargon_score, details_json, created_at)
           VALUES (?, 'corporate_to_human', ?, ?, ?, ?, ?, ?, ?, ?, ?, '{"seed":true}', datetime('now', ?))`,
          userIds[t.u], t.p, t.input, normalizePhrase(t.input), t.out, t.exp, t.hidden, t.cat, t.h, t.j, `-${i * 7 + 3} hours`,
        ),
      );
      H2C.forEach((t, i) =>
        run(
          `INSERT INTO translations (user_id, direction, intensity, input_text, input_normalized, translated_text, explanation,
             hidden_meaning, category, humour_rating, details_json, created_at)
           VALUES (?, 'human_to_corporate', ?, ?, ?, ?, ?, ?, ?, ?, '{"seed":true}', datetime('now', ?))`,
          userIds[t.u], t.i, t.input, normalizePhrase(t.input), t.out, t.exp, t.hidden, t.cat, t.h, `-${i * 9 + 5} hours`,
        ),
      );
      const firstDemo = get<{ id: number }>('SELECT id FROM translations WHERE user_id = ? ORDER BY id LIMIT 1', userIds[0]);
      if (firstDemo) run('INSERT OR IGNORE INTO favourites (user_id, translation_id) VALUES (?, ?)', userIds[0], firstDemo.id);
    }
  });

  const n = get<{ p: number; u: number }>('SELECT (SELECT COUNT(*) FROM corporate_phrases) AS p, (SELECT COUNT(*) FROM users) AS u')!;
  console.log(`[seed] ${n.p} phrases, ${n.u} users. Demo login: ${USERS[0].email} / ${USERS[0].password}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await seed({ reset: process.argv.includes('--reset') });
}
