// Local vector artwork of the six national flags. The viewBox keeps each design's native proportions.
export function NationalFlag({ country }: { country: string }) {
  const vertical = country === 'fra' || country === 'ita';
  return <svg aria-hidden="true" className="national-flag" data-flag={country}
    viewBox={country === 'tur' ? '0 0 45 30' : '0 0 60 30'} preserveAspectRatio="none">
    {vertical && <><rect width="60" height="30" fill="#fff"/><rect width="20" height="30" fill={country === 'fra' ? '#002654' : '#009246'}/>
      <rect x="40" width="20" height="30" fill={country === 'fra' ? '#ed2939' : '#ce2b37'}/></>}
    {country === 'pol' && <><rect width="60" height="30" fill="white"/><rect y="15" width="60" height="15" fill="#dc143c"/></>}
    {country === 'deu' && <><rect width="60" height="30" fill="#000"/><rect y="10" width="60" height="10" fill="#d00"/><rect y="20" width="60" height="10" fill="#ffce00"/></>}
    {country === 'gbr' && <><rect width="60" height="30" fill="#012169"/><path d="M0 0L60 30M60 0L0 30" stroke="white" strokeWidth="6"/>
      <path d="M0 0L30 15H25.53L0 2.24ZM60 0L30 15V12.76L55.53 0ZM60 30L30 15H34.47L60 27.76ZM0 30L30 15V17.24L4.47 30Z" fill="#c8102e"/>
      <path d="M30 0V30M0 15H60" stroke="white" strokeWidth="10"/><path d="M30 0V30M0 15H60" stroke="#c8102e" strokeWidth="6"/></>}
    {country === 'tur' && <><rect width="45" height="30" fill="#e30a17"/><circle cx="15" cy="15" r="7.5" fill="white"/>
      <circle cx="16.875" cy="15" r="6" fill="#e30a17"/><path fill="white" d="m20.625 15 6.784-2.204-4.193 5.771v-7.134l4.193 5.771z"/></>}
  </svg>;
}
