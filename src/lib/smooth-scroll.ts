type ScrollClock = { postMessage(value: null): void };
type WebKitWindow = Window & {
	webkit?: { messageHandlers?: { tilesScroll?: ScrollClock } };
};

interface Animation {
	target: number;
	current: number;
	velocity: number;
	lastWritten: number;
	lastTime: number;
}

const animations = new Map<HTMLElement, Animation>();
const OMEGA = 30;

function notchDelta(e: WheelEvent, container: HTMLElement) {
	if (e.deltaMode === 1) return e.deltaY * 36;
	if (e.deltaMode === 2) return e.deltaY * container.clientHeight * 0.85;
	// webkit reports small pixel deltas for mouse notches
	return Math.sign(e.deltaY) * Math.max(Math.abs(e.deltaY), 110);
}

function findScroller(start: EventTarget | null, direction: number) {
	let node = start instanceof Element ? start : start instanceof Node ? start.parentElement : null;
	while (node && node !== document.documentElement) {
		if (node instanceof HTMLElement) {
			const style = getComputedStyle(node);
			const scrollable = ['auto', 'scroll', 'overlay'].includes(style.overflowY);
			const maxTop = node.scrollHeight - node.clientHeight;
			if (scrollable && maxTop > 1) {
				if (direction > 0 ? node.scrollTop < maxTop - 0.5 : node.scrollTop > 0.5) return node;
				if (style.overscrollBehaviorY !== 'auto') return null;
			}
		}
		node = node.parentElement;
	}
	return null;
}

export function cancelSmoothScroll(el: HTMLElement) {
	animations.delete(el);
}

function step(el: HTMLElement, anim: Animation, now: number) {
	// yield to a scrollbar drag or a jump to a message
	if (!el.isConnected || Math.abs(el.scrollTop - anim.lastWritten) > 2) {
		cancelSmoothScroll(el);
		return;
	}

	const max = Math.max(0, el.scrollHeight - el.clientHeight);
	anim.target = Math.min(max, anim.target);
	const dt = Math.min(32, now - anim.lastTime) / 1000;
	anim.lastTime = now;

	// keep the same spring speed at any refresh rate
	const offset = anim.current - anim.target;
	const decay = Math.exp(-OMEGA * dt);
	const slope = anim.velocity + OMEGA * offset;
	const distance = (offset + slope * dt) * decay;
	anim.velocity = (anim.velocity - slope * OMEGA * dt) * decay;

	if (Math.abs(distance) <= 1.2 && Math.abs(anim.velocity) <= 30) {
		el.scrollTop = anim.target;
		cancelSmoothScroll(el);
		return;
	}

	anim.current = Math.max(0, Math.min(max, anim.target + distance));
	if (anim.current === 0 || anim.current === max) anim.velocity = 0;
	el.scrollTop = anim.current;
	anim.lastWritten = el.scrollTop;
}

export function installSmoothScroll() {
	let clock: ScrollClock | undefined;
	let pending = 0;
	let lastTrackpadAt = -Infinity;
	const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

	function schedule() {
		if (pending || !animations.size) return;
		if (!clock) {
			pending = requestAnimationFrame(tick);
			return;
		}
		// fall back if the window stops receiving gtk ticks
		pending = window.setTimeout(() => {
			clock = undefined;
			tick();
		}, 64);
		clock.postMessage(null);
	}

	function tick() {
		pending = 0;
		const now = performance.now();
		for (const [el, anim] of animations) step(el, anim, now);
		schedule();
	}

	function onFrame() {
		if (!clock || !pending) return;
		clearTimeout(pending);
		tick();
	}

	function cancelAll() {
		animations.clear();
		if (clock) clearTimeout(pending);
		else cancelAnimationFrame(pending);
		pending = 0;
	}

	function onWheel(e: WheelEvent) {
		if (e.defaultPrevented || !e.cancelable || e.ctrlKey || e.metaKey || e.shiftKey || !e.deltaY)
			return;
		if (reduced.matches) return;

		const now = performance.now();
		// leave trackpad gestures and their momentum to the system
		if (e.deltaMode === 0 && (e.deltaX || Math.abs(e.deltaY) < 25 || now - lastTrackpadAt < 120)) {
			lastTrackpadAt = now;
			cancelAll();
			return;
		}

		const el = findScroller(e.target, e.deltaY);
		if (!el) return;

		if (!animations.size && !pending) {
			clock = (window as WebKitWindow).webkit?.messageHandlers?.tilesScroll;
		}
		const dy = notchDelta(e, el);
		const top = el.scrollTop;
		let anim = animations.get(el);
		if (!anim || Math.abs(top - anim.lastWritten) > 2) {
			anim = { current: top, lastWritten: top, target: top, velocity: 0, lastTime: now };
			animations.set(el, anim);
		} else if (dy * (anim.target - anim.current) < 0) {
			anim.target = anim.current;
		}
		anim.target = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, anim.target + dy));
		e.preventDefault();
		schedule();
	}

	function onKey(e: KeyboardEvent) {
		if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key))
			cancelAll();
	}

	window.addEventListener('tiles:scroll-frame', onFrame);
	window.addEventListener('wheel', onWheel, { passive: false });
	window.addEventListener('pointerdown', cancelAll, { passive: true });
	window.addEventListener('keydown', onKey);
	reduced.addEventListener('change', cancelAll);

	return () => {
		cancelAll();
		window.removeEventListener('tiles:scroll-frame', onFrame);
		window.removeEventListener('wheel', onWheel);
		window.removeEventListener('pointerdown', cancelAll);
		window.removeEventListener('keydown', onKey);
		reduced.removeEventListener('change', cancelAll);
	};
}
