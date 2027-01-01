// Best run at 80 WPM or faster per language, mode, length, difficulty, and enabled settings.
// The historical export reports whole WPM; the recent history reports decimals.
const records = [
  // Language, mode, length, WPM, accuracy, raw WPM, consistency, date, optional difficulty/settings.
  ['english', 'time', 15, '161', '100%', '161', '87%', '05 Jan 2024'],
  ['english', 'time', 15, '152', '100%', '152', '89%', '11 Apr 2024', 'master'],
  ['english shakespearean', 'time', 15, '105', '95%', '117', '83%', '06 Dec 2026'],
  ['english', 'time', 15, '94', '100%', '94', '59%', '25 Feb 2024', 'normal', 'punctuation'],
  ['german', 'time', 15, '92', '98%', '98', '76%', '06 Dec 2026'],
  ['english 450k', 'time', 15, '82', '98%', '92', '77%', '24 Feb 2024'],
  ['english', 'time', 30, '143', '99%', '146', '85%', '22 May 2025'],
  ['english', 'time', 30, '128', '100%', '128', '77%', '10 Sep 2023', 'master'],
  ['english', 'time', 60, '131', '95%', '143', '80%', '06 Jun 2025'],
  ['english', 'time', 120, '121', '95%', '132', '81%', '19 Nov 2024'],
  ['english', 'words', 10, '208', '100%', '208', '92%', '24 Feb 2024'],
  ['english', 'words', 10, '205', '100%', '205', '54%', '10 Apr 2024', 'master'],
  ['english shakespearean', 'words', 10, '123', '100%', '123', '91%', '24 Feb 2024'],
  ['german', 'words', 10, '119', '100%', '119', '88%', '06 Dec 2026'],
  ['latin', 'words', 10, '96', '100%', '96', '83%', '24 Feb 2024'],
  ['malay', 'words', 10, '94', '100%', '94', '73%', '06 Dec 2026'],
  ['spanish', 'words', 10, '87', '92%', '110', '69%', '24 Feb 2024'],
  ['english', 'words', 25, '173', '100%', '173', '69%', '16 Apr 2026'],
  ['english', 'words', 25, '147', '100%', '147', '70%', '17 Mar 2024', 'master'],
  ['english', 'words', 50, '152', '98%', '156', '90%', '19 Nov 2024'],
  ['english', 'words', 50, '135', '100%', '135', '80%', '10 Sep 2023', 'master'],
  ['english', 'words', 100, '128', '97%', '135', '78%', '07 Jan 2024'],
  ['portuguese', 'words', 10, '115.95', '100.00%', '115.95', '84.00%', '07 Dec 2026', 'normal', 'lazy mode'],
  ['spanish', 'words', 10, '108.72', '100.00%', '108.72', '88.84%', '07 Dec 2026', 'normal', 'lazy mode'],
  ['indonesian', 'words', 10, '99.62', '100.00%', '99.62', '75.56%', '07 Dec 2026'],
  ['german', 'words', 10, '99.03', '98.25%', '110.68', '76.93%', '07 Dec 2026', 'normal', 'lazy mode'],
  ['hinglish', 'words', 10, '91.19', '96.49%', '103.95', '86.26%', '07 Dec 2026', 'normal', 'lazy mode'],
  ['polish', 'words', 10, '81.96', '100.00%', '81.96', '85.86%', '07 Dec 2026', 'normal', 'lazy mode'],
  ['code css', 'time', 15, '114', '100%', null, '79%', '07 Dec 2026, 22:34'],
  ['pokemon 1k', 'time', 15, '104', '99%', null, '82%', '07 Dec 2026, 22:30'],
  ['code python', 'time', 15, '102', '100%', null, '79%', '07 Dec 2026, 20:59'],
  ['code vhdl', 'time', 15, '97', '100%', null, '69%', '07 Dec 2026, 20:57'],
  ['code jule', 'time', 15, '94', '87%', null, '75%', '07 Dec 2026, 22:32'],
  ['code perl', 'time', 15, '88', '100%', null, '66%', '07 Dec 2026, 22:33'],
  ['malay', 'time', 15, '87', '100%', null, '79%', '07 Dec 2026, 20:52'],
  ['kokanu', 'time', 15, '84', '100%', null, '69%', '07 Dec 2026, 20:56'],
  ['toki pona', 'time', 15, '82', '100%', null, '76%', '07 Dec 2026, 20:55'],
  ['english commonly misspelled', 'words', 10, '128', '100%', null, null, '07 Dec 2026, 20:50'],
  ['english contractions', 'words', 10, '110', '100%', null, null, '07 Dec 2026, 20:51'],
  ['english doubleletter', 'words', 10, '103', '100%', null, null, '07 Dec 2026, 20:52'],
  ['french', 'words', 10, '107', '98%', null, null, '07 Dec 2026', 'normal', 'lazy mode'],
].map(([language, mode, length, wpm, accuracy, raw, consistency, date, difficulty = 'normal', settings = '']) =>
  ({ language, mode, length, wpm, accuracy, raw, consistency, date, difficulty, settings }));

const testName = (mode, length) => `${length} ${mode === 'time' ? 'seconds' : 'words'}`;
const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const ordered = [...records].sort((a, b) => Number(b.wpm) - Number(a.wpm));

const output = document.getElementById('recordList');
for (const row of ordered) {
  const item = make('li', '', 'record-row');
  const title = make('p', '', 'record-title');
  title.append(make('span', row.language), make('span', `${row.wpm} WPM`));
  const info = [
    testName(row.mode, row.length), row.difficulty, row.settings, `${row.accuracy} accuracy`,
    row.raw && `${row.raw} raw WPM`, row.consistency && `${row.consistency} consistency`, row.date,
  ].filter(Boolean);
  item.append(title, make('p', info.join(' · '), 'record-info'));
  output.append(item);
}
if (output.firstElementChild) document.getElementById('recordFallback').hidden = true;
