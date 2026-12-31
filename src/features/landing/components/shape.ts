// 첫 화면의 제목 · 단추 모양. 서버 HTML(LandingBoot)과 화면(Landing)이 같은 값을 써서, 자바스크립트가 돈 뒤에도 자리가 움직이지 않는다.
const BUTTON = 'hdh-press hdh-pill inline-flex min-h-[56px] w-full items-center justify-center gap-1 px-8 text-body font-bold sm:w-auto';
export const LANDING_TITLE = 'font-display text-scene';
export const LANDING_LEAD = 'mt-4 text-lead text-ink';
export const LANDING_BUTTONS = 'mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start';
export const LANDING_MAIN = `${BUTTON} hdh-btn-primary text-on-blue`;
export const LANDING_SECOND = `${BUTTON} border border-field bg-card text-ink`;
