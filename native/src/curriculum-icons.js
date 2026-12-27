/* Line icons for the madrasah curriculum screen (src/screens/Curriculum.jsx).
 *
 * Each is a single-stroke SVG drawn on a 1024 grid, with its stroke set to
 * `currentColor` so <SvgXml color={…}> tints it to the theme's gold — the same
 * way Ring and the social glyphs in ui.jsx are recoloured. Keeping them here as
 * strings (not raster assets) means they stay crisp at any size, theme with the
 * rest of the app, and add no image files to the bundle.
 *
 * No human figures and no faces appear in any of them — the dua icon is two
 * raised hands only — which is the masjid's standing rule for every picture in
 * the app (see CLAUDE.md, "No faces").
 */
export const CUR_ICONS = {
  /* Qur'an open on a wooden rehal */
  quran: `<svg viewBox="0 0 1024 1024" fill="none" stroke="currentColor" stroke-width="28" stroke-linecap="round" stroke-linejoin="round">
    <path d="M334 703 158 807Q130 823 130 855V899Q130 920 151 920H192Q205 920 211 904C226 861 267 848 319 867Q374 811 459 776" />
    <path d="m690 703 176 104q28 16 28 48v44q0 21-21 21h-41q-13 0-19-16c-15-43-56-56-108-37q-55-56-140-91" />
    <path d="m69 521-17 17q-23 26 7 43l453 220 453-220q30-17 7-43l-17-17" />
    <path d="m91 559 421 205 421-205" />
    <path d="m180 220-40-12q-31-9-37 23L69 515l123 61q172-28 320 64 148-92 320-64l123-61-34-284q-6-32-37-23l-40 12" />
    <path d="M512 640v-52" />
    <path d="M512 263C426 168 309 132 190 164l-47 327c145-45 269-6 369 97 100-103 224-142 369-97l-47-327c-119-32-236 4-322 99Z" />
    <path d="M512 263v325" />
  </svg>`,
  /* Two cupped hands raised in dua */
  dua: `<svg viewBox="0 0 1024 1024" fill="none" stroke="currentColor" stroke-width="24" stroke-linecap="round" stroke-linejoin="round">
    <path d="M255 790C255 739 231 714 196 682C149 639 117 594 117 538V500C117 461 107 427 94 391C77 343 122 341 150 364C185 391 206 438 207 483L209 515L251 550" />
    <path d="M171 385L224 222C233 192 254 177 277 186C298 194 306 217 299 247L257 416" />
    <path d="M298 220L309 186C316 162 335 150 354 155C378 160 387 180 382 206L340 425" />
    <path d="M382 220C390 201 407 195 423 203C441 212 449 228 445 253L413 450" />
    <path d="M443 285C456 267 476 269 488 284C499 297 498 315 497 338L491 461C489 504 507 531 510 574C514 633 499 676 469 713C451 736 443 757 444 790" />
    <path d="M257 502C325 520 381 560 408 617" />
    <rect x="210" y="790" width="274" height="106" rx="32" />
    <path d="M769 790C769 739 793 714 828 682C875 639 907 594 907 538V500C907 461 917 427 930 391C947 343 902 341 874 364C839 391 818 438 817 483L815 515L773 550" />
    <path d="M853 385L800 222C791 192 770 177 747 186C726 194 718 217 725 247L767 416" />
    <path d="M726 220L715 186C708 162 689 150 670 155C646 160 637 180 642 206L684 425" />
    <path d="M642 220C634 201 617 195 601 203C583 212 575 228 579 253L611 450" />
    <path d="M581 285C568 267 548 269 536 284C525 297 526 315 527 338L533 461C535 504 517 531 514 574C510 633 525 676 555 713C573 736 581 757 580 790" />
    <path d="M767 502C699 520 643 560 616 617" />
    <rect x="540" y="790" width="274" height="106" rx="32" />
  </svg>`,
  /* A stack of books on a shelf */
  books: `<svg viewBox="0 0 1024 1024" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">
    <path d="M390 220H208C181 220 160 241 160 268V716C160 743 177 760 204 760H390Z" />
    <path d="M390 220H208C181 220 160 241 160 268S181 312 208 312H390" />
    <path d="M211 267H350M200 360H350M200 674H350" />
    <path d="M275 429C259 452 231 456 220 481M275 429C291 452 319 456 330 481" />
    <path d="M275 501L294 520H321V547L340 566L321 585V612H294L275 631L256 612H229V585L210 566L229 547V520H256Z" />
    <path d="M634 146H438C411 146 390 167 390 194V716C390 743 407 760 434 760H634Z" />
    <path d="M634 146H438C411 146 390 167 390 194S411 238 438 238H634" />
    <path d="M440 193H590M430 286H594M430 674H594" />
    <path d="M512 375C496 398 468 402 457 427M512 375C528 398 556 402 567 427" />
    <path d="M512 447L531 466H558V493L577 512L558 531V558H531L512 577L493 558H466V531L447 512L466 493V466H493Z" />
    <path d="M864 220H682C655 220 634 241 634 268V760H820C847 760 864 743 864 716V312" />
    <path d="M864 220C842 245 842 287 864 312H682C655 312 634 295 634 268" />
    <path d="M684 267H815M674 360H824M674 674H824" />
    <path d="M749 429C733 452 705 456 694 481M749 429C765 452 793 456 804 481" />
    <path d="M749 501L768 520H795V547L814 566L795 585V612H768L749 631L730 612H703V585L684 566L703 547V520H730Z" />
    <rect x="96" y="760" width="832" height="64" rx="32" />
    <path d="M168 824V854C200 864 216 885 216 914H248C248 885 264 864 296 854V824" />
    <path d="M728 824V854C760 864 776 885 776 914H808C808 885 824 864 856 854V824" />
  </svg>`,
  /* A prayer mat with a mihrab arch and fringe */
  mat: `<svg viewBox="0 0 1024 1024" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">
    <rect x="230" y="88" width="564" height="784" rx="24" />
    <rect x="278" y="144" width="468" height="680" rx="16" />
    <path d="M332 776V472Q332 451 350 438C327 374 365 321 426 286C468 262 496 237 512 204C528 237 556 262 598 286C659 321 697 374 674 438Q692 451 692 472V776Z" />
    <path d="M252 872V936M304 872V936M356 872V936M408 872V936M460 872V936M512 872V936M564 872V936M616 872V936M668 872V936M720 872V936M772 872V936" />
  </svg>`,
  /* A graduation mortarboard with a tassel */
  cap: `<svg viewBox="0 0 1024 1024" fill="none" stroke="currentColor" stroke-width="28" stroke-linecap="round" stroke-linejoin="round">
    <path d="M221 510V668C221 730 329 777 480 777S740 730 740 668V541" />
    <path d="M486 221C502 214 518 214 534 221L930 398C953 408 953 430 930 441L534 628C518 636 502 636 486 628L84 441C62 431 62 409 84 399Z" />
    <circle cx="506" cy="410" r="46" />
    <path d="M552 418L824 481C835 484 842 493 842 506V615" />
    <circle cx="842" cy="651" r="36" />
    <path d="M817 679C791 711 779 782 772 835C769 852 779 866 797 866H886C904 866 914 852 911 835C904 782 892 711 867 679" />
    <path d="M842 690V838" />
  </svg>`,
  /* An open book with a heart — memorising by heart */
  heartbook: `<svg viewBox="0 0 1024 1024" fill="none" stroke="currentColor" stroke-width="28" stroke-linecap="round" stroke-linejoin="round">
    <path d="M512 365C478 337 382 273 382 212C382 172 410 145 446 145C474 145 497 161 512 184C527 161 550 145 578 145C614 145 642 172 642 212C642 273 546 337 512 365Z" />
    <path d="M171 420H120C99 420 82 437 82 458V832C82 858 103 879 129 879H895C921 879 942 858 942 832V458C942 437 925 420 904 420H853" />
    <path d="M512 858C421 788 299 754 171 770V353C307 350 435 406 512 494C589 406 717 350 853 353V770C725 754 603 788 512 858Z" />
    <path d="M512 494V858" />
  </svg>`,
};
