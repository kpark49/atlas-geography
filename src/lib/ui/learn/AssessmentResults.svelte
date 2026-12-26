<script lang="ts">
  /** How a written lesson's final assessment went. */
  import type { AssessmentResult, Part } from '#lib/learning/practice.ts';
  import { TERRITORIES } from '#lib/learning/scripts.ts';
  import { listOf, nameOf } from '#lib/learning/teaching.ts';

  interface Props {
    result: AssessmentResult;
    name: string;
    summary: string;
    /** Countries known in the initial assessment, or null if it was skipped. */
    before: number | null;
    /** When to review (ms since 1970). */
    reviewOn: number;
  }
  const { result, name, summary, before, reviewOn }: Props = $props();

  const PART_NAMES: Record<Part, string> = { locate: 'finding it', name: 'naming it', complete: 'the blank map' };
  const total = $derived(result.known.length + result.missed.length);
  const date = $derived(new Date(reviewOn).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }));
</script>

<section class="results" aria-label="{name} results">
  <p>{summary}</p>
  <dl>
    <div>
      <dt>First-attempt accuracy</dt>
      <dd>{Math.round(result.accuracy * 100)}% <small>{result.right} of {result.asked}</small></dd>
    </div>
    <div>
      <dt>Identified correctly</dt>
      <dd>
        {result.known.length} of {total}
        {#if before !== null}<small>you started with {before}</small>{/if}
        {#if result.known.length}<small class="list">{listOf(result.known.map(nameOf))}</small>{/if}
      </dd>
    </div>
    <div>
      <dt>Missed</dt>
      <dd>
        {#each result.missed as { id, parts } (id)}
          <span>{nameOf(id)} <small>{listOf(parts.map((p) => PART_NAMES[p]))}</small></span>
        {:else}None{/each}
      </dd>
    </div>
    {#if result.averageMs !== null}
      <div>
        <dt>Average time</dt>
        <dd>{(result.averageMs / 1000).toFixed(1)} seconds</dd>
      </div>
    {/if}
    <div>
      <dt>Practice next</dt>
      <dd>{result.practice.length ? listOf(result.practice.map(nameOf)) : 'Nothing right now'}</dd>
    </div>
    <div>
      <dt>Review on</dt>
      <dd>{date}</dd>
    </div>
    {#if result.territory}
      {@const { id, right } = result.territory}
      <div>
        <dt>{TERRITORIES[id].name}</dt>
        <dd>{right === null ? 'Left blank' : right ? 'Named correctly' : 'Missed'} <small>scored on its own</small></dd>
      </div>
    {/if}
  </dl>
</section>

<style>
  .results {
    position: absolute;
    z-index: 3;
    top: 138px;
    left: 20px;
    width: 400px;
    max-height: calc(100% - 214px);
    overflow-y: auto;
    padding: 14px 16px;
    background: var(--surface);
    border: 1px solid var(--ink);
    -webkit-user-select: text;
    user-select: text;
  }
  p {
    margin: 0 0 10px;
    font: 400 15px/1.45 var(--sans);
    color: var(--ink);
  }
  dl {
    margin: 0;
  }
  dl div {
    display: grid;
    grid-template-columns: 116px 1fr;
    gap: 12px;
    padding: 7px 0;
    border-top: 1px solid var(--divider);
  }
  dt {
    font: 500 11px/1.6 var(--mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--dim);
  }
  dd {
    margin: 0;
    font: 500 14px/1.4 var(--sans);
    color: var(--ink);
  }
  dd span,
  .list {
    display: block;
  }
  small {
    font: 400 12px var(--sans);
    color: var(--dim);
  }
  @media (max-width: 900px) {
    .results {
      top: 180px;
      left: 12px;
      width: calc(100% - 24px);
      max-height: calc(100% - 290px);
    }
    dl div {
      grid-template-columns: 108px 1fr;
    }
  }
</style>
