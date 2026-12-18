<script module lang="ts">
	export const legalPages = [
		{ id: 'terms', title: 'Terms of Service' },
		{ id: 'privacy', title: 'Privacy Policy' },
		{ id: 'refund-policy', title: 'Refund Policy' },
		{ id: 'sub-processors', title: 'Subprocessors' }
	] as const;
	export type LegalPage = (typeof legalPages)[number]['id'];
	export type OpenLegal = (page: LegalPage, from: HTMLElement) => void;
</script>

<script lang="ts">
	let { page, onlegal }: { page: LegalPage; onlegal: OpenLegal } = $props();
</script>

<article>
	<h3 tabindex="-1">{legalPages.find((item) => item.id === page)?.title}</h3>
	{#if page === 'terms'}
		<div>
			<p class="last-updated">Last updated: 18 December 2026</p>
		</div>

		<div>
			<p>
				These terms apply when you download Tiles, use our relays or other online services, or buy a
				paid plan. They are an agreement between you and Tiles Privacy Technologies Private Limited
				(CIN U58200KA2026PTC226312), WeWork Prestige Atlanta, 80 Feet Road, Koramangala, Bengaluru,
				Karnataka 560034, India ("Tiles", "we", "us"). By downloading Tiles or subscribing, you
				agree to these terms, our <button
					onclick={(event) => onlegal('privacy', event.currentTarget)}>Privacy Policy</button
				>
				and our
				<button onclick={(event) => onlegal('refund-policy', event.currentTarget)}
					>Refund Policy</button
				>.
			</p>
		</div>

		<div>
			<h4>1. What Tiles is</h4>
			<p>
				Tiles is a private AI app that runs open models on your own hardware. We offer three plans.
			</p>
			<ul>
				<li>
					<strong>Free</strong> covers everything that runs on your devices and local networks, plus sharing
					chats on the web and plugins.
				</li>
				<li>
					<strong>Plus</strong> adds sync across networks through end-to-end encrypted relays, and remote
					inference between your own devices.
				</li>
				<li>
					<strong>Pro</strong> adds cloud models running in confidential compute, PII and secret detection,
					private web search, and backup and key recovery. Pro is currently waitlist-only.
				</li>
			</ul>
			<p>Tiles is in early access. Features may change, and some may not work as expected.</p>
		</div>

		<div>
			<h4>2. Open-source software</h4>
			<p>
				The Tiles app is open source and licensed under the MIT License or the Apache License 2.0,
				at your option. That licence governs your use of the source code. These terms govern our
				services: the relays, remote inference, shared chat pages, paid plans and anything else we
				run for you.
			</p>
		</div>

		<div>
			<h4>3. Eligibility and licence keys</h4>
			<p>
				You must be 18 or older to buy a paid plan. If you buy for an organisation, you confirm you
				are allowed to accept these terms for it. Tiles does not need an account. Paid plans are
				unlocked with a licence key issued through Polar. Keep your key private, and do not share,
				sell or publish it.
			</p>
		</div>

		<div>
			<h4>4. Payments and subscriptions</h4>
			<p>
				Paid plans are sold through Polar Software, Inc., which acts as merchant of record and
				authorised reseller. Polar processes your payment, charges any applicable taxes and issues
				your receipt, under its own buyer terms and privacy policy.
			</p>
			<ul>
				<li>
					Prices are in US dollars. Early supporter prices apply for as long as your subscription
					stays active.
				</li>
				<li>
					Subscriptions renew monthly until you cancel. You can cancel at any time from the customer
					portal link in your Polar receipt, and you keep access until the end of the period you
					paid for.
				</li>
				<li>
					We will give at least 30 days' notice by email before changing the price of an active
					subscription.
				</li>
			</ul>
			<p>
				Refunds are covered by our <button
					onclick={(event) => onlegal('refund-policy', event.currentTarget)}>Refund Policy</button
				>.
			</p>
		</div>

		<div>
			<h4>5. Your content</h4>
			<p>
				Your chats, files and models belong to you. Content that stays on your devices never reaches
				us. Content that passes through our relays is end-to-end encrypted, and we cannot read it.
			</p>
			<p>
				When you share a chat, Tiles publishes it as a record on your own AT Protocol personal data
				server (PDS). We do not host shared chats. A public share can be seen, copied and indexed by
				others on the network, and deleting it from your PDS may not remove copies others have
				already made. A private share is encrypted on your device before it is published, and only
				people you share the key with can read it. You choose what to share and are responsible for
				it, so only share content you have the right to share.
			</p>
		</div>

		<div>
			<h4>6. Acceptable use</h4>
			<p>Do not use Tiles or our services to:</p>
			<ul>
				<li>break any law, or infringe anyone's intellectual property or privacy rights;</li>
				<li>
					create, store or share child sexual abuse material, or any content that sexually exploits
					or endangers children;
				</li>
				<li>
					harass, threaten or defraud anyone, or share content that is obscene, defamatory or
					promotes violence;
				</li>
				<li>
					spread malware, attack or probe our systems, or try to get around our security or usage
					limits;
				</li>
				<li>resell or overload our relays or other services.</li>
			</ul>
			<p>
				We may suspend your licence key or your access to our relays if you break these rules. Where
				the law requires, we will report illegal content to the authorities.
			</p>
		</div>

		<div>
			<h4>7. Models, AI output and plugins</h4>
			<p>
				Open models are made by third parties and come with their own licences, which you must
				follow. AI output can be wrong, incomplete or offensive. Check anything important before you
				rely on it, and do not use it as a substitute for medical, legal or financial advice.
			</p>
			<p>
				Plugins may be written by third parties. We do not control or endorse them, and you install
				them at your own risk.
			</p>
		</div>

		<div>
			<h4>8. Reporting content and grievances</h4>
			<p>
				To report content shared through Tiles, or to raise a complaint about our services, write to
				our Grievance Officer, Ankesh Bharti, at <a
					href="mailto:grievance@tiles.run"
					target="_blank"
					rel="noopener noreferrer">grievance@tiles.run</a
				>. We will acknowledge your complaint within 24 hours and aim to resolve it within 15 days.
				Shared chats live on the sharer's own PDS, so for those we will also point you to their PDS
				provider.
			</p>
		</div>

		<div>
			<h4>9. Changes and availability</h4>
			<p>
				We may change, add or remove features. We aim to keep our services available, but we do not
				guarantee they will always be available or error-free. Planned work and outages will be
				posted on our <a href="https://status.tiles.run" target="_blank" rel="noopener noreferrer"
					>status page</a
				>.
			</p>
			<p>
				If we change these terms in a way that matters, we will post the change on this page and in
				the app's release notes before it takes effect. If you keep using Tiles afterwards, the new
				terms apply.
			</p>
		</div>

		<div>
			<h4>10. Ending your use</h4>
			<p>
				You can stop using Tiles at any time and cancel a paid plan as described in section 4. We
				may suspend or end your access to our services if you seriously or repeatedly break these
				terms. Sections 5, 7, 11 and 12 continue after your use ends.
			</p>
		</div>

		<div>
			<h4>11. Liability</h4>
			<p>
				We provide Tiles "as is" and "as available". To the extent the law allows, we disclaim
				implied warranties, such as fitness for a particular purpose. We are not liable for indirect
				or consequential losses, or for loss of data stored only on your devices. Our total
				liability to you is limited to the greater of the amount you paid us in the 12 months before
				the claim, or USD 50.
			</p>
			<p>
				Nothing in these terms limits liability that cannot legally be limited, or takes away
				consumer rights you have under the law where you live.
			</p>
		</div>

		<div>
			<h4>12. Governing law</h4>
			<p>
				These terms are governed by the laws of India. The courts at Bengaluru have exclusive
				jurisdiction, subject to any non-waivable right you have as a consumer to bring a claim
				where you live.
			</p>
		</div>

		<div>
			<h4>13. Contact</h4>
			<p>
				For anything about these terms, write to <a
					href="mailto:support@tiles.run"
					target="_blank"
					rel="noopener noreferrer">support@tiles.run</a
				>.
			</p>
		</div>
	{:else if page === 'privacy'}
		<div>
			<p class="last-updated">Last updated: 18 December 2026</p>
		</div>

		<div>
			<p>
				Tiles is built so that your conversations stay on your devices. We cannot read your chats,
				files or prompts, we keep no logs of how you use Tiles, and we never sell your data, show
				you ads or train models on what you do in Tiles. Tiles Privacy Technologies Private Limited,
				WeWork Prestige Atlanta, 80 Feet Road, Koramangala, Bengaluru 560034, India, is responsible
				for this policy.
			</p>
		</div>

		<div>
			<h4>1. What stays on your device</h4>
			<p>
				Models run on your own hardware. Your chats, files, prompts, model outputs and crash reports
				stay on your devices. Tiles has no telemetry, and crash reports are never sent to us. You do
				not need an account to use Tiles.
			</p>
		</div>

		<div>
			<h4>2. Sync and remote inference</h4>
			<p>
				With Plus, your devices connect to each other directly. Remote inference runs only on
				devices you have linked or trusted, never on our servers.
			</p>
			<p>
				Our relays, hosted on DigitalOcean in Singapore, the EU and the US, help your devices find
				each other, and carry traffic only when a direct connection fails. Everything passing
				through them is end-to-end encrypted, and neither we nor DigitalOcean hold the keys to
				decrypt it. Relays see the IP addresses of connecting devices while routing traffic, but we
				do not store IP addresses, device identifiers, connection times or content.
			</p>
		</div>

		<div>
			<h4>3. What we do process</h4>
			<table aria-label="Personal data, purpose and retention">
				<thead>
					<tr>
						<th scope="col">Data</th>
						<th scope="col">When</th>
						<th scope="col">Why</th>
						<th scope="col">How long</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<th scope="row"
							>Purchase and licence details (email, country, plan, licence key), held by Polar</th
						>
						<td data-label="When">You buy a paid plan</td>
						<td data-label="Why"
							>Polar takes payment and issues your licence key. Tiles only checks that a key is
							valid. The only buyer detail we use is the email address you gave at checkout, for
							refunds and support</td
						>
						<td data-label="How long">As long as tax and accounting law requires</td>
					</tr>
					<tr>
						<th scope="row">Email address</th>
						<td data-label="When">You join a waitlist or write to us</td>
						<td data-label="Why"
							>To tell you when a plan opens (sent through Resend), and to answer you</td
						>
						<td data-label="How long"
							>Waitlist: until you unsubscribe, then deleted. Support emails: 24 months after the
							matter is closed</td
						>
					</tr>
					<tr>
						<th scope="row">Aggregate traffic and performance metrics</th>
						<td data-label="When">You visit tiles.run</td>
						<td data-label="Why"
							>To see how the website is used, through Cloudflare’s privacy-preserving analytics,
							with no analytics cookies, no fingerprinting and no stored IP addresses</td
						>
						<td data-label="How long">Kept only as aggregate counts</td>
					</tr>
					<tr>
						<th scope="row">Visitor IP addresses</th>
						<td data-label="When">You visit tiles.run</td>
						<td data-label="Why"
							>Cloudflare delivers the website and blocks attacks; not used for analytics</td
						>
						<td data-label="How long">Not stored by Tiles</td>
					</tr>
					<tr>
						<th scope="row">Issues you file on GitHub or Tangled</th>
						<td data-label="When">You report a bug or ask for help on our public issue tracker</td>
						<td data-label="Why">To fix problems in the open, as open-source projects do</td>
						<td data-label="How long"
							>Public, and kept after the issue is closed. We will remove personal details from an
							issue if you ask</td
						>
					</tr>
				</tbody>
			</table>
			<p>We never receive your card or bank details.</p>
		</div>

		<div>
			<h4>4. Shared chats</h4>
			<p>
				When you share a chat, Tiles publishes it as a record on your own AT Protocol personal data
				server (PDS), the same kind of account used by Bluesky. We do not host it, and sharing is
				free on every plan.
			</p>
			<ul>
				<li>
					A public share can be seen by anyone, and other services on the network can copy and index
					it.
				</li>
				<li>
					A private share is encrypted on your device before it is published, and the keys stay on
					your device. Only people you share the key with can read it, and neither we nor your PDS
					provider can.
				</li>
			</ul>
			<p>
				You can delete a shared chat from your PDS at any time, but copies others have already made
				of a public share may remain. Deleting shared chats from inside Tiles is not supported yet.
			</p>
		</div>

		<div>
			<h4>5. Pro, once it launches</h4>
			<p>
				Prompts sent to cloud models are processed inside confidential compute, which keeps them
				encrypted even while in use. Web searches are sent without identifying you. Backups are
				encrypted before they leave your device.
			</p>
		</div>

		<div>
			<h4>6. Why we may use it</h4>
			<p>
				We process personal data with your consent, or where you have given it to us for a specific
				purpose such as buying a plan or asking for help, and where the law requires us to. You can
				withdraw consent at any time.
			</p>
		</div>

		<div>
			<h4>7. Who we share it with</h4>
			<ul>
				<li>
					<strong>Polar</strong> sells paid plans as merchant of record, under its own
					<a href="https://polar.sh/legal/privacy" target="_blank" rel="noopener noreferrer"
						>privacy policy</a
					>.
				</li>
				<li>
					<strong>Service providers</strong> that help us run Tiles, listed on our
					<button onclick={(event) => onlegal('sub-processors', event.currentTarget)}
						>Subprocessors page</button
					>. They may use data only to provide their service to us.
				</li>
				<li>
					<strong>Authorities</strong>, when the law requires it. We push back on requests that are
					not legally valid.
				</li>
			</ul>
			<p>We do not sell or rent personal data to anyone.</p>
		</div>

		<div>
			<h4>8. Where data is processed</h4>
			<p>
				Our relays run in Singapore, the EU and the US, and Polar and some of our providers are in
				the United States. When data leaves India, we use providers that protect it to the standard
				this policy describes.
			</p>
		</div>

		<div>
			<h4>9. Security</h4>
			<p>
				Traffic between your devices is end-to-end encrypted, everything else is encrypted in
				transit, and we keep no usage logs. Access to our systems is limited to the people who need
				it. If a breach affects your personal data, we will tell you and the relevant authorities as
				the law requires.
			</p>
		</div>

		<div>
			<h4>10. Your rights</h4>
			<p>You can ask us to:</p>
			<ul>
				<li>give you a summary of the personal data we hold about you;</li>
				<li>correct, complete or update it;</li>
				<li>delete it, unless we must keep it by law;</li>
				<li>stop processing it, by withdrawing your consent;</li>
				<li>let someone you nominate exercise these rights if you die or become unable to.</li>
			</ul>
			<p>
				Write to <a href="mailto:privacy@tiles.run" target="_blank" rel="noopener noreferrer"
					>privacy@tiles.run</a
				>. Purchase records are held by Polar, and we will help you reach them. If you are not
				satisfied with our answer, you can complain to the Data Protection Board of India. If you
				live in the EU or UK, you also have rights under the GDPR, including to object, restrict
				processing and complain to your local data protection authority.
			</p>
		</div>

		<div>
			<h4>11. Children</h4>
			<p>
				Paid plans are for people aged 18 and over. We do not knowingly collect personal data from
				children. Pilots with schools and education partners run under separate agreements and
				notices, with consent from parents or guardians.
			</p>
		</div>

		<div>
			<h4>12. Grievance Officer</h4>
			<p>
				Ankesh Bharti, Grievance Officer, Tiles Privacy Technologies Private Limited, <a
					href="mailto:grievance@tiles.run"
					target="_blank"
					rel="noopener noreferrer">grievance@tiles.run</a
				>, at the address above. We acknowledge complaints within 24 hours and aim to resolve them
				within 15 days.
			</p>
		</div>

		<div>
			<h4>13. Changes</h4>
			<p>
				If we change this policy in a way that matters, we will post the change on this page and in
				the app's release notes before it takes effect.
			</p>
		</div>
	{:else if page === 'refund-policy'}
		<div>
			<p class="last-updated">Last updated: 18 December 2026</p>
		</div>

		<div>
			<p>
				If a paid plan is not right for you, you can get a full refund within 30 days of any
				payment, no questions asked.
			</p>
		</div>

		<div>
			<h4>How to get a refund</h4>
			<ol>
				<li>
					Write to <a href="mailto:support@tiles.run" target="_blank" rel="noopener noreferrer"
						>support@tiles.run</a
					> within 30 days of the payment, from the email address you used at checkout, with the order
					number on your Polar receipt.
				</li>
				<li>
					Polar Software, Inc., our merchant of record, refunds the full amount to your original
					payment method. It usually reaches you within 5 to 10 business days, depending on your
					bank.
				</li>
				<li>
					Your licence key stops working when the refund is issued. Free features keep working.
				</li>
			</ol>
		</div>

		<div>
			<h4>Cancelling</h4>
			<p>
				You can cancel at any time from the customer portal link in your Polar receipt. Cancelling
				stops future renewals, and you keep access until the end of the period you paid for.
				Cancelling does not refund the current period by itself; ask for a refund within 30 days if
				you want one.
			</p>
		</div>

		<div>
			<h4>Waitlists and early supporter pricing</h4>
			<p>
				Joining a waitlist is free, and you are not charged until you choose to subscribe. Early
				supporter pricing stays with an active subscription. If you get a refund or cancel and
				subscribe again later, the price at that time applies.
			</p>
		</div>

		<div>
			<h4>Your rights</h4>
			<p>
				This policy does not limit any refund or consumer rights you have under the law where you
				live.
			</p>
		</div>
	{:else if page === 'sub-processors'}
		<div>
			<p class="last-updated">Last updated: 18 December 2026</p>
		</div>

		<div>
			<p>
				These providers help us run Tiles. None of them can read your chats, which stay on your
				devices or travel end-to-end encrypted.
			</p>
			<table aria-label="Providers, services and locations">
				<thead>
					<tr>
						<th scope="col">Provider</th>
						<th scope="col">What it does for Tiles</th>
						<th scope="col">Where</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<th scope="row">DigitalOcean</th>
						<td data-label="What it does for Tiles">Hosts our encrypted relays</td>
						<td data-label="Where">Singapore, EU, US</td>
					</tr>
					<tr>
						<th scope="row">Cloudflare</th>
						<td data-label="What it does for Tiles"
							>Hosts tiles.run, protects it from attacks, and provides privacy-preserving traffic
							analytics</td
						>
						<td data-label="Where">Global network</td>
					</tr>
					<tr>
						<th scope="row">Polar</th>
						<td data-label="What it does for Tiles"
							>Sells paid plans as merchant of record and manages licence keys</td
						>
						<td data-label="Where">United States</td>
					</tr>
					<tr>
						<th scope="row">Resend</th>
						<td data-label="What it does for Tiles">Sends our emails</td>
						<td data-label="Where">United States</td>
					</tr>
					<tr>
						<th scope="row">Better Stack</th>
						<td data-label="What it does for Tiles"
							>Monitors our infrastructure and manages incidents</td
						>
						<td data-label="Where">EU</td>
					</tr>
					<tr>
						<th scope="row">n0 (Iroh)</th>
						<td data-label="What it does for Tiles"
							>Open-source networking software we run on our own relays (no user data goes to n0)</td
						>
						<td data-label="Where">Not applicable</td>
					</tr>
					<tr>
						<th scope="row">GitHub and Tangled</th>
						<td data-label="What it does for Tiles">Host our open-source code (no user data)</td>
						<td data-label="Where">GitHub: United States. Tangled: EU and United States</td>
					</tr>
					<tr>
						<th scope="row">Blacksmith</th>
						<td data-label="What it does for Tiles">Runs our code builds (no user data)</td>
						<td data-label="Where">EU and United States</td>
					</tr>
				</tbody>
			</table>
			<p>We will update this page before adding a provider that processes personal data.</p>
		</div>
	{/if}
</article>

<style>
	article {
		color: var(--ash);
		font: 400 var(--fs-read)/var(--lh-read) var(--font-ui);
		user-select: text;
		-webkit-user-select: text;
		overflow-wrap: anywhere;
	}
	h3,
	h4,
	strong,
	th {
		color: var(--bone);
		font-weight: 600;
	}
	h3 {
		font-size: var(--fs-brand);
	}
	h4 {
		font-size: var(--fs-read);
	}
	.last-updated {
		margin-top: var(--space-4);
		color: var(--slate);
		font-size: var(--fs-body);
	}
	div + div {
		margin-top: var(--space-24);
	}
	div > * + * {
		margin-top: var(--space-12);
	}
	ul,
	ol {
		padding-left: var(--space-24);
	}
	li + li {
		margin-top: var(--space-8);
	}
	a,
	button {
		text-decoration: underline;
		text-underline-offset: 3px;
		color: var(--bone);
	}
	a:hover,
	button:hover {
		color: var(--signal);
	}
	table {
		width: 100%;
		table-layout: fixed;
		border-collapse: collapse;
		font-size: var(--fs-body);
		line-height: var(--lh-small);
	}
	td,
	th {
		text-align: left;
		vertical-align: top;
		border-bottom: var(--hairline) solid var(--rule);
		padding: var(--space-12) var(--space-8);
	}
	@container (width < 680px) {
		thead {
			position: absolute;
			clip-path: inset(50%);
			width: 1px;
			height: 1px;
			overflow: hidden;
		}
		table,
		tbody,
		tbody tr {
			display: block;
		}
		tbody tr {
			padding-block: var(--space-16);
			border-bottom: var(--hairline) solid var(--rule);
		}
		td,
		th {
			display: block;
			border: none;
			padding: 0;
		}
		td {
			margin-top: var(--space-8);
		}
		td::before {
			content: attr(data-label);
			display: block;
			color: var(--slate);
		}
	}
</style>
