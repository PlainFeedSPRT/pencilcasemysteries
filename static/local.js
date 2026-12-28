// The lesson rules, running in this browser. Nothing typed here is sent anywhere.
window.Local = (() => { const M = {"./brain.js": (module, require) => {
// The rules behind the books: which lessons go in, what comes back, what it costs.
// The lessons themselves live in ../lessons/skills.js: grades 1 to 5, 12 topics a subject, 3 skills a topic, tied to the Texas standards.
// There is no list of stories here on purpose. Every case is made up for one child when the book is ordered.
const { TEACH, GRADES, skillId, parse } = require('../lessons/skills.js');
const SUBJECTS = { math: ['math'], english: ['english'], both: ['math', 'english'] }, SUBJECT_NAME = { math: 'Math', english: 'English', both: 'Math and English' };
const topic = id => { const p = parse(id); return TEACH[p.grade][p.subject][p.strand]; }, skillName = id => topic(id).skills[parse(id).skill], strandName = id => topic(id).name;

const PLANS = { one: { name: 'One book', books: 1, boxes: 1, cents: { one: 2900, both: 3900 } }, box: { name: 'Box of 3', books: 3, boxes: 1, cents: { one: 7900, both: 10900 } }, year: { name: 'School year', books: 3, boxes: 3, cents: { one: 21900, both: 29900 } } };
// Shipping is on top of the price, and the buyer picks how fast. The owner's rule, Dec 26: each speed has one price, the same for one book, a box or a school year. Only Standard is free, when the books in one order come to more than $50.
// On a school year, Faster and Rush are for the first box. Boxes 2 and 3 go Standard, or every one would cost us more than the buyer paid. What Lulu charges: node ../bookmaker/lulu-ship.js
// days: from the order to the door, with the day or two we need to make the book. after: from the day it's mailed
const SHIP = { std: { name: 'Standard', days: '12 to 20 days', after: 'one to two weeks', cents: 700 }, fast: { name: 'Faster', days: '10 to 18 days', after: 'about a week', cents: 1600 }, rush: { name: 'Rush', days: '7 to 15 days', after: 'a few days', cents: 2400 } };
const FREE_OVER = 5000, post = (way, books) => way === 'std' && books > FREE_OVER ? 0 : SHIP[way].cents, wayOf = (way, box) => box > 0 ? 'std' : way;
const packs = orders => { const n = orders.reduce((a, o) => a + PLANS[o.plan].boxes, 0); return orders[0].way !== 'std' && orders.some(o => o.plan === 'year') ? 'only the first box of a school year' : n > 1 ? `${n} packages` : ''; };
const price = (plan, subject) => PLANS[plan].cents[subject === 'both' ? 'both' : 'one'];
const RANKS = [[0, 'Rookie'], [1, 'Junior detective'], [3, 'Detective'], [6, 'Inspector'], [9, 'Chief detective']], rank = solved => RANKS.filter(r => solved >= r[0]).pop()[1];

// Where each skill stands. A skill can be in more than one book, so the newest book decides.
//   done: got it right · again: missed it · out: in a book we have no results for yet
function standing(books) { const s = {}; for (const b of books) for (const id of b.skills) s[id] = !b.missed ? 'out' : b.missed.includes(id) ? 'again' : 'done'; return s; }

// Order to teach: missed ones first, then what the check-up said they need, then not tested, then what they seemed to know.
// When a grade runs out, it moves on to the next one, up to grade 5.
function queue(kid, subject) {
  const st = standing(kid.books), fresh = [], c = (kid.checkup || {})[subject] || {};
  for (let g = kid.grade; g <= GRADES[GRADES.length - 1]; g++) {
    const all = TEACH[g][subject].map((_, i) => i), here = g === (kid.checkup || {}).grade, weak = here ? c.missed || [] : [], known = here ? c.right || [] : [];
    const take = l => l.forEach(i => [0, 1, 2].forEach(j => { const id = skillId(g, subject, i, j); if (!st[id]) fresh.push(id); }));
    take(all.filter(i => weak.includes(i))); take(all.filter(i => !weak.includes(i) && !known.includes(i))); take(all.filter(i => known.includes(i)));
  }
  return { again: Object.keys(st).filter(id => st[id] === 'again' && parse(id).subject === subject), fresh };
}

// Fill the next n books, 4 skills per subject. Missed skills are spread out, 2 at most in a book unless there is nothing new left.
const PER_BOOK = 4;
function nextBooks(kid, n) {
  const subs = SUBJECTS[kid.subject], q = Object.fromEntries(subs.map(s => [s, queue(kid, s)])), out = [];
  for (let i = 0; i < n; i++) {
    const again = [], skills = [];
    for (const s of subs) {
      const back = q[s].again.splice(0, Math.min(2, Math.ceil(q[s].again.length / (n - i)))), mine = [...back, ...q[s].fresh.splice(0, PER_BOOK - back.length)];
      while (mine.length < PER_BOOK && q[s].again.length) { const id = q[s].again.shift(); back.push(id); mine.push(id); }
      again.push(...back); skills.push(...mine);
    }
    if (skills.length) out.push({ skills, again });
  }
  return out;
}
// How many full books of new lessons are left for this child
const room = kid => Math.min(...SUBJECTS[kid.subject].map(s => Math.floor(queue(kid, s).fresh.length / PER_BOOK)));

// Score a check-up. answers: {math: [choice text or null, ...]}
function score(grade, answers) { const r = { grade }; for (const s of ['math', 'english']) if (answers[s]) { r[s] = { right: [], missed: [] }; TEACH[grade][s].forEach((t, i) => r[s][answers[s][i] === t.choices[0] ? 'right' : 'missed'].push(i)); } return r; }

module.exports = { TEACH, GRADES, SUBJECTS, SUBJECT_NAME, PLANS, SHIP, FREE_OVER, RANKS, PER_BOOK, price, post, wayOf, packs, rank, skillId, parse, skillName, strandName, standing, queue, nextBooks, room, score };

},
"../lessons/skills.js": (module, require) => {
// What we teach, grades 1 to 5, following the Texas standards (TEKS). 12 topics a grade, 3 skills each, one check-up question per topic.
// In a check-up question the first choice is always the right one; the page shuffles them. chk works a math answer out again.
// Skill format: 'Name|codes'. The full text of each code is in lessons/teks/.
const S = (g, name, skills, q, choices, chk) => { const s = skills.map(x => x.split('|')); return { name, skills: s.map(x => x[0]), teks: s.map(x => x[1].split(',').map(c => `${g}.${c}`)), q, choices, ...(typeof chk === 'function' ? { chk } : {}) }; };
const mk = g => (...a) => S(g, ...a), read = (story, s) => ({ ...s, story }), com = n => n.toLocaleString('en-US');

let s = mk(1);
const MATH1 = [
  s('Tens and ones', ['Build numbers up to 120|2B,2C', 'Which number is bigger?|2D,2E,2G', 'Put numbers in order|2F'], 'Which number is 4 tens and 7 ones?', ['47', '74', '11', '407'], () => 4 * 10 + 7),
  s('Counting', ['Count on and count back|5A', 'Count by 2s, 5s and 10s|5B', '10 more and 10 less|5C'], 'What is 10 more than 36?', ['46', '37', '26', '136'], () => 36 + 10),
  s('Adding', ['Make 10|3C', 'Add up to 20|3D', 'Tens plus ones|3A'], '8 + 5 =', ['13', '12', '3', '14'], () => 8 + 5),
  s('Taking away', ['Take away from 10 or less|3D', 'Take away from the teens|3D', 'Find the missing number|5F'], '14 − 6 =', ['8', '9', '7', '20'], () => 14 - 6),
  s('Story problems', ['Put together and take away|3B', 'How many more?|3B', 'Pick the number sentence|3F,5D'], 'Sam has 9 cars. Ana has 5 cars. How many more cars does Sam have?', ['4', '14', '5', '9'], () => 9 - 5),
  s('The equal sign', ['The same on both sides|5E', 'Add three numbers|5G', 'Fact families|5G'], '6 + 2 = 5 + ___', ['3', '8', '13', '2'], () => 6 + 2 - 5),
  s('Coins', ['Name the coins|4A,4B', 'Count pennies and nickels|4C', 'Count dimes too|4C'], 'How much is 2 dimes and 1 nickel?', ['25¢', '15¢', '3¢', '21¢'], () => 2 * 10 + 5 + '¢'),
  s('Shapes', ['Flat shapes|6A,6D', 'Solid shapes|6E', 'What makes a shape?|6B'], 'Which shape always has 3 sides?', ['triangle', 'square', 'circle', 'hexagon']),
  s('Fair shares', ['Halves|6G', 'Fourths|6G', 'Equal or not?|6H'], 'A sandwich is cut into 4 equal parts. What is each part called?', ['one fourth', 'one half', 'one third', 'four']),
  s('Measuring', ['How long is it?|7A,7D', 'Measure with no gaps|7B', 'Big units and small units|7C'], 'You measure a desk with paper clips, then with your feet. Which one do you need more of?', ['paper clips', 'feet', 'the same number of each', 'you can’t tell']),
  s('Time', ['Time to the hour|7E', 'Half past|7E', 'Match the two clocks|7E'], 'The short hand is halfway between 3 and 4. The long hand is on 6. What time is it?', ['3:30', '4:30', '6:15', '3:06']),
  s('Graphs and money sense', ['Tally marks|8A', 'Read a graph|8B,8C', 'Earn, spend, save and give|9A,9B,9C,9D'], 'A tally shows one bundle of 5 and 3 more marks. How many is that?', ['8', '4', '53', '7'], () => 5 + 3)];
const STORY1 = 'Ben lost his red hat. He looked under the bed. He looked in the tub. No hat! Then he saw his dog, Moss. Moss was asleep on something red. “There it is!” said Ben. He did not pull it away. He sat down and let Moss sleep.';
const TRUE1 = 'Ants are small, but they are strong. An ant can lift things that are heavier than it is. Ants live in big groups. They work as a team to find food. If you see one ant, more ants are close by.';
const ENGLISH1 = [
  s('Short vowels', ['Short a and short i|2Ci', 'Short e, o and u|2Ci', 'Two sounds at the end|2Cii'], 'Which word is spelled right?', ['hand', 'hande', 'haned', 'hend']),
  s('Long vowels', ['Magic e|2Ci', 'ee, ea, ai and ay|2Ci', 'oa, ow and igh|2Ci'], 'Which word is spelled right?', ['cake', 'cak', 'caek', 'kake']),
  s('Letter teams', ['sh, ch, th and wh|2Cii', 'Two sounds at the start|2Cii', 'ar, or, er, ir and ur|2Ci'], 'Which letters start the word for a boat on the sea? ___ip', ['sh', 'ch', 'th', 'wh']),
  s('Words to know', ['Words you see a lot|2Civ', 'Two words in one|2Biv', 'ABC order|2E'], 'Which two words make one new word?', ['sun and set', 'sun and run', 'run and set', 'red and sun']),
  s('Word endings', ['Add -s and -es|2Bv,3C', 'Add -ed|2Bv,3C', 'Add -ing|3C'], 'One box. Two ___.', ['boxes', 'boxs', 'box', 'boxing']),
  read(STORY1, s('Finding facts in a story', ['Who and where?|8B,8D', 'What happened?|8C', 'Put it in order|7D'], 'Where did Ben look first?', ['under the bed', 'in the tub', 'outside', 'on the dog'])),
  read(STORY1, s('Thinking about a story', ['Make a smart guess|6F', 'The problem and the fix|8C', 'How do they feel?|8B'], 'What was the red thing under Moss?', ['Ben’s hat', 'a ball', 'a blanket', 'the tub'])),
  read(TRUE1, s('Reading for facts', ['What is it mostly about?|9Di', 'Find the fact|7C', 'Why did they write it?|10A'], 'What is this mostly about?', ['how ants live', 'how to lift things', 'finding a dog', 'a small town'])),
  s('New words', ['Clues in the sentence|3B', 'Sort the words|3D', 'Where and when words|3D'], 'Which word does not belong with the others?', ['spoon', 'red', 'blue', 'green']),
  s('Kinds of words', ['Naming words|11Diii', 'Doing words|11Dii', 'Describing words|11Div'], '“The big frog jumps.” Which word tells what the frog does?', ['jumps', 'big', 'frog', 'The']),
  s('Sentences', ['Whole sentences|11Di', 'Capitals|11Dviii', 'End marks|11Dix'], 'Which one is written right?', ['I like my bike.', 'i like my bike.', 'I like my bike', 'i like my bike']),
  s('Writing', ['Tell about you|12A', 'Tell how to do it|12B', 'Write a thank-you note|12C'], 'You tell a friend how to brush teeth. What comes first?', ['Put paste on the brush.', 'Rinse your mouth.', 'Smile in the mirror.', 'Put the brush away.'])];

s = mk(2);
const MATH2 = [
  s('Numbers to 1,200', ['Build big numbers|2A,2B', 'Compare and order|2C,2D', 'Numbers on a line|2E,2F'], 'Which number is 300 + 40 + 6?', ['346', '3,406', '436', '364'], () => 300 + 40 + 6),
  s('Number patterns', ['Even or odd?|7A', '10 or 100 more or less|7B', 'Quick facts to 20|4A'], 'What is 100 more than 472?', ['572', '482', '473', '372'], () => 472 + 100),
  s('Adding', ['Add two-digit numbers|4B', 'Add three or four numbers|4B', 'Add in the hundreds|4C'], '47 + 36 =', ['83', '73', '713', '81'], () => 47 + 36),
  s('Subtracting', ['Subtract two-digit numbers|4B', 'Subtract in the hundreds|4C', 'Find the missing number|7C'], '62 − 27 =', ['35', '45', '39', '89'], () => 62 - 27),
  s('Story problems', ['One-step stories|4C', 'Two-step stories|4C', 'Match the story|4D'], 'Lea had 45 beads. She used 18 and then found 6 more. How many does she have now?', ['33', '27', '69', '21'], () => 45 - 18 + 6),
  s('Equal groups', ['Groups that match|6A', 'Rows and columns|6A', 'Share them out|6B'], '15 grapes are shared by 3 kids. How many does each kid get?', ['5', '12', '18', '3'], () => 15 / 3),
  s('Fractions', ['Halves, fourths and eighths|3A,3D', 'Big pieces, small pieces|3B', 'More than one whole|3C'], 'Two pizzas are the same size. One is cut into 4 equal parts, the other into 8. Which parts are bigger?', ['the fourths', 'the eighths', 'they are the same', 'you can’t tell']),
  s('Money', ['Count coins|5A', 'Write it with $ and ¢|5B', 'Saving up|11A,11B,11C'], 'How much is 1 quarter, 2 dimes and 3 pennies?', ['48¢', '38¢', '6¢', '53¢'], () => 25 + 2 * 10 + 3 + '¢'),
  s('Shapes', ['Sides and corners|8A,8C', 'Solid shapes|8B', 'Cut a shape into parts|8E'], 'How many corners does a pentagon have?', ['5', '4', '6', '8'], () => 5),
  s('Measuring', ['Use a ruler|9D', 'How much longer?|9E', 'Count the squares|9F'], 'A ribbon is 24 inches long. You cut off 9 inches. How long is it now?', ['15 inches', '33 inches', '25 inches', '16 inches'], () => 24 - 9 + ' inches'),
  s('Time', ['Count by 5s on the clock|9G', 'Time to the minute|9G', 'a.m. or p.m.?|9G'], 'The short hand is just past 7. The long hand is on 4. What time is it?', ['7:20', '7:04', '4:35', '8:20'], () => `7:${4 * 5}`),
  s('Graphs', ['Picture graphs|10A,10B', 'Bar graphs|10A,10B', 'Questions about graphs|10C,10D'], 'A graph shows 9 votes for soccer and 4 votes for chess. How many more kids picked soccer?', ['5', '13', '9', '4'], () => 9 - 4)];
const STORY2 = 'Tia’s class was growing beans in paper cups. Every bean had a green stem but hers. Tia wanted to throw the cup away. “Give it one more week,” said Mr. Lane. Tia gave it water each morning, even when her friends stopped looking. On Friday she gasped. A tiny green loop was pushing up out of the dirt. It was the last bean to grow, and by summer it was the tallest.';
const TRUE2 = 'In the fall, many leaves change color. Leaves look green because of something inside them that uses sunlight to make food. In the fall, the days get shorter, so trees slow down and stop making as much food. The green fades away. Now you can see yellow and orange that were hiding there all along.';
const ENGLISH2 = [
  s('Vowel teams', ['ai, ay, ee and ea|2Ci', 'oa, ow, oo and ou|2Ci', 'oi, oy, au and aw|2Ci'], 'Which word is spelled right?', ['train', 'trane', 'trayn', 'trein']),
  s('Tricky sounds', ['Bossy r|2Ci', 'Silent letters|2Cii', 'Words that end in -le|2Ci'], 'Which word is spelled right?', ['knife', 'nife', 'knif', 'nighf']),
  s('Two words in one', ['Join two words|2Ciii', 'Squeeze two words|2Ciii', 'Short ways to write words|2Ciii'], 'What is the short way to write “do not”?', ['don’t', 'do’nt', 'dont', 'didn’t']),
  s('Word parts', ['un-, re- and dis-|2Cvi,3C', 'Add -ed and -ing|2Cvi', '-er, -est and -ly|2Cvi,3C'], 'Which word means “do it again”?', ['redo', 'undo', 'doing', 'doer']),
  read(STORY2, s('Finding facts in a story', ['Who, where and when|8B,8D', 'The problem and the fix|8C', 'Tell it in order|7D'], 'What did Tia give the bean each morning?', ['water', 'a new cup', 'sunlight', 'more dirt'])),
  read(STORY2, s('Reading between the lines', ['Make a smart guess|6F', 'What are they like?|8B', 'The lesson|8A'], 'What does this story teach?', ['Don’t give up too soon.', 'Beans grow fast.', 'Paper cups are the best.', 'Friends always help.'])),
  read(TRUE2, s('Reading for facts', ['The main idea|9Di', 'What made it happen?|9Diii', 'Fact or opinion?|9Eii'], 'Why does the green fade away in the fall?', ['The tree stops making as much food.', 'The leaves get too wet.', 'The wind blows it off.', 'The tree is sick.'])),
  s('New words', ['Clues in the sentence|3B', 'Same and opposite|3D', 'Two meanings and sayings|3D'], 'Which word means almost the same as “tiny”?', ['small', 'huge', 'loud', 'fast']),
  s('Kinds of words', ['Nouns|11Diii', 'Verbs: before, now and later|11Dii', 'Words that describe|11Div,11Dv'], '“Yesterday we ___ to the lake.” Which word fits?', ['went', 'go', 'goed', 'will go']),
  s('Sentences', ['Words that match|11Di', 'Join with and, but and or|11Dviii', 'I, me and my|11Dvii'], '“The dogs ___ loud.” Which word fits?', ['are', 'is', 'am', 'be']),
  s('Punctuation', ['Capitals|11Dix', 'End marks and apostrophes|11Dx', 'Commas|11Dx'], 'Which one is written right?', ['We got eggs, milk and jam on Monday.', 'We got eggs milk and jam on Monday.', 'We got eggs, milk and jam on monday.', 'we got eggs, milk and jam on Monday.']),
  s('Writing', ['Tell a true story|12A', 'Explain how|12B', 'Write a letter|12C'], 'Which sentence is the best start for a letter?', ['Dear Grandma,', 'Love, Leo', 'The end.', 'Step one:'])];

s = mk(3);
const MATH3 = [
  s('Big numbers', ['Numbers to 100,000|2A,2B', 'Compare and order|2D', 'Round numbers|2C'], 'What is the 7 worth in 47,215?', ['7,000', '700', '70,000', '7'], () => com(7 * 1000)),
  s('Adding and subtracting', ['Add within 1,000|4A', 'Subtract within 1,000|4A', 'Estimate first|4B'], '503 − 167 =', ['336', '464', '346', '436'], () => 503 - 167),
  s('What times means', ['Equal groups and rows|4D,4E', 'Times as many|5C', 'Even and odd rules|4I'], 'There are 4 bags with 6 apples in each. How many apples is that?', ['24', '10', '20', '46'], () => 4 * 6),
  s('Times tables', ['2s, 5s and 10s|4F', '3s, 4s and 6s|4F', '7s, 8s and 9s|4F'], '7 × 8 =', ['56', '54', '48', '63'], () => 7 * 8),
  s('Division', ['Share it equally|4H', 'Divide with times facts|4F,4J', 'Find the missing number|5D'], '42 ÷ 6 =', ['7', '6', '8', '36'], () => 42 / 6),
  s('Bigger times', ['Split it up|4G', 'Two digits times one digit|4G', 'Tables that follow a rule|5E'], '23 × 4 =', ['92', '82', '812', '27'], () => 23 * 4),
  s('Story problems', ['Add and subtract stories|5A', 'Multiply and divide stories|4K,5B', 'Two-step stories|4K,5B'], 'Mia has 3 packs of 8 stickers. She gives away 5 stickers. How many are left?', ['19', '24', '29', '16'], () => 3 * 8 - 5),
  s('Fractions', ['Name a fraction|3A,3C', 'Fractions on a number line|3B,7A', 'Build a fraction|3D'], 'A pizza is cut into 8 equal slices. You eat 3. What fraction did you eat?', ['3/8', '3/5', '5/8', '8/3'], () => `${3}/${8}`),
  s('Comparing fractions', ['Equal fractions|3F,3G', 'Same bottom number|3H', 'Same top number|3H'], 'Which is bigger?', ['1/3', '1/4', 'They are the same'], () => 1 / 3 > 1 / 4 ? '1/3' : '1/4'),
  s('Shapes and area', ['Four-sided shapes|6B', 'Area by multiplying|6C', 'Add two areas|6D'], 'A rug is 6 feet long and 4 feet wide. What is its area?', ['24 square feet', '20 square feet', '10 square feet', '12 square feet'], () => 6 * 4 + ' square feet'),
  s('Measuring', ['Distance around|7B', 'Add up time|7C', 'Weight or liquid?|7D,7E'], 'A square garden is 5 feet long on every side. How far is it all the way around?', ['20 feet', '25 feet', '10 feet', '9 feet'], () => 5 * 4 + ' feet'),
  s('Money and graphs', ['Count coins and bills|4C', 'Graphs that count by more|8A,8B', 'Save, spend and borrow|9C,9D,9E'], 'On a graph, each star means 5 books. Sam has 4 stars. How many books is that?', ['20', '9', '4', '25'], () => 5 * 4)];
const STORY3 = 'Nobody had rung the old school bell in years. So when it rang at six in the morning, Dev sat straight up in bed. He ran outside in his socks. The rope was still tied in a knot, so nobody could have pulled it. Then Dev looked up. A fat gray squirrel sat on top of the bell, holding an acorn. “So it was you,” said Dev, and he laughed.';
const TRUE3 = 'Most bats sleep all day and hunt at night. How do they find food in the dark? A bat makes high squeaks as it flies. The squeaks bounce off things and come back to its big ears. From those echoes, the bat can tell where a moth is. Many bats eat insects, and that helps farmers. A cave near San Antonio, Texas, is a summer home for millions of bats.';
const ENGLISH3 = [
  s('Tricky spelling', ['Words with eigh, ough and augh|2Ai,2Biv', 'Long words, piece by piece|2Bi,2Bv', 'Double letters in the middle|2Bv'], 'Which word is spelled right?', ['weight', 'wieght', 'waight', 'weit']),
  s('Sound-alikes and short forms', ['Words that sound the same|2Bii,3D', 'Contractions and short forms|2Biii', 'ABC order to the third letter|2C'], '“We ate ___ pears.” Which word fits?', ['two', 'too', 'to']),
  s('Adding endings', ['Drop the e|2Bvii', 'Double the letter|2Bvii', 'Change y to i|2Bvii'], 'How do you spell hop with -ing on the end, like a rabbit?', ['hopping', 'hoping', 'hopeing', 'hoppeing']),
  s('Word parts', ['in-, im-, non- and dis-|2Bvi,3C', 'pre- and re-|2Bvi,3C', '-ness, -y and -ful|3C'], 'Which word means “full of hope”?', ['hopeful', 'hopeless', 'hoping', 'prehope']),
  read(STORY3, s('Finding facts in a story', ['Who did what, and why|8B', 'Problem, events, ending|8C', 'Tell it in order|7D'], 'What time did the bell ring?', ['six in the morning', 'noon', 'six at night', 'bedtime'])),
  read(STORY3, s('Reading between the lines', ['Make a smart guess|6F', 'What is the message?|8A', 'Who is telling it?|10E'], 'How did Dev know nobody had pulled the rope?', ['It was still tied in a knot.', 'It was too high up.', 'It was missing.', 'His dad told him.'])),
  read(TRUE3, s('Reading for facts', ['Main idea and proof|9Di', 'Cause, problem and fix|9Diii', 'Fact, opinion and claim|9Ei,9Eii'], 'What is this mostly about?', ['how bats find food in the dark', 'how to visit a cave', 'why moths fly at night', 'how farmers grow food'])),
  s('New words', ['Clues in the sentence|3B', 'Same, opposite and two meanings|3D', 'Sayings and big exaggerations|3D,10G'], '“The path was so narrow that we had to walk one at a time.” What does narrow mean?', ['not wide', 'very long', 'muddy', 'dark']),
  s('Kinds of words', ['Nouns and pronouns|11Diii,11Dvii', 'Verbs: before, now and later|11Dii', 'Words that compare and tell how|11Div,11Dv'], '“My bag is ___ than yours.” Which word fits?', ['heavier', 'heaviest', 'heavy', 'more heavier']),
  s('Sentences', ['Words that match|11Di', 'Join two sentences|11Dviii', 'Where and when phrases|11Dvi'], 'Which one is the best way to join these? “I was cold. I put on a coat.”', ['I was cold, so I put on a coat.', 'I was cold, but I put on a coat.', 'I was cold I put on a coat.', 'I was cold, or I put on a coat.']),
  s('Punctuation', ['Capitals for names and places|11Dix', 'Apostrophes|11Dx', 'Commas|11Dx'], 'Which one is written right?', ['Ben’s hat blew into Lake Travis.', 'Bens hat blew into Lake Travis.', 'Ben’s hat blew into lake travis.', 'Bens’ hat blew into Lake travis.']),
  s('Writing', ['Tell a true story|12A', 'Explain something|12B', 'Say what you think and why|12C'], 'Which sentence gives a reason?', ['We need longer recess because kids learn better after a break.', 'Recess is at noon.', 'I want longer recess.', 'My school has a big yard.'])];

s = mk(4);
const MATH4 = [
  s('Big numbers', ['Place value to one billion|2A,2B', 'Compare big numbers|2C', 'Round big numbers|2D'], 'Round 38,512 to the nearest thousand.', ['39,000', '38,000', '38,500', '40,000'], () => com(Math.round(38512 / 1000) * 1000)),
  s('Decimals', ['Tenths and hundredths|2B,2E,2G', 'Compare decimals|2F', 'Decimals on a number line|2H,3G'], 'Which is the biggest?', ['0.5', '0.35', '0.09', '0.4'], () => Math.max(.5, .35, .09, .4)),
  s('Adding and subtracting', ['Big numbers|4A', 'Decimals and money|4A', 'Estimate first|4G'], '5,002 − 1,348 =', ['3,654', '4,346', '3,754', '4,754'], () => com(5002 - 1348)),
  s('Multiplying', ['Times 10 and times 100|4B', 'Big number times one digit|4D', 'Two digits by two digits|4C,4D'], '24 × 13 =', ['312', '302', '96', '322'], () => 24 * 13),
  s('Dividing', ['Split it up to divide|4E', 'Long division|4F', 'What to do with leftovers|4H'], '95 ÷ 4 =', ['23 R3', '23', '24 R1', '22 R7'], () => `${95 / 4 | 0} R${95 % 4}`),
  s('Equal fractions', ['Same amount, different pieces|3C', 'Which fraction is bigger?|3D', 'Close to 0, one half or 1?|3F'], 'Which one equals 2/3?', ['4/6', '3/4', '4/5', '2/6'], () => ['4/6', '3/4', '4/5', '2/6'].find(f => { const [a, b] = f.split('/'); return a * 3 === b * 2; })),
  s('Adding fractions', ['Take a fraction apart|3A,3B', 'Add and subtract fractions|3E', 'More than one whole|3A,3E'], '3/8 + 4/8 =', ['7/8', '7/16', '12/8', '1/8'], () => `${3 + 4}/8`),
  s('Story problems', ['Many-step stories|4H,5A', 'A letter for the missing number|5A', 'In and out tables|5B'], '50 kids are going on a trip. Each van holds 8 kids. How many vans do they need?', ['7', '6', '8', '42'], () => Math.ceil(50 / 8)),
  s('Area and perimeter', ['Distance around|5C,5D', 'Area|5C,5D', 'Find the missing side|5D'], 'A garden is 9 feet long and 7 feet wide. How many feet of fence go around it?', ['32', '63', '16', '25'], () => 2 * (9 + 7)),
  s('Lines and angles', ['Lines and matching halves|6A,6B', 'Kinds of angles and triangles|6A,6C,6D', 'Measure and add angles|7A,7B,7C,7E'], 'Which angle is bigger than a square corner?', ['120°', '90°', '45°', '75°'], () => ['120°', '90°', '45°', '75°'].find(a => parseInt(a, 10) > 90)),
  s('Measuring', ['Which unit fits?|8A', 'Change the units|8B', 'Time and measuring stories|8C'], 'How many inches are in 4 feet?', ['48', '16', '40', '12'], () => 4 * 12),
  s('Data and money', ['Dot plots|9A,9B', 'Stem-and-leaf plots|9A,9B', 'Profit, bills and saving|10A,10B,10D'], 'You spend $12 on lemonade supplies and sell $30 of lemonade. What is your profit?', ['$18', '$42', '$30', '$12'], () => '$' + (30 - 12))];
const STORY4 = 'Rosa’s grandmother kept a lighthouse notebook. Every night she wrote the date, the weather and how many ships went by. But the page for March 3 was blank. “Grandma never forgets,” said Rosa. She turned the page, and sand fell out. Then she saw that the next day’s writing leaned the wrong way. Grandma always wrote with her right hand. Rosa ran to the kitchen. “Let me see your arm,” she said. Grandma sighed and held up a bandage. “I slipped on the rocks,” she said. “I didn’t want you to worry.”';
const TRUE4 = 'Frogs and toads are alike in many ways. Both hatch from eggs, and most start life in water as tadpoles. Both catch insects with a sticky tongue. But there are ways to tell them apart. Most frogs have smooth, wet skin and long back legs made for big leaps. Most toads have dry, bumpy skin and short legs, so they take small hops. Frogs usually stay close to water. Toads can live farther away from it.';
const ENGLISH4 = [
  s('Tricky spelling', ['Odd plurals|2Ai', 'Vowel teams and bossy r|2Bi', 'Endings like -tion and -ture|2Bi'], 'One leaf. Two ___.', ['leaves', 'leafs', 'leafes', 'leave']),
  s('Sound-alikes', ['their, there and they’re|2Bii', 'its and it’s, your and you’re|2Bii', 'rain, reign and more|2Bii,3D'], '“The dogs ate ___ food.” Which word fits?', ['their', 'there', 'they’re']),
  s('Adding endings', ['Drop it or double it|2Bvi', 'Change y to i|2Bvi', 'All the rules together|2Bvi'], 'How do you spell happy with -ness on the end?', ['happiness', 'happyness', 'happines', 'happieness']),
  s('Word parts', ['mis-, sub- and over-|3C', '-ment and -ity|3C', 'auto, graph and meter|3C'], 'What does misread mean?', ['read it wrong', 'read it again', 'read it first', 'read it out loud']),
  read(STORY4, s('Finding facts in a story', ['How characters change|8B', 'Rising action to ending|8C', 'Sum it up|7D'], 'What fell out of the notebook?', ['sand', 'a letter', 'a bandage', 'a photo'])),
  read(STORY4, s('Reading between the lines', ['Make a smart guess|6F', 'Theme|8A', 'Point of view|10E'], 'Why did the writing lean the wrong way?', ['Grandma used her other hand.', 'She was writing in the dark.', 'The page was wet.', 'She was in a hurry.'])),
  read(TRUE4, s('Reading for facts', ['Main idea and proof|9Di', 'Alike and different|9Diii', 'Claims and facts|9Ei,9Eii'], 'What is one way frogs and toads are alike?', ['Both catch insects with a sticky tongue.', 'Both have bumpy skin.', 'Both take small hops.', 'Both stay close to water.'])),
  s('New words', ['Clues in the sentence|3B', 'Similes and metaphors|9B,10D', 'Poems and the sounds in them|9B,10D'], '“She was so exhausted that she fell asleep with her shoes on.” What does exhausted mean?', ['very tired', 'very happy', 'very late', 'very cold']),
  s('Kinds of words', ['Verbs that break the rule|11Dii', 'How often and how much|11Dv', 'myself, himself and other pronouns|11Dvii'], '“Yesterday Ana ___ me a letter.” Which word fits?', ['wrote', 'writed', 'written', 'write']),
  s('Sentences', ['Words that match|11Di', 'Fix a run-on|11Di', 'Fix a fragment|11Di'], '“One of the boys ___ late.” Which word fits?', ['is', 'are', 'were', 'be']),
  s('Punctuation', ['Capitals for titles and big events|11Dix', 'Quotation marks|11Dx', 'Commas and apostrophes|11Dx'], 'Which one is written right?', ['“Wait for me,” said Ana.', '“Wait for me” said Ana.', '“Wait for me, said Ana.”', 'Wait for me, “said Ana.”']),
  s('Writing', ['Tell a true story|12A', 'Explain with proof|12B', 'Change somebody’s mind|12C'], 'Which sentence is the best start for a paragraph about why bees matter?', ['Bees help grow a lot of the food we eat.', 'My sister is scared of bees.', 'Some bees are yellow and black.', 'I saw a bee today.'])];

s = mk(5);
const MATH5 = [
  s('Decimals', ['Thousandths|2A', 'Compare decimals|2B', 'Round decimals|2C'], 'Round 3.476 to the nearest tenth.', ['3.5', '3.4', '3.48', '3'], () => Math.round(3.476 * 10) / 10),
  s('Big multiplying and dividing', ['Three digits by two digits|3B', 'Divide by two digits|3C', 'Estimate first|3A'], '414 ÷ 18 =', ['23', '22', '24', '203'], () => 414 / 18),
  s('Decimals: all four ways', ['Add and subtract|3K', 'Multiply|3D,3E', 'Divide|3F,3G'], '0.6 × 0.4 =', ['0.24', '2.4', '0.024', '1'], () => +(.6 * .4).toFixed(2)),
  s('Adding fractions', ['Make the pieces match|3H', 'Add with different bottoms|3H,3K', 'Subtract with different bottoms|3H,3K'], '1/2 + 1/3 =', ['5/6', '2/5', '1/6', '2/6'], () => `${3 + 2}/6`),
  s('Fractions: times and divided by', ['Part of a group|3I', 'How many pieces fit?|3J,3L', 'Share a piece|3J,3L'], 'How many 1/4 cups are in 3 cups?', ['12', '7', '3/4', '4'], () => 3 / (1 / 4)),
  s('Number rules', ['Prime or composite?|4A', 'Parentheses first|4E,4F', 'Brackets too|4E,4F'], '20 − (3 + 5) × 2 =', ['4', '24', '39', '14'], () => 20 - (3 + 5) * 2),
  s('Story problems', ['A letter for the missing number|4B', 'Many-step stories|4B', 'Fraction and decimal stories|3K'], '4 tickets cost $9 each. You pay with two $20 bills. How much change do you get?', ['$4', '$36', '$11', '$16'], () => '$' + (2 * 20 - 4 * 9)),
  s('Patterns and grids', ['Follow the rule|4C', 'Adding or times pattern?|4D', 'Points on a grid|8A,8B,8C'], 'The rule is y = 3x. What is y when x is 5?', ['15', '8', '35', '2'], () => 3 * 5),
  s('Volume', ['Count the cubes|6A', 'Length, width and height|4G,6B', 'Around, inside or full?|4H'], 'A box is 4 inches long, 3 inches wide and 2 inches tall. What is its volume?', ['24 cubic inches', '9 cubic inches', '14 cubic inches', '12 cubic inches'], () => 4 * 3 * 2 + ' cubic inches'),
  s('Shape families', ['Triangles|5A', 'Four-sided shapes|5A', 'Always, sometimes or never?|5A'], 'Which one is always true?', ['A square is a rectangle.', 'A rectangle is a square.', 'A triangle has a square corner.', 'A rhombus has 4 square corners.']),
  s('Changing units', ['Inches, pounds and cups|7A', 'Meters, grams and liters|7A', 'Two-step measuring|7A'], 'How many ounces are in 3 pounds?', ['48', '36', '30', '19'], () => 3 * 16),
  s('Data and money', ['Read the plot|9A,9C', 'Scatterplots|9B,9C', 'Pay, taxes and budgets|10A,10B,10F'], 'Jo earns $640. Taxes take $96. How much does she take home?', ['$544', '$736', '$554', '$640'], () => '$' + (640 - 96))];
const STORY5 = 'The clock tower had been wrong for a week, and Marcus was the only one who cared. Every noon it rang eleven times. His sister June said he was making a fuss about nothing. “Who even counts?” she asked. On Friday he climbed the ninety-one steps with a flashlight. A pigeon had built her nest on the twelfth gear, and the gear had stopped to let her sit there. Marcus reached for the nest. Then he saw three small eggs. He walked back down and taped a note to the door: BACK ON TIME IN THREE WEEKS. June read it twice. The next noon, she counted.';
const TRUE5 = 'In the 1930s, huge dust storms blew across Texas, Oklahoma and nearby states. How did it happen? For years, farmers had plowed up the tough prairie grass to plant wheat. The roots of that grass had held the soil in place. Then the rain stopped coming. Crops died, and the bare soil dried into powder. When strong winds blew, they picked it up in clouds so dark that people lit lamps at noon. Later, farmers learned to plant rows of trees and to plow in curves that kept the soil from blowing away.';
const ENGLISH5 = [
  s('Tricky spelling', ['select and selection|2Bii', 'music and musician|2Bii', 'Long words, piece by piece|2Biii,2Biv'], 'Which word is spelled right?', ['musician', 'musican', 'musition', 'musicion']),
  s('Adding endings', ['Drop it, double it, change it|2Bvi', '-able and -ible|2Biii', '-ance and -ence|2Biii'], 'Which word is spelled right?', ['visible', 'visable', 'visibel', 'vizible']),
  s('Word parts', ['trans- and super-|3C', '-ive and -logy|3C', 'geo and photo|3C'], 'Geo means earth. What does geology study?', ['the earth', 'the stars', 'animals', 'light']),
  s('Word play', ['Old sayings|3D', 'Puns|3D', 'Big exaggerations|10D,10G'], 'What does “Don’t cry over spilled milk” mean?', ['Don’t be upset about what you can’t change.', 'Clean up your mess.', 'Drink your milk.', 'Milk is easy to spill.']),
  read(STORY5, s('Finding facts in a story', ['Characters who clash|8B', 'The big moment|8C', 'Where and when it matters|8D'], 'Why had the clock tower stopped working right?', ['A pigeon’s nest was on a gear.', 'June broke it.', 'It was too old.', 'The battery was dead.'])),
  read(STORY5, s('Reading between the lines', ['Make a smart guess|6F', 'Themes|8A', 'Who is telling it?|10E'], 'What does the last line show about June?', ['She has started to care, too.', 'She is better at math.', 'She is angry with Marcus.', 'She wants the nest gone.'])),
  read(TRUE5, s('Reading for facts', ['Main idea and proof|9Di', 'How it is put together|9Diii', 'For and against|9Ei,9Eii'], 'Why did the soil blow away so easily?', ['The grass roots that held it were gone.', 'It rained too much.', 'Trees pushed it up.', 'Farmers wanted it to.'])),
  s('New words', ['Clues in the sentence|3B', 'Words with more than one meaning|3B', 'Say it in your own words|7D'], '“The bridge was too fragile to hold a truck.” What does fragile mean?', ['easy to break', 'very long', 'brand new', 'made of steel']),
  s('Kinds of words', ['Group words and everybody words|11Diii,11Dvii', 'Verbs that break the rule|11Dii', 'however, so and instead|11Dv'], '“Everybody ___ a pencil.” Which word fits?', ['needs', 'need', 'are needing', 'have need']),
  s('Sentences', ['because, although and when|11Dviii', 'Fix run-ons and fragments|11Di', 'Skip the middle to find the match|11Dvi'], '“The box of crayons ___ on the desk.” Which word fits?', ['is', 'are', 'were', 'be']),
  s('Punctuation', ['Capitals for short names|11Dix', 'Quotation marks|11Dx', 'Commas and titles|11Dx'], 'Which one is written right?', ['When the bell rang, we ran outside.', 'When the bell rang we, ran outside.', 'When, the bell rang we ran outside.', 'When the bell, rang we ran outside.']),
  s('Writing', ['Tell a story|12A', 'Explain with proof|12B', 'Change somebody’s mind|12C'], 'Which sentence is the best proof that recess helps kids learn?', ['In one study, kids paid better attention after a break.', 'Recess is fun.', 'Everybody likes recess.', 'Our recess is at noon.'])];

const TEACH = { 1: { math: MATH1, english: ENGLISH1 }, 2: { math: MATH2, english: ENGLISH2 }, 3: { math: MATH3, english: ENGLISH3 }, 4: { math: MATH4, english: ENGLISH4 }, 5: { math: MATH5, english: ENGLISH5 } };
const GRADES = [1, 2, 3, 4, 5], skillId = (g, sub, i, j) => `${g}${sub[0]}${i}.${j}`, parse = id => { const m = /^([1-5])([me])(\d+)\.([012])$/.exec(id); return m && { grade: +m[1], subject: m[2] === 'm' ? 'math' : 'english', strand: +m[3], skill: +m[4] }; };
const all = (g, sub) => (g ? [g] : GRADES).flatMap(G => (sub ? [sub] : ['math', 'english']).flatMap(x => TEACH[G][x].flatMap((t, i) => t.skills.map((n, j) => ({ id: skillId(G, x, i, j), grade: G, subject: x, topic: t.name, name: n, teks: t.teks[j] })))));
module.exports = { TEACH, GRADES, skillId, parse, all };

},
"./kid.js": (module, require) => {
// Turns whatever the browser sent into a clean child, or a plain sentence about what is wrong. Runs on the server and, on the copy without orders, in the browser.
// The words are only ever kept and shown as words. Nothing in them can act as an order to the site or, later, to the AI.
module.exports = ({ tidyLook, TYPES, ACTS, GRADES, SUBJECTS, BAD, scrub }) => {
  const pick = (l, all, max) => [...new Set(Array.isArray(l) ? l : [])].filter(x => all.includes(x)).slice(0, max);
  // What the parent writes in their own words, and the most we keep of each
  const WORDS = { loves: 160, does: 160, place: 120, proud: 160, wish: 500 };
  const tidyName = v => String(v || '').trim().replace(/'/g, '’').replace(/\s+/g, ' ').replace(/^./, c => c.toUpperCase());
  const badWord = v => v.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().split(/[^A-Z]+/).some(w => BAD.includes(w));
  const line = (v, max = 80) => String(v || '').replace(/[\p{C}<>]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
  const readChecks = c => { const idx = l => Array.isArray(l) && l.length <= 12 && l.every(i => Number.isInteger(i) && i >= 0 && i < 12); if (!c || !GRADES.includes(c.grade)) return null; const o = { grade: c.grade }; for (const s of ['math', 'english']) if (c[s] && idx(c[s].right) && idx(c[s].missed)) o[s] = { right: [...new Set(c[s].right)], missed: [...new Set(c[s].missed)] }; return o; };
  function readKid(d) {
    d = d && typeof d === 'object' ? d : {}; const name = tidyName(d.name), grade = +d.grade;
    const k = { name, she: d.she === 'he' ? 'he' : 'she', look: tidyLook(d.look), type: TYPES.includes(d.type) ? d.type : null, likes: pick(d.likes, ACTS, 4), grade, subject: Object.hasOwn(SUBJECTS, d.subject) ? d.subject : null, checkup: readChecks(d.checkup) };
    for (const w in WORDS) k[w] = scrub(line(typeof d[w] === 'string' ? d[w] : '', WORDS[w]), name);
    const bad = !name ? ['name', 'Type your child’s first name.'] : name.length < 2 || name.length > 14 ? ['name', 'The name has to be 2 to 14 letters, so it fits on the cover.'] : !/^\p{L}[\p{L}’. -]*$/u.test(name) ? ['name', 'We can only print letters in the name.'] : badWord(name) ? ['name', 'We can’t print that name.'] : k.loves.length < 3 ? ['loves', 'Tell us at least one thing they love. The story is built on it.'] : k.does.length < 3 ? ['does', 'Tell us one thing they do for fun.'] : !k.type ? ['type', 'Pick the one that sounds most like them.'] : !GRADES.includes(grade) ? ['grade', 'Pick a grade.'] : !k.subject ? ['subject', 'Pick math, English or both.'] : null;
    return { kid: k, bad };
  }
  return { readKid, readChecks, WORDS, line };
};

},
"./answers.js": (module, require) => {
// The three questions a page asks while somebody is looking around: mark a check-up, redo Max's example, show which lessons fit.
// Same rules on the server and, on the copy without orders, in the browser.
module.exports = ({ B, readKid }) => {
  const list = l => l.map(b => ({ skills: b.skills.map(id => ({ name: B.skillName(id), subject: B.parse(id).subject, again: b.again.includes(id) })) })), oops = { code: 400, error: 'That didn’t come through. Try again.' };
  // The example on the front page runs on the real rules, so it can't promise something the books don't do
  // Max's four skills are the ones in the finished test book, so the example on the front page matches the pages people can look at
  const FIRST = ['2m2.0', '2m2.1', '2m3.0', '2m4.1'], demoKid = () => ({ grade: 2, subject: 'math', books: [], checkup: { grade: 2, math: { right: [0, 1], missed: [2, 3, 4] } } });
  function demo(missed) { const k = demoKid(), first = FIRST; k.books = [{ skills: first, missed: first.filter(s => missed.includes(s)) }]; return { first, next: B.nextBooks(k, 3) }; }
  return { demo,
    '/api/checkup': d => { const g = +d.grade, a = d.answers; if (!B.GRADES.includes(g) || !a || typeof a !== 'object') return oops; const clean = {}; for (const s of ['math', 'english']) if (Array.isArray(a[s])) clean[s] = a[s].slice(0, 12); return B.score(g, clean); },
    '/api/demo': d => ({ books: list(demo(Array.isArray(d.missed) ? d.missed.filter(x => typeof x === 'string').slice(0, 12) : []).next) }),
    '/api/preview': (d, old) => { const { kid, bad } = readKid(d.kid); if (!B.GRADES.includes(kid.grade) || !kid.subject) return { books: [], bad }; const n = Object.hasOwn(B.PLANS, d.plan) ? B.PLANS[d.plan].books : 3; return { bad, books: list(B.nextBooks({ ...kid, checkup: kid.checkup || (old && old.checkup), books: old ? old.books : [] }, n)) }; } };
};

},
"../story/form.js": (module, require) => {
// The one form every case is written in, and how its words get filled in for a child.
// The writer (an AI) never sees the real name. It writes {N}, {she}, {her}, and this file puts the child in afterwards.
const GRADE = { // how the words may read, by grade: words in a chapter, longest sentence, average sentence, reading grade, share of long words
  1: { words: [40, 95], long: 11, avg: 7, read: 1.6, hard: .03, low: [4.8, -1] }, 2: { words: [75, 175], long: 15, avg: 10, read: 2.8, hard: .04, low: [6.6, .9] }, 3: { words: [110, 240], long: 21, avg: 12.5, read: 4.4, hard: .06, low: [8, 1.9] },
  4: { words: [140, 330], long: 32, avg: 15, read: 5.7, hard: .08, low: [9.6, 3] }, 5: { words: [170, 400], long: 36, avg: 17, read: 7, hard: .1, low: [11, 3.9] } };
// low = the whole story may not be simpler than this: average sentence, reading grade. SOUND = how a story of that grade sounds, with the same moment written five times (the writer gets only its own grade)
const SOUND = {
  1: 'A six-year-old reads this alone. Short words a child can sound out, one idea in a sentence, 4 to 9 words. Say it plainly and let it be funny.\n  It sounds like this: “The bell is gone! {N} looks up at the hook. “Who took it?” asks Mr. Fennick. {N} sees a red thread on the step. The thread is still wet.”',
  2: 'A seven-year-old reads this alone. Everyday words. Sentences of 6 to 13 words, and many of them join two ideas with and, but, so, when or because. Do not write a row of tiny sentences.\n  It sounds like this: “The bell was gone, and only the hook was left. “Who would want an old bell?” asked Mr. Fennick. {N} looked at the steps and found a red thread. It was still wet, so somebody had been here after the rain.”',
  3: 'An eight-year-old reads this. Everyday words, and in each chapter two or three stronger ones the sentence makes clear. Most sentences have 8 to 16 words and two parts (when, before, because, who, that). A short one now and then, for a surprise.\n  It sounds like this: “When {N} pushed the gate open, the bell was gone and only its rusty hook was left. “I rang it before lunch,” said Mr. Fennick, “and nobody has been here since.” {N} bent down, because something red was caught on the bottom step. It was a thread, and it was still wet from the rain.”',
  4: 'A nine-year-old reads this. Exact words (narrow, muttered, suspicious) and small details that matter. Most sentences have 10 to 20 words and join ideas with although, while, which, until or since. A short one now and then. Let people hint at what they feel.\n  It sounds like this: “The bell had hung above the gate for sixty years, but this morning the hook was empty. “I rang it just before lunch,” Mr. Fennick muttered, while he turned his cap around and around in his hands. {N} crouched beside the lowest step, where a red thread had caught on a splinter. It was still damp, although the rain had stopped hours ago.”',
  5: 'A ten-year-old who likes chapter books reads this. It must never sound like a book for small children. Rich, exact words (insisted, reluctant, abandoned) that a reader can work out. Most sentences have 12 to 24 words, built in different ways, with the short ones kept for the big moments. People hide things, change the subject and mean more than they say.\n  It sounds like this: “For sixty years the bell had hung above the orchard gate, and nobody in the valley could remember a morning without it. Now the hook was empty. “I rang it myself just before lunch,” Mr. Fennick insisted, although he would not quite look {N} in the eye. {N} crouched beside the lowest step, where a single red thread had snagged on a splinter, and noticed that it was still damp. The rain had ended hours ago, which meant that somebody had stood here much later than anyone admitted.”' };
const CHAPTERS = 12, OPEN = [1, 4, 7, 10]; // 3 chapters a week. The middle one is opened by that week's lesson
const TOKENS = k => { const he = k.she === 'he', up = s => s[0].toUpperCase() + s.slice(1), t = { N: k.name, she: he ? 'he' : 'she', her: he ? 'his' : 'her', him: he ? 'him' : 'her', hers: he ? 'his' : 'hers', herself: he ? 'himself' : 'herself' }; for (const w of ['she', 'her', 'him', 'hers']) t[up(w)] = up(t[w]); return t; };
const fill = (s, kid) => { const t = TOKENS(kid); return String(s).replace(/\{(\w+)\}/g, (m, w) => Object.hasOwn(t, w) ? t[w] : m); };
const fillAll = (x, kid) => typeof x === 'string' ? fill(x, kid) : Array.isArray(x) ? x.map(y => fillAll(y, kid)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([a, b]) => [a, fillAll(b, kid)])) : x;
const text = c => [...(c.p || []), ...(c.then || [])].join('\n');
const words = s => (String(s).match(/[A-Za-z0-9][A-Za-z0-9’':-]*/g) || []);
// Takes out what a parent shouldn't have typed: emails, links, phone numbers, street addresses, birthdays, school names, last names
const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*';
function scrub(s, name) {
  s = String(s || '').replace(/\S+@\S+\.\w+/g, '').replace(/(?:https?:\/\/|www\.)\S+/gi, '').replace(/\b\w+\.(?:com|net|org|io)\b\S*/gi, '').replace(/\+?\(?\d{3}\)?[-. ]?\d{3}[-. ]\d{4}\b/g, '').replace(/\b\d{3}-\d{2}-\d{4}\b/g, '')
    .replace(/\b\d{1,6}\s+(?:[NSEW]\.?\s+)?(?:[A-Z][\w’]*\s+){1,3}(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Blvd|Boulevard|Ct|Court|Way|Cir|Circle|Pl|Place|Hwy|Trail)\b\.?/g, 'our street').replace(/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, '').replace(new RegExp(`\\b(?:born|birthday)\\b[^.,!?]{0,12}?${MONTH}\\.? \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?`, 'gi'), 'birthday')
    .replace(/\b(?:[A-Z][\w’]*\s+){1,3}(?:Elementary|Academy|ISD)(?:\s+School)?\b/g, 'school');
  if (name) s = s.replace(new RegExp(`(?<![\\p{L}])(${String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}) (?!(?:I|Is|Was|Has|Had|Loves|Likes|Can|Will|And|Or|Does|Did|He|She|They|Just|Really|Always|Never)\\b)\\p{Lu}\\p{Ll}+`, 'gu'), '$1');
  return s.replace(/\s+([.,!?])/g, '$1').replace(/\s+/g, ' ').trim();
}
module.exports = { scrub, GRADE, SOUND, CHAPTERS, OPEN, TOKENS, fill, fillAll, text, words };

}}, got = {}, need = n => { if (!got[n]) { const m = { exports: {} }; got[n] = m; M[n](m, need); } return got[n].exports; };
const B = need('./brain.js'), { readKid } = need('./kid.js')({ tidyLook: l => l || {}, TYPES: ["curious","careful","funny","maker","kind","active"], ACTS: ["word searches","mazes","secret codes","jokes","board games","spotting fakes","sorting and matching","drawing"], GRADES: B.GRADES, SUBJECTS: B.SUBJECTS, BAD: [], scrub: need('../story/form.js').scrub }); return need('./answers.js')({ B, readKid }); })();
