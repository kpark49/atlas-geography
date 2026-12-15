import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '#lib/countries.ts';
import { editDistance, NameMatcher, normalizeForgiving, type Typing } from './names';

const playable = COUNTRIES.filter((c) => c.playable);
const matcher = new NameMatcher(playable);
const byName = (name: string) => COUNTRIES.find((c) => c.name === name)!.index;
const resolve = (text: string, typing: Typing = 'Forgiving') => {
  const result = matcher.match(text, typing);
  return result.kind === 'country' ? COUNTRIES[result.index].name : result.kind;
};

describe('every country name', () => {
  it('works for its own country in both modes', () => {
    for (const country of playable) {
      for (const typing of ['Strict', 'Forgiving'] as const) {
        expect(resolve(country.name, typing), country.name).toBe(country.name);
        expect(resolve(country.fullName, typing), country.fullName).toBe(country.name);
      }
    }
  });

  it('works for every alternate name in Forgiving, and only for its own country', () => {
    for (const country of playable) {
      for (const alias of country.aliases) expect(resolve(alias), alias).toBe(country.name);
    }
  });

  it('never shares a forgiving key between two countries', () => {
    const owners = new Map<string, string>();
    for (const country of playable) {
      for (const name of [country.name, country.fullName, ...country.aliases]) {
        const key = normalizeForgiving(name);
        const owner = owners.get(key);
        if (owner) expect(owner, name).toBe(country.name);
        owners.set(key, country.name);
      }
    }
  });

  it('never turns a one-letter slip of a name into a different country', () => {
    for (const country of playable) {
      for (const name of new Set([country.name, country.fullName, ...country.aliases])) {
        const variants = new Set<string>();
        for (let i = 0; i < name.length; i++) {
          variants.add(name.slice(0, i) + name.slice(i + 1));
          if (i + 1 < name.length) variants.add(name.slice(0, i) + name[i + 1] + name[i] + name.slice(i + 2));
          variants.add(name.slice(0, i) + 'x' + name.slice(i + 1));
          variants.add(name.slice(0, i) + 'e' + name.slice(i));
        }
        for (const variant of variants) {
          const result = matcher.match(variant, 'Forgiving');
          if (result.kind !== 'country' || result.index === country.index) continue;
          // Only allowed when the variant is another country's exact name (e.g. Niger from Nigeria).
          const other = COUNTRIES[result.index];
          const exact = [other.name, other.fullName, ...other.aliases].some((n) => normalizeForgiving(n) === normalizeForgiving(variant));
          expect(exact, `"${variant}" (from ${name}) gave ${other.name}`).toBe(true);
        }
      }
    }
  });
});

describe('Strict', () => {
  it('ignores capitals, accents and extra spaces', () => {
    expect(resolve('  ivory   COAST ', 'Strict')).toBe('Ivory Coast');
    expect(resolve('sao tome and principe', 'Strict')).toBe('São Tomé and Príncipe');
    expect(resolve('democratic republic of the congo', 'Strict')).toBe('Democratic Republic of the Congo');
  });

  it('needs the exact name', () => {
    expect(resolve('Burma', 'Strict')).toBe('unknown');
    expect(resolve("Cote d'Ivoire", 'Strict')).toBe('unknown');
    expect(resolve('Brazl', 'Strict')).toBe('unknown');
    expect(resolve('St Lucia', 'Strict')).toBe('unknown');
  });
});

