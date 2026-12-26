/** Oceania: lessons 1 to 4 of the owner's course script, Part V. */
import { ask, beside, done, from, group, line, meet, picture, practice, recall, region, review, sign, trace } from './parts.ts';
import type { RegionScript } from './types.ts';

const MAJOR = ['AUS', 'NZL', 'PNG'];
const NORTHERN = ['PLW', 'FSM', 'MHL'];
const NEXT = ['SLB', 'KIR', 'TUV', 'NRU'];
const LAST = ['VUT', 'FJI', 'WSM', 'TON'];

export const OCEANIA: Readonly<Record<string, RegionScript>> = {
  oceania: region({
    name: 'Oceania',
    title: 'Oceania',
    numbering: { first: 1, of: 4 },
    intro: [line('Welcome to Oceania! It holds fourteen countries, most of them small islands spread across the Pacific.')],
    lessons: [
      {
        name: 'Australia, New Zealand and Papua New Guinea',
        meet: MAJOR,
        view: MAJOR,
        steps: [
          group('Three major countries', MAJOR, line('Let’s begin Oceania with its three major countries.')),
          meet('AUS', 'Australia',
            line('Australia is the <b>largest</b>.', trace('AUS')),
            line('Think of Australian scenery and a <b>kangaroo hopping</b>.', picture('kangaroo', 'AUS', 'A kangaroo'))),
          recall('AUS', 'Where is Australia?', 'That’s right! Australia is the largest, and home of the kangaroo.', 'Think of a <b>kangaroo hopping</b>. Look for the largest country.', trace('AUS')),
          meet('NZL', 'New Zealand', line('New Zealand is an island country <b>southeast of Australia</b>.', ...from('AUS', 'NZL'))),
          recall('NZL', 'Can you find New Zealand?', 'Exactly! New Zealand is southeast of Australia.', 'Look <b>southeast of Australia</b>.', ...from('AUS', 'NZL')),
          meet('PNG', 'Papua New Guinea', line('Papua New Guinea sits <b>just north of Australia</b>.', ...from('AUS', 'PNG'))),
          practice(MAJOR,
            ask('NZL', 'Which country is southeast of Australia?'),
            ask('PNG', 'Which country is directly north of Australia?'),
            ask('AUS', 'Which country is associated with kangaroos?')),
          done('Great work!', 'You’ve learned the three major countries of Oceania. Now for the smaller islands.'),
        ],
      },
      {
        name: 'The northern islands',
        meet: NORTHERN,
        view: NORTHERN,
        steps: [
          group('The northern islands', NORTHERN, line('These small island countries sit toward the northern part of Oceania.')),
          meet('PLW', 'Palau', line('Palau is one of the island countries in this area, the <b>farthest west</b>.', trace('PLW'))),
          group('Two M’s', ['FSM', 'MHL'],
            line('Micronesia and the Marshall Islands are the two M countries up top.', { draw: 'tags', tags: { FSM: 'M', MHL: 'M' } }),
            line('Remember them together using the letters <b>M and M</b>.', { draw: 'tags', tags: { FSM: 'M', MHL: 'M' } })),
          meet('FSM', 'Micronesia', line('Micronesia is the M <b>closer to Palau</b>.', ...from('PLW', 'FSM'))),
          meet('MHL', 'Marshall Islands', line('The Marshall Islands is the M <b>farther east</b>.', ...from('FSM', 'MHL'))),
          practice(NORTHERN,
            ask('FSM', 'Of the two M’s, which one is farther west?'),
            ask('MHL', 'Of the two M’s, which one is farther east?'),
            ask('PLW', 'Which other country is included in this northern island group?')),
          review('All six', [...MAJOR, ...NORTHERN]),
          done('Excellent!', 'You’ve now learned six countries. Let’s take the next layer down.'),
        ],
      },
      {
        name: 'Solomon Islands, Kiribati and Tuvalu',
        meet: NEXT,
        view: ['PNG', ...NEXT],
        steps: [
          group('The next layer down', NEXT, line('This is the next layer down from the northern island group, right off Papua New Guinea.', ...beside('PNG'))),
          meet('SLB', 'Solomon Islands', line('The Solomon Islands are <b>directly east of Papua New Guinea</b>.', ...from('PNG', 'SLB'))),
          group('Farther out', ['KIR', 'TUV'], line('Kiribati and Tuvalu sit farther out beyond the Solomon Islands.', ...beside('SLB'))),
          meet('KIR', 'Kiribati', line('Kiribati is the one <b>farther north</b>.', ...from('SLB', 'KIR'))),
          meet('TUV', 'Tuvalu', line('Tuvalu is the one <b>farther south</b>.', ...from('SLB', 'TUV'))),
          meet('NRU', 'Nauru', line('And Nauru is a tiny island country <b>between the Solomon Islands and Kiribati</b>.', ...beside('SLB', 'KIR'))),
          practice(NEXT,
            ask('SLB', 'Which country is directly east of Papua New Guinea?'),
            ask('KIR', 'Of the two countries beyond the Solomon Islands, which one is farther north?'),
            ask('TUV', 'Of the two countries beyond the Solomon Islands, which one is farther south?')),
          review('All ten', [...MAJOR, ...NORTHERN, ...NEXT]),
          done('Great work!', 'You’ve now learned ten countries. One layer is left.'),
        ],
      },
      {
        name: 'Vanuatu, Fiji, Samoa and Tonga',
        meet: LAST,
        view: LAST,
        steps: [
          group('The last layer', LAST, line('This is the next layer of Oceania’s island countries.')),
          meet('VUT', 'Vanuatu', line('Vanuatu is the <b>westernmost</b> of the four.', sign('VUT', 'WESTERNMOST', undefined, 'left'))),
          meet('FJI', 'Fiji', line('Fiji is <b>east of Vanuatu</b>.', ...from('VUT', 'FJI'))),
          meet('WSM', 'Samoa', line('Samoa is <b>farther east</b>.', ...from('FJI', 'WSM'))),
          meet('TON', 'Tonga', line('And Tonga is <b>below Samoa</b>.', ...from('WSM', 'TON'))),
          practice(LAST,
            ask('VUT', 'Which country is the westernmost?'),
            ask('FJI', 'Which country is east of Vanuatu?'),
            ask('WSM', 'Which country is above Tonga?')),
          review('All fourteen', [...MAJOR, ...NORTHERN, ...NEXT, ...LAST]),
          done('Fantastic!', 'You’ve now covered all fourteen countries of Oceania. Let’s see how much you can remember without any hints.'),
        ],
      },
    ],
    reminders: {
      AUS: 'Remember the <b>kangaroo</b>. Australia is the largest.',
      NZL: 'Remember, New Zealand is <b>southeast of Australia</b>.',
      PNG: 'Remember, Papua New Guinea is <b>just north of Australia</b>.',
      PLW: 'Remember, Palau is the <b>farthest west</b> of the northern islands.',
      FSM: 'Remember the two M’s up top. Micronesia is the one <b>closer to Palau</b>.',
      MHL: 'Remember the two M’s up top. The Marshall Islands is the one <b>farther east</b>.',
      SLB: 'Remember, the Solomon Islands are <b>directly east of Papua New Guinea</b>.',
      KIR: 'Remember, Kiribati is beyond the Solomon Islands, <b>farther north</b>.',
      TUV: 'Remember, Tuvalu is beyond the Solomon Islands, <b>farther south</b>.',
      NRU: 'Remember, Nauru is tiny, <b>between the Solomon Islands and Kiribati</b>.',
      VUT: 'Remember, Vanuatu is the <b>westernmost</b> of the four.',
      FJI: 'Remember, Fiji is <b>east of Vanuatu</b>.',
      WSM: 'Remember, Samoa is <b>east of Fiji and above Tonga</b>.',
      TON: 'Remember, Tonga is <b>below Samoa</b>.',
    },
    mixups: { FSM: ['MHL', 'PLW'], MHL: ['FSM', 'KIR'], TUV: ['VUT', 'KIR'], VUT: ['TUV', 'FJI'], NRU: ['TUV', 'KIR'], WSM: ['TON', 'FJI'], TON: ['WSM', 'FJI'] },
  }),
};
