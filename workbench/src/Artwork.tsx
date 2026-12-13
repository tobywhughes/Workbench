export function Mark() {
  return <svg width="26" height="26" viewBox="0 0 32 32" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m3 21 13 7 13-7" stroke="#8aadf4"/>
    <path d="m3 15 13 7 13-7" stroke="#b7bdf8"/>
    <path d="M3 9 16 2l13 7-13 7Z" stroke="#c6a0f6" fill="#c6a0f6"/>
  </svg>
}

export function Artwork() {
  return <svg className="art" viewBox="0 0 400 160" fill="none" aria-hidden>
    <defs>
      <pattern id="dots" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="1" fill="#939ab7" opacity=".5"/>
      </pattern>
      <radialGradient id="fade"><stop stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/></radialGradient>
      <mask id="field"><ellipse cx="200" cy="85" rx="202" ry="85" fill="url(#fade)"/></mask>
      <linearGradient id="base" x2="1" y2="1">
        <stop stopColor="#455486"/><stop offset="1" stopColor="#333755"/>
      </linearGradient>
      <linearGradient id="mid" x2="1" y2="1">
        <stop stopColor="#918cca"/><stop offset="1" stopColor="#57589f"/>
      </linearGradient>
      <linearGradient id="lid" x2=".7" y2=".9">
        <stop stopColor="#efc8ff"/><stop offset="1" stopColor="#aaa4fa"/>
      </linearGradient>
      <path id="layer" d="M142 49Q136 46 142 42L194 16Q200 13 206 16L258 42Q264 46 258 49L206 76Q200 79 194 76Z"/>
      <path id="side" d="M139 46V54Q139 57 143 59L194 86Q200 89 206 86L257 59Q261 57 261 54V46L200 77Z"/>
      <path id="star" d="M0-8Q1-1 7 0Q1 1 0 8Q-1 1-7 0Q-1-1 0-8"/>
    </defs>
    <rect width="400" height="160" fill="url(#dots)" mask="url(#field)"/>
    <g strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.5">
      <path d="m153 80-32-17H91L70 52m98 56-39 20H95m157-58 30-16h26l20-11m-84 51 32 16h36" stroke="#686e9c" strokeDasharray="4 5"/>
      <g stroke="#8aadf4" fill="#353a58">
        <circle cx="70" cy="52" r="4"/><circle cx="312" cy="110" r="4"/>
        <use href="#side" y="50"/><use href="#layer" y="50" fill="url(#base)"/>
      </g>
      <g stroke="#b7bdf8" fill="#595b94">
        <use href="#side" y="25"/><use href="#layer" y="25" fill="url(#mid)"/>
        <circle cx="95" cy="128" r="4"/><circle cx="328" cy="43" r="4"/>
      </g>
      <use href="#side" stroke="#d6befd" fill="#8f80cd"/>
      <use href="#layer" fill="url(#lid)" stroke="#ecd5ff"/>
      <path d="M182 38 198 46 182 54M199 55 211 61" stroke="#403864" strokeWidth="4.5"/>
      <path d="m213 78 8-4m-8 29 8-4m-8 29 8-4" stroke="#eedfff" strokeWidth="2.3"/>
    </g>
    <use href="#star" x="114" y="34" fill="#c6a0f6"/>
    <use href="#star" x="289" y="89" fill="#eed49f"/>
    <use href="#star" transform="translate(274 24)scale(.65)" fill="#91d7e3"/>
    <use href="#star" transform="translate(88 89)scale(.65)" fill="#8bd5ca"/>
  </svg>
}
