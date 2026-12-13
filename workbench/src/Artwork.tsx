const twilight = '../assets/twilight.png'

export function Mark() {
  return <img src={twilight} width="26" height="26" alt="" draggable={false}/>
}

export function Artwork() {
  return <svg className="art" viewBox="0 0 400 160" fill="none" aria-hidden>
    <defs>
      <pattern id="dots" x="0" y="0" width="14" height="14" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="1" fill="#939ab7" opacity=".5"/>
      </pattern>
      <radialGradient id="fade"><stop stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/></radialGradient>
      <mask id="field"><ellipse cx="200" cy="85" rx="202" ry="85" fill="url(#fade)"/></mask>
      <path id="star" d="M0-8Q1-1 7 0Q1 1 0 8Q-1 1-7 0Q-1-1 0-8"/>
    </defs>
    <rect width="400" height="160" fill="url(#dots)" mask="url(#field)"/>
    <g strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.5">
      <path d="m153 80-32-17H91L70 52m98 56-39 20H95m157-58 30-16h26l20-11m-84 51 32 16h36" stroke="#686e9c" strokeDasharray="4 5"/>
      <g stroke="#8aadf4" fill="#353a58">
        <circle cx="70" cy="52" r="4"/><circle cx="312" cy="110" r="4"/>
      </g>
      <g stroke="#b7bdf8" fill="#595b94">
        <circle cx="95" cy="128" r="4"/><circle cx="328" cy="43" r="4"/>
      </g>
    </g>
    <image href={twilight} x="120" y="0" width="160" height="160"/>
    <use href="#star" x="114" y="34" fill="#c6a0f6"/>
    <use href="#star" x="289" y="89" fill="#eed49f"/>
    <use href="#star" transform="translate(274 24)scale(.65)" fill="#91d7e3"/>
    <use href="#star" transform="translate(88 89)scale(.65)" fill="#8bd5ca"/>
  </svg>
}
