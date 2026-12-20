const twilight = new URL('../../assets/twilight.png', import.meta.url).href

export function Mark() {
  return <img src={twilight} width="26" height="26" alt="" draggable={false} />
}

export function Artwork() {
  return (
    <svg className="art" viewBox="0 0 400 160" fill="none" aria-hidden>
      <defs>
        <path id="star" d="M0-8Q1-1 7 0Q1 1 0 8Q-1 1-7 0Q-1-1 0-8" />
      </defs>
      <g strokeLinejoin="round" strokeLinecap="round" strokeWidth="1.5">
        <path
          d="m153 80-32-17H91L70 52m98 56-39 20H95m157-58 30-16h26l20-11m-84 51 32 16h36"
          stroke="var(--trace)"
          strokeDasharray="4 5"
        />
        <g stroke="var(--secondary)" fill="var(--base)">
          <circle cx="70" cy="52" r="4" />
          <circle cx="312" cy="110" r="4" />
        </g>
        <g stroke="var(--lavender)" fill="var(--surface)">
          <circle cx="95" cy="128" r="4" />
          <circle cx="328" cy="43" r="4" />
        </g>
      </g>
      <image href={twilight} x="120" y="0" width="160" height="160" />
      <use href="#star" x="114" y="34" fill="var(--lavender)" />
      <use href="#star" x="289" y="89" fill="var(--detail)" />
      <use href="#star" transform="translate(274 24)scale(.65)" fill="var(--secondary)" />
      <use href="#star" transform="translate(88 89)scale(.65)" fill="var(--secondary)" />
    </svg>
  )
}