describe('Forgiving', () => {
  it('ignores punctuation and small words, and expands abbreviations', () => {
    expect(resolve('Cote dIvoire')).toBe('Ivory Coast');
    expect(resolve('guinea bissau')).toBe('Guinea-Bissau');
    expect(resolve('St. Lucia')).toBe('Saint Lucia');
    expect(resolve('St Vincent & the Grenadines')).toBe('Saint Vincent and the Grenadines');
    expect(resolve('Dem. Rep. of the Congo')).toBe('Democratic Republic of the Congo');
    expect(resolve('Central African Rep.')).toBe('Central African Republic');
    expect(resolve('Solomon Is.')).toBe('Solomon Islands');
    expect(resolve('Eq. Guinea')).toBe('Equatorial Guinea');
    expect(resolve('Bosnia & Herzegovina')).toBe('Bosnia and Herzegovina');
    expect(resolve('the netherlands')).toBe('Netherlands');
    expect(resolve('S. Sudan')).toBe('South Sudan');
    expect(resolve('N. Korea')).toBe('North Korea');
    expect(resolve('U.S.A.')).toBe('United States');
    expect(resolve('U.K.')).toBe('United Kingdom');
  });

  it('accepts common alternate names', () => {
    const cases: [string, string][] = [
      ['Burma', 'Myanmar'],
      ['Czechia', 'Czech Republic'],
      ["Côte d'Ivoire", 'Ivory Coast'],
      ['Swaziland', 'Eswatini'],
      ['Cabo Verde', 'Cape Verde'],
      ['Timor-Leste', 'East Timor'],
      ['Macedonia', 'North Macedonia'],
      ['USA', 'United States'],
      ['UK', 'United Kingdom'],
      ['DRC', 'Democratic Republic of the Congo'],
      ['DR Congo', 'Democratic Republic of the Congo'],
      ['Holland', 'Netherlands'],
      ['Turkiye', 'Turkey'],
      ['UAE', 'United Arab Emirates'],
      ['Holy See', 'Vatican City'],
      ['Great Britain', 'United Kingdom'],
    ];
    for (const [typed, country] of cases) expect(resolve(typed), typed).toBe(country);
  });

  it('accepts a small typo', () => {
    expect(resolve('Brazl')).toBe('Brazil');
    expect(resolve('Kazakstan')).toBe('Kazakhstan');
    expect(resolve('Phillipines')).toBe('Philippines');
    expect(resolve('Colombai')).toBe('Colombia');
    expect(resolve('Mozambiqe')).toBe('Mozambique');
    expect(resolve('Argentnia')).toBe('Argentina');
    // Running into another name is refused, even when it is clearly closer to one.
    expect(resolve('Nigeriaa')).toBe('unknown');
  });

  it('never accepts one confusable country for another', () => {
    const pairs: [string, string][] = [
      ['Niger', 'Nigeria'],
      ['Sudan', 'South Sudan'],
      ['Guinea', 'Guinea-Bissau'],
      ['Guinea', 'Equatorial Guinea'],
      ['Dominica', 'Dominican Republic'],
      ['Iran', 'Iraq'],
      ['Austria', 'Australia'],
      ['Slovenia', 'Slovakia'],
      ['Mali', 'Malawi'],
      ['Mali', 'Malta'],
      ['Gambia', 'Zambia'],
      ['Republic of the Congo', 'Democratic Republic of the Congo'],
    ];
    for (const [a, b] of pairs) {
      expect(resolve(a)).toBe(COUNTRIES[byName(a)].name);
      expect(resolve(b)).toBe(COUNTRIES[byName(b)].name);
    }
    // Typos sitting between two of them are refused.
    expect(resolve('Nigera')).toBe('unknown');
    expect(resolve('Nigeri')).toBe('unknown');
    expect(resolve('Dominican')).toBe('unknown');
    expect(resolve('Malt')).toBe('unknown');
    expect(resolve('Slovania')).toBe('unknown');
    expect(resolve('Chila')).toBe('unknown');
  });

  it("treats another country's exact name as that country", () => {
    expect(resolve('Niger')).toBe('Niger');
    expect(resolve('Sudan')).toBe('Sudan');
    expect(resolve('Dominica')).toBe('Dominica');
  });

  it('ignores empty input', () => {
    expect(matcher.match('   ', 'Forgiving')).toEqual({ kind: 'empty' });
  });
});

describe('editDistance', () => {
  it('counts a swap as one edit', () => {
    expect(editDistance('brazil', 'barzil')).toBe(1);
    expect(editDistance('peru', 'peru')).toBe(0);
    expect(editDistance('chad', 'chile')).toBe(3);
  });
});
