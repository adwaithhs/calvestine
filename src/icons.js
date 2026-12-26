// The interface's icons: Google's Material icons (Apache 2.0), only the ones used.
import arrow from '@material-design-icons/svg/filled/chevron_right.svg';
import check from '@material-design-icons/svg/filled/check.svg';
import close from '@material-design-icons/svg/filled/close.svg';
import diamond from '@material-design-icons/svg/filled/diamond.svg';
import down from '@material-design-icons/svg/filled/expand_more.svg';
import pause from '@material-design-icons/svg/filled/pause.svg';
import play from '@material-design-icons/svg/filled/play_arrow.svg';
import restart from '@material-design-icons/svg/filled/replay.svg';
import star from '@material-design-icons/svg/filled/star.svg';
import step from '@material-design-icons/svg/filled/skip_next.svg';

const icon = svg => svg.replace('<svg ', '<svg class="icon" aria-hidden="true" ');
export const icons = Object.fromEntries(Object.entries({arrow, check, close, diamond, down, pause, play, restart, star, step}).map(([k, v]) => [k, icon(v)]));
// change what an element shows only when it differs, so icons are not rebuilt every frame
export function show(el, html) { if (el.shown !== html) el.innerHTML = el.shown = html; }
