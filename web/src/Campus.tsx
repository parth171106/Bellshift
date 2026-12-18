// Original illustration built from reusable architectural and landscape details.
export function Campus(){
  return <svg className="campus" aria-hidden="true" viewBox="0 0 670 166" preserveAspectRatio="xMaxYMax meet">
    <defs>
      <linearGradient id="mist"><stop stopColor="#dceee9" stopOpacity="0"/><stop offset=".52" stopColor="#c6e4df"/><stop offset="1" stopColor="#b3d9d1"/></linearGradient>
      <linearGradient id="sun" x2="0" y2="1"><stop stopColor="#ffbf6d"/><stop offset="1" stopColor="#fee7b9"/></linearGradient>
      <g id="fir"><path d="M-1 8H1V55H-1Z"/><path d="M0 0L-9 23H-5L-13 36H-7L-16 49Q-2 53 16 49L7 36H13L5 23H9Z"/></g>
      <g id="window"><rect width="12" height="17" rx="1" fill="#40736f"/><path d="M6 0V17 M0 6H12" stroke="#fae9cb" strokeWidth="1.6"/></g>
      <g id="wing"><path d="M0 87H111V158H0Z" fill="#f6e6c7"/><path d="M0 88H111V97H0Z" fill="#dfbc9a"/>
      <path d="M8 75H106L118 91H-5Z" fill="#488983"/><path d="M-5 91H118" stroke="#266360" strokeWidth="4"/>
      {[0,1,2,3,4].map(n=><g key={n} transform={'translate('+(n*20+10)+' 101)'}><use href="#window"/><use href="#window" y="26"/></g>)}
      <path d="M0 122H111M0 150H111" stroke="#d1a988" strokeWidth="3"/></g>
    </defs>
    <circle cx="248" cy="78" r="44" fill="url(#sun)"/>
    <path d="M164 68H210M184 74H230M499 44H558M526 38H583M89 113H175" stroke="white" opacity=".9" strokeWidth="5" strokeLinecap="round"/>
    <path d="M0 156Q100 142 178 106T316 98Q384 101 450 96Q577 38 680 83V170H0Z" fill="url(#mist)"/>
    <path d="M62 166Q222 103 337 120T520 107Q620 74 680 107V166Z" fill="url(#mist)"/>
    {[116,145,180,212,254,528,574,629,657].map((x,i)=><use key={x} href="#fir" fill="#7eb7a9" transform={'translate('+x+' '+[132,114,88,108,94,82,73,53,69][i]+') scale('+[.6,.9,1.2,.85,1.1,1.2,1.6,1.7,1.5][i]+')'}/>)}
    <use href="#wing" x="264"/><use href="#wing" x="418"/>
    <path d="M357 155V69L396 40L435 69V155" fill="#e4a16e"/>
    <path d="M363 153V70L396 47L429 70V153" fill="#fff1d5"/>
    <path d="M396 42V9" stroke="#326762" strokeWidth="2.5"/>
    <path d="M397 10Q408 5 423 12L419 18L424 23Q405 18 397 23Z" fill="#e37a4e"/>
    <path d="M350 74L396 39L442 74" fill="none" stroke="#215c57" strokeWidth="7" strokeLinejoin="round"/>
    <path d="M350 70L396 35L442 70" fill="none" stroke="#4b8981" strokeWidth="4" strokeLinejoin="round"/>
    <circle cx="396" cy="78" r="16" fill="#29645e"/><circle cx="396" cy="78" r="13" fill="white"/>
    <path d="M390 74L396 78L389 83" fill="none" stroke="#235c57" strokeWidth="2.8" strokeLinecap="round"/>
    <path d="M359 101H433M359 107H433" stroke="#d99868" strokeWidth="3"/>
    <path d="M381 151V128A15 15 0 0 1 411 128V151" fill="#346e68"/>
    <path d="M396 115V151M381 130H411" stroke="#f3dec2" strokeWidth="1.5"/>
    <path d="M365 153H427M359 159H433" stroke="#497e76" strokeWidth="6"/>
    <use href="#fir" x="239" y="85" fill="#418778" transform="translate(-95 -36) scale(1.4)"/>
    <use href="#fir" x="176" y="90" fill="#2c6f63" transform="translate(-62 -42) scale(1.45)"/>
    <use href="#fir" transform="translate(549 56) scale(1.95)" fill="#387d6e"/>
    <use href="#fir" transform="translate(611 27) scale(2.65)" fill="#21675d"/>
    <use href="#fir" transform="translate(582 96) scale(1.2)" fill="#17574c"/>
    <path d="M37 166Q169 141 192 149Q234 130 264 147Q325 141 362 166M445 166Q463 148 487 152Q510 134 552 143Q608 124 670 126V166" fill="#72aa91"/>
    <path d="M122 166Q211 138 251 158Q291 150 332 166M466 166Q503 148 526 156Q574 131 587 148Q623 124 674 149V166" fill="#35796a"/>
    <path d="M289 29q6 -1 10 5q4 -6 10 -5M311 50q5 -1 8 4q3 -5 8 -4M151 57q4 0 7 4q3 -4 7 -4" stroke="#46736c" strokeWidth="2.3" strokeLinecap="round" fill="none"/>
  </svg>
}
