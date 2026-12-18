<script lang="ts">
	import { licensePlans, type PlanCatalog } from '#lib/license.ts';
	import Icon from './Icon.svelte';
	import { legalPages, type OpenLegal } from './Legal.svelte';

	let { onlicense, onlegal }: { onlicense: () => void; onlegal: OpenLegal } = $props();
	let catalog = $state(licensePlans());
</script>

{#snippet retry(message: string)}
	<div class="row muted" role="status">
		{message}
		<button class="plate" onclick={() => (catalog = licensePlans())}>Try again</button>
	</div>
{/snippet}

<h3 tabindex="-1">
	<Icon name="heart" />
	{#await catalog}Plans{:then data}{data.title}{:catch}Plans{/await}
</h3>
{#await catalog}
	<p role="status">Loading plans…</p>
	{@render extra()}
{:then data}
	<p class="muted">{data.description}</p>
	{#if data.offline}
		{@render retry('Offline. Showing saved plans.')}
	{/if}
	<div class="cards">
		{#each data.plans as plan}
			{@const current = plan.id === 'free'}
			{@const href = data.offline ? undefined : plan.url}
			<article class:current>
				<div>
					<h4>
						<Icon name={current ? 'chip' : plan.id === 'plus' ? 'device' : 'globe'} />
						{plan.name}
					</h4>
					<p class="muted">{plan.tagline}</p>
				</div>
				{#if plan.price}
					<div class="price">{plan.price}<span class="muted">{plan.cadence ?? ''}</span></div>
				{:else if plan.id === 'pro'}
					<div class="coming-soon">{plan.availabilityLabel ?? 'Coming soon'}</div>
				{/if}
				{#if current}
					<div class="plate"><Icon name="check" />{plan.ctaLabel}</div>
				{:else if href}
					<a class="plate primary" {href} target="_blank" rel="noopener noreferrer">
						{plan.ctaLabel}<Icon name="externalLink" />
					</a>
				{:else}
					<button class="plate primary" disabled>{plan.ctaLabel}<Icon name="externalLink" /></button
					>
				{/if}
				<h5 class="mono-label">{plan.featuresIntro ?? 'Included in ' + plan.name}</h5>
				<ul class="muted">
					{#each plan.features as feature}
						<li><Icon name="check" size={12} />{feature}</li>
					{/each}
				</ul>
			</article>
		{/each}
	</div>
	{@const notes = data.footnotes ?? (data.footnote ? [{ marker: '*', text: data.footnote }] : [])}
	{#if notes.length}
		<div class="footnotes muted">
			{#each notes as note}
				{@const link = !data.offline && note.link}
				{@const start = link ? note.text.indexOf(link.label) : -1}
				{#if link && start >= 0}
					<p>
						{note.marker}
						{note.text.slice(0, start)}<a href={link.url} target="_blank" rel="noopener noreferrer"
							>{link.label}</a
						>{note.text.slice(start + link.label.length)}
					</p>
				{:else}
					<p>{note.marker} {note.text}</p>
				{/if}
			{/each}
		</div>
	{/if}
	{@render extra(data)}
{:catch}
	{@render retry('Couldn’t load plans.')}
	{@render extra()}
{/await}

{#snippet extra(data?: PlanCatalog)}
	{@const license = data?.license}
	{@const sponsor = data?.sponsor}
	{@const sponsorUrl = data?.offline
		? undefined
		: sponsor
			? sponsor.url
			: 'https://github.com/sponsors/tilesprivacy'}
	<footer class="row">
		<span><Icon name="key" />{license?.prompt ?? 'Already have a license key?'}</span>
		<button class="plate" onclick={onlicense}>{license?.ctaLabel ?? 'Enter license key'}</button>
	</footer>
	<div class="sponsor">
		<Icon name="heart" />
		<div>
			<b>{sponsor?.title ?? 'Become a sponsor'}</b>
			<p class="muted">
				{sponsor?.description ??
					'Support a small team building private, local-first AI that preserves user agency.'}
			</p>
		</div>
		<a
			class="plate mono-label"
			href={sponsorUrl}
			aria-disabled={!sponsorUrl}
			target="_blank"
			rel="noopener noreferrer"
		>
			{sponsor?.ctaLabel ?? 'Sponsor us'}<Icon name="externalLink" />
		</a>
	</div>
	{#if data?.faq}
		<div class="faq">
			<h3>{data.faq.title}</h3>
			{#each data.faq.items as item}
				{@const link = !data.offline && item.link}
				<details>
					<summary>{item.question}<Icon name="chevron" size={12} /></summary>
					<div class="answer">
						{#if link && item.answer.includes(link.label)}
							{@const [before, after] = item.answer.split(link.label)}
							<p class="muted">
								{before}<a href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a
								>{after}
							</p>
						{:else}
							<p class="muted">{item.answer}</p>
						{/if}
						{#if link && !item.answer.includes(link.label)}
							<a href={link.url} target="_blank" rel="noopener noreferrer">
								{link.label}<Icon name="externalLink" size={14} />
							</a>
						{/if}
					</div>
				</details>
			{/each}
		</div>
	{/if}
	<p class="terms muted">
		{#if data?.legal && !data.offline}
			{#each data.legal as part}
				{#if typeof part === 'string'}{part}{:else}
					{@const page = legalPages.find((item) => part.url === 'https://tiles.run/' + item.id)}
					{#if page}<button onclick={(event) => onlegal(page.id, event.currentTarget)}
							>{part.label}</button
						>{:else}{part.label}{/if}
				{/if}
			{/each}
		{:else}
			By downloading or subscribing, you agree to the <button
				onclick={(event) => onlegal('terms', event.currentTarget)}>terms</button
			>,
			<button onclick={(event) => onlegal('privacy', event.currentTarget)}>privacy statement</button
			>, and
			<button onclick={(event) => onlegal('refund-policy', event.currentTarget)}
				>refund policy</button
			>.
		{/if}
	</p>
{/snippet}

<style>
	.sponsor .plate[aria-disabled='true'] {
		opacity: 0.5;
	}
	.footnotes {
		display: grid;
		gap: var(--space-4);
		overflow-wrap: anywhere;
		margin-top: var(--space-16);
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	.faq {
		margin-top: calc(2 * var(--space-32));
		overflow-wrap: anywhere;
	}
	.faq h3 {
		margin-bottom: var(--space-16);
	}
	details {
		border-top: var(--hairline) solid var(--rule);
	}
	details:last-child {
		border-bottom: var(--hairline) solid var(--rule);
	}
	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-16);
		padding: var(--space-16) 0;
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:hover {
		color: var(--slate);
	}
	summary :global(svg) {
		flex: none;
		color: var(--slate);
		transition: rotate var(--dur-push) var(--ease-push);
	}
	details[open] summary :global(svg) {
		rotate: 180deg;
	}
	.answer {
		padding: 0 var(--space-24) var(--space-16) 0;
		user-select: text;
	}
	.answer > a {
		display: inline-flex;
		align-items: center;
		gap: var(--space-4);
		margin-top: var(--space-12);
	}
	.footnotes a,
	.answer a,
	.terms button {
		text-underline-offset: 3px;
	}
	.footnotes a:hover,
	.answer a:hover,
	.terms button:hover {
		color: var(--signal);
	}
	.terms button {
		text-decoration: underline;
	}
	.terms {
		margin-top: var(--space-24);
		text-align: center;
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}

	h3,
	h4,
	.row,
	footer span,
	li,
	.price {
		display: flex;
		align-items: center;
		gap: var(--space-8);
	}
	h3,
	h4 {
		font-weight: 600;
		margin-bottom: var(--space-8);
	}
	.sponsor > :global(svg),
	h3 :global(svg),
	article:not(.current) h4 :global(svg) {
		color: var(--signal);
	}
	h3 {
		font-size: var(--fs-read);
	}
	h4 {
		font-size: 16px;
		line-height: 24px;
	}
	.row,
	.cards {
		margin-top: var(--space-24);
	}
	.row {
		justify-content: space-between;
		flex-wrap: wrap;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 236px), 1fr));
		gap: var(--space-16);
	}
	article {
		display: flex;
		flex-direction: column;
		gap: var(--space-16);
		background: var(--steel);
		clip-path: var(--cut-right);
		padding: var(--space-24) var(--space-16);
		min-height: 472px;
		overflow-wrap: anywhere;
	}
	.price {
		align-items: baseline;
		gap: var(--space-4);
		font: 400 28px/36px var(--font-ui);
	}
	.coming-soon {
		font-size: 20px;
		line-height: 28px;
		padding-block: var(--space-4);
	}
	.coming-soon ~ h5 {
		margin-top: var(--space-12);
	}
	.price span {
		font: 400 var(--fs-read)/var(--lh-read) var(--font-ui);
	}
	article .plate {
		background: var(--lift);
		gap: var(--space-8);
		text-decoration: none;
		white-space: normal;
	}
	.current .plate {
		color: var(--slate);
		background: var(--void);
		cursor: default;
	}
	a.plate:hover {
		background: var(--edge);
	}
	h5 {
		margin-top: var(--space-8);
	}
	ul {
		display: grid;
		gap: var(--space-12);
		margin-top: -4px;
	}
	li {
		align-items: flex-start;
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	li :global(svg) {
		flex: none;
		margin-top: 4px;
	}
	footer {
		padding-block: var(--space-16);
		border-bottom: var(--hairline) solid var(--rule);
	}
	footer span {
		gap: var(--space-12);
	}
	footer :global(svg),
	.current h4 :global(svg) {
		color: var(--slate);
	}
	footer .plate {
		min-width: 145px;
		padding-inline: var(--space-16);
	}
	.sponsor {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: var(--space-12);
		margin-top: var(--space-24);
		padding: var(--space-12) var(--space-16);
		background: var(--steel);
		clip-path: var(--cut-right);
	}
	.sponsor div {
		flex: 1 1 180px;
	}
	.sponsor b {
		font-weight: 600;
	}
	.sponsor p {
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	.sponsor .plate {
		background: var(--lift);
		text-decoration: none;
	}
	@media (max-width: 767px) {
		article {
			min-height: auto;
		}
	}
</style>
