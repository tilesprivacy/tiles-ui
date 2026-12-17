import paste from './assets/icons/paste.svg?no-inline';
import edit from './assets/icons/edit.svg?no-inline';
import share from './assets/icons/share.svg?no-inline';
import restore from './assets/icons/restore.svg?no-inline';
import maximize from './assets/icons/maximize.svg?no-inline';
import minimize from './assets/icons/minimize.svg?no-inline';
import forward from './assets/icons/forward.svg?no-inline';
import back from './assets/icons/back.svg?no-inline';
import reset from './assets/icons/reset.svg?no-inline';
import info from './assets/icons/info.svg?no-inline';
import help from './assets/icons/help.svg?no-inline';
import connect from './assets/icons/connect.svg?no-inline';
import close from './assets/icons/close.svg?no-inline';
import resultModel from './assets/icons/result-model.svg?no-inline';
import resultChat from './assets/icons/result-chat.svg?no-inline';
import chat from './assets/icons/chat.svg?no-inline';
import secure from './assets/icons/secure.svg?no-inline';
import filter from './assets/icons/filter.svg?no-inline';
import sort from './assets/icons/sort.svg?no-inline';
import externalLink from './assets/icons/external-link.svg?no-inline';
import scrollUp from './assets/icons/scroll-up.svg?no-inline';
import scrollDown from './assets/icons/scroll-down.svg?no-inline';
import play from './assets/icons/play.svg?no-inline';
import pause from './assets/icons/pause.svg?no-inline';
import download from './assets/icons/download.svg?no-inline';
import chevron from './assets/icons/chevron.svg?no-inline';
import trash from './assets/icons/trash.svg?no-inline';
import sidebar from './assets/icons/left-panel.svg?no-inline';
import check from './assets/icons/check.svg?no-inline';
import search from './assets/icons/search.svg?no-inline';
import plus from './assets/icons/new-chat.svg?no-inline';
import sliders from './assets/icons/settings.svg?no-inline';
import chip from './assets/icons/model.svg?no-inline';
import device from './assets/icons/link-device.svg?no-inline';
import brain from './assets/icons/brain.svg?no-inline';
import up from './assets/icons/arrow-up.svg?no-inline';
import user from './assets/icons/user.svg?no-inline';
import copy from './assets/icons/copy.svg?no-inline';
import heart from './assets/icons/heart.svg?no-inline';
import key from './assets/icons/key.svg?no-inline';
import globe from './assets/icons/globe.svg?no-inline';

// exported icons have their own viewBox
export const icons = {
	paste: { src: paste },
	edit: { src: edit },
	heart: { src: heart },
	key: { src: key },
	globe: { src: globe },
	reset: { src: reset },
	info: { src: info },
	help: { src: help },
	connect: { src: connect },
	close: { src: close },
	resultModel: { src: resultModel },
	resultChat: { src: resultChat },
	chat: { src: chat },
	secure: { src: secure },
	filter: { src: filter },
	sort: { src: sort },
	externalLink: { src: externalLink },
	scrollUp: { src: scrollUp },
	scrollDown: { src: scrollDown },

	play: { src: play },
	pause: { src: pause },
	download: { src: download },
	plus: { src: plus },
	search: { src: search },
	sliders: { src: sliders },
	sidebar: { src: sidebar },
	back: { src: back },
	forward: { src: forward },
	chip: { src: chip },
	box: '<path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',
	up: { src: up },
	user: { src: user },
	down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
	stop: '<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" stroke="none"/>',
	brain: { src: brain },
	tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.5-2.5Z"/>',
	share: { src: share },
	copy: { src: copy },
	check: { src: check },
	chevron: { src: chevron },
	x: '<path d="M6 6l12 12M18 6 6 18"/>',
	minimize: { src: minimize },
	maximize: { src: maximize },
	restore: { src: restore },
	trash: { src: trash },
	device: { src: device },
	sync: '<path d="M20 11A8 8 0 0 0 5.7 6.1L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
	open: '<path d="M7 17 17 7M9 7h8v8"/>',
	undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'
} as const;

export type IconName = keyof typeof icons;
